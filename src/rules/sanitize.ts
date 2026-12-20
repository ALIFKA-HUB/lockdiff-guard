import { canonicalizeUrl } from "../core/canonical.js";
import type { CanonicalUrl } from "../core/model.js";

export const MAX_SANITIZE_NESTING = 16;

const MAX_SCHEME_LEN = 32;
const UNICODE_WS_OR_CTRL_RE = /[\s\p{Cc}\p{Cf}\p{Z}]+/gu;
const WHITESPACE_RE = /\s/;
const SAFE_GIT_FRAGMENT_RE = /^[0-9A-Za-z._/-]+$/;

const URL_SCHEMES: ReadonlySet<string> = new Set([
  "http",
  "https",
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh",
]);

const GIT_SHORTHAND_SCHEMES: ReadonlySet<string> = new Set([
  "github",
  "gitlab",
  "bitbucket",
]);

const KNOWN_NON_URL_SCHEMES: ReadonlySet<string> = new Set([
  "file",
  "link",
  "portal",
  "workspace",
  "patch",
  "github",
  "gitlab",
  "bitbucket",
  "npm",
  "jsr",
  "catalog",
]);

function isAsciiLetter(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function isSchemeChar(code: number): boolean {
  return (
    isAsciiLetter(code) ||
    (code >= 0x30 && code <= 0x39) ||
    code === 0x2b || // +
    code === 0x2e || // .
    code === 0x2d // -
  );
}

function isAsciiWhitespace(code: number): boolean {
  return (
    code === 0x20 ||
    code === 0x09 ||
    code === 0x0a ||
    code === 0x0d ||
    code === 0x0b ||
    code === 0x0c
  );
}

function isWhitespaceChar(s: string, index: number): boolean {
  const code = s.charCodeAt(index);
  return isAsciiWhitespace(code) || (code > 0x7f && WHITESPACE_RE.test(s[index]!));
}

function containsSchemeSyntax(raw: string): boolean {
  let runStart = -1;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (runStart === -1) {
      if (isAsciiLetter(code)) {
        runStart = i;
      }
    } else if (code === 0x3a /* ':' */) {
      if (i - runStart >= 2) return true;
      runStart = -1;
    } else if (!isSchemeChar(code)) {
      runStart = -1;
    }
  }
  return false;
}

function isDelimiterBoundary(seg: string, index: number, startPos: number): boolean {
  if (index === startPos) return true;
  const prev = seg.charCodeAt(index - 1);
  return (
    prev === 0x40 || // @
    prev === 0x28 || // (
    prev === 0x2c || // ,
    prev === 0x3d || // =
    isWhitespaceChar(seg, index - 1)
  );
}

function isNpmPrefixAt(seg: string, index: number, end: number): boolean {
  if (index + 4 > end) return false;
  const c0 = seg.charCodeAt(index) | 0x20;
  const c1 = seg.charCodeAt(index + 1) | 0x20;
  const c2 = seg.charCodeAt(index + 2) | 0x20;
  return c0 === 0x6e && c1 === 0x70 && c2 === 0x6d && seg.charCodeAt(index + 3) === 0x3a;
}

function hasProtoSepAt(seg: string, colonIdx: number, end: number): boolean {
  return (
    colonIdx + 2 < end &&
    seg.charCodeAt(colonIdx + 1) === 0x2f &&
    seg.charCodeAt(colonIdx + 2) === 0x2f
  );
}

function matchStandaloneSchemeEnd(seg: string, start: number, end: number): number {
  if (start >= end || !isAsciiLetter(seg.charCodeAt(start))) return -1;
  let j = start + 1;
  while (j < end && isSchemeChar(seg.charCodeAt(j))) {
    j += 1;
  }
  if (j - start < 2 || j >= end || seg.charCodeAt(j) !== 0x3a) {
    return -1;
  }
  const schemeLen = j - start;
  if (schemeLen <= MAX_SCHEME_LEN) return j;
  if (hasProtoSepAt(seg, j, end)) return j;
  return -1;
}

