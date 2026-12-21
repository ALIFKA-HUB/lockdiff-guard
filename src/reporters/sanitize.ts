import { canonicalizeUrl, compareCodePoint } from "../core/canonical.js";
import { checkScalarBytes, MAX_SCALAR_BYTES } from "../core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  SEVERITY_RANK,
  type Diagnostic,
  type FailOnLevel,
  type Finding,
  type ScanReport,
  type ScannedFile,
  type Severity,
} from "../core/model.js";

const REDACTED_MARKER = "<redacted>";
const REDACTED_MARKER_LEN = REDACTED_MARKER.length;
const INVALID_URL_PLACEHOLDER = "<invalid-url>";
const MAX_SCHEME_LEN = 32;

const UNICODE_WS_RE = /\s/;
const UNICODE_WS_OR_CTRL_RE = /[\s\p{Cc}\p{Cf}\p{Z}]+/gu;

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

function isControlChar(code: number): boolean {
  return code <= 0x1f || code === 0x7f || (code >= 0x80 && code <= 0x9f);
}

function isControlOrWhitespaceAt(input: string, index: number): boolean {
  const code = input.charCodeAt(index);
  return (
    isControlChar(code) ||
    code === 0x20 ||
    (code > 0x7f && UNICODE_WS_RE.test(input[index]!))
  );
}

function isBidiControl(code: number): boolean {
  return (
    code === 0x061c ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}

function skipCsiSequence(input: string, start: number): number {
  const len = input.length;
  let j = start;
  while (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 0x30 && code <= 0x3f) {
      j += 1;
    } else {
      break;
    }
  }
  while (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 0x20 && code <= 0x2f) {
      j += 1;
    } else {
      break;
    }
  }
  if (j < len) {
    const code = input.charCodeAt(j);
    if (code >= 0x40 && code <= 0x7e) {
      j += 1;
    }
  }
  return j;
}

function skipStringSequence(input: string, start: number, allowBel: boolean): number {
  const len = input.length;
  let j = start;
  while (j < len) {
    const code = input.charCodeAt(j);
    if (allowBel && code === 0x07) {
      return j + 1;
    }
    if (code === 0x9c) {
      return j + 1;
    }
    if (code === 0x1b && j + 1 < len && input.charCodeAt(j + 1) === 0x5c) {
      return j + 2;
    }
    j += 1;
  }
  return len;
}

export function stripAnsi(input: string): string {
  const len = input.length;
  let out = "";
  let cleanStart = 0;
  let i = 0;

  while (i < len) {
    const code = input.charCodeAt(i);
    if (code === 0x1b) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      if (i + 1 >= len) {
        i = len;
        cleanStart = len;
        break;
      }
      const next = input.charCodeAt(i + 1);
      if (next === 0x5b /* '[' */) {
        i = skipCsiSequence(input, i + 2);
      } else if (next === 0x5d /* ']' */) {
        i = skipStringSequence(input, i + 2, true);
      } else if (
        next === 0x50 /* 'P' */ ||
        next === 0x58 /* 'X' */ ||
        next === 0x5e /* '^' */ ||
        next === 0x5f /* '_' */
      ) {
        i = skipStringSequence(input, i + 2, false);
      } else if (next === 0x1b) {
        // Abort without consuming the nested ESC so the next iteration strips it.
        i += 1;
      } else {
        let j = i + 1;
        while (j < len) {
          const c = input.charCodeAt(j);
          if (c >= 0x20 && c <= 0x2f) {
            j += 1;
          } else {
            break;
          }
        }
        if (j < len) {
          const c = input.charCodeAt(j);
          if (c >= 0x30 && c <= 0x7e) {
            j += 1;
          }
        }
        i = j;
      }
      cleanStart = i;
      continue;
    }

    if (code === 0x9b) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipCsiSequence(input, i + 1);
      cleanStart = i;
      continue;
    }

    if (code === 0x9d) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipStringSequence(input, i + 1, true);
      cleanStart = i;
      continue;
    }

    if (code === 0x90 || code === 0x98 || code === 0x9e || code === 0x9f) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i = skipStringSequence(input, i + 1, false);
      cleanStart = i;
      continue;
    }

    i += 1;
  }

  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}

