import {
  Composer,
  Lexer,
  Parser,
  isAlias,
  isMap,
  isScalar,
  isSeq,
  type CST,
} from "yaml";
import {
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_SCALAR_BYTES,
  checkFileSize,
  checkScalarBytes,
} from "../core/limits.js";
import type { Diagnostic } from "../core/model.js";

export type SafeParsedPrimitive = string | number | boolean | null;
export type SafeParsedArray = readonly SafeParsedValue[];
export type SafeParsedObject = { [key: string]: SafeParsedValue };
export type SafeParsedValue = SafeParsedPrimitive | SafeParsedObject | SafeParsedArray;

export type ParseOptions = {
  readonly maxFileBytes?: number | undefined;
  readonly maxDepth?: number | undefined;
  readonly maxEntries?: number | undefined;
  readonly maxScalarBytes?: number | undefined;
};

export type SafeParseResult =
  | { readonly ok: true; readonly value: SafeParsedValue }
  | { readonly ok: false; readonly diagnostic: Diagnostic };

type ResolvedLimits = {
  readonly maxFileBytes: number;
  readonly maxDepth: number;
  readonly maxEntries: number;
  readonly maxScalarBytes: number;
};

type JsonFrame =
  | {
      readonly kind: "object";
      phase: "expect_key_or_end" | "expect_colon" | "expect_value" | "expect_comma_or_end";
      readonly keys: Set<string>;
    }
  | {
      readonly kind: "array";
      phase: "expect_value_or_end" | "expect_comma_or_end";
    };

type YamlWalkItem = {
  readonly node: unknown;
  readonly depth: number;
};

type MaterializeAssign = {
  readonly target: SafeParsedObject | SafeParsedValue[];
  readonly key: string | number;
  readonly raw: unknown;
};

const ALLOWED_CORE_YAML_TAGS: ReadonlySet<string> = new Set([
  "tag:yaml.org,2002:str",
  "tag:yaml.org,2002:int",
  "tag:yaml.org,2002:float",
  "tag:yaml.org,2002:bool",
  "tag:yaml.org,2002:null",
  "tag:yaml.org,2002:map",
  "tag:yaml.org,2002:seq",
]);
const MAX_ALLOWED_CORE_YAML_TAG_LENGTH = 23; // "tag:yaml.org,2002:float".length
const MAX_ALLOWED_CORE_VERBATIM_TAG_LENGTH = MAX_ALLOWED_CORE_YAML_TAG_LENGTH + 3; // "!<...>"

const YAML_ABORT_SENTINEL = Symbol("YAML_ABORT_SENTINEL");
const MAX_CONSECUTIVE_TRIVIA = 16_384;
const MAX_INITIAL_TRIVIA = 16_384;
const MAX_INITIAL_LEXEMES = 32_768;
const MAX_SCALAR_LEXEMES = 32_768;
const MAX_BLOCK_SCALAR_LINES = 32_768;
const MAX_YAML_DIRECTIVES = 64;
const MAX_TOP_LEVEL_CST_TOKENS = 32_768;
// Unified worst-case V8 heap budget invariant to hidden OneByte vs TwoByte
// SlicedString backing (e.g. ("\uFEFF" + ascii).slice(1)). retainedSourceBytes
// charges 2 B per UTF-16 code unit (text.length * 2), leaving
// dynamicHeapBudgetBytes = max(256 KiB, 50 MiB - retainedSourceBytes) for:
// - YAML: scalarCompositionOps * 32 (double-quoted, single-quoted with '' or
//   line folds, multiline plain, and multi-line block scalars; also individually
//   capped at 1 MiB ops and 4 ops/line for block scalars) plus flat-copy bytes
//   (bytes * 2 for single-line non-strip block scalars |, >, |+, >+, and
//   explicit-indent strip blocks with keptIndent > 0; key.length * 2 before
//   Set<string> hashing in validateYamlAst; directive source.length * 2 before
//   Map/regex handling; and shorthand tag lexeme.length * 4 + prefixLen * 2,
//   single tag <= maxScalarBytes).
// - JSON: decodedCodeUnits * 2 for JSON keys and string values (plus bounded
//   4 B/unit peak check during batched escaped-key decoding) before Set hashing.
const MAX_SCALAR_COMPOSITION_OPS = MAX_SCALAR_BYTES;
const MAX_COMBINED_HEAP_BYTES = 50 * 1024 * 1024;
const COMPOSITION_OP_BYTES = 32;
const MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES = 256 * 1024;
const BLOCK_SCALAR_OPS_PER_LINE = 4;

// YAML 1.2.2 §§5.6 & 6.8.2 productions [89]-[95] & [39] (iterative, O(1) stack)
function isYamlUriChar(code: number): boolean {
  if (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a)
  ) {
    return true;
  }
  switch (code) {
    case 0x21: // !
    case 0x23: // #
    case 0x24: // $
    case 0x26: // &
    case 0x27: // '
    case 0x28: // (
    case 0x29: // )
    case 0x2a: // *
    case 0x2b: // +
    case 0x2c: // ,
    case 0x2d: // -
    case 0x2e: // .
    case 0x2f: // /
    case 0x3a: // :
    case 0x3b: // ;
    case 0x3d: // =
    case 0x3f: // ?
    case 0x40: // @
    case 0x5b: // [
    case 0x5d: // ]
    case 0x5f: // _
    case 0x7e: // ~
      return true;
    default:
      return false;
  }
}

function isValidYamlTagHandle(handle: string): boolean {
  if (handle.length === 0 || handle.charCodeAt(0) !== 0x21) {
    return false;
  }
  if (handle.length === 1) {
    return true;
  }
  if (handle.length === 2) {
    return handle.charCodeAt(1) === 0x21;
  }
  if (handle.charCodeAt(handle.length - 1) !== 0x21) {
    return false;
  }
  for (let i = 1; i < handle.length - 1; i += 1) {
    const c = handle.charCodeAt(i);
    if (
      !(
        (c >= 0x30 && c <= 0x39) ||
        (c >= 0x41 && c <= 0x5a) ||
        (c >= 0x61 && c <= 0x7a) ||
        c === 0x2d
      )
    ) {
      return false;
    }
  }
  return true;
}

function isValidYamlTagPrefix(prefix: string): boolean {
  const len = prefix.length;
  if (len === 0) {
    return false;
  }
  let i = 0;
  const first = prefix.charCodeAt(0);
  if (first === 0x21) {
    // Local tag prefix starting with '!'
    i = 1;
  } else if (first === 0x25) {
    if (
      len < 3 ||
      parseHexDigit(prefix.charCodeAt(1)) < 0 ||
      parseHexDigit(prefix.charCodeAt(2)) < 0
    ) {
      return false;
    }
    i = 3;
  } else if (
    isYamlUriChar(first) &&
    first !== 0x2c &&
    first !== 0x5b &&
    first !== 0x5d
  ) {
    i = 1;
  } else {
    return false;
  }
  while (i < len) {
    const c = prefix.charCodeAt(i);
    if (c === 0x25) {
      if (
        i + 2 >= len ||
        parseHexDigit(prefix.charCodeAt(i + 1)) < 0 ||
        parseHexDigit(prefix.charCodeAt(i + 2)) < 0
      ) {
        return false;
      }
      i += 3;
    } else if (isYamlUriChar(c)) {
      i += 1;
    } else {
      return false;
    }
  }
  return true;
}

function fail(code: string, file: string, message: string): SafeParseResult {
  return {
    ok: false,
    diagnostic: {
      level: "error",
      code,
      file,
      entryKey: null,
      message,
    },
  };
}

function isNonNegativeSafeInt(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function resolveLimits(
  options: ParseOptions | undefined,
  file: string,
): { readonly ok: true; readonly limits: ResolvedLimits } | { readonly ok: false; readonly result: SafeParseResult } {
  const maxFileBytes = options?.maxFileBytes ?? MAX_FILE_BYTES;
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;

  if (
    !isNonNegativeSafeInt(maxFileBytes) ||
    !isNonNegativeSafeInt(maxEntries) ||
    !isNonNegativeSafeInt(maxScalarBytes) ||
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1
  ) {
    return {
      ok: false,
      result: fail("PARSE_INVALID_OPTIONS", file, "Invalid parser limit options"),
    };
  }

  return {
    ok: true,
    limits: { maxFileBytes, maxDepth, maxEntries, maxScalarBytes },
  };
}

function isAllowedCoreTag(tag: unknown): boolean {
  if (tag === undefined) {
    return true;
  }
  return (
    typeof tag === "string" &&
    tag.length <= MAX_ALLOWED_CORE_YAML_TAG_LENGTH &&
    ALLOWED_CORE_YAML_TAGS.has(tag)
  );
}

function isJsonWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

function isAsciiDigit(code: number): boolean {
  return code >= 0x30 && code <= 0x39;
}

function parseHexDigit(code: number): number {
  if (code >= 0x30 && code <= 0x39) {
    return code - 0x30;
  }
  if (code >= 0x41 && code <= 0x46) {
    return code - 0x37;
  }
  if (code >= 0x61 && code <= 0x66) {
    return code - 0x57;
  }
  return -1;
}

export function isSafeObject(value: unknown): value is SafeParsedObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === null
  );
}