function probeBoundedSchemeEnd(seg: string, start: number, end: number): number {
  if (start >= end || !isAsciiLetter(seg.charCodeAt(start))) return -1;
  const limit = Math.min(end, start + MAX_SCHEME_LEN + 1);
  let j = start + 1;
  while (j < limit && isSchemeChar(seg.charCodeAt(j))) {
    j += 1;
  }
  if (j - start < 2 || j - start > MAX_SCHEME_LEN || j >= end || seg.charCodeAt(j) !== 0x3a) {
    return -1;
  }
  return j;
}

function findPackageAtIndex(seg: string, start: number, end: number): number {
  if (start >= end) return -1;
  const scoped = seg.charCodeAt(start) === 0x40; /* '@' */
  let slashIdx = -1;

  for (let i = start; i < end; i += 1) {
    const code = seg.charCodeAt(i);
    if (
      code === 0x3f /* '?' */ ||
      code === 0x23 /* '#' */ ||
      code === 0x28 /* '(' */ ||
      code === 0x29 /* ')' */ ||
      isAsciiWhitespace(code) ||
      (code >= 0x80 && WHITESPACE_RE.test(seg[i]!)) ||
      (code === 0x3a /* ':' */ && hasProtoSepAt(seg, i, end))
    ) {
      return -1;
    }

    if (scoped) {
      if (i === start) continue;
      if (slashIdx === -1) {
        if (code === 0x40 /* '@' */) return -1;
        if (code === 0x2f /* '/' */) {
          if (i <= start + 1) return -1;
          slashIdx = i;
        }
      } else if (code === 0x40 /* '@' */) {
        return i > slashIdx + 1 ? i : -1;
      }
    } else if (code === 0x40 /* '@' */) {
      return i > start ? i : -1;
    }
  }

  return -1;
}

function isAsciiDigit(code: number): boolean {
  return code >= 0x30 && code <= 0x39;
}

function analyzeParenStructure(
  seg: string,
  start: number,
  end: number,
): { readonly balanced: boolean; readonly lastBadCloseIdx: number } {
  let depth = 0;
  let lastBadCloseIdx = -1;
  for (let i = start; i < end; i += 1) {
    const ch = seg.charCodeAt(i);
    if (ch === 0x28 /* '(' */) {
      depth += 1;
    } else if (ch === 0x29 /* ')' */) {
      depth -= 1;
      if (depth < 0) return { balanced: false, lastBadCloseIdx: end };
      if (i + 1 < end) {
        const next = seg.charCodeAt(i + 1);
        if (next !== 0x28 /* '(' */ && next !== 0x29 /* ')' */) {
          lastBadCloseIdx = i;
        }
      }
    }
  }
  return { balanced: depth === 0, lastBadCloseIdx };
}

function findBalancedClosingParen(
  seg: string,
  start: number,
  end: number,
  enclosingDepth: number,
): number {
  if (enclosingDepth <= 0) return end;
  let innerDepth = 0;
  for (let i = start; i < end; i += 1) {
    const ch = seg.charCodeAt(i);
    if (ch === 0x28 /* '(' */) {
      innerDepth += 1;
    } else if (ch === 0x29 /* ')' */) {
      if (innerDepth === 0) return i;
      innerDepth -= 1;
    }
  }
  return end;
}

function findSafeNestedBound(
  seg: string,
  start: number,
  end: number,
  enclosingDepth: number,
  parensBalanced: boolean,
  lastBadCloseIdx: number,
): number {
  if (enclosingDepth <= 0 || !parensBalanced) return end;
  const bound = findBalancedClosingParen(seg, start, end, enclosingDepth);
  if (bound === end || bound <= lastBadCloseIdx) return end;
  return bound;
}