export function stripControlAndBidi(
  input: string,
  options?: { readonly preserveNewlines?: boolean },
): string {
  const preserveNewlines = options?.preserveNewlines === true;
  const len = input.length;
  let out = "";
  let cleanStart = 0;
  let i = 0;

  while (i < len) {
    const code = input.charCodeAt(i);

    // Valid surrogate pairs are kept intact; lone surrogates are stripped.
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < len) {
        const next = input.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          i += 2;
          continue;
        }
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }

    if (code === 0x0d /* '\r' */) {
      if (preserveNewlines) {
        i += 1;
        continue;
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += i + 1 < len && input.charCodeAt(i + 1) === 0x0a ? 2 : 1;
      cleanStart = i;
      continue;
    }

    if (code === 0x0a /* '\n' */) {
      if (preserveNewlines) {
        i += 1;
        continue;
      }
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += 1;
      cleanStart = i;
      continue;
    }

    if (code === 0x09 /* '\t' */ || code === 0x2028 || code === 0x2029) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += " ";
      i += 1;
      cleanStart = i;
      continue;
    }

    if (isControlChar(code) || isBidiControl(code)) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      i += 1;
      cleanStart = i;
      continue;
    }

    i += 1;
  }

  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}

function hasOpaqueQueryInRawUrl(rawUrl: string): boolean {
  const hashFirstIdx = rawUrl.indexOf("#");
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1 || (hashFirstIdx !== -1 && hashFirstIdx < qIdx)) return false;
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

function peelUrlTokenEnd(input: string, start: number, rawEnd: number): number {
  let openParen = 0;
  let closeParen = 0;
  let openBracket = 0;
  let closeBracket = 0;
  for (let k = start; k < rawEnd; k += 1) {
    const c = input.charCodeAt(k);
    if (c === 0x28) openParen += 1;
    else if (c === 0x29) closeParen += 1;
    else if (c === 0x5b) openBracket += 1;
    else if (c === 0x5d) closeBracket += 1;
  }

  let end = rawEnd;
  while (end > start) {
    const c = input.charCodeAt(end - 1);
    if (
      c === 0x2e || // .
      c === 0x2c || // ,
      c === 0x3b || // ;
      c === 0x21 || // !
      c === 0x3a // :
    ) {
      end -= 1;
      continue;
    }
    if (c === 0x29 /* ')' */ && closeParen > openParen) {
      closeParen -= 1;
      end -= 1;
      continue;
    }
    if (c === 0x5d /* ']' */ && closeBracket > openBracket) {
      closeBracket -= 1;
      end -= 1;
      continue;
    }
    break;
  }
  return end;
}

function finalizePublicUrl(url: string): string {
  if (!url.includes("'")) {
    return checkScalarBytes(url, MAX_SCALAR_BYTES).ok ? url : INVALID_URL_PLACEHOLDER;
  }
  let quoteCount = 0;
  for (let i = 0; i < url.length; i += 1) {
    if (url.charCodeAt(i) === 0x27 /* "'" */) {
      quoteCount += 1;
    }
  }
  if (Buffer.byteLength(url, "utf8") + quoteCount * 2 > MAX_SCALAR_BYTES) {
    return INVALID_URL_PLACEHOLDER;
  }
  return url.replaceAll("'", "%27");
}