type JsonStringScanResult =
  | {
      readonly ok: true;
      readonly nextPos: number;
      readonly decodedKey: string;
      readonly decodedCodeUnits: number;
    }
  | { readonly ok: false; readonly result: SafeParseResult };

const JSON_ESC_BATCH_LIMIT = 1_024;

function scanJsonString(
  text: string,
  startPos: number,
  collectKey: boolean,
  maxScalarBytes: number,
  remainingHeapBytes: number,
  file: string,
): JsonStringScanResult {
  const len = text.length;
  let pos = startPos + 1; // skip opening '"'
  let utf8Bytes = 0;
  let decodedCodeUnits = 0;
  let prevWasHighSurrogate = false;
  let hasEscape = false;
  let runStart = pos;
  const chunks: string[] = [];
  let escBatch: number[] | null = null;

  const flushEscBatch = (): void => {
    if (escBatch !== null && escBatch.length > 0) {
      chunks.push(String.fromCharCode(...escBatch));
      escBatch.length = 0;
    }
  };

  const appendLiteralRun = (from: number, to: number): void => {
    if (to <= from) {
      return;
    }
    if (to - from <= 64) {
      if (escBatch === null) {
        escBatch = [];
      }
      for (let k = from; k < to; k += 1) {
        escBatch.push(text.charCodeAt(k));
        if (escBatch.length >= JSON_ESC_BATCH_LIMIT) {
          flushEscBatch();
        }
      }
    } else {
      flushEscBatch();
      chunks.push(text.slice(from, to));
    }
  };

  while (pos < len) {
    const code = text.charCodeAt(pos);

    if (code === 0x22) {
      if (!collectKey) {
        return { ok: true, nextPos: pos + 1, decodedKey: "", decodedCodeUnits };
      }
      if (!hasEscape) {
        return {
          ok: true,
          nextPos: pos + 1,
          decodedKey: text.slice(startPos + 1, pos),
          decodedCodeUnits,
        };
      }
      appendLiteralRun(runStart, pos);
      flushEscBatch();
      return {
        ok: true,
        nextPos: pos + 1,
        decodedKey: chunks.length === 1 ? (chunks[0] ?? "") : chunks.join(""),
        decodedCodeUnits,
      };
    }

    if (code < 0x20) {
      return {
        ok: false,
        result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
      };
    }

    let unit = code;
    let advance = 1;
    let isEscape = false;

    if (code === 0x5c) {
      // backslash escape
      isEscape = true;
      if (pos + 1 >= len) {
        return {
          ok: false,
          result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
        };
      }
      const esc = text.charCodeAt(pos + 1);
      switch (esc) {
        case 0x22: // \"
          unit = 0x22;
          advance = 2;
          break;
        case 0x5c: // \\
          unit = 0x5c;
          advance = 2;
          break;
        case 0x2f: // \/
          unit = 0x2f;
          advance = 2;
          break;
        case 0x62: // \b
          unit = 0x08;
          advance = 2;
          break;
        case 0x66: // \f
          unit = 0x0c;
          advance = 2;
          break;
        case 0x6e: // \n
          unit = 0x0a;
          advance = 2;
          break;
        case 0x72: // \r
          unit = 0x0d;
          advance = 2;
          break;
        case 0x74: // \t
          unit = 0x09;
          advance = 2;
          break;
        case 0x75: {
          // \uXXXX
          if (pos + 5 >= len) {
            return {
              ok: false,
              result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
            };
          }
          const h0 = parseHexDigit(text.charCodeAt(pos + 2));
          const h1 = parseHexDigit(text.charCodeAt(pos + 3));
          const h2 = parseHexDigit(text.charCodeAt(pos + 4));
          const h3 = parseHexDigit(text.charCodeAt(pos + 5));
          if (h0 < 0 || h1 < 0 || h2 < 0 || h3 < 0) {
            return {
              ok: false,
              result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
            };
          }
          unit = (h0 << 12) | (h1 << 8) | (h2 << 4) | h3;
          advance = 6;
          break;
        }
        default:
          return {
            ok: false,
            result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
          };
      }
      hasEscape = true;
    }

    // Track exact UTF-8 byte length matching Node Buffer.byteLength(..., "utf8"):
    // - Lone high or low surrogate encodes as U+FFFD (3 bytes)
    // - Valid high + low surrogate pair encodes as 4 bytes (3 + 1)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      utf8Bytes += 3;
      prevWasHighSurrogate = true;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      utf8Bytes += prevWasHighSurrogate ? 1 : 3;
      prevWasHighSurrogate = false;
    } else {
      prevWasHighSurrogate = false;
      utf8Bytes += unit < 0x80 ? 1 : unit < 0x800 ? 2 : 3;
    }

    if (utf8Bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }

    decodedCodeUnits += 1;
    const neededBytes = collectKey && hasEscape ? decodedCodeUnits * 4 : decodedCodeUnits * 2;
    if (neededBytes > remainingHeapBytes) {
      return {
        ok: false,
        result: fail(
          "PARSE_JSON_COMPLEXITY_LIMIT",
          file,
          "JSON document structural complexity exceeds limit",
        ),
      };
    }

    if (isEscape && collectKey) {
      appendLiteralRun(runStart, pos);
      if (escBatch === null) {
        escBatch = [];
      }
      escBatch.push(unit);
      if (escBatch.length >= JSON_ESC_BATCH_LIMIT) {
        flushEscBatch();
      }
      runStart = pos + advance;
    }

    pos += advance;
  }

  return {
    ok: false,
    result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax"),
  };
}