function isSemverComparatorToken(raw: string, start: number, len: number): boolean {
  let pos = start;
  if (pos >= len) return false;
  const c0 = raw.charCodeAt(pos);
  if (c0 === 0x76 /* 'v' */ || c0 === 0x56 /* 'V' */) {
    pos += 1;
    if (pos >= len) return false;
  }
  if (!isAsciiDigit(raw.charCodeAt(pos))) return false;
  for (let i = pos; i < len; i += 1) {
    const ch = raw.charCodeAt(i);
    if (
      ch === 0x29 /* ')' */ ||
      ch === 0x3e /* '>' */ ||
      isAsciiWhitespace(ch) ||
      (ch > 0x7f && WHITESPACE_RE.test(raw[i]!))
    ) {
      break;
    }
    if (
      ch === 0x40 /* '@' */ ||
      ch === 0x3f /* '?' */ ||
      ch === 0x23 /* '#' */ ||
      (ch === 0x3a /* ':' */ && hasProtoSepAt(raw, i, len))
    ) {
      return false;
    }
  }
  return true;
}

function splitOverrideChainSegments(raw: string): string[] | null {
  const len = raw.length;
  let lead = 0;
  while (lead < len && isWhitespaceChar(raw, lead)) {
    lead += 1;
  }
  if (
    lead >= len ||
    isNpmPrefixAt(raw, lead, len) ||
    matchStandaloneSchemeEnd(raw, lead, len) !== -1 ||
    !analyzeParenStructure(raw, lead, len).balanced
  ) {
    return null;
  }

  let parenDepth = 0;
  const splitIndices: number[] = [];

  for (let i = lead; i < len; i += 1) {
    const ch = raw.charCodeAt(i);
    if (
      ch === 0x3f /* '?' */ ||
      ch === 0x23 /* '#' */ ||
      (ch === 0x3a /* ':' */ && hasProtoSepAt(raw, i, len))
    ) {
      break;
    }
    if (isAsciiLetter(ch) && isDelimiterBoundary(raw, i, lead)) {
      const sc = probeBoundedSchemeEnd(raw, i, len);
      if (sc !== -1 && raw.slice(i, sc).toLowerCase() !== "npm") {
        break;
      }
    }
    if (ch === 0x28 /* '(' */) {
      parenDepth += 1;
      continue;
    }
    if (ch === 0x29 /* ')' */) {
      if (parenDepth > 0) parenDepth -= 1;
      continue;
    }
    if (ch !== 0x3e /* '>' */ || parenDepth !== 0 || i === 0 || i + 1 >= len) {
      continue;
    }

    const next = raw.charCodeAt(i + 1);
    const prev = raw.charCodeAt(i - 1);
    if (
      next === 0x3d /* '=' */ ||
      next === 0x3e /* '>' */ ||
      prev === 0x40 /* '@' */ ||
      prev === 0x3d /* '=' */ ||
      prev === 0x3c /* '<' */ ||
      prev === 0x3e /* '>' */
    ) {
      continue;
    }

    let pIdx = i - 1;
    while (pIdx >= 0 && isWhitespaceChar(raw, pIdx)) {
      pIdx -= 1;
    }
    if (pIdx < 0) continue;
    const prevNonWs = raw.charCodeAt(pIdx);
    if (
      prevNonWs === 0x40 /* '@' */ ||
      prevNonWs === 0x7c /* '|' */ ||
      prevNonWs === 0x26 /* '&' */
    ) {
      continue;
    }

    let nIdx = i + 1;
    while (nIdx < len && isWhitespaceChar(raw, nIdx)) {
      nIdx += 1;
    }
    if (
      nIdx >= len ||
      raw.charCodeAt(nIdx) === 0x3d /* '=' */ ||
      isSemverComparatorToken(raw, nIdx, len)
    ) {
      continue;
    }

    splitIndices.push(i);
  }

  if (splitIndices.length === 0) return null;

  const segments: string[] = [];
  let start = 0;
  for (let i = 0; i < splitIndices.length; i += 1) {
    const idx = splitIndices[i]!;
    segments.push(raw.slice(start, idx));
    start = idx + 1;
  }
  segments.push(raw.slice(start));
  return segments;
}

function stripTrailingSchemeChars(chunks: string[]): void {
  while (chunks.length > 0) {
    const last = chunks[chunks.length - 1]!;
    let k = last.length;
    while (k > 0 && isSchemeChar(last.charCodeAt(k - 1))) {
      k -= 1;
    }
    if (k === 0) {
      chunks.pop();
      continue;
    }
    if (k < last.length) {
      chunks[chunks.length - 1] = last.slice(0, k);
    }
    break;
  }
}