function redactUrlToken(token: string): string {
  const hashFirstIdx = token.indexOf("#");
  const qIdx = token.indexOf("?");
  if (qIdx !== -1 && (hashFirstIdx === -1 || qIdx < hashFirstIdx)) {
    const hashAfterQ = token.indexOf("#", qIdx + 1);
    const rawQuery =
      hashAfterQ === -1 ? token.slice(qIdx + 1) : token.slice(qIdx + 1, hashAfterQ);
    if (rawQuery === REDACTED_MARKER) {
      const basePart = token.slice(0, qIdx);
      const baseRes = canonicalizeUrl(basePart);
      return baseRes.ok
        ? finalizePublicUrl(`${baseRes.value.publicUrl}?${REDACTED_MARKER}`)
        : INVALID_URL_PLACEHOLDER;
    }
    if (hasOpaqueQueryInRawUrl(token)) {
      const fullRes = canonicalizeUrl(token);
      if (!fullRes.ok) return INVALID_URL_PLACEHOLDER;
      const pubQIdx = fullRes.value.publicUrl.indexOf("?");
      const basePublic =
        pubQIdx === -1 ? fullRes.value.publicUrl : fullRes.value.publicUrl.slice(0, pubQIdx);
      return finalizePublicUrl(`${basePublic}?${REDACTED_MARKER}`);
    }
  }

  const res = canonicalizeUrl(token);
  return res.ok ? finalizePublicUrl(res.value.publicUrl) : INVALID_URL_PLACEHOLDER;
}

export function redactEmbeddedUrls(input: string): string {
  const len = input.length;
  let cursor = 0;
  let protoIdx = input.indexOf("://", cursor);
  if (protoIdx === -1) return input;

  let out = "";
  let cleanStart = 0;

  while (protoIdx !== -1) {
    let runStart = protoIdx;
    while (runStart > cursor && isSchemeChar(input.charCodeAt(runStart - 1))) {
      runStart -= 1;
    }

    let tokenStart = runStart;
    while (tokenStart < protoIdx && !isAsciiLetter(input.charCodeAt(tokenStart))) {
      tokenStart += 1;
    }

    const schemeLen = protoIdx - tokenStart;
    if (schemeLen < 2) {
      cursor = protoIdx + 3;
      protoIdx = input.indexOf("://", cursor);
      continue;
    }

    const openedByAngle = tokenStart > 0 && input.charCodeAt(tokenStart - 1) === 0x3c; /* '<' */
    const openedBySingleQuote =
      tokenStart > 0 && input.charCodeAt(tokenStart - 1) === 0x27; /* "'" */
    let j = protoIdx + 3;
    while (j < len) {
      const c = input.charCodeAt(j);
      if (
        (openedBySingleQuote && c === 0x27) || // '
        c === 0x22 || // "
        c === 0x60 || // `
        isControlOrWhitespaceAt(input, j)
      ) {
        break;
      }
      if (openedByAngle) {
        if (c === 0x3e /* '>' */) {
          break;
        }
        if (c === 0x3c /* '<' */ && input.startsWith(REDACTED_MARKER, j)) {
          j += REDACTED_MARKER_LEN;
          continue;
        }
      }
      j += 1;
    }

    const rawEnd = peelUrlTokenEnd(input, tokenStart, j);
    const tokenEnd = rawEnd < protoIdx + 3 ? protoIdx + 3 : rawEnd;

    if (tokenStart > cleanStart) out += input.slice(cleanStart, tokenStart);
    out +=
      schemeLen > MAX_SCHEME_LEN
        ? INVALID_URL_PLACEHOLDER
        : redactUrlToken(input.slice(tokenStart, tokenEnd));
    cleanStart = tokenEnd;
    cursor = tokenEnd;
    protoIdx = input.indexOf("://", cursor);
  }

  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}

export function sanitizePublicText(input: string): string {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: false });
  const redacted = redactEmbeddedUrls(noCtrl1);
  return stripControlAndBidi(redacted, { preserveNewlines: false });
}