function scanJsonNumber(
  text: string,
  startPos: number,
  maxScalarBytes: number,
  file: string,
): { readonly ok: true; readonly nextPos: number } | { readonly ok: false; readonly result: SafeParseResult } {
  const len = text.length;
  let pos = startPos;

  if (pos < len && text.charCodeAt(pos) === 0x2d) {
    pos += 1;
  }

  if (pos >= len) {
    return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
  }

  const first = text.charCodeAt(pos);
  if (first === 0x30) {
    pos += 1;
  } else if (first >= 0x31 && first <= 0x39) {
    pos += 1;
    while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
      pos += 1;
    }
  } else {
    return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
  }

  if (pos < len && text.charCodeAt(pos) === 0x2e) {
    pos += 1;
    if (pos >= len || !isAsciiDigit(text.charCodeAt(pos))) {
      return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
    }
    while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
      pos += 1;
    }
  }

  if (pos < len) {
    const exp = text.charCodeAt(pos);
    if (exp === 0x65 || exp === 0x45) {
      pos += 1;
      if (pos < len) {
        const sign = text.charCodeAt(pos);
        if (sign === 0x2b || sign === 0x2d) {
          pos += 1;
        }
      }
      if (pos >= len || !isAsciiDigit(text.charCodeAt(pos))) {
        return { ok: false, result: fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax") };
      }
      while (pos < len && isAsciiDigit(text.charCodeAt(pos))) {
        pos += 1;
      }
    }
  }

  if (pos - startPos > maxScalarBytes) {
    return {
      ok: false,
      result: fail(
        "LIMIT_SCALAR_TOO_LARGE",
        file,
        `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
      ),
    };
  }

  return { ok: true, nextPos: pos };
}

function isJsonTokenDelimiter(text: string, idx: number): boolean {
  if (idx >= text.length) {
    return true;
  }
  const code = text.charCodeAt(idx);
  return isJsonWhitespace(code) || code === 0x2c || code === 0x7d || code === 0x5d;
}

function scanJsonLiteral(
  literal: "true" | "false" | "null",
  text: string,
  pos: number,
  maxScalarBytes: number,
  file: string,
): SafeParseResult | null {
  if (!text.startsWith(literal, pos) || !isJsonTokenDelimiter(text, pos + literal.length)) {
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }
  if (literal.length > maxScalarBytes) {
    return fail(
      "LIMIT_SCALAR_TOO_LARGE",
      file,
      `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
    );
  }
  return null;
}

function preScanJson(text: string, limits: ResolvedLimits, file: string): SafeParseResult | null {
  const len = text.length;
  const jsonHeapBudgetBytes = Math.max(
    MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES,
    MAX_COMBINED_HEAP_BYTES - len * 2,
  );
  const stack: JsonFrame[] = [];
  let pos = 0;
  let entries = 0;
  let jsonHeapBytes = 0;
  let rootDone = false;

  const skipWhitespace = (): void => {
    while (pos < len && isJsonWhitespace(text.charCodeAt(pos))) {
      pos += 1;
    }
  };

  const onValueComplete = (): void => {
    const parent = stack[stack.length - 1];
    if (parent === undefined) {
      rootDone = true;
    } else {
      parent.phase = "expect_comma_or_end";
    }
  };

  const scanValueAtPos = (): SafeParseResult | null => {
    if (pos >= len) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    const code = text.charCodeAt(pos);

    if (code === 0x7b) {
      // '{'
      if (stack.length + 1 > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `JSON nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      stack.push({ kind: "object", phase: "expect_key_or_end", keys: new Set<string>() });
      pos += 1;
      return null;
    }

    if (code === 0x5b) {
      // '['
      if (stack.length + 1 > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `JSON nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      stack.push({ kind: "array", phase: "expect_value_or_end" });
      pos += 1;
      return null;
    }

    if (code === 0x22) {
      // '"'
      const scanned = scanJsonString(
        text,
        pos,
        false,
        limits.maxScalarBytes,
        jsonHeapBudgetBytes - jsonHeapBytes,
        file,
      );
      if (!scanned.ok) {
        return scanned.result;
      }
      jsonHeapBytes += scanned.decodedCodeUnits * 2;
      if (jsonHeapBytes > jsonHeapBudgetBytes) {
        return fail(
          "PARSE_JSON_COMPLEXITY_LIMIT",
          file,
          "JSON document structural complexity exceeds limit",
        );
      }
      pos = scanned.nextPos;
      onValueComplete();
      return null;
    }

    if (code === 0x2d || isAsciiDigit(code)) {
      const scanned = scanJsonNumber(text, pos, limits.maxScalarBytes, file);
      if (!scanned.ok) {
        return scanned.result;
      }
      pos = scanned.nextPos;
      onValueComplete();
      return null;
    }

    if (code === 0x74) {
      const err = scanJsonLiteral("true", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 4;
      onValueComplete();
      return null;
    }

    if (code === 0x66) {
      const err = scanJsonLiteral("false", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 5;
      onValueComplete();
      return null;
    }

    if (code === 0x6e) {
      const err = scanJsonLiteral("null", text, pos, limits.maxScalarBytes, file);
      if (err !== null) {
        return err;
      }
      pos += 4;
      onValueComplete();
      return null;
    }

    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  };

  const scanObjectKey = (frame: Extract<JsonFrame, { kind: "object" }>): SafeParseResult | null => {
    if (pos >= len || text.charCodeAt(pos) !== 0x22) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }
    const scanned = scanJsonString(
      text,
      pos,
      true,
      limits.maxScalarBytes,
      jsonHeapBudgetBytes - jsonHeapBytes,
      file,
    );
    if (!scanned.ok) {
      return scanned.result;
    }
    jsonHeapBytes += scanned.decodedCodeUnits * 2;
    if (jsonHeapBytes > jsonHeapBudgetBytes) {
      return fail(
        "PARSE_JSON_COMPLEXITY_LIMIT",
        file,
        "JSON document structural complexity exceeds limit",
      );
    }
    if (frame.keys.has(scanned.decodedKey)) {
      return fail("PARSE_DUPLICATE_KEY", file, "Duplicate JSON object key");
    }
    frame.keys.add(scanned.decodedKey);
    entries += 1;
    if (entries > limits.maxEntries) {
      return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
    }
    pos = scanned.nextPos;
    frame.phase = "expect_colon";
    return null;
  };

  while (true) {
    skipWhitespace();
    const top = stack[stack.length - 1];

    if (top === undefined) {
      if (rootDone) {
        return pos === len ? null : fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }

    if (pos >= len) {
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }

    const code = text.charCodeAt(pos);

    if (top.kind === "object") {
      if (top.phase === "expect_key_or_end") {
        if (code === 0x7d) {
          pos += 1;
          stack.pop();
          onValueComplete();
          continue;
        }
        const err = scanObjectKey(top);
        if (err !== null) {
          return err;
        }
        continue;
      }

      if (top.phase === "expect_colon") {
        if (code !== 0x3a) {
          return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
        }
        pos += 1;
        top.phase = "expect_value";
        continue;
      }

      if (top.phase === "expect_value") {
        const err = scanValueAtPos();
        if (err !== null) {
          return err;
        }
        continue;
      }

      // expect_comma_or_end
      if (code === 0x2c) {
        pos += 1;
        skipWhitespace();
        const err = scanObjectKey(top);
        if (err !== null) {
          return err;
        }
        continue;
      }
      if (code === 0x7d) {
        pos += 1;
        stack.pop();
        onValueComplete();
        continue;
      }
      return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
    }

    // array
    if (top.phase === "expect_value_or_end") {
      if (code === 0x5d) {
        pos += 1;
        stack.pop();
        onValueComplete();
        continue;
      }
      entries += 1;
      if (entries > limits.maxEntries) {
        return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }

    // expect_comma_or_end
    if (code === 0x2c) {
      pos += 1;
      skipWhitespace();
      if (pos >= len || text.charCodeAt(pos) === 0x5d) {
        return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
      }
      entries += 1;
      if (entries > limits.maxEntries) {
        return fail("LIMIT_ENTRIES_EXCEEDED", file, `JSON entry count exceeds limit of ${limits.maxEntries}`);
      }
      const err = scanValueAtPos();
      if (err !== null) {
        return err;
      }
      continue;
    }
    if (code === 0x5d) {
      pos += 1;
      stack.pop();
      onValueComplete();
      continue;
    }
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }
}

function toNullProtoValue(
  raw: unknown,
  yamlMode: boolean,
  file: string,
): SafeParseResult {
  const invalidCode = yamlMode ? "PARSE_YAML_INVALID_VALUE" : "PARSE_JSON_SYNTAX";
  const invalidMessage = yamlMode ? "Invalid YAML value" : "Invalid JSON syntax";

  const rootHolder: SafeParsedValue[] = [null];
  const stack: MaterializeAssign[] = [{ target: rootHolder, key: 0, raw }];

  while (stack.length > 0) {
    const task = stack.pop();
    if (task === undefined) {
      break;
    }
    const val = task.raw;
    let materialized: SafeParsedValue;

    if (val === null || typeof val === "string" || typeof val === "boolean") {
      materialized = val;
    } else if (typeof val === "number") {
      if (!Number.isFinite(val)) {
        return fail(invalidCode, file, invalidMessage);
      }
      materialized = val;
    } else if (Array.isArray(val)) {
      const arr = new Array<SafeParsedValue>(val.length);
      for (let i = val.length - 1; i >= 0; i -= 1) {
        stack.push({ target: arr, key: i, raw: val[i] });
      }
      materialized = arr;
    } else if (yamlMode && val instanceof Map) {
      const obj: SafeParsedObject = Object.create(null) as SafeParsedObject;
      for (const [k, v] of val.entries()) {
        if (typeof k !== "string") {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        stack.push({ target: obj, key: k, raw: v });
      }
      materialized = obj;
    } else if (!yamlMode && typeof val === "object") {
      const obj: SafeParsedObject = Object.create(null) as SafeParsedObject;
      const record = val as Record<string, unknown>;
      const keys = Object.keys(record);
      for (let i = keys.length - 1; i >= 0; i -= 1) {
        const k = keys[i];
        if (k !== undefined && Object.hasOwn(record, k)) {
          stack.push({ target: obj, key: k, raw: record[k] });
        }
      }
      materialized = obj;
    } else {
      return fail(invalidCode, file, invalidMessage);
    }

    if (Array.isArray(task.target)) {
      task.target[task.key as number] = materialized;
    } else {
      (task.target as SafeParsedObject)[task.key as string] = materialized;
    }
  }

  return { ok: true, value: rootHolder[0] ?? null };
}

export function parseSafeJson(
  text: string,
  file: string,
  options?: ParseOptions,
): SafeParseResult {
  const resolved = resolveLimits(options, file);
  if (!resolved.ok) {
    return resolved.result;
  }
  const { limits } = resolved;

  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    return fail(sizeCheck.code, file, `File size exceeds limit of ${limits.maxFileBytes} bytes`);
  }

  const scanError = preScanJson(text, limits, file);
  if (scanError !== null) {
    return scanError;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("PARSE_JSON_SYNTAX", file, "Invalid JSON syntax");
  }

  return toNullProtoValue(parsed, false, file);
}

function validateYamlSourceChars(text: string, file: string): SafeParseResult | null {
  const len = text.length;
  for (let i = 0; i < len; i += 1) {
    const code = text.charCodeAt(i);
    // Reject C0 controls except TAB (0x09), LF (0x0A), and CR (0x0D).
    if (code < 0x20) {
      if (code === 0x09 || code === 0x0a || code === 0x0d) {
        continue;
      }
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    // Reject DEL (0x7F), C1 controls (0x80..0x9F), and BMP noncharacters 0xFFFE/0xFFFF.
    if (code === 0x7f || (code >= 0x80 && code <= 0x9f) || code === 0xfffe || code === 0xffff) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    // Reject unpaired UTF-16 surrogates.
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= len) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      const next = text.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
  }
  return null;
}

function addUtf8CodeUnitBytes(
  code: number,
  prevWasHighSurrogate: boolean,
): { readonly bytes: number; readonly isHighSurrogate: boolean } {
  if (code >= 0xd800 && code <= 0xdbff) {
    return { bytes: 3, isHighSurrogate: true };
  }
  if (code >= 0xdc00 && code <= 0xdfff) {
    return { bytes: prevWasHighSurrogate ? 1 : 3, isHighSurrogate: false };
  }
  return { bytes: code < 0x80 ? 1 : code < 0x800 ? 2 : 3, isHighSurrogate: false };
}

function addUtf8CodePointBytes(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

function countSliceUtf8Bytes(
  source: string,
  start: number,
  end: number,
  limit: number,
): number {
  let bytes = 0;
  let prevHigh = false;
  for (let i = start; i < end; i += 1) {
    const step = addUtf8CodeUnitBytes(source.charCodeAt(i), prevHigh);
    bytes += step.bytes;
    prevHigh = step.isHighSurrogate;
    if (bytes > limit) {
      return bytes;
    }
  }
  return bytes;
}

function countFoldedSliceUtf8Bytes(
  source: string,
  start: number,
  end: number,
  maxScalarBytes: number,
): number {
  let pos = start;
  let nlIdx = source.indexOf("\n", pos);
  if (nlIdx === -1 || nlIdx >= end) {
    return countSliceUtf8Bytes(source, start, end, maxScalarBytes);
  }

  let bytes = 0;
  // First line: trim trailing spaces/tabs.
  let lineEnd = nlIdx;
  if (lineEnd > pos && source.charCodeAt(lineEnd - 1) === 0x0d) {
    lineEnd -= 1;
  }
  while (lineEnd > pos) {
    const c = source.charCodeAt(lineEnd - 1);
    if (c === 0x20 || c === 0x09) {
      lineEnd -= 1;
    } else {
      break;
    }
  }
  bytes += countSliceUtf8Bytes(source, pos, lineEnd, maxScalarBytes - bytes);
  if (bytes > maxScalarBytes) {
    return bytes;
  }

  let sepBytes = 1; // ' '
  let sepIsNewline = false;
  pos = nlIdx + 1;

  while (pos < end) {
    nlIdx = source.indexOf("\n", pos);
    if (nlIdx === -1 || nlIdx >= end) {
      break;
    }
    let lStart = pos;
    let lEnd = nlIdx;
    if (lEnd > lStart && source.charCodeAt(lEnd - 1) === 0x0d) {
      lEnd -= 1;
    }
    while (lStart < lEnd) {
      const c = source.charCodeAt(lStart);
      if (c === 0x20 || c === 0x09) {
        lStart += 1;
      } else {
        break;
      }
    }
    while (lEnd > lStart) {
      const c = source.charCodeAt(lEnd - 1);
      if (c === 0x20 || c === 0x09) {
        lEnd -= 1;
      } else {
        break;
      }
    }
    if (lStart === lEnd) {
      if (sepIsNewline) {
        bytes += 1;
        if (bytes > maxScalarBytes) {
          return bytes;
        }
      } else {
        sepIsNewline = true;
        sepBytes = 1;
      }
    } else {
      bytes += sepBytes;
      if (bytes > maxScalarBytes) {
        return bytes;
      }
      bytes += countSliceUtf8Bytes(source, lStart, lEnd, maxScalarBytes - bytes);
      if (bytes > maxScalarBytes) {
        return bytes;
      }
      sepIsNewline = false;
      sepBytes = 1;
    }
    pos = nlIdx + 1;
  }

  // Final segment after last newline: trim leading spaces/tabs.
  let lastStart = pos;
  while (lastStart < end) {
    const c = source.charCodeAt(lastStart);
    if (c === 0x20 || c === 0x09) {
      lastStart += 1;
    } else {
      break;
    }
  }
  bytes += sepBytes;
  if (bytes > maxScalarBytes) {
    return bytes;
  }
  bytes += countSliceUtf8Bytes(source, lastStart, end, maxScalarBytes - bytes);
  return bytes;
}

type ScalarByteCheckResult =
  | { readonly ok: true; readonly decodedBytes: number }
  | { readonly ok: false; readonly result: SafeParseResult };

function checkYamlSingleQuotedScalar(
  source: string,
  maxScalarBytes: number,
  file: string,
): ScalarByteCheckResult {
  if (source.length < 2 || source.charCodeAt(source.length - 1) !== 0x27) {
    return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
  }
  const end = source.length - 1;
  let pos = 1;
  let bytes = 0;
  let prevHigh = false;

  // Fast check for multiline single-quoted scalars using exact folding.
  const firstNl = source.indexOf("\n", 1);
  if (firstNl !== -1 && firstNl < end) {
    // Subtract 1 byte for each escaped '' pair in folded content.
    let escapedPairs = 0;
    let i = 1;
    while (i < end - 1) {
      if (source.charCodeAt(i) === 0x27 && source.charCodeAt(i + 1) === 0x27) {
        escapedPairs += 1;
        i += 2;
      } else {
        i += 1;
      }
    }
    const foldedBytes = countFoldedSliceUtf8Bytes(source, 1, end, maxScalarBytes + escapedPairs);
    const decodedBytes = foldedBytes - escapedPairs;
    if (decodedBytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }
    return { ok: true, decodedBytes };
  }

  while (pos < end) {
    const code = source.charCodeAt(pos);
    if (code === 0x27 && pos + 1 < end && source.charCodeAt(pos + 1) === 0x27) {
      bytes += 1;
      prevHigh = false;
      pos += 2;
    } else {
      const step = addUtf8CodeUnitBytes(code, prevHigh);
      bytes += step.bytes;
      prevHigh = step.isHighSurrogate;
      pos += 1;
    }
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }
  }
  return { ok: true, decodedBytes: bytes };
}

function checkYamlDoubleQuotedScalar(
  source: string,
  maxScalarBytes: number,
  file: string,
): ScalarByteCheckResult {
  if (source.length < 2 || source.charCodeAt(source.length - 1) !== 0x22) {
    return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
  }
  const end = source.length - 1;
  let bytes = 0;
  let prevHigh = false;

  for (let i = 1; i < end; i += 1) {
    const code = source.charCodeAt(i);
    if (code === 0x0d && i + 1 < end && source.charCodeAt(i + 1) === 0x0a) {
      continue;
    }
    if (code === 0x0a) {
      // Fold newline matching yaml@2.9.1/dist/compose/resolve-flow-scalar.js
      let offset = i;
      let foldNewlines = 0;
      while (offset + 1 < end) {
        let j = offset + 1;
        while (j < end) {
          const ws = source.charCodeAt(j);
          if (ws === 0x20 || ws === 0x09) {
            j += 1;
          } else {
            break;
          }
        }
        if (j < end && source.charCodeAt(j) === 0x0a) {
          foldNewlines += 1;
          offset = j;
        } else if (j + 1 < end && source.charCodeAt(j) === 0x0d && source.charCodeAt(j + 1) === 0x0a) {
          foldNewlines += 1;
          offset = j + 1;
        } else {
          offset = j - 1;
          break;
        }
      }
      bytes += foldNewlines > 0 ? foldNewlines : 1;
      prevHigh = false;
      i = offset;
    } else if (code === 0x5c) {
      if (i + 1 >= end) {
        return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
      }
      i += 1;
      const esc = source.charCodeAt(i);
      if (esc === 0x0a) {
        while (i + 1 < end) {
          const ws = source.charCodeAt(i + 1);
          if (ws === 0x20 || ws === 0x09) {
            i += 1;
          } else {
            break;
          }
        }
        continue;
      }
      if (esc === 0x0d && i + 1 < end && source.charCodeAt(i + 1) === 0x0a) {
        i += 1;
        while (i + 1 < end) {
          const ws = source.charCodeAt(i + 1);
          if (ws === 0x20 || ws === 0x09) {
            i += 1;
          } else {
            break;
          }
        }
        continue;
      }
      if (esc === 0x78 || esc === 0x75 || esc === 0x55) {
        const hexLen = esc === 0x78 ? 2 : esc === 0x75 ? 4 : 8;
        if (i + hexLen >= end) {
          return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        let cp = 0;
        for (let k = 1; k <= hexLen; k += 1) {
          const d = parseHexDigit(source.charCodeAt(i + k));
          if (d < 0) {
            return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
          }
          cp = cp * 16 + d;
        }
        i += hexLen;
        if (cp > 0x10ffff) {
          return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        if (cp >= 0xd800 && cp <= 0xdfff) {
          const step = addUtf8CodeUnitBytes(cp, prevHigh);
          bytes += step.bytes;
          prevHigh = step.isHighSurrogate;
        } else {
          bytes += addUtf8CodePointBytes(cp);
          prevHigh = false;
        }
      } else {
        let unit = -1;
        switch (esc) {
          case 0x30: unit = 0x00; break; // \0
          case 0x61: unit = 0x07; break; // \a
          case 0x62: unit = 0x08; break; // \b
          case 0x74: // \t
          case 0x09: unit = 0x09; break;
          case 0x6e: unit = 0x0a; break; // \n
          case 0x76: unit = 0x0b; break; // \v
          case 0x66: unit = 0x0c; break; // \f
          case 0x72: unit = 0x0d; break; // \r
          case 0x65: unit = 0x1b; break; // \e
          case 0x20: unit = 0x20; break; // \ 
          case 0x22: unit = 0x22; break; // \"
          case 0x2f: unit = 0x2f; break; // \/
          case 0x5c: unit = 0x5c; break; // \\
          case 0x4e: unit = 0x85; break; // \N
          case 0x5f: unit = 0xa0; break; // \_
          case 0x4c: unit = 0x2028; break; // \L
          case 0x50: unit = 0x2029; break; // \P
          default:
            return { ok: false, result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax") };
        }
        bytes += addUtf8CodePointBytes(unit);
        prevHigh = false;
      }
    } else if (code === 0x20 || code === 0x09) {
      const wsStart = i;
      while (i + 1 < end) {
        const ws = source.charCodeAt(i + 1);
        if (ws === 0x20 || ws === 0x09) {
          i += 1;
        } else {
          break;
        }
      }
      const next = i + 1 < end ? source.charCodeAt(i + 1) : -1;
      const next2 = i + 2 < end ? source.charCodeAt(i + 2) : -1;
      if (next !== 0x0a && !(next === 0x0d && next2 === 0x0a)) {
        bytes += i - wsStart + 1;
        prevHigh = false;
      }
    } else {
      const step = addUtf8CodeUnitBytes(code, prevHigh);
      bytes += step.bytes;
      prevHigh = step.isHighSurrogate;
    }

    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }
  }

  return { ok: true, decodedBytes: bytes };
}

function parseBlockScalarHeaderMeta(
  headerSource: string | undefined,
): { readonly folded: boolean; readonly indent: number; readonly chomp: "" | "-" | "+" } {
  if (headerSource === undefined || headerSource.length === 0) {
    return { folded: false, indent: 0, chomp: "" };
  }
  const folded = headerSource.charCodeAt(0) === 0x3e; // '>'
  let indent = 0;
  let chomp: "" | "-" | "+" = "";
  for (let i = 1; i < headerSource.length; i += 1) {
    const c = headerSource.charCodeAt(i);
    if (chomp === "" && (c === 0x2d || c === 0x2b)) {
      chomp = c === 0x2d ? "-" : "+";
    } else if (indent === 0 && c >= 0x31 && c <= 0x39) {
      indent = c - 0x30;
    }
  }
  return { folded, indent, chomp };
}

type BlockScalarLimitResult =
  | { readonly ok: true; readonly compositionOps: number; readonly copiedBytes: number }
  | { readonly ok: false; readonly result: SafeParseResult };

function checkBlockScalarLimits(
  source: string,
  headerSource: string | undefined,
  parentIndent: number,
  maxScalarBytes: number,
  maxLines: number,
  file: string,
): BlockScalarLimitResult {
  if (source.length === 0) {
    return { ok: true, compositionOps: 0, copiedBytes: 0 };
  }

  const header = parseBlockScalarHeaderMeta(headerSource);
  let lineCount = 0;
  let actualLineCount = 0;
  let contentStart = -1;
  let chompStart = 0;
  let trimIndent = parentIndent + header.indent;

  // Pass 1: count lines with O(1) memory and locate contentStart, chompStart, and trimIndent.
  let pos = 0;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    const isSyntheticTerminal = pos === source.length && nl === -1;
    let indentLen = 0;
    while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 0x20) {
      indentLen += 1;
    }
    const contentLen =
      lineEnd - (pos + indentLen) -
      (lineEnd > pos + indentLen && source.charCodeAt(lineEnd - 1) === 0x0d ? 1 : 0);

    if (contentLen === 0) {
      if (contentStart === -1 && header.indent === 0 && indentLen > trimIndent) {
        trimIndent = indentLen;
      }
    } else {
      if (contentStart === -1) {
        contentStart = lineCount;
        if (header.indent === 0) {
          trimIndent = indentLen;
        }
      }
      chompStart = lineCount + 1;
    }

    lineCount += 1;
    if (!isSyntheticTerminal) {
      actualLineCount += 1;
      if (actualLineCount > maxLines) {
        return {
          ok: false,
          result: fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
          ),
        };
      }
    }
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }

  if (contentStart === -1) {
    // Empty contents shortcut matching resolveBlockScalar.
    const emptyDecodedBytes = header.chomp === "+" ? Math.max(1, lineCount - 1) : 0;
    if (emptyDecodedBytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }
    if (actualLineCount > 1) {
      return {
        ok: true,
        compositionOps: Math.max(actualLineCount * BLOCK_SCALAR_OPS_PER_LINE, emptyDecodedBytes),
        copiedBytes: 0,
      };
    }
    if (header.chomp !== "-") {
      return { ok: true, compositionOps: 0, copiedBytes: emptyDecodedBytes * 2 };
    }
    return { ok: true, compositionOps: 0, copiedBytes: 0 };
  }

  // Pass 1b: include trailing more-indented empty lines in content (matching resolveBlockScalar).
  pos = 0;
  let lineIdx = 0;
  let effectiveChompStart = chompStart;
  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    if (lineIdx >= chompStart) {
      let indentLen = 0;
      while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 0x20) {
        indentLen += 1;
      }
      if (indentLen > trimIndent) {
        effectiveChompStart = lineIdx + 1;
      }
    }
    lineIdx += 1;
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }

  // Pass 2: compute exact decoded UTF-8 byte length with zero array allocations.
  let bytes = 0;
  let sepIsNewline = false;
  let sepIsSpace = false;
  let prevMoreIndented = false;
  let lastByteIsNewline = false;
  let singleLineHasKeptIndent = false;
  pos = 0;
  lineIdx = 0;

  while (pos <= source.length) {
    const nl = source.indexOf("\n", pos);
    const lineEnd = nl === -1 ? source.length : nl;
    let indentLen = 0;
    while (pos + indentLen < lineEnd && source.charCodeAt(pos + indentLen) === 0x20) {
      indentLen += 1;
    }
    let contentStartPos = pos + indentLen;
    let contentEndPos = lineEnd;
    if (contentEndPos > contentStartPos && source.charCodeAt(contentEndPos - 1) === 0x0d) {
      contentEndPos -= 1;
    }
    const contentLen = contentEndPos - contentStartPos;
    const keptIndent = Math.max(0, indentLen - trimIndent);

    if (lineIdx < contentStart) {
      bytes += keptIndent + 1;
      lastByteIsNewline = true;
    } else if (lineIdx < effectiveChompStart) {
      const effectiveKeptIndent = contentLen > 0 && indentLen < trimIndent ? 0 : keptIndent;
      if (effectiveKeptIndent > 0) {
        singleLineHasKeptIndent = true;
      }
      if (!header.folded) {
        if (sepIsNewline) {
          bytes += 1;
        }
        bytes += effectiveKeptIndent;
        if (contentLen > 0) {
          bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
          lastByteIsNewline = false;
        } else {
          lastByteIsNewline = effectiveKeptIndent === 0 ? sepIsNewline || lastByteIsNewline : false;
        }
        sepIsNewline = true;
        sepIsSpace = false;
      } else if (
        indentLen > trimIndent ||
        (contentLen > 0 && source.charCodeAt(contentStartPos) === 0x09)
      ) {
        if (sepIsSpace) {
          bytes += 1;
        } else if (!prevMoreIndented && sepIsNewline) {
          bytes += 2;
        } else if (sepIsNewline) {
          bytes += 1;
        }
        bytes += effectiveKeptIndent;
        if (contentLen > 0) {
          bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
          lastByteIsNewline = false;
        } else {
          lastByteIsNewline = effectiveKeptIndent === 0;
        }
        sepIsNewline = true;
        sepIsSpace = false;
        prevMoreIndented = true;
      } else if (contentLen === 0) {
        if (sepIsNewline) {
          bytes += 1;
          lastByteIsNewline = true;
        } else {
          sepIsNewline = true;
          sepIsSpace = false;
        }
      } else {
        if (sepIsNewline || sepIsSpace) {
          bytes += 1;
        }
        bytes += countSliceUtf8Bytes(source, contentStartPos, contentEndPos, maxScalarBytes - bytes);
        lastByteIsNewline = false;
        sepIsSpace = true;
        sepIsNewline = false;
        prevMoreIndented = false;
      }
    } else if (header.chomp === "+") {
      bytes += 1 + keptIndent;
      lastByteIsNewline = keptIndent === 0;
    }

    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }

    lineIdx += 1;
    if (nl === -1) {
      break;
    }
    pos = nl + 1;
  }

  if (header.chomp === "" || (header.chomp === "+" && !lastByteIsNewline)) {
    bytes += 1;
    if (bytes > maxScalarBytes) {
      return {
        ok: false,
        result: fail(
          "LIMIT_SCALAR_TOO_LARGE",
          file,
          `Scalar size exceeds limit of ${maxScalarBytes} bytes`,
        ),
      };
    }
  }

  if (actualLineCount > 1) {
    return {
      ok: true,
      compositionOps: Math.max(actualLineCount * BLOCK_SCALAR_OPS_PER_LINE, bytes),
      copiedBytes: 0,
    };
  }
  if (header.chomp !== "-" || singleLineHasKeptIndent) {
    // Non-strip single-line blocks (|, >, |+, >+) and explicit-indent strip blocks
    // with keptIndent > 0 (e.g. |2- with 3 leading spaces) create a ConsString that
    // V8 flattens into a copied string during validation.
    return { ok: true, compositionOps: 0, copiedBytes: bytes * 2 };
  }
  return { ok: true, compositionOps: 0, copiedBytes: 0 };
}

function isYamlTriviaToken(token: string): boolean {
  if (token.length === 0) {
    return false;
  }
  const c = token.charCodeAt(0);
  return c === 0x20 || c === 0x09 || c === 0x23 || token === "\n" || token === "\r\n";
}

function isYamlContainerToken(
  token: CST.Token,
): token is CST.BlockMap | CST.BlockSequence | CST.FlowCollection {
  return (
    token.type === "block-map" ||
    token.type === "block-seq" ||
    token.type === "flow-collection"
  );
}

type CollectionTrackState = {
  rawLen: number;
  lastItem: CST.CollectionItem | CST.FlowCollection["items"][number] | undefined;
  lastWasSemantic: boolean;
  lastStartCheckedLen: number;
};

function getItemStartLen(
  item: CST.CollectionItem | CST.FlowCollection["items"][number],
): number {
  return "start" in item && Array.isArray(item.start) ? item.start.length : 0;
}

function isSemanticCollectionItem(
  frameType: CST.BlockMap["type"] | CST.BlockSequence["type"] | CST.FlowCollection["type"],
  item: CST.CollectionItem | CST.FlowCollection["items"][number],
  startFrom = 0,
): boolean {
  if ("key" in item && item.key !== undefined) {
    return true;
  }
  if ("value" in item && item.value !== undefined) {
    return true;
  }
  if ("sep" in item && item.sep !== undefined && item.sep.length > 0) {
    return true;
  }
  if (
    (frameType === "block-seq" || frameType === "block-map") &&
    "start" in item &&
    Array.isArray(item.start)
  ) {
    const begin = startFrom > item.start.length ? 0 : startFrom;
    for (let i = begin; i < item.start.length; i += 1) {
      const st = item.start[i];
      if (st !== undefined && (st.type === "seq-item-ind" || st.type === "explicit-key-ind")) {
        return true;
      }
    }
  }
  return false;
}

function trimAsciiSpaceTab(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const c = value.charCodeAt(start);
    if (c === 0x20 || c === 0x09) {
      start += 1;
    } else {
      break;
    }
  }
  while (end > start) {
    const c = value.charCodeAt(end - 1);
    if (c === 0x20 || c === 0x09) {
      end -= 1;
    } else {
      break;
    }
  }
  return value.slice(start, end);
}