export function hasOpaqueQueryInRawUrl(rawUrl: string): boolean {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return false;
  const hashIdx = rawUrl.indexOf("#", qIdx + 1);
  const query = hashIdx === -1 ? rawUrl.slice(qIdx + 1) : rawUrl.slice(qIdx + 1, hashIdx);
  if (query.length === 0) return false;
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    if (part.length === 0) continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) return true;
    let decoded: string;
    try {
      decoded = decodeURIComponent(part.slice(eqIdx + 1));
    } catch {
      return true;
    }
    const stripped = decoded.replaceAll("=", "").replace(UNICODE_WS_OR_CTRL_RE, "");
    if (stripped.length === 0) return true;
  }
  return false;
}

export function safePublicUrl(url: CanonicalUrl): string {
  if (hasOpaqueQueryInRawUrl(url.pathQuery)) {
    const qIdx = url.publicUrl.indexOf("?");
    if (qIdx !== -1) {
      return `${url.publicUrl.slice(0, qIdx)}?<redacted>`;
    }
  }
  return url.publicUrl;
}

function sanitizeCanonicalUrlString(rawUrl: string): string {
  const res = canonicalizeUrl(rawUrl);
  if (!res.ok) return "<invalid-url>";
  if (hasOpaqueQueryInRawUrl(rawUrl)) {
    const qIdx = res.value.publicUrl.indexOf("?");
    if (qIdx !== -1) {
      return `${res.value.publicUrl.slice(0, qIdx)}?<redacted>`;
    }
  }
  return res.value.publicUrl;
}

function isBaseSegmentDelimiter(s: string, index: number): boolean {
  const code = s.charCodeAt(index);
  return (
    code === 0x2f || // /
    code === 0x5c || // \
    code === 0x2c || // ,
    code === 0x3d || // =
    code === 0x3b || // ;
    code === 0x3e || // >
    isWhitespaceChar(s, index)
  );
}

function computeHasAtAfterMatchingClose(base: string): Uint8Array {
  const len = base.length;
  const result = new Uint8Array(len);
  const hasAtAtDepth: boolean[] = [false];
  for (let i = len - 1; i >= 0; i -= 1) {
    const ch = base.charCodeAt(i);
    if (ch === 0x29 /* ')' */) {
      hasAtAtDepth.push(false);
    } else if (ch === 0x28 /* '(' */) {
      if (hasAtAtDepth.length > 1) {
        hasAtAtDepth.pop();
      }
      result[i] = hasAtAtDepth[hasAtAtDepth.length - 1] ? 1 : 0;
    } else if (ch === 0x2f /* '/' */ || ch === 0x5c /* '\\' */) {
      hasAtAtDepth[hasAtAtDepth.length - 1] = false;
    } else if (ch === 0x40 /* '@' */) {
      hasAtAtDepth[hasAtAtDepth.length - 1] = true;
    }
  }
  return result;
}