function escapeAnnotationChars(input: string, escapePropDelims: boolean): string {
  const len = input.length;
  let out = "";
  let cleanStart = 0;

  for (let i = 0; i < len; i += 1) {
    let replacement: string | null = null;
    switch (input.charCodeAt(i)) {
      case 0x25: // %
        replacement = "%25";
        break;
      case 0x0d: // \r
        replacement = "%0D";
        break;
      case 0x0a: // \n
        replacement = "%0A";
        break;
      case 0x3a: // :
        if (escapePropDelims) replacement = "%3A";
        break;
      case 0x2c: // ,
        if (escapePropDelims) replacement = "%2C";
        break;
      default:
        break;
    }
    if (replacement !== null) {
      if (i > cleanStart) out += input.slice(cleanStart, i);
      out += replacement;
      cleanStart = i + 1;
    }
  }

  if (cleanStart === 0) return input;
  if (cleanStart < len) out += input.slice(cleanStart, len);
  return out;
}

export function escapeAnnotationMessage(input: string): string {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: true });
  const redacted = redactEmbeddedUrls(noCtrl1);
  const noCtrl2 = stripControlAndBidi(redacted, { preserveNewlines: true });
  return escapeAnnotationChars(noCtrl2, false);
}

export function escapeAnnotationProperty(input: string): string {
  const noAnsi = stripAnsi(input);
  const noCtrl1 = stripControlAndBidi(noAnsi, { preserveNewlines: true });
  const redacted = redactEmbeddedUrls(noCtrl1);
  const noCtrl2 = stripControlAndBidi(redacted, { preserveNewlines: true });
  return escapeAnnotationChars(noCtrl2, true);
}

export function escapeMarkdownLiteral(input: string): string {
  const sanitized = sanitizePublicText(input);
  const len = sanitized.length;
  let out = "";
  let cleanStart = 0;

  for (let i = 0; i < len; i += 1) {
    let replacement: string | null = null;
    switch (sanitized.charCodeAt(i)) {
      case 0x5c: // \
        replacement = "\\\\";
        break;
      case 0x7c: // |
        replacement = "\\|";
        break;
      case 0x60: // `
        replacement = "\\`";
        break;
      case 0x26: // &
        replacement = "&amp;";
        break;
      case 0x3c: // <
        replacement = "&lt;";
        break;
      case 0x3e: // >
        replacement = "&gt;";
        break;
      case 0x5b: // [
        replacement = "\\[";
        break;
      case 0x5d: // ]
        replacement = "\\]";
        break;
      case 0x28: // (
        replacement = "\\(";
        break;
      case 0x29: // )
        replacement = "\\)";
        break;
      case 0x21: // !
        replacement = "\\!";
        break;
      case 0x2a: // *
        replacement = "\\*";
        break;
      case 0x5f: // _
        replacement = "\\_";
        break;
      case 0x7e: // ~
        replacement = "\\~";
        break;
      case 0x23: // #
        replacement = "\\#";
        break;
      default:
        break;
    }
    if (replacement !== null) {
      if (i > cleanStart) out += sanitized.slice(cleanStart, i);
      out += replacement;
      cleanStart = i + 1;
    }
  }

  if (cleanStart === 0) return sanitized;
  if (cleanStart < len) out += sanitized.slice(cleanStart, len);
  return out;
}

export function isBlockingSeverity(severity: Severity, failOn: FailOnLevel): boolean {
  if (failOn === "none" || severity === "info") return false;
  return SEVERITY_RANK[severity] <= SEVERITY_RANK[failOn];
}

export function exitCodeForReport(report: Pick<ScanReport, "decision">): 0 | 1 | 2 {
  if (report.decision === "error") return 2;
  if (report.decision === "block") return 1;
  return 0;
}

function compareNullablePresence(a: string | null, b: string | null): -1 | 0 | 1 {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}

export function compareFindingsForOutput(a: Finding, b: Finding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareCodePoint(a.file, b.file) ||
    compareCodePoint(a.ruleId, b.ruleId) ||
    compareCodePoint(a.subject, b.subject) ||
    compareCodePoint(a.entryKey, b.entryKey) ||
    compareCodePoint(a.message, b.message) ||
    compareCodePoint(a.before ?? "", b.before ?? "") ||
    compareCodePoint(a.after ?? "", b.after ?? "") ||
    compareCodePoint(a.action, b.action) ||
    compareNullablePresence(a.before, b.before) ||
    compareNullablePresence(a.after, b.after)
  );
}