function parseYamlStreamBounded(
  text: string,
  limits: ResolvedLimits,
  file: string,
  dynamicHeapBudgetBytes: number,
): { readonly ok: true; readonly doc: { readonly contents: unknown; readonly errors: readonly { readonly code?: string }[]; readonly warnings: readonly { readonly code?: string }[]; toJS(opts: { readonly maxAliasCount: number; readonly mapAsMap: boolean }): unknown }; readonly dynamicHeapBytes: number } | { readonly ok: false; readonly result: SafeParseResult } {
  const lexer = new Lexer();
  const parser = new Parser();
  const cstTokens: CST.Token[] = [];
  // Two-tier resource model:
  // 1. Semantic entry limits (LIMIT_ENTRIES_EXCEEDED): indicatorLimit, liveSemanticLimit,
  //    and exact entries <= maxEntries in validateYamlAst.
  // 2. Structural complexity limits (PARSE_YAML_COMPLEXITY_LIMIT): independent bounds for
  //    lexemes, trivia, and raw CST placeholders so tagged/anchored 100k-entry documents
  //    (e.g. `!!str k0: &v0 !!str 1`, 13-16 lexemes/entry) succeed without false rejection.
  //    Full 100k-entry yaml@2.9.1 CST+AST+null-proto materialization peaks at ~66-234 MiB
  //    V8 old-gen heap (verified in 384 MiB bounded workers); low-entry amplification bombs
  //    abort well below 64 MiB.
  const indicatorLimit = limits.maxEntries * 3 + 3;
  const totalTriviaLimit = Math.max(65_536, limits.maxEntries * 8);
  const totalLexemeLimit = Math.max(65_536, limits.maxEntries * 20);
  const maxConsecutiveProps = limits.maxDepth * 2 + 2;
  const seenTagHandles = new Map<string, number>();
  const seenCollectionState = new WeakMap<CST.Token, CollectionTrackState>();
  const liveSemanticLimit = limits.maxEntries + limits.maxDepth + 1;
  const liveRawLimit = limits.maxEntries * 2 + limits.maxDepth + 16;

  let indicatorCount = 0;
  let consecutiveTrivia = 0;
  let totalTrivia = 0;
  let totalLexemes = 0;
  let directiveCount = 0;
  let liveSemanticItems = 0;
  let liveRawItems = 0;
  let scalarCompositionOps = 0;
  let dynamicHeapBytes = 0;
  const chargeCompositionOps = (ops: number): boolean => {
    scalarCompositionOps += ops;
    dynamicHeapBytes += ops * COMPOSITION_OP_BYTES;
    return (
      scalarCompositionOps <= MAX_SCALAR_COMPOSITION_OPS &&
      dynamicHeapBytes <= dynamicHeapBudgetBytes
    );
  };
  let lineHasAnchor = false;
  let lineHasTag = false;
  let consecutiveProps = 0;
  let prevWasScalarMarker = false;
  let seenDocument = false;
  let seenYamlDirective = false;
  let hasPendingDirectives = false;
  let activeScalarToken: CST.Token | null = null;
  let activeScalarLexemes = 0;

  const processCstToken = (cstToken: CST.Token): SafeParseResult | null => {
    if (cstToken.type === "error") {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    if (cstToken.type === "directive") {
      directiveCount += 1;
      if (seenDocument || directiveCount > MAX_YAML_DIRECTIVES) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      dynamicHeapBytes += cstToken.source.length * 2;
      if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
        return fail(
          "PARSE_YAML_COMPLEXITY_LIMIT",
          file,
          "YAML document structural complexity exceeds limit",
        );
      }
      const parts = trimAsciiSpaceTab(cstToken.source).split(/[ \t]+/, 4);
      const name = parts[0];
      if (name === "%YAML") {
        const version = parts[1];
        if (
          seenYamlDirective ||
          parts.length !== 2 ||
          (version !== "1.1" && version !== "1.2")
        ) {
          return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
        }
        seenYamlDirective = true;
      } else if (name === "%TAG") {
        const handle = parts[1];
        const prefix = parts[2];
        if (
          parts.length !== 3 ||
          handle === undefined ||
          prefix === undefined ||
          !isValidYamlTagHandle(handle) ||
          !isValidYamlTagPrefix(prefix) ||
          seenTagHandles.has(handle)
        ) {
          return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
        }
        seenTagHandles.set(handle, prefix.length);
      } else {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      hasPendingDirectives = true;
      if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      cstTokens.push(cstToken);
      return null;
    }
    if (cstToken.type === "document") {
      if (seenDocument) {
        return fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
      }
      if (hasPendingDirectives && !cstToken.start.some((st) => st.type === "doc-start")) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      seenDocument = true;
      hasPendingDirectives = false;
      if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
        return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
      cstTokens.push(cstToken);
      return null;
    }
    if (cstTokens.length >= MAX_TOP_LEVEL_CST_TOKENS) {
      return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
    }
    cstTokens.push(cstToken);
    return null;
  };

  try {
    for (const lexeme of lexer.lex(text)) {
      totalLexemes += 1;
      const allowedLexemes = Math.min(totalLexemeLimit, MAX_INITIAL_LEXEMES + liveSemanticItems * 20);
      if (totalLexemes > allowedLexemes) {
        return {
          ok: false,
          result: fail(
            "PARSE_YAML_COMPLEXITY_LIMIT",
            file,
            "YAML document structural complexity exceeds limit",
          ),
        };
      }

      if (prevWasScalarMarker) {
        prevWasScalarMarker = false;
        consecutiveTrivia = 0;
        lineHasAnchor = false;
        lineHasTag = false;
        consecutiveProps = 0;
        const top = parser.stack[parser.stack.length - 1];
        if (top !== undefined && top.type === "block-scalar") {
          const parent = parser.stack[parser.stack.length - 2];
          const parentIndent =
            parent !== undefined && "indent" in parent && typeof parent.indent === "number"
              ? parent.indent
              : 0;
          const headerTok = top.props[0];
          const headerSource =
            headerTok !== undefined &&
            "source" in headerTok &&
            typeof headerTok.source === "string"
              ? headerTok.source
              : undefined;
          const blockCheck = checkBlockScalarLimits(
            lexeme,
            headerSource,
            parentIndent,
            limits.maxScalarBytes,
            MAX_BLOCK_SCALAR_LINES,
            file,
          );
          if (!blockCheck.ok) {
            return { ok: false, result: blockCheck.result };
          }
          if (blockCheck.compositionOps > 0 && !chargeCompositionOps(blockCheck.compositionOps)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
          dynamicHeapBytes += blockCheck.copiedBytes;
          if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
        } else if (lexeme.includes("\n")) {
          const decodedBytes = countFoldedSliceUtf8Bytes(
            lexeme,
            0,
            lexeme.length,
            limits.maxScalarBytes,
          );
          if (decodedBytes > limits.maxScalarBytes) {
            return {
              ok: false,
              result: fail(
                "LIMIT_SCALAR_TOO_LARGE",
                file,
                `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
              ),
            };
          }
          if (!chargeCompositionOps(decodedBytes)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
        } else if (Buffer.byteLength(lexeme, "utf8") > limits.maxScalarBytes) {
          return {
            ok: false,
            result: fail(
              "LIMIT_SCALAR_TOO_LARGE",
              file,
              `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
            ),
          };
        }
      } else if (lexeme === "\u001f") {
        // yaml@2.9.1 emits "\u001f" immediately before every plain/block scalar token.
        prevWasScalarMarker = true;
        consecutiveTrivia = 0;
        lineHasAnchor = false;
        lineHasTag = false;
        consecutiveProps = 0;
      } else {
        const firstCode = lexeme.length > 0 ? lexeme.charCodeAt(0) : -1;
        if (isYamlTriviaToken(lexeme)) {
          consecutiveTrivia += 1;
          totalTrivia += 1;
          if (lexeme === "\n" || lexeme === "\r\n") {
            lineHasAnchor = false;
            lineHasTag = false;
          }
          if (consecutiveTrivia > MAX_CONSECUTIVE_TRIVIA) {
            const top = parser.stack[parser.stack.length - 1];
            return {
              ok: false,
              result:
                top !== undefined && top.type === "block-scalar"
                  ? fail(
                      "LIMIT_SCALAR_TOO_LARGE",
                      file,
                      `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
                    )
                  : fail(
                      "PARSE_YAML_COMPLEXITY_LIMIT",
                      file,
                      "YAML document structural complexity exceeds limit",
                    ),
            };
          }
          const allowedTrivia = Math.min(
            totalTriviaLimit,
            MAX_INITIAL_TRIVIA + (liveSemanticItems + 1) * 8,
          );
          if (totalTrivia > allowedTrivia) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
        } else if (firstCode === 0x26) {
          // Anchor property '&name'
          consecutiveTrivia = 0;
          if (lineHasAnchor) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
          lineHasAnchor = true;
          consecutiveProps += 1;
          if (consecutiveProps > maxConsecutiveProps) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
        } else if (firstCode === 0x21) {
          // Tag property '!tag' or '!<verbatim>'
          consecutiveTrivia = 0;
          if (lexeme.startsWith("!<")) {
            if (
              lexeme.length <= 3 ||
              lexeme.length > MAX_ALLOWED_CORE_VERBATIM_TAG_LENGTH ||
              !lexeme.endsWith(">") ||
              !ALLOWED_CORE_YAML_TAGS.has(lexeme.slice(2, -1))
            ) {
              return {
                ok: false,
                result: fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag"),
              };
            }
          } else {
            dynamicHeapBytes += lexeme.length * 4;
            if (lexeme.length > limits.maxScalarBytes || dynamicHeapBytes > dynamicHeapBudgetBytes) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit",
                ),
              };
            }
            const lastBang = lexeme.lastIndexOf("!");
            const handle = lastBang >= 0 ? lexeme.slice(0, lastBang + 1) : "!";
            const prefixLen = seenTagHandles.get(handle) ?? (handle === "!!" ? 18 : 0);
            dynamicHeapBytes += prefixLen * 2;
            if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit",
                ),
              };
            }
            if (lexeme.includes("%")) {
              return {
                ok: false,
                result: fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag"),
              };
            }
          }
          if (lineHasTag) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
          lineHasTag = true;
          consecutiveProps += 1;
          if (consecutiveProps > maxConsecutiveProps) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
        } else {
          consecutiveTrivia = 0;
          lineHasAnchor = false;
          lineHasTag = false;
          consecutiveProps = 0;
        }

        if (lexeme === "," || lexeme === ":" || lexeme === "-" || lexeme === "?") {
          indicatorCount += 1;
          if (indicatorCount > indicatorLimit) {
            return {
              ok: false,
              result: fail(
                "LIMIT_ENTRIES_EXCEEDED",
                file,
                `YAML entry count exceeds limit of ${limits.maxEntries}`,
              ),
            };
          }
        }

        if (firstCode === 0x22) {
          if (lexeme.length < 2 || lexeme.charCodeAt(lexeme.length - 1) !== 0x22) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
          let decodedBytes: number;
          if (!lexeme.includes("\\") && !lexeme.includes("\n")) {
            decodedBytes = Buffer.byteLength(lexeme, "utf8") - 2;
            if (decodedBytes > limits.maxScalarBytes) {
              return {
                ok: false,
                result: fail(
                  "LIMIT_SCALAR_TOO_LARGE",
                  file,
                  `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
                ),
              };
            }
          } else {
            const dqCheck = checkYamlDoubleQuotedScalar(lexeme, limits.maxScalarBytes, file);
            if (!dqCheck.ok) {
              return { ok: false, result: dqCheck.result };
            }
            decodedBytes = dqCheck.decodedBytes;
          }
          if (!chargeCompositionOps(decodedBytes)) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
        } else if (firstCode === 0x27) {
          if (lexeme.length < 2 || lexeme.charCodeAt(lexeme.length - 1) !== 0x27) {
            return {
              ok: false,
              result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
            };
          }
          if (!lexeme.includes("''") && !lexeme.includes("\n")) {
            if (Buffer.byteLength(lexeme, "utf8") - 2 > limits.maxScalarBytes) {
              return {
                ok: false,
                result: fail(
                  "LIMIT_SCALAR_TOO_LARGE",
                  file,
                  `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
                ),
              };
            }
          } else {
            const sqCheck = checkYamlSingleQuotedScalar(lexeme, limits.maxScalarBytes, file);
            if (!sqCheck.ok) {
              return { ok: false, result: sqCheck.result };
            }
            if (!chargeCompositionOps(sqCheck.decodedBytes)) {
              return {
                ok: false,
                result: fail(
                  "PARSE_YAML_COMPLEXITY_LIMIT",
                  file,
                  "YAML document structural complexity exceeds limit",
                ),
              };
            }
          }
        }
      }

      for (const cstToken of parser.next(lexeme)) {
        const tokErr = processCstToken(cstToken);
        if (tokErr !== null) {
          return { ok: false, result: tokErr };
        }
      }

      let containerDepth = 0;
      for (const frame of parser.stack) {
        if (isYamlContainerToken(frame)) {
          containerDepth += 1;
        }
      }
      if (containerDepth > limits.maxDepth) {
        return {
          ok: false,
          result: fail(
            "PARSE_DEPTH_EXCEEDED",
            file,
            `YAML nesting depth exceeds limit of ${limits.maxDepth}`,
          ),
        };
      }

      const stackLen = parser.stack.length;
      for (let s = Math.max(0, stackLen - 2); s < stackLen; s += 1) {
        const frame = parser.stack[s];
        if (frame !== undefined && isYamlContainerToken(frame)) {
          const items = frame.items;
          const curLen = items.length;
          let state = seenCollectionState.get(frame);
          if (state === undefined) {
            state = {
              rawLen: 0,
              lastItem: undefined,
              lastWasSemantic: false,
              lastStartCheckedLen: 0,
            };
            seenCollectionState.set(frame, state);
          }
          if (curLen > state.rawLen) {
            liveRawItems += curLen - state.rawLen;
            if (state.rawLen > 0 && !state.lastWasSemantic) {
              const prevItem = items[state.rawLen - 1];
              const prevStartFrom = prevItem === state.lastItem ? state.lastStartCheckedLen : 0;
              if (
                prevItem !== undefined &&
                isSemanticCollectionItem(frame.type, prevItem, prevStartFrom)
              ) {
                liveSemanticItems += 1;
              }
            }
            for (let i = state.rawLen; i < curLen; i += 1) {
              const newItem = items[i];
              const isSem = newItem !== undefined && isSemanticCollectionItem(frame.type, newItem);
              if (isSem) {
                liveSemanticItems += 1;
              }
              if (i === curLen - 1) {
                state.lastItem = newItem;
                state.lastWasSemantic = isSem;
                state.lastStartCheckedLen =
                  isSem || newItem === undefined ? 0 : getItemStartLen(newItem);
              }
            }
            state.rawLen = curLen;
          } else if (curLen < state.rawLen) {
            // yaml Parser may pop a comment-only placeholder into prev.value.end.
            state.rawLen = curLen;
            const lastItem = curLen > 0 ? items[curLen - 1] : undefined;
            state.lastItem = lastItem;
            state.lastWasSemantic = lastItem !== undefined;
            state.lastStartCheckedLen = 0;
          } else if (curLen > 0 && !state.lastWasSemantic) {
            const lastItem = items[curLen - 1];
            const startFrom = lastItem === state.lastItem ? state.lastStartCheckedLen : 0;
            if (
              lastItem !== undefined &&
              isSemanticCollectionItem(frame.type, lastItem, startFrom)
            ) {
              liveSemanticItems += 1;
              state.lastWasSemantic = true;
              state.lastStartCheckedLen = 0;
            } else {
              state.lastItem = lastItem;
              state.lastStartCheckedLen = lastItem !== undefined ? getItemStartLen(lastItem) : 0;
            }
          }

          if (liveSemanticItems > liveSemanticLimit) {
            return {
              ok: false,
              result: fail(
                "LIMIT_ENTRIES_EXCEEDED",
                file,
                `YAML entry count exceeds limit of ${limits.maxEntries}`,
              ),
            };
          }
          if (liveRawItems > liveRawLimit) {
            return {
              ok: false,
              result: fail(
                "PARSE_YAML_COMPLEXITY_LIMIT",
                file,
                "YAML document structural complexity exceeds limit",
              ),
            };
          }
        }
      }

      const curTop = parser.stack[parser.stack.length - 1];
      if (
        curTop !== undefined &&
        (curTop.type === "double-quoted-scalar" ||
          curTop.type === "single-quoted-scalar" ||
          curTop.type === "block-scalar" ||
          curTop.type === "scalar")
      ) {
        if (curTop === activeScalarToken) {
          activeScalarLexemes += 1;
          if (activeScalarLexemes > MAX_SCALAR_LEXEMES) {
            return {
              ok: false,
              result: fail(
                "LIMIT_SCALAR_TOO_LARGE",
                file,
                `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
              ),
            };
          }
        } else {
          activeScalarToken = curTop;
          activeScalarLexemes = 1;
        }
      } else {
        activeScalarToken = null;
        activeScalarLexemes = 0;
      }
    }

    for (const cstToken of parser.end()) {
      const tokErr = processCstToken(cstToken);
      if (tokErr !== null) {
        return { ok: false, result: tokErr };
      }
    }
  } catch {
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
    };
  }

  if (hasPendingDirectives) {
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
    };
  }

  // - logLevel: "error" (NEVER "silent"): in yaml@2.9.1, "silent" suppresses
  //   MULTIPLE_DOCS error reporting in public-api.js. "error" preserves
  //   MULTIPLE_DOCS for both "---" and "..." while suppressing log.warn.
  // - prettyErrors: false avoids attaching raw source snippets to error objects.
  // - uniqueKeys: false avoids yaml@2.9.1's O(n^2) items.some(...) duplicate check
  //   (225s+ on 100k keys); duplicate keys are rejected in O(n) via Set in validateYamlAst.
  const composer = new Composer({
    schema: "core",
    strict: true,
    uniqueKeys: false,
    merge: false,
    customTags: [],
    resolveKnownTags: false,
    logLevel: "error",
    prettyErrors: false,
  });

  let firstAbort: SafeParseResult | null = null;
  (
    composer as unknown as {
      onError: (_source: unknown, code: string, _message: string, warning?: boolean) => void;
    }
  ).onError = (_source, code, _message, warning) => {
    if (firstAbort === null) {
      if (code === "MULTIPLE_DOCS") {
        firstAbort = fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
      } else if (code === "RESOURCE_EXHAUSTION") {
        firstAbort = fail(
          "PARSE_DEPTH_EXCEEDED",
          file,
          `YAML nesting depth exceeds limit of ${limits.maxDepth}`,
        );
      } else if (warning === true && code === "TAG_RESOLVE_FAILED") {
        firstAbort = fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
      } else {
        firstAbort = fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
      }
    }
    throw YAML_ABORT_SENTINEL;
  };

  try {
    let doc: {
      readonly contents: unknown;
      readonly errors: readonly { readonly code?: string }[];
      readonly warnings: readonly { readonly code?: string }[];
      toJS(opts: { readonly maxAliasCount: number; readonly mapAsMap: boolean }): unknown;
    } | null = null;
    for (const composedDoc of composer.compose(cstTokens, true, text.length)) {
      if (doc !== null) {
        return {
          ok: false,
          result: fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed"),
        };
      }
      doc = composedDoc;
    }
    cstTokens.length = 0;
    if (doc === null) {
      return {
        ok: false,
        result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
      };
    }
    return { ok: true, doc, dynamicHeapBytes };
  } catch (err) {
    if (err === YAML_ABORT_SENTINEL && firstAbort !== null) {
      return { ok: false, result: firstAbort };
    }
    return {
      ok: false,
      result: fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax"),
    };
  }
}

function validateYamlAst(
  root: unknown,
  limits: ResolvedLimits,
  file: string,
  initialDynamicHeapBytes: number,
  dynamicHeapBudgetBytes: number,
): SafeParseResult | null {
  const stack: YamlWalkItem[] = [{ node: root, depth: 0 }];
  let entries = 0;
  let dynamicHeapBytes = initialDynamicHeapBytes;

  while (stack.length > 0) {
    const item = stack.pop();
    if (item === undefined) {
      break;
    }
    const { node, depth } = item;

    if (isAlias(node)) {
      return fail("PARSE_YAML_ALIAS_DISALLOWED", file, "YAML aliases are not allowed");
    }

    if (typeof node === "object" && node !== null && "tag" in node && !isAllowedCoreTag(node.tag)) {
      return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
    }

    if (isScalar(node)) {
      const value = node.value;
      if (typeof value === "string") {
        if (!checkScalarBytes(value, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
          );
        }
        continue;
      }
      if (typeof value === "number") {
        if (
          typeof node.source === "string" &&
          !checkScalarBytes(node.source, limits.maxScalarBytes).ok
        ) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
          );
        }
        if (!Number.isFinite(value)) {
          return fail("PARSE_YAML_INVALID_VALUE", file, "Invalid YAML value");
        }
        continue;
      }
      if (typeof value === "boolean" || value === null) {
        if (
          typeof node.source === "string" &&
          !checkScalarBytes(node.source, limits.maxScalarBytes).ok
        ) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
          );
        }
        continue;
      }
      return fail("PARSE_YAML_INVALID_VALUE", file, "Invalid YAML value");
    }

    if (isMap(node)) {
      const nextDepth = depth + 1;
      if (nextDepth > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      const seenKeys = new Set<string>();
      for (const pair of node.items) {
        entries += 1;
        if (entries > limits.maxEntries) {
          return fail("LIMIT_ENTRIES_EXCEEDED", file, `YAML entry count exceeds limit of ${limits.maxEntries}`);
        }
        const keyNode = pair.key;
        if (isAlias(keyNode)) {
          return fail("PARSE_YAML_ALIAS_DISALLOWED", file, "YAML aliases are not allowed");
        }
        if (keyNode === null || keyNode === undefined || !isScalar(keyNode)) {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        if (!isAllowedCoreTag(keyNode.tag)) {
          return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
        }
        if (typeof keyNode.value !== "string") {
          return fail("PARSE_YAML_NON_STRING_KEY", file, "YAML mapping keys must be strings");
        }
        if (!checkScalarBytes(keyNode.value, limits.maxScalarBytes).ok) {
          return fail(
            "LIMIT_SCALAR_TOO_LARGE",
            file,
            `Scalar size exceeds limit of ${limits.maxScalarBytes} bytes`,
          );
        }
        dynamicHeapBytes += keyNode.value.length * 2;
        if (dynamicHeapBytes > dynamicHeapBudgetBytes) {
          return fail(
            "PARSE_YAML_COMPLEXITY_LIMIT",
            file,
            "YAML document structural complexity exceeds limit",
          );
        }
        if (seenKeys.has(keyNode.value)) {
          return fail("PARSE_DUPLICATE_KEY", file, "Duplicate YAML mapping key");
        }
        seenKeys.add(keyNode.value);

        if (pair.value !== null && pair.value !== undefined) {
          stack.push({ node: pair.value, depth: nextDepth });
        }
      }
      continue;
    }

    if (isSeq(node)) {
      const nextDepth = depth + 1;
      if (nextDepth > limits.maxDepth) {
        return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
      }
      for (const element of node.items) {
        entries += 1;
        if (entries > limits.maxEntries) {
          return fail("LIMIT_ENTRIES_EXCEEDED", file, `YAML entry count exceeds limit of ${limits.maxEntries}`);
        }
        if (element !== null && element !== undefined) {
          stack.push({ node: element, depth: nextDepth });
        }
      }
      continue;
    }

    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }

  return null;
}