function stripUserinfoFromNonUrlBase(rawBase: string): string {
  let base = rawBase;

  // 1. Strip non-empty leading authority userinfo before the first '/' (preserve 'my @scope/pkg').
  const firstSlash = base.indexOf("/");
  const leadingAt =
    firstSlash === -1
      ? base.lastIndexOf("@")
      : firstSlash === 0
        ? -1
        : base.lastIndexOf("@", firstSlash - 1);
  if (leadingAt > 0) {
    const prevIsWs = isWhitespaceChar(base, leadingAt - 1);
    const colonIdx = base.indexOf(":");
    const hasColonBeforeAt = colonIdx !== -1 && colonIdx < leadingAt;
    if (!prevIsWs || hasColonBeforeAt) {
      base = base.slice(leadingAt + 1);
    }
  }

  // 2. Fast exit when no embedded scheme/credential can exist (preserves paths like './my @scope/pkg').
  if (!base.includes("@") || !base.includes(":")) {
    return base;
  }

  const len = base.length;
  const { balanced: baseBalanced, lastBadCloseIdx: baseLastBadClose } = analyzeParenStructure(
    base,
    0,
    len,
  );
  const hasAtAfterClose =
    baseBalanced && base.includes("(") ? computeHasAtAfterMatchingClose(base) : null;
  const parts: string[] = [];
  let i = 0;

  while (i < len) {
    const ch = base.charCodeAt(i);
    if (isBaseSegmentDelimiter(base, i) || ch === 0x28 /* '(' */ || ch === 0x29 /* ')' */) {
      parts.push(base[i]!);
      i += 1;
      continue;
    }

    const segStart = i;
    const cleanParensFromHere = baseBalanced && segStart > baseLastBadClose;
    let firstColon = -1;
    let secondColon = -1;
    let lastAt = -1;
    let innerParenDepth = 0;
    let k = segStart;

    while (k < len) {
      const ck = base.charCodeAt(k);
      if (firstColon === -1) {
        if (isBaseSegmentDelimiter(base, k) || ck === 0x28 /* '(' */ || ck === 0x29 /* ')' */) {
          break;
        }
        if (ck === 0x40 /* '@' */) {
          if (probeBoundedSchemeEnd(base, k + 1, len) !== -1) {
            k += 1;
            break;
          }
          lastAt = k;
        } else if (ck === 0x3a /* ':' */) {
          firstColon = k;
        }
      } else {
        if (innerParenDepth === 0 && (ck === 0x2f /* '/' */ || ck === 0x5c /* '\\' */)) {
          break;
        }
        if (ck === 0x28 /* '(' */) {
          if (
            cleanParensFromHere &&
            innerParenDepth === 0 &&
            hasAtAfterClose !== null &&
            hasAtAfterClose[k] === 0
          ) {
            break;
          }
          innerParenDepth += 1;
        } else if (ck === 0x29 /* ')' */) {
          if (innerParenDepth > 0) {
            innerParenDepth -= 1;
          } else if (cleanParensFromHere) {
            break;
          }
        } else if (ck === 0x3a /* ':' */) {
          if (secondColon === -1) secondColon = k;
        } else if (ck === 0x40 /* '@' */) {
          if (!cleanParensFromHere || innerParenDepth === 0) {
            lastAt = k;
          }
        }
      }
      k += 1;
    }

    const segEnd = k;
    if (firstColon !== -1 && lastAt > firstColon) {
      const schemeEnd = probeBoundedSchemeEnd(base, segStart, segEnd);
      if (schemeEnd === firstColon) {
        const scheme = base.slice(segStart, schemeEnd).toLowerCase();
        const hasCredColonBeforeAt = secondColon !== -1 && secondColon < lastAt;
        if (KNOWN_NON_URL_SCHEMES.has(scheme) || hasCredColonBeforeAt) {
          const preserveScoped =
            lastAt === schemeEnd + 1 ||
            (!hasCredColonBeforeAt && isWhitespaceChar(base, lastAt - 1));
          if (preserveScoped) {
            parts.push(base.slice(segStart, segEnd));
          } else {
            parts.push(base.slice(segStart, schemeEnd + 1), base.slice(lastAt + 1, segEnd));
          }
        } else {
          parts.push(base.slice(lastAt + 1, segEnd));
        }
      } else {
        parts.push(base.slice(lastAt + 1, segEnd));
      }
    } else {
      parts.push(base.slice(segStart, segEnd));
    }

    i = segEnd;
  }

  return parts.join("");
}