export function compareDiagnosticsForOutput(a: Diagnostic, b: Diagnostic): number {
  return (
    DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] ||
    compareCodePoint(a.code, b.code) ||
    compareCodePoint(a.file ?? "", b.file ?? "") ||
    compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") ||
    compareCodePoint(a.message, b.message) ||
    compareNullablePresence(a.file, b.file) ||
    compareNullablePresence(a.entryKey, b.entryKey)
  );
}

export function compareFilesForOutput(a: ScannedFile, b: ScannedFile): number {
  return (
    compareCodePoint(a.path, b.path) ||
    compareCodePoint(a.role, b.role) ||
    compareCodePoint(a.changeKind, b.changeKind) ||
    compareCodePoint(a.format, b.format)
  );
}

export function sanitizeAndSortReport(report: ScanReport): ScanReport {
  const files: ScannedFile[] = report.files
    .map((file) => ({
      path: sanitizePublicText(file.path),
      role: file.role,
      format: file.format,
      changeKind: file.changeKind,
    }))
    .sort(compareFilesForOutput);

  const findings: Finding[] = report.findings
    .map((finding) => ({
      ruleId: sanitizePublicText(finding.ruleId),
      severity: finding.severity,
      file: sanitizePublicText(finding.file),
      subject: sanitizePublicText(finding.subject),
      entryKey: sanitizePublicText(finding.entryKey),
      before: finding.before === null ? null : sanitizePublicText(finding.before),
      after: finding.after === null ? null : sanitizePublicText(finding.after),
      message: sanitizePublicText(finding.message),
      action: sanitizePublicText(finding.action),
    }))
    .sort(compareFindingsForOutput);

  const diagnostics: Diagnostic[] = report.diagnostics
    .map((diag) => ({
      level: diag.level,
      code: sanitizePublicText(diag.code),
      file: diag.file === null ? null : sanitizePublicText(diag.file),
      entryKey: diag.entryKey === null ? null : sanitizePublicText(diag.entryKey),
      message: sanitizePublicText(diag.message),
    }))
    .sort(compareDiagnosticsForOutput);

  return {
    toolVersion: sanitizePublicText(report.toolVersion),
    baseCommit: report.baseCommit === null ? null : sanitizePublicText(report.baseCommit),
    headCommit: report.headCommit === null ? null : sanitizePublicText(report.headCommit),
    status: report.status,
    decision: report.decision,
    failOn: report.failOn,
    summary: {
      blockingCount: report.summary.blockingCount,
      warningCount: report.summary.warningCount,
      diagnosticErrorCount: report.summary.diagnosticErrorCount,
      bySeverity: {
        critical: report.summary.bySeverity.critical,
        high: report.summary.bySeverity.high,
        medium: report.summary.bySeverity.medium,
        info: report.summary.bySeverity.info,
      },
    },
    files,
    findings,
    diagnostics,
    suppressions: {
      allowHosts: report.suppressions.allowHosts.map(sanitizePublicText).sort(compareCodePoint),
      ignorePaths: report.suppressions.ignorePaths.map(sanitizePublicText).sort(compareCodePoint),
      ignoreRules: report.suppressions.ignoreRules.map(sanitizePublicText).sort(compareCodePoint),
      suppressedFindingCount: report.suppressions.suppressedFindingCount,
      ignoredFileCount: report.suppressions.ignoredFileCount,
    },
    offlineScope: {
      npmV3: sanitizePublicText(report.offlineScope.npmV3),
      pnpmV9: sanitizePublicText(report.offlineScope.pnpmV9),
      provenanceAndCve: sanitizePublicText(report.offlineScope.provenanceAndCve),
    },
  };
}