export function parseSafeYaml(
  text: string,
  file: string,
  options?: ParseOptions,
): SafeParseResult {
  const resolved = resolveLimits(options, file);
  if (!resolved.ok) {
    return resolved.result;
  }
  const { limits } = resolved;

  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    return fail(sizeCheck.code, file, `File size exceeds limit of ${limits.maxFileBytes} bytes`);
  }

  if (Boolean(process.env["LOG_TOKENS"]) || Boolean(process.env["LOG_STREAM"])) {
    return fail(
      "PARSE_YAML_UNSAFE_ENV",
      file,
      "Unsafe YAML debug logging environment variables are set",
    );
  }

  const charErr = validateYamlSourceChars(text, file);
  if (charErr !== null) {
    return charErr;
  }

  const dynamicHeapBudgetBytes = Math.max(
    MIN_DYNAMIC_HEAP_ALLOWANCE_BYTES,
    MAX_COMBINED_HEAP_BYTES - text.length * 2,
  );
  const parsed = parseYamlStreamBounded(text, limits, file, dynamicHeapBudgetBytes);
  if (!parsed.ok) {
    return parsed.result;
  }
  let doc: (typeof parsed)["doc"] | null = parsed.doc;

  if (doc.errors.length > 0) {
    if (doc.errors.some((e) => e.code === "MULTIPLE_DOCS")) {
      return fail("PARSE_YAML_MULTI_DOC", file, "Multiple YAML documents are not allowed");
    }
    if (doc.errors.some((e) => e.code === "RESOURCE_EXHAUSTION")) {
      return fail("PARSE_DEPTH_EXCEEDED", file, `YAML nesting depth exceeds limit of ${limits.maxDepth}`);
    }
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }

  if (doc.warnings.length > 0) {
    if (doc.warnings.some((w) => w.code === "TAG_RESOLVE_FAILED")) {
      return fail("PARSE_YAML_UNSUPPORTED_TAG", file, "Unsupported YAML tag");
    }
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }

  if (doc.contents === null || doc.contents === undefined) {
    return { ok: true, value: null };
  }

  const astErr = validateYamlAst(
    doc.contents,
    limits,
    file,
    parsed.dynamicHeapBytes,
    dynamicHeapBudgetBytes,
  );
  if (astErr !== null) {
    return astErr;
  }

  let raw: unknown;
  try {
    raw = doc.toJS({ maxAliasCount: 0, mapAsMap: true });
  } catch {
    return fail("PARSE_YAML_SYNTAX", file, "Invalid YAML syntax");
  }
  // Release YAML AST before null-prototype materialization to reduce peak heap.
  doc = null;

  return toNullProtoValue(raw, true, file);
}