function sanitizeNonNpmScheme(raw: string): string {
  const colonIdx = raw.indexOf(":");
  if (colonIdx === -1) return raw;
  const scheme = raw.slice(0, colonIdx).toLowerCase();
  if (scheme === "npm") {
    return "npm:<redacted>";
  }
  if (colonIdx > MAX_SCHEME_LEN) {
    return "<invalid-url>";
  }
  if (raw.includes("://") || URL_SCHEMES.has(scheme)) {
    return sanitizeCanonicalUrlString(raw);
  }
  const schemePrefix = raw.slice(0, colonIdx + 1);
  const rawRest = raw.slice(colonIdx + 1);
  const qIdx = rawRest.indexOf("?");
  const hashIdx = rawRest.indexOf("#");
  let base = rawRest;
  let suffix = "";
  if (qIdx !== -1 && (hashIdx === -1 || qIdx < hashIdx)) {
    base = rawRest.slice(0, qIdx);
    suffix = "?<redacted>";
  } else if (hashIdx !== -1) {
    base = rawRest.slice(0, hashIdx);
    const frag = rawRest.slice(hashIdx + 1);
    if (GIT_SHORTHAND_SCHEMES.has(scheme) && SAFE_GIT_FRAGMENT_RE.test(frag)) {
      suffix = rawRest.slice(hashIdx);
    }
  }

  base = stripUserinfoFromNonUrlBase(base);

  return `${schemePrefix}${base}${suffix}`;
}

function sanitizePlainRemainder(
  seg: string,
  start: number,
  end: number,
  remaining: number,
): string {
  const chunks: string[] = [];
  const { balanced: parensBalanced, lastBadCloseIdx } = analyzeParenStructure(seg, start, end);
  let parenDepth = 0;
  let activeLimit = remaining;
  const budgetRestore: Array<{ restoreAtDepth: number; prevLimit: number }> = [];
  let safeHashCheckedUntil = -1;
  let j = start;

  while (j < end) {
    const ch = seg.charCodeAt(j);

    if (ch === 0x28 /* '(' */) {
      parenDepth += 1;
      if (parenDepth > activeLimit) {
        chunks.push("<redacted>");
        break;
      }
      chunks.push("(");
      j += 1;
      continue;
    }

    if (ch === 0x29 /* ')' */) {
      if (parenDepth > 0) {
        parenDepth -= 1;
        while (
          budgetRestore.length > 0 &&
          parenDepth <= budgetRestore[budgetRestore.length - 1]!.restoreAtDepth
        ) {
          activeLimit = budgetRestore.pop()!.prevLimit;
        }
      }
      chunks.push(")");
      j += 1;
      continue;
    }

    if (ch === 0x3f /* '?' */) {
      const bound = findSafeNestedBound(seg, j + 1, end, parenDepth, parensBalanced, lastBadCloseIdx);
      chunks.push("?<redacted>");
      j = bound;
      continue;
    }

    if (ch === 0x23 /* '#' */) {
      if (j < safeHashCheckedUntil) {
        chunks.push("#");
        j += 1;
        continue;
      }
      const bound = findSafeNestedBound(seg, j + 1, end, parenDepth, parensBalanced, lastBadCloseIdx);
      let unsafe = false;
      for (let k = j + 1; k < bound; k += 1) {
        const ck = seg.charCodeAt(k);
        if (
          ck === 0x3d /* '=' */ ||
          ck === 0x25 /* '%' */ ||
          isAsciiWhitespace(ck) ||
          (ck > 0x7f && WHITESPACE_RE.test(seg[k]!))
        ) {
          unsafe = true;
          break;
        }
      }
      if (unsafe) {
        j = bound;
        continue;
      }
      if (bound > safeHashCheckedUntil) {
        safeHashCheckedUntil = bound;
      }
      chunks.push("#");
      j += 1;
      continue;
    }

    if (ch === 0x3a /* ':' */ && hasProtoSepAt(seg, j, end)) {
      stripTrailingSchemeChars(chunks);
      const bound = findSafeNestedBound(seg, j + 3, end, parenDepth, parensBalanced, lastBadCloseIdx);
      chunks.push("<invalid-url>");
      j = bound;
      continue;
    }

    if (isAsciiLetter(ch) && isDelimiterBoundary(seg, j, start)) {
      const colonIdx = probeBoundedSchemeEnd(seg, j, end);
      if (colonIdx !== -1) {
        const scheme = seg.slice(j, colonIdx).toLowerCase();
        if (scheme === "npm") {
          const avail = Math.max(0, activeLimit - parenDepth);
          let innerPos = j;
          let innerRem = avail;
          let overflowed = false;
          let handled = false;
          while (innerPos < end) {
            let peeled = 0;
            while (innerPos + 4 <= end && isNpmPrefixAt(seg, innerPos, end)) {
              if (peeled + 1 > innerRem) {
                const bound = findSafeNestedBound(
                  seg,
                  innerPos,
                  end,
                  parenDepth,
                  parensBalanced,
                  lastBadCloseIdx,
                );
                chunks.push("<redacted>");
                j = bound;
                overflowed = true;
                break;
              }
              peeled += 1;
              innerPos += 4;
            }
            if (overflowed) break;
            if (peeled > 0) {
              innerRem -= peeled;
              chunks.push("npm:".repeat(peeled));
            }
            if (innerPos >= end) {
              j = end;
              handled = true;
              break;
            }
            const innerColon = matchStandaloneSchemeEnd(seg, innerPos, end);
            if (innerColon !== -1) {
              const bound = findSafeNestedBound(
                seg,
                innerPos,
                end,
                parenDepth,
                parensBalanced,
                lastBadCloseIdx,
              );
              chunks.push(sanitizeNonNpmScheme(seg.slice(innerPos, bound)));
              j = bound;
              handled = true;
              break;
            }
            const innerAt = findPackageAtIndex(seg, innerPos, end);
            if (innerAt !== -1) {
              const innerPrefix = seg.slice(innerPos, innerAt + 1);
              if (innerAt + 1 < end && isNpmPrefixAt(seg, innerAt + 1, end)) {
                if (innerRem <= 0) {
                  const bound = findSafeNestedBound(
                    seg,
                    innerAt + 1,
                    end,
                    parenDepth,
                    parensBalanced,
                    lastBadCloseIdx,
                  );
                  chunks.push(innerPrefix, "<redacted>");
                  j = bound;
                  overflowed = true;
                  break;
                }
                chunks.push(innerPrefix);
                innerPos = innerAt + 1;
                continue;
              }
              const innerSpecColon = matchStandaloneSchemeEnd(seg, innerAt + 1, end);
              if (innerSpecColon !== -1) {
                const bound = findSafeNestedBound(
                  seg,
                  innerAt + 1,
                  end,
                  parenDepth,
                  parensBalanced,
                  lastBadCloseIdx,
                );
                chunks.push(innerPrefix, sanitizeNonNpmScheme(seg.slice(innerAt + 1, bound)));
                j = bound;
                handled = true;
                break;
              }
            }
            break;
          }
          if (overflowed || handled) {
            continue;
          }
          const peeledTotal = avail - innerRem;
          if (peeledTotal > 0) {
            budgetRestore.push({ restoreAtDepth: parenDepth - 1, prevLimit: activeLimit });
            activeLimit -= peeledTotal;
          }
          j = innerPos;
          continue;
        }
        const bound = findSafeNestedBound(
          seg,
          colonIdx + 1,
          end,
          parenDepth,
          parensBalanced,
          lastBadCloseIdx,
        );
        chunks.push(sanitizeNonNpmScheme(seg.slice(j, bound)));
        j = bound;
        continue;
      }
    }

    chunks.push(seg[j]!);
    j += 1;
  }

  return chunks.join("");
}

function sanitizeNpmSpecRemainder(
  seg: string,
  start: number,
  end: number,
  budget: number,
  emitPeeledOnOverflow: boolean,
): string {
  const parts: string[] = [];
  let pos = start;
  let remaining = budget;

  while (pos < end) {
    let peeledHere = 0;
    while (pos + 4 <= end && isNpmPrefixAt(seg, pos, end)) {
      if (peeledHere + 1 > remaining) {
        if (emitPeeledOnOverflow) {
          parts.push("npm:".repeat(Math.max(0, remaining)));
        }
        parts.push("<redacted>");
        return parts.join("");
      }
      peeledHere += 1;
      pos += 4;
    }
    if (peeledHere > 0) {
      remaining -= peeledHere;
      parts.push("npm:".repeat(peeledHere));
    }

    if (pos >= end) break;

    const colonIdx = matchStandaloneSchemeEnd(seg, pos, end);
    if (colonIdx !== -1) {
      parts.push(sanitizeNonNpmScheme(seg.slice(pos, end)));
      return parts.join("");
    }

    const atIdx = findPackageAtIndex(seg, pos, end);
    if (atIdx !== -1) {
      const prefix = seg.slice(pos, atIdx + 1);
      if (atIdx + 1 < end && isNpmPrefixAt(seg, atIdx + 1, end)) {
        if (remaining <= 0) {
          parts.push(prefix, "<redacted>");
          return parts.join("");
        }
        parts.push(prefix);
        pos = atIdx + 1;
        continue;
      }
      const specColonIdx = matchStandaloneSchemeEnd(seg, atIdx + 1, end);
      if (specColonIdx !== -1) {
        parts.push(prefix, sanitizeNonNpmScheme(seg.slice(atIdx + 1, end)));
        return parts.join("");
      }
    }

    parts.push(sanitizePlainRemainder(seg, pos, end, remaining));
    return parts.join("");
  }

  return parts.join("");
}

function sanitizeSingleSegment(seg: string): string {
  const len = seg.length;
  let lead = 0;
  while (lead < len && isWhitespaceChar(seg, lead)) {
    lead += 1;
  }
  if (lead >= len) return seg;
  const leadPrefix = lead > 0 ? seg.slice(0, lead) : "";
  let pos = lead;
  let npmCount = 0;

  // 1. Peel leading npm: prefixes iteratively
  while (isNpmPrefixAt(seg, pos, len)) {
    if (npmCount >= MAX_SANITIZE_NESTING) {
      return `${leadPrefix}${"npm:".repeat(MAX_SANITIZE_NESTING)}<redacted>`;
    }
    npmCount += 1;
    pos += 4;
  }

  const npmPrefix = npmCount > 0 ? "npm:".repeat(npmCount) : "";

  // 2. Standalone scheme starting at pos (bounded <= 32 or any length followed by ://)
  const standaloneColon = matchStandaloneSchemeEnd(seg, pos, len);
  if (standaloneColon !== -1) {
    return `${leadPrefix}${npmPrefix}${sanitizeNonNpmScheme(seg.slice(pos))}`;
  }

  // 3. Single package-name prefix <name>@<spec> or @scope/<name>@<spec>
  const topAtIdx = findPackageAtIndex(seg, pos, len);
  if (topAtIdx !== -1) {
    const specStart = topAtIdx + 1;
    if (isNpmPrefixAt(seg, specStart, len)) {
      const remBudget = MAX_SANITIZE_NESTING - npmCount;
      const sanitizedSpec = sanitizeNpmSpecRemainder(seg, specStart, len, remBudget, true);
      return `${leadPrefix}${npmPrefix}${seg.slice(pos, specStart)}${sanitizedSpec}`;
    }
    const specColon = matchStandaloneSchemeEnd(seg, specStart, len);
    if (specColon !== -1) {
      return `${leadPrefix}${npmPrefix}${seg.slice(pos, specStart)}${sanitizeNonNpmScheme(seg.slice(specStart))}`;
    }
  }

  // 4. Unified single-pass linear O(n) scan over seg from pos
  return `${leadPrefix}${npmPrefix}${sanitizePlainRemainder(seg, pos, len, MAX_SANITIZE_NESTING - npmCount)}`;
}

export function sanitizePublicIdentifier(raw: string): string {
  if (
    raw.includes(">") &&
    (raw.includes("://") || raw.includes("?") || raw.includes("#") || containsSchemeSyntax(raw))
  ) {
    const segments = splitOverrideChainSegments(raw);
    if (segments !== null) {
      const sanitized: string[] = new Array(segments.length);
      for (let i = 0; i < segments.length; i += 1) {
        sanitized[i] = sanitizeSingleSegment(segments[i]!.trim());
      }
      return sanitized.join(" > ");
    }
  }
  return sanitizeSingleSegment(raw);
}
