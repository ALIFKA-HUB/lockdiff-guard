import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAnnotationLines,
  formatAnnotations,
} from "../../src/reporters/annotations.js";
import { formatJsonReport } from "../../src/reporters/json.js";
import {
  formatMarkdownReport,
  MAX_MARKDOWN_BYTES,
} from "../../src/reporters/markdown.js";
import {
  formatTerminalReport,
  TERMINAL_MAX_WIDTH,
} from "../../src/reporters/terminal.js";
import { runScan } from "../../src/core/scan.js";
import { MAX_SCALAR_BYTES } from "../../src/core/limits.js";
import type {
  CandidateFinding,
  Diagnostic,
  FailOnLevel,
  Finding,
  ScanReport,
  ScanReportJsonV1,
  ScannedFile,
  Severity,
} from "../../src/core/model.js";
import {
  compareDiagnosticsForOutput,
  compareFilesForOutput,
  compareFindingsForOutput,
  escapeAnnotationMessage,
  escapeAnnotationProperty,
  escapeMarkdownLiteral,
  exitCodeForReport,
  isBlockingSeverity,
  redactEmbeddedUrls,
  sanitizeAndSortReport,
  sanitizePublicText,
  stripAnsi,
  stripControlAndBidi,
} from "../../src/reporters/sanitize.js";

function assertNoAnsiOrC1Introducers(value: string): void {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    assert.notEqual(code, 0x1b, `Unexpected ESC byte at index ${i}`);
    assert.ok(
      code !== 0x90 &&
        code !== 0x98 &&
        code !== 0x9b &&
        code !== 0x9d &&
        code !== 0x9e &&
        code !== 0x9f,
      `Unexpected C1 introducer 0x${code.toString(16)} at index ${i}`,
    );
  }
}

function makeReport(overrides: Partial<ScanReport> = {}): ScanReport {
  return {
    toolVersion: "0.1.0",
    baseCommit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    headCommit: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    status: "complete",
    decision: "pass",
    failOn: "high",
    summary: {
      blockingCount: 0,
      warningCount: 0,
      diagnosticErrorCount: 0,
      bySeverity: { critical: 0, high: 0, medium: 0, info: 0 },
    },
    files: [],
    findings: [],
    diagnostics: [],
    suppressions: {
      allowHosts: [],
      ignorePaths: [],
      ignoreRules: [],
      suppressedFindingCount: 0,
      ignoredFileCount: 0,
    },
    offlineScope: {
      npmV3: "Supported offline.",
      pnpmV9: "Supported offline.",
      provenanceAndCve: "Not checked offline.",
    },
    ...overrides,
  };
}

describe("output sanitizer — stripAnsi", () => {
  it("strips standard CSI SGR and cursor sequences", () => {
    const raw = "\x1b[31mRED\x1b[0m \x1b[1;38;5;196mBOLD\x1b[K \x1b[2;3 mSPACED\x1b[12A!";
    const out = stripAnsi(raw);
    assert.equal(out, "RED BOLD SPACED!");
    assertNoAnsiOrC1Introducers(out);
  });

  it("handles nested and aborted CSI sequences without leaving ESC bytes", () => {
    const raw = "\x1b[\x1b[31mhello\x1b[32\x1b[0m world\x1b[99;100";
    const out = stripAnsi(raw);
    assert.equal(out, "hello world");
    assertNoAnsiOrC1Introducers(out);
  });

  it("handles nested 8-bit CSI introducer inside 7-bit CSI", () => {
    const raw = "\x1b[31\x9b32mgreen\x9b0m";
    const out = stripAnsi(raw);
    assert.equal(out, "green");
    assertNoAnsiOrC1Introducers(out);
  });

  it("strips OSC terminated by BEL, 7-bit ST, and 8-bit ST", () => {
    const raw =
      "\x1b]0;spoofed-title\x07A" +
      "\x1b]8;;https://evil.example/?token=SECRET\x1b\\B\x1b]8;;\x1b\\" +
      "\x1b]52;c;c2VjcmV0\x9cC" +
      "\x9d0;8bit-osc\x07D" +
      "\x9d0;8bit-osc-st\x9cE";
    const out = stripAnsi(raw);
    assert.equal(out, "ABCDE");
    assertNoAnsiOrC1Introducers(out);
  });

  it("fails closed on unterminated OSC, DCS, SOS, PM, and APC sequences", () => {
    for (const seq of [
      "prefix\x1b]0;unterminated-secret",
      "prefix\x9d0;unterminated-secret",
      "prefix\x1bPunterminated-dcs-secret",
      "prefix\x90unterminated-dcs-secret",
      "prefix\x1bXunterminated-sos-secret",
      "prefix\x98unterminated-sos-secret",
      "prefix\x1b^unterminated-pm-secret",
      "prefix\x9eunterminated-pm-secret",
      "prefix\x1b_unterminated-apc-secret",
      "prefix\x9funterminated-apc-secret",
    ]) {
      const out = stripAnsi(seq);
      assert.equal(out, "prefix");
      assert.ok(!out.includes("secret"));
      assertNoAnsiOrC1Introducers(out);
    }
  });

  it("strips terminated DCS, SOS, PM, and APC in both 7-bit and 8-bit forms", () => {
    const raw =
      "\x1bP1$rq\x1b\\1" +
      "\x90dcs\x9c2" +
      "\x1bXsos\x1b\\3" +
      "\x98sos\x9c4" +
      "\x1b^pm\x1b\\5" +
      "\x9epm\x9c6" +
      "\x1b_apc\x1b\\7" +
      "\x9fapc\x9c8";
    const out = stripAnsi(raw);
    assert.equal(out, "12345678");
    assertNoAnsiOrC1Introducers(out);
  });

  it("strips other ESC sequences, double ESC, and lone trailing ESC", () => {
    const raw = "\x1b(Balpha\x1bMbeta\x1b\x1b[31mgamma\x1b\ndelta\x1b";
    const out = stripAnsi(raw);
    assert.equal(out, "alphabetagamma\ndelta");
    assertNoAnsiOrC1Introducers(out);
  });

  it("preserves clean text untouched", () => {
    const raw = "normal package @scope/pkg@1.2.3 — ok";
    assert.equal(stripAnsi(raw), raw);
  });

  it("preserves trailing non-CSI chars after aborted CSI", () => {
    const out = stripAnsi("\x1b[31\nline2");
    assert.equal(out, "\nline2");
    assertNoAnsiOrC1Introducers(out);
  });
});

describe("output sanitizer — stripControlAndBidi", () => {
  it("strips C0, DEL, C1, and Unicode Bidi controls while preserving valid text", () => {
    const raw =
      "a\x00\x01\x07\x08\x0b\x0c\x1b\x1fb\x7fc\x80\x85\x9b\x9fd" +
      "\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069e";
    assert.equal(stripControlAndBidi(raw), "abcde");
  });

  it("preserves valid surrogate pairs and strips lone surrogates", () => {
    const validEmoji = "ok 😀 end";
    assert.equal(stripControlAndBidi(validEmoji), validEmoji);

    const loneHigh = "a\ud83db";
    const loneLow = "c\ude00d";
    const trailingHigh = "e\ud800";
    const reversedPair = "f\ude00\ud83dg";
    assert.equal(stripControlAndBidi(loneHigh), "ab");
    assert.equal(stripControlAndBidi(loneLow), "cd");
    assert.equal(stripControlAndBidi(trailingHigh), "e");
    assert.equal(stripControlAndBidi(reversedPair), "fg");
  });

  it("collapses CRLF and LF identically by default and replaces tabs and LS/PS", () => {
    assert.equal(stripControlAndBidi("a\r\nb\nc\rd\te\u2028f\u2029g"), "a b c d e f g");
    assert.equal(stripControlAndBidi("line1\r\nline2"), stripControlAndBidi("line1\nline2"));
  });

  it("preserves CR and LF when preserveNewlines is true while still replacing tab/LS/PS", () => {
    assert.equal(
      stripControlAndBidi("a\r\nb\nc\rd\te\u2028f\u2029g\x00\u202e", { preserveNewlines: true }),
      "a\r\nb\nc\rd e f g",
    );
  });
});

describe("output sanitizer — redactEmbeddedUrls", () => {
  it("strips userinfo, fragments, and query values from embedded URLs", () => {
    const input =
      "fetched from https://user:TOPSECRET@registry.example:8443/pkg/-/pkg-1.0.0.tgz?token=XYZ&a=1#FRAG";
    const out = redactEmbeddedUrls(input);
    assert.equal(
      out,
      "fetched from https://registry.example:8443/pkg/-/pkg-1.0.0.tgz?a=<redacted>&token=<redacted>",
    );
    assert.ok(!out.includes("TOPSECRET"));
    assert.ok(!out.includes("XYZ"));
    assert.ok(!out.includes("FRAG"));
  });

  it("normalizes default ports and redacts git/ssh URLs", () => {
    assert.equal(
      redactEmbeddedUrls("https://user:sec@registry.example:443/a.tgz"),
      "https://registry.example/a.tgz",
    );
    assert.equal(
      redactEmbeddedUrls("git+https://ghp_SECRET@github.com/org/repo.git?x=SECRET#commit"),
      "git+https://github.com/org/repo.git?x=<redacted>",
    );
    assert.equal(
      redactEmbeddedUrls("git+ssh://git@github.com/org/repo.git#deadbeef"),
      "git+ssh://github.com/org/repo.git",
    );
  });

  it("redacts opaque query forms to ?<redacted>", () => {
    for (const url of [
      "https://reg.test/p.tgz?opaque_secret_token",
      "https://reg.test/p.tgz?key=",
      "https://reg.test/p.tgz?key===",
      "https://reg.test/p.tgz?key=%20%00",
      "https://reg.test/p.tgz?key=%20%E2%80%8B",
      "https://reg.test/p.tgz?a=1&opaque",
      "https://reg.test/p.tgz?a=1&empty=",
      "https://reg.test/p.tgz?a=1&bad=%ZZ",
    ]) {
      const out = redactEmbeddedUrls(url);
      assert.ok(
        out === "https://reg.test/p.tgz?<redacted>" || out === "<invalid-url>",
        `Unexpected output for ${url}: ${out}`,
      );
      assert.ok(!out.includes("opaque"));
    }
  });

  it("strips userinfo and fragment even on spoofed ?<redacted>#SECRET URLs", () => {
    const out = redactEmbeddedUrls("https://user:SECRET@reg.test/?<redacted>#FRAGSECRET");
    assert.equal(out, "https://reg.test/?<redacted>");
    assert.ok(!out.includes("SECRET"));
    assert.ok(!out.includes("FRAGSECRET"));
    assert.equal(redactEmbeddedUrls("ftp://user:SECRET@reg.test/?<redacted>#FRAGSECRET"), "<invalid-url>");
  });

  it("is strictly idempotent for already-redacted URLs including repeated keys", () => {
    for (const sample of [
      "see https://reg.test/?token=<redacted> ok",
      "see https://reg.test/?<redacted> ok",
      "see https://reg.test/?a=<redacted>&a=<redacted> ok",
      "see <https://reg.test/?token=<redacted>> ok",
      "see (https://reg.test/?<redacted>).",
      "see https://user:SEC@reg.test/?token=<redacted>&z=val#hash ok",
      "see https://reg.test/?<redacted>SECRET ok",
      "see https://reg.test/?a=<redacted> trailing<tag>",
    ]) {
      const once = redactEmbeddedUrls(sample);
      const twice = redactEmbeddedUrls(once);
      assert.equal(twice, once, `Not idempotent for: ${sample}\nonce:  ${once}\ntwice: ${twice}`);
      assert.ok(!once.includes("SEC"));
      assert.ok(!once.includes("hash"));
      assert.ok(!once.includes("=val"));
    }
  });

  it("replaces unsupported schemes and malformed URLs with <invalid-url>", () => {
    assert.equal(redactEmbeddedUrls("ftp://user:SECRET@host/?k=v"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("file:///etc/passwd"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("javascript://comment%0aalert(1)"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("https://reg.test:99999/a"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("https://[invalid/a"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("https://"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("https://reg.test/?k=%ZZ"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("https://bad host/a"), "https://bad/ host/a");
  });

  it("preserves surrounding punctuation and unbalanced closing parens/brackets", () => {
    assert.equal(
      redactEmbeddedUrls("See (https://reg.test/a?t=sec)."),
      "See (https://reg.test/a?t=<redacted>).",
    );
    assert.equal(
      redactEmbeddedUrls("See [https://reg.test/a?t=sec],"),
      "See [https://reg.test/a?t=<redacted>],",
    );
    assert.equal(
      redactEmbeddedUrls("See https://reg.test/a(b)?t=sec!"),
      "See https://reg.test/a(b)?t=<redacted>!",
    );
    assert.equal(
      redactEmbeddedUrls("See (https://reg.test/a(b)) and https://reg.test/c;"),
      "See (https://reg.test/a(b)) and https://reg.test/c;",
    );
    assert.equal(
      redactEmbeddedUrls("url:https://reg.test/d: ok"),
      "url:https://reg.test/d: ok",
    );
    assert.equal(
      redactEmbeddedUrls("url=https://user:s@reg.test/e?k=v"),
      "url=https://reg.test/e?k=<redacted>",
    );
    assert.equal(
      redactEmbeddedUrls('`https://user:s@reg.test/f?k=v` "https://user:s@reg.test/g?k=v"'),
      '`https://reg.test/f?k=<redacted>` "https://reg.test/g?k=<redacted>"',
    );
  });

  it("respects scheme boundaries and RFC 3986 scheme length limits", () => {
    assert.equal(redactEmbeddedUrls("_https://reg.test/"), "_https://reg.test/");
    assert.equal(redactEmbeddedUrls("0https://reg.test/"), "0https://reg.test/");
    assert.equal(redactEmbeddedUrls("prefix/https://reg.test/"), "prefix/https://reg.test/");
    assert.equal(redactEmbeddedUrls("foohttps://reg.test/"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls("a://reg.test/"), "a://reg.test/");
    assert.equal(redactEmbeddedUrls("ab://reg.test/"), "<invalid-url>");
    assert.equal(redactEmbeddedUrls(`${"a".repeat(32)}://reg.test/`), "<invalid-url>");
    assert.equal(redactEmbeddedUrls(`${"a".repeat(33)}://reg.test/`), "<invalid-url>");
  });

  it("captures angle-bracketed secrets, boundary-prefixed schemes, and overlong schemes without leaking", () => {
    const cases: Array<[string, string]> = [
      ["https://evil.test/?token=<SENTINEL", "https://evil.test/?token=<redacted>"],
      ["https://evil.test/?token=<SENTINEL>", "https://evil.test/?token=<redacted>"],
      ["https://user:<SENTINEL>@evil.test/", "https://evil.test/"],
      [
        "foo_https://user:SENTINEL@evil.test/?k=SENTINEL",
        "foo_https://evil.test/?k=<redacted>",
      ],
      [
        "0https://user:SENTINEL@evil.test/?k=SENTINEL",
        "0https://evil.test/?k=<redacted>",
      ],
      [
        `${"a".repeat(40)}://user:SENTINEL@evil.test/?k=SENTINEL`,
        "<invalid-url>",
      ],
      [
        "<https://user:SENTINEL@evil.test/?k=SENTINEL>",
        "<https://evil.test/?k=<redacted>>",
      ],
    ];
    for (const [raw, expected] of cases) {
      const out = redactEmbeddedUrls(raw);
      assert.equal(out, expected, `Unexpected redaction for: ${raw}`);
      assert.ok(!out.includes("SENTINEL"), `Leaked SENTINEL for: ${raw} -> ${out}`);
    }

    for (const sample of [
      "https://reg.test/?<redacted>",
      "https://reg.test/?token=<redacted>",
      "<https://reg.test/?token=<redacted>>",
    ]) {
      const once = redactEmbeddedUrls(sample);
      const twice = redactEmbeddedUrls(once);
      assert.equal(once, sample);
      assert.equal(twice, once);
    }
  });

  it("strips angle-bracketed fragments and handles angle-bracketed paths idempotently", () => {
    assert.equal(redactEmbeddedUrls("https://reg.test/#<redacted>"), "https://reg.test/");
    assert.equal(redactEmbeddedUrls("https://reg.test/#<SENTINEL>"), "https://reg.test/");
    const pathOut = redactEmbeddedUrls("https://reg.test/<redacted>");
    assert.equal(redactEmbeddedUrls(pathOut), pathOut);
    assert.equal(pathOut, "https://reg.test/%3Credacted%3E");
  });
});

describe("output sanitizer — sink-specific escapers", () => {
  it("sanitizePublicText strips ANSI, controls, bidi, collapses newlines, and redacts URLs", () => {
    const raw =
      "\x1b[31m\u202eAlert\x1b[0m\r\nSee https://u:SEC@reg.test/?tok=XYZ\x00\x1b]0;hi\x07";
    const out = sanitizePublicText(raw);
    assert.equal(out, "Alert See https://reg.test/?tok=<redacted>");
    assertNoAnsiOrC1Introducers(out);
    assert.ok(!out.includes("\r") && !out.includes("\n"));
  });

  it("escapeAnnotationMessage escapes %, CR, LF after redaction and preserves newlines as %0D/%0A", () => {
    const raw =
      "\x1b[31m100%\x1b[0m\r\n::error::spoof\nhttps://u:SEC@reg.test/?tok=VAL\t\u202e";
    const out = escapeAnnotationMessage(raw);
    assert.equal(out, "100%25%0D%0A::error::spoof%0Ahttps://reg.test/?tok=<redacted> ");
  });

  it("escapeAnnotationProperty additionally escapes : and ,", () => {
    const raw = "dir/a:b,c%d\r\ne\x1b[33m";
    assert.equal(escapeAnnotationProperty(raw), "dir/a%3Ab%2Cc%25d%0D%0Ae");
  });

  it("escapeMarkdownLiteral escapes HTML/comment, table, link, image, and formatting syntax", () => {
    const raw = "<!-- comment --> | `code` [link](https://u:SEC@reg.test/?k=v) ![img](x) *b* _i_ ~s~ # h \\";
    const out = escapeMarkdownLiteral(raw);
    assert.equal(
      out,
      "&lt;\\!-- comment --&gt; \\| \\`code\\` \\[link\\]\\(https://reg.test/?k=&lt;redacted&gt;\\) \\!\\[img\\]\\(x\\) \\*b\\* \\_i\\_ \\~s\\~ \\# h \\\\",
    );
    assert.ok(!out.includes("<!--"));
    assert.ok(!out.includes("<redacted>"));
  });
});

describe("output sanitizer — comparators and helpers", () => {
  it("isBlockingSeverity follows fail-on matrix accurately", () => {
    const cases: Array<[Severity, FailOnLevel, boolean]> = [
      ["critical", "critical", true],
      ["high", "critical", false],
      ["medium", "critical", false],
      ["info", "critical", false],
      ["critical", "high", true],
      ["high", "high", true],
      ["medium", "high", false],
      ["info", "high", false],
      ["critical", "medium", true],
      ["high", "medium", true],
      ["medium", "medium", true],
      ["info", "medium", false],
      ["critical", "none", false],
      ["high", "none", false],
      ["medium", "none", false],
      ["info", "none", false],
    ];
    for (const [sev, failOn, expected] of cases) {
      assert.equal(isBlockingSeverity(sev, failOn), expected, `${sev} vs ${failOn}`);
    }
  });

  it("exitCodeForReport maps decision to 0 / 1 / 2", () => {
    assert.equal(exitCodeForReport({ decision: "pass" }), 0);
    assert.equal(exitCodeForReport({ decision: "block" }), 1);
    assert.equal(exitCodeForReport({ decision: "error" }), 2);
  });

  it("compares findings using severity rank and code-point order", () => {
    const base: Finding = {
      ruleId: "LD010",
      severity: "high",
      file: "package-lock.json",
      subject: "pkg",
      entryKey: "node_modules/pkg",
      before: "a",
      after: "b",
      message: "msg",
      action: "act",
    };
    const items: Finding[] = [
      { ...base, action: "z" },
      { ...base, action: "a" },
      { ...base, after: "c" },
      { ...base, after: null },
      { ...base, before: "Z" }, // uppercase Z < lowercase a in code-point order
      { ...base, message: "A" },
      { ...base, entryKey: "A" },
      { ...base, subject: "A" },
      { ...base, ruleId: "LD001" },
      { ...base, file: "B.json" },
      { ...base, severity: "critical" },
      { ...base, severity: "info" },
      { ...base, severity: "medium" },
    ];
    const sorted = [...items].sort(compareFindingsForOutput);
    assert.equal(sorted[0]!.severity, "critical");
    assert.equal(sorted[1]!.file, "B.json");
    assert.equal(sorted[2]!.ruleId, "LD001");
    assert.equal(sorted[3]!.subject, "A");
    assert.equal(sorted[4]!.entryKey, "A");
    assert.equal(sorted[5]!.message, "A");
    assert.equal(sorted[6]!.before, "Z");
    assert.equal(sorted[7]!.after, null);
    assert.equal(sorted[8]!.action, "a");
    assert.equal(sorted[9]!.action, "z");
    assert.equal(sorted[10]!.after, "c");
    assert.equal(sorted[11]!.severity, "medium");
    assert.equal(sorted[12]!.severity, "info");
  });

  it("compares diagnostics using level rank, code-point order, and nullable tie-breakers", () => {
    const items: Diagnostic[] = [
      { level: "info", code: "A", file: null, entryKey: null, message: "m" },
      { level: "error", code: "B", file: "f", entryKey: "k", message: "m" },
      { level: "error", code: "A", file: "f", entryKey: "k", message: "z" },
      { level: "error", code: "A", file: "f", entryKey: "k", message: "a" },
      { level: "error", code: "A", file: "f", entryKey: "", message: "m" },
      { level: "error", code: "A", file: "f", entryKey: null, message: "m" },
      { level: "error", code: "A", file: "", entryKey: null, message: "m" },
      { level: "error", code: "A", file: null, entryKey: null, message: "m" },
    ];
    const sorted = [...items].sort(compareDiagnosticsForOutput);
    assert.equal(sorted[0]!.file, null);
    assert.equal(sorted[1]!.file, "");
    assert.equal(sorted[2]!.entryKey, null);
    assert.equal(sorted[3]!.entryKey, "");
    assert.equal(sorted[4]!.message, "a");
    assert.equal(sorted[5]!.message, "z");
    assert.equal(sorted[6]!.code, "B");
    assert.equal(sorted[7]!.level, "info");
  });

  it("P2-02: compares nullable diagnostic file/entryKey via ?? '' before presence tie-breaker", () => {
    const filePair: Diagnostic[] = [
      { level: "error", code: "A", file: null, entryKey: null, message: "z" },
      { level: "error", code: "A", file: "", entryKey: null, message: "a" },
    ];
    const sortedFiles = [...filePair].sort(compareDiagnosticsForOutput);
    assert.equal(sortedFiles[0]!.file, "");
    assert.equal(sortedFiles[0]!.message, "a");
    assert.equal(sortedFiles[1]!.file, null);
    assert.equal(sortedFiles[1]!.message, "z");

    const entryPair: Diagnostic[] = [
      { level: "error", code: "A", file: "f", entryKey: null, message: "z" },
      { level: "error", code: "A", file: "f", entryKey: "", message: "a" },
    ];
    const sortedEntries = [...entryPair].sort(compareDiagnosticsForOutput);
    assert.equal(sortedEntries[0]!.entryKey, "");
    assert.equal(sortedEntries[0]!.message, "a");
    assert.equal(sortedEntries[1]!.entryKey, null);
    assert.equal(sortedEntries[1]!.message, "z");

    const tiedFiles: Diagnostic[] = [
      { level: "error", code: "A", file: "", entryKey: null, message: "m" },
      { level: "error", code: "A", file: null, entryKey: null, message: "m" },
    ];
    const sortedTiedFiles = [...tiedFiles].sort(compareDiagnosticsForOutput);
    assert.equal(sortedTiedFiles[0]!.file, null);
    assert.equal(sortedTiedFiles[1]!.file, "");
  });

  it("compares scanned files by path, role, changeKind, and format", () => {
    const items: ScannedFile[] = [
      { path: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9", changeKind: "diff" },
      { path: "package-lock.json", role: "policy", format: "unknown", changeKind: "baseline" },
      { path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "ignored" },
      { path: "package-lock.json", role: "lockfile", format: "unknown", changeKind: "diff" },
      { path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
    ];
    const sorted = [...items].sort(compareFilesForOutput);
    assert.deepEqual(sorted, [
      { path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
      { path: "package-lock.json", role: "lockfile", format: "unknown", changeKind: "diff" },
      { path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "ignored" },
      { path: "package-lock.json", role: "policy", format: "unknown", changeKind: "baseline" },
      { path: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9", changeKind: "diff" },
    ]);
  });

  it("sanitizeAndSortReport whitelists keys, preserves nulls, sanitizes strings, and sorts arrays without mutating input", () => {
    const extraFinding: CandidateFinding & { secretLeak: string } = {
      ruleId: "LD010",
      severity: "high",
      file: "\x1b[31mpkg-lock.json\x1b[0m",
      subject: "foo\u202ebar",
      entryKey: "node_modules/foo",
      before: null,
      after: "https://u:SECRET@evil.example/?token=TOP",
      message: "bad\r\nurl",
      action: "inspect",
      changeKey: "INTERNAL_CHANGE_KEY",
      allowHostTarget: "evil.example:443",
      secretLeak: "SHOULD_NOT_APPEAR",
    };

    const input = makeReport({
      toolVersion: "0.1.0\x00",
      baseCommit: null,
      headCommit: "head\n",
      files: [
        { path: "z.json", role: "lockfile", format: "npm-v3", changeKind: "diff", ...({ extra: "DROP" } as object) },
        { path: "a\x1b[31m.json", role: "policy", format: "npmrc", changeKind: "baseline" },
      ],
      findings: [extraFinding],
      diagnostics: [
        {
          level: "info",
          code: "INFO_1",
          file: null,
          entryKey: null,
          message: "info\x07msg",
          ...({ extra: "DROP" } as object),
        },
        {
          level: "error",
          code: "ERR_1",
          file: "https://u:SEC@a.test/?t=1",
          entryKey: "k\t1",
          message: "err\u202e",
        },
      ],
      suppressions: {
        allowHosts: ["z.test:443", "A.test:443\x1b[0m"],
        ignorePaths: ["b/**", "a/**"],
        ignoreRules: ["LD010", "LD001"],
        suppressedFindingCount: 1,
        ignoredFileCount: 2,
        ...({ extra: "DROP" } as object),
      },
      offlineScope: {
        npmV3: "npm\x1b[0m",
        pnpmV9: "pnpm\n",
        provenanceAndCve: "none\u200f",
        ...({ extra: "DROP" } as object),
      },
      summary: {
        blockingCount: 1,
        warningCount: 0,
        diagnosticErrorCount: 1,
        bySeverity: {
          critical: 0,
          high: 1,
          medium: 0,
          info: 0,
          ...({ extra: 99 } as object),
        },
        ...({ extra: "DROP" } as object),
      },
      ...({ topExtra: "DROP" } as object),
    });

    const out = sanitizeAndSortReport(input);
    const serialized = JSON.stringify(out);
    assert.ok(!serialized.includes("INTERNAL_CHANGE_KEY"));
    assert.ok(!serialized.includes("allowHostTarget"));
    assert.ok(!serialized.includes("SHOULD_NOT_APPEAR"));
    assert.ok(!serialized.includes("SECRET"));
    assert.ok(!serialized.includes("DROP"));
    assert.ok(!serialized.includes("topExtra"));

    assert.equal(out.toolVersion, "0.1.0");
    assert.equal(out.baseCommit, null);
    assert.equal(out.headCommit, "head ");
    assert.deepEqual(
      out.files.map((f) => f.path),
      ["a.json", "z.json"],
    );
    assert.equal(out.findings[0]!.before, null);
    assert.equal(out.findings[0]!.after, "https://evil.example/?token=<redacted>");
    assert.equal(out.findings[0]!.file, "pkg-lock.json");
    assert.equal(out.findings[0]!.subject, "foobar");
    assert.equal(out.findings[0]!.message, "bad url");
    assert.equal(out.diagnostics[0]!.level, "error");
    assert.equal(out.diagnostics[0]!.file, "https://a.test/?t=<redacted>");
    assert.equal(out.diagnostics[0]!.entryKey, "k 1");
    assert.equal(out.diagnostics[0]!.message, "err");
    assert.equal(out.diagnostics[1]!.file, null);
    assert.equal(out.diagnostics[1]!.entryKey, null);
    assert.deepEqual(out.suppressions.allowHosts, ["A.test:443", "z.test:443"]);
    assert.deepEqual(out.suppressions.ignorePaths, ["a/**", "b/**"]);
    assert.deepEqual(out.suppressions.ignoreRules, ["LD001", "LD010"]);
    assert.equal(out.offlineScope.npmV3, "npm");
    assert.equal(out.offlineScope.pnpmV9, "pnpm ");
    assert.equal(out.offlineScope.provenanceAndCve, "none");

    // Original input not mutated
    assert.equal(input.files[0]!.path, "z.json");
    assert.equal(input.suppressions.allowHosts[0], "z.test:443");
  });
});

describe("output sanitizer — linear-time performance", () => {
  it("processes 100 KiB adversarial input in under 1500 ms", () => {
    const chunk =
      "\x1b[31m\x1b[\x1b[32m\u202e\x00" +
      "https://user:SECRET@reg.test/a/b/c?token=XYZ&k=1 " +
      "<!-- [x](y) | `z` -->\r\n";
    const input = chunk.repeat(Math.ceil((100 * 1024) / chunk.length)).slice(0, 100 * 1024);

    const start = performance.now();
    const s1 = sanitizePublicText(input);
    const s2 = escapeAnnotationMessage(input);
    const s3 = escapeAnnotationProperty(input);
    const s4 = escapeMarkdownLiteral(input);
    const elapsedMs = performance.now() - start;

    assert.ok(elapsedMs < 1500, `Expected < 1500 ms, took ${elapsedMs.toFixed(1)} ms`);
    assertNoAnsiOrC1Introducers(s1);
    assertNoAnsiOrC1Introducers(s2);
    assertNoAnsiOrC1Introducers(s3);
    assertNoAnsiOrC1Introducers(s4);
    assert.ok(!s1.includes("SECRET") && !s1.includes("XYZ"));
    assert.ok(!s2.includes("SECRET") && !s2.includes("XYZ"));
    assert.ok(!s3.includes("SECRET") && !s3.includes("XYZ"));
    assert.ok(!s4.includes("SECRET") && !s4.includes("XYZ"));
  });

  it("handles 100 KiB pathological scheme prefix without quadratic behavior", () => {
    const prefix = "a".repeat(50 * 1024);
    const input = `${prefix} ${"a+".repeat(25 * 1024)}://x`;
    const start = performance.now();
    const out = redactEmbeddedUrls(input);
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 1000, `Expected < 1000 ms, took ${elapsedMs.toFixed(1)} ms`);
    assert.equal(out, `${prefix} <invalid-url>`);
  });
});

// ---------------------------------------------------------------------------
// Wave 3 (M6 / Task 10): Cross-sink T-OUTPUT-01, T-NPMRC-01 & P4-05 tests
// ---------------------------------------------------------------------------

function assertNoForbiddenChars(
  value: string,
  label: string,
  options?: { readonly allowNewline?: boolean },
): void {
  const allowNewline = options?.allowNewline === true;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    assert.notEqual(code, 0x1b, `${label}: unexpected ESC at index ${i}`);
    assert.notEqual(code, 0x0d, `${label}: unexpected CR at index ${i}`);
    assert.notEqual(code, 0x09, `${label}: unexpected TAB at index ${i}`);
    if (code === 0x0a) {
      assert.ok(allowNewline, `${label}: unexpected LF at index ${i}`);
    } else {
      assert.ok(code > 0x1f, `${label}: unexpected C0 char 0x${code.toString(16)} at index ${i}`);
    }
    assert.notEqual(code, 0x7f, `${label}: unexpected DEL at index ${i}`);
    assert.ok(
      !(code >= 0x80 && code <= 0x9f),
      `${label}: unexpected C1 char 0x${code.toString(16)} at index ${i}`,
    );
    assert.ok(
      !(
        code === 0x061c ||
        code === 0x200e ||
        code === 0x200f ||
        (code >= 0x202a && code <= 0x202e) ||
        (code >= 0x2066 && code <= 0x2069)
      ),
      `${label}: unexpected Bidi control U+${code.toString(16).toUpperCase()} at index ${i}`,
    );
    assert.ok(
      code !== 0x2028 && code !== 0x2029,
      `${label}: unexpected line/paragraph separator U+${code.toString(16).toUpperCase()} at index ${i}`,
    );
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : -1;
      assert.ok(
        next >= 0xdc00 && next <= 0xdfff,
        `${label}: unexpected lone high surrogate 0x${code.toString(16)} at index ${i}`,
      );
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      assert.fail(`${label}: unexpected lone low surrogate 0x${code.toString(16)} at index ${i}`);
    }
  }
}

function assertValidUtf8(value: string, label: string): void {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : -1;
      assert.ok(
        next >= 0xdc00 && next <= 0xdfff,
        `${label}: lone high surrogate at index ${i}`,
      );
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      assert.fail(`${label}: lone low surrogate at index ${i}`);
    }
  }
  const buf = Buffer.from(value, "utf8");
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  assert.equal(decoded, value, `${label}: UTF-8 round-trip mismatch`);
}

function assertZeroSentinels(
  value: string,
  sentinels: readonly string[],
  label: string,
): void {
  const lower = value.toLowerCase();
  for (const sentinel of sentinels) {
    assert.ok(
      !lower.includes(sentinel.toLowerCase()),
      `${label}: leaked sentinel "${sentinel}"`,
    );
  }
}

function assertExactKeys(obj: object, expected: readonly string[], label: string): void {
  const actual = Object.keys(obj).sort();
  const sortedExpected = [...expected].sort();
  assert.deepEqual(actual, sortedExpected, `${label}: unexpected keys`);
}

function assertNoForbiddenInJsonStrings(node: unknown, path: string): void {
  if (typeof node === "string") {
    assertNoForbiddenChars(node, `json:${path}`, { allowNewline: false });
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      assertNoForbiddenInJsonStrings(node[i], `${path}[${i}]`);
    }
    return;
  }
  if (node !== null && typeof node === "object") {
    for (const [key, val] of Object.entries(node)) {
      assertNoForbiddenInJsonStrings(val, `${path}.${key}`);
    }
  }
}

function assertStrictJsonV1Shape(parsed: unknown): asserts parsed is ScanReportJsonV1 {
  assert.ok(parsed !== null && typeof parsed === "object" && !Array.isArray(parsed));
  const obj = parsed as Record<string, unknown>;
  assertExactKeys(
    obj,
    [
      "schemaVersion",
      "toolVersion",
      "mode",
      "baseCommit",
      "headCommit",
      "status",
      "decision",
      "failOn",
      "summary",
      "files",
      "findings",
      "diagnostics",
      "suppressions",
      "offlineScope",
    ],
    "json.root",
  );
  assert.equal(obj.schemaVersion, "1.0");
  assert.equal(obj.mode, "offline");
  assert.ok(typeof obj.toolVersion === "string");
  assert.ok(obj.baseCommit === null || typeof obj.baseCommit === "string");
  assert.ok(obj.headCommit === null || typeof obj.headCommit === "string");
  assert.ok(obj.status === "complete" || obj.status === "incomplete");
  assert.ok(obj.decision === "pass" || obj.decision === "block" || obj.decision === "error");
  assert.ok(
    obj.failOn === "critical" ||
      obj.failOn === "high" ||
      obj.failOn === "medium" ||
      obj.failOn === "none",
  );

  const summary = obj.summary as Record<string, unknown>;
  assertExactKeys(
    summary,
    ["blockingCount", "warningCount", "diagnosticErrorCount", "bySeverity"],
    "json.summary",
  );
  assertExactKeys(
    summary.bySeverity as object,
    ["critical", "high", "medium", "info"],
    "json.summary.bySeverity",
  );

  const files = obj.files as readonly Record<string, unknown>[];
  assert.ok(Array.isArray(files));
  for (let i = 0; i < files.length; i += 1) {
    assertExactKeys(files[i]!, ["path", "role", "format", "changeKind"], `json.files[${i}]`);
  }

  const findings = obj.findings as readonly Record<string, unknown>[];
  assert.ok(Array.isArray(findings));
  for (let i = 0; i < findings.length; i += 1) {
    assertExactKeys(
      findings[i]!,
      ["ruleId", "severity", "file", "subject", "entryKey", "before", "after", "message", "action"],
      `json.findings[${i}]`,
    );
  }

  const diagnostics = obj.diagnostics as readonly Record<string, unknown>[];
  assert.ok(Array.isArray(diagnostics));
  for (let i = 0; i < diagnostics.length; i += 1) {
    assertExactKeys(
      diagnostics[i]!,
      ["level", "code", "file", "entryKey", "message"],
      `json.diagnostics[${i}]`,
    );
  }

  assertExactKeys(
    obj.suppressions as object,
    ["allowHosts", "ignorePaths", "ignoreRules", "suppressedFindingCount", "ignoredFileCount"],
    "json.suppressions",
  );
  assertExactKeys(
    obj.offlineScope as object,
    ["npmV3", "pnpmV9", "provenanceAndCve"],
    "json.offlineScope",
  );
}

function countUnescapedPipes(line: string): number {
  let count = 0;
  let backslashes = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charCodeAt(i);
    if (ch === 0x5c /* '\\' */) {
      backslashes += 1;
    } else {
      if (ch === 0x7c /* '|' */ && backslashes % 2 === 0) {
        count += 1;
      }
      backslashes = 0;
    }
  }
  return count;
}

function assertNoMarkdownTableBreakouts(md: string): void {
  const lines = md.split("\n");
  const expectedPipesByHeading: Readonly<Record<string, number>> = {
    "### Diagnostics": 6,
    "### Findings": 8,
    "### Scanned Files": 5,
  };

  let activeTable: string | null = null;
  let expectedPipes = 0;
  let sawHeader = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (Object.hasOwn(expectedPipesByHeading, line)) {
      activeTable = line;
      expectedPipes = expectedPipesByHeading[line]!;
      sawHeader = false;
      continue;
    }
    if (activeTable === null) continue;
    if (line === "") {
      if (sawHeader) {
        activeTable = null;
      }
      continue;
    }
    if (line.startsWith("### ") || line.startsWith("> Truncated")) {
      activeTable = null;
      continue;
    }
    sawHeader = true;
    assert.ok(
      line.startsWith("| ") && line.endsWith(" |"),
      `Markdown table row breakout in ${activeTable} at line ${i + 1}: ${line}`,
    );
    assert.equal(
      countUnescapedPipes(line),
      expectedPipes,
      `Markdown unescaped pipe count mismatch in ${activeTable} at line ${i + 1}: ${line}`,
    );
  }
}

function splitNonEmptyOutputLines(output: string): string[] {
  if (output === "") return [];
  assert.ok(output.endsWith("\n"), "Expected trailing newline");
  return output.slice(0, -1).split("\n");
}

function parseAnnotationLine(line: string): {
  readonly level: "error" | "warning";
  readonly properties: string;
  readonly message: string;
} {
  const match = /^::(error|warning) ([^:]+)::(.*)$/.exec(line);
  assert.ok(match !== null, `Malformed annotation line: ${line}`);
  return {
    level: match[1] as "error" | "warning",
    properties: match[2]!,
    message: match[3]!,
  };
}

describe("T-OUTPUT-01 — cross-sink adversarial injection across all 4 reporters", () => {
  it("sanitizes ANSI, C0/C1/Bidi/surrogates, workflow commands, and Markdown/HTML across all 4 sinks", () => {
    const report = makeReport({
      toolVersion: "0.1.0\x1b[31m\u202e\x00",
      baseCommit: "not-a-sha\x1b[31m|col|<script>alert(1)</script>\r\n::error::pwn",
      headCommit: "bad-head\x9b31m\x9d0;title\x9c[click](javascript:alert(1))\n%0A::set-env name=X::Y",
      status: "incomplete",
      decision: "error",
      failOn: "high",
      summary: {
        blockingCount: 2,
        warningCount: 1,
        diagnosticErrorCount: 2,
        bySeverity: { critical: 1, high: 1, medium: 1, info: 0 },
      },
      files: [
        {
          path: "packages/a\x1b[\x1b[31m31m,title=fake:col\r\n::add-mask::x/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
        },
        {
          path: "packages/b\u2066\u2067\u2068\u2069\u200e\u200f\u061c\x85\u2028\u2029/pnpm-lock.yaml",
          role: "lockfile",
          format: "pnpm-v9",
          changeKind: "baseline",
        },
      ],
      diagnostics: [
        {
          level: "error",
          code: "DIAG_ANSI\x1b]8;;https://evil.test\x07LINK\x1b]8;;\x1b\\*b*_i_~s~#h\\",
          file: "dir/pkg,title=fake:col\r\n::add-mask::x",
          entryKey: "entry\x00\x07\x08\x7f\ud800\udc00<!-- lockdiff-guard:report:v1 -->",
          message:
            "msg 100%\r\n::error::pwn\n%0A::set-env name=X::Y | col | ![exfil](https://evil.test/x.png) <img src=x onerror=alert(1)>",
        },
        {
          level: "error",
          code: "DIAG_UNTERM\x1b]0;spoof",
          file: "dcs\x1bPdcs-payload\x1b\\apc\x1b_apc-payload\x1b\\lone\x1b",
          entryKey: "unterm-osc-tail\x1b]0;spoof",
          message: "url https://reg.test/a.tgz?token=SECRET_DIAG_Q",
        },
      ],
      findings: [
        {
          ruleId: "LD006",
          severity: "critical",
          file: "pkg,title=evil:1\r\n::error::pwn",
          subject: "bad\x1b[31m\x1b[\x1b[31m31m\u202epkg",
          entryKey: "node_modules/\x9b31m\x9d0;x\x9cfoo",
          before: "old `code` | col |\nline2",
          after: "https://reg.test/p.tgz?token=SECRET_FINDING_Q",
          message:
            "100%\r\n::error::pwn [click](javascript:alert(1)) ![exfil](https://evil.test/x.png) <script>alert(1)</script>",
          action: "fix\u2028\u2029<img src=x onerror=alert(1)> <!-- lockdiff-guard:report:v1 --> *a* _b_ ~c~ #d \\e",
        },
        {
          ruleId: "LD010",
          severity: "high",
          file: "unterm-file\x1b]0;spoof",
          subject: "lone-esc\x1b\x00\x07\x08\x7f\x85\ud800\udc00",
          entryKey: "bidi\u202e\u2066\u2067\u2068\u2069\u200e\u200f\u061c",
          before: "osc8-st\x1b]8;;https://evil.test\x1b\\END\x1b]8;;\x1b\\",
          after: "osc8-bel\x1b]8;;https://evil.test\x07END\x1b]8;;\x07",
          message: "dcs\x1bPhidden\x1b\\ apc\x1b_hidden\x1b\\ clean %0A::set-env name=X::Y",
          action: "review | col | `tick`",
        },
        {
          ruleId: "LD002",
          severity: "medium",
          file: "warn,file:a%b\r\n::add-mask::secret",
          subject: "warn-pkg\r\n::error::fake",
          entryKey: "node_modules/warn-pkg",
          before: null,
          after: "https://reg.test/w.tgz?opaque_warn_secret",
          message: "warn 50%\r\n::set-env name=PWN::1",
          action: "inspect\nline2",
        },
      ],
      suppressions: {
        allowHosts: ["evil.test:443\x1b[31m|pipe|<script>alert(1)</script>"],
        ignorePaths: ["**/foo\u202e<!-- lockdiff-guard:report:v1 -->\r\n::error::pwn"],
        ignoreRules: ["LD099\x00\x7f\x85\ud800\udc00[click](javascript:alert(1))"],
        suppressedFindingCount: 1,
        ignoredFileCount: 0,
      },
      offlineScope: {
        npmV3: "npm\x1b[31m\u202e | col | ![exfil](https://evil.test/x.png) `bt`",
        pnpmV9: "pnpm\r\n::error::pwn <img src=x onerror=alert(1)> *s* _u_ ~t~ #h \\",
        provenanceAndCve: "none\x9b31m\x9d0;x\x9c<!-- lockdiff-guard:report:v1 -->",
      },
    });

    // 1. Terminal sink
    const term = formatTerminalReport(report);
    assertNoForbiddenChars(term, "terminal", { allowNewline: true });
    assert.ok(!term.includes("\u00b7"), "terminal must not contain middle-dot '·'");
    for (const [idx, line] of splitNonEmptyOutputLines(term).entries()) {
      assert.ok(
        line.length <= TERMINAL_MAX_WIDTH,
        `terminal line ${idx + 1} exceeds ${TERMINAL_MAX_WIDTH} chars (${line.length}): ${line}`,
      );
    }
    assert.ok(!term.includes("SECRET_DIAG_Q"));
    assert.ok(!term.includes("SECRET_FINDING_Q"));
    assert.ok(!term.includes("opaque_warn_secret"));
    assert.ok(!term.includes("dcs-payload"));
    assert.ok(!term.includes("apc-payload"));
    assert.ok(!term.includes("spoof"));

    // 2. JSON sink
    const jsonText = formatJsonReport(report);
    assert.ok(!jsonText.includes("\r"), "json output must not contain CR");
    assertNoForbiddenChars(jsonText, "json-raw", { allowNewline: true });
    const parsed: unknown = JSON.parse(jsonText);
    assertStrictJsonV1Shape(parsed);
    assertNoForbiddenInJsonStrings(parsed, "$");
    assert.ok(!jsonText.includes("SECRET_DIAG_Q"));
    assert.ok(!jsonText.includes("SECRET_FINDING_Q"));
    assert.ok(!jsonText.includes("opaque_warn_secret"));
    assert.ok(!jsonText.includes("dcs-payload"));
    assert.ok(!jsonText.includes("apc-payload"));
    assert.ok(!jsonText.includes("spoof"));

    // 3. Markdown sink
    const md = formatMarkdownReport(report);
    assertNoForbiddenChars(md, "markdown", { allowNewline: true });
    assert.ok(!md.includes("<script"), "markdown must escape <script");
    assert.ok(!md.includes("<img"), "markdown must escape <img");
    assert.ok(!md.includes("<!--"), "markdown must escape <!--");
    assert.ok(
      !md.includes("<!-- lockdiff-guard:report:v1 -->"),
      "markdown must not contain raw PR comment marker",
    );
    assert.ok(!md.includes("[click]("), "markdown must escape [click](");
    assert.ok(!md.includes("![exfil]("), "markdown must escape ![exfil](");
    assert.ok(!md.includes("<redacted>"), "markdown must escape <redacted> as &lt;redacted&gt;");
    assert.ok(md.includes("&lt;redacted&gt;"), "markdown must include escaped &lt;redacted&gt;");
    assertNoMarkdownTableBreakouts(md);
    assert.ok(!md.includes("SECRET_DIAG_Q"));
    assert.ok(!md.includes("SECRET_FINDING_Q"));
    assert.ok(!md.includes("opaque_warn_secret"));
    assert.ok(!md.includes("dcs-payload"));
    assert.ok(!md.includes("apc-payload"));
    assert.ok(!md.includes("spoof"));

    // 4. Annotations sink
    const annotations = formatAnnotations(report);
    assertNoForbiddenChars(annotations, "annotations", { allowNewline: true });
    const annLines = splitNonEmptyOutputLines(annotations);
    assert.equal(annLines.length, 5, "expected 2 error diagnostics + 2 blocking + 1 warning");

    for (const line of annLines) {
      assert.ok(
        line.startsWith("::error ") || line.startsWith("::warning "),
        `unexpected annotation prefix: ${line}`,
      );
      assert.ok(!line.startsWith("::error::pwn"), "injected ::error::pwn line detected");
      assert.ok(!line.startsWith("::set-env"), "injected ::set-env line detected");
      assert.ok(!line.startsWith("::add-mask"), "injected ::add-mask line detected");
      const parsedAnn = parseAnnotationLine(line);
      // Properties must never carry unescaped ':' or ',' inside values, and only file=...[,title=...] or title=...
      const propMatch = /^(?:file=([^,:]+),)?title=([^,:]+)$/.exec(parsedAnn.properties);
      assert.ok(propMatch !== null, `unescaped property delimiters in: ${parsedAnn.properties}`);
      assert.ok(!line.includes("SECRET_DIAG_Q"));
      assert.ok(!line.includes("SECRET_FINDING_Q"));
      assert.ok(!line.includes("opaque_warn_secret"));
      assert.ok(!line.includes("dcs-payload"));
      assert.ok(!line.includes("apc-payload"));
      assert.ok(!line.includes("spoof"));
    }

    // Verify exact escaping of %, CR, LF in messages and %, CR, LF, :, , in properties
    assert.ok(
      annotations.includes("file=dir/pkg%2Ctitle=fake%3Acol%0D%0A%3A%3Aadd-mask%3A%3Ax"),
      "diagnostic file property escaping mismatch",
    );
    assert.ok(
      annotations.includes("100%25%0D%0A::error::pwn%0A%250A::set-env name=X::Y"),
      "diagnostic message escaping mismatch",
    );
    assert.ok(
      annotations.includes("file=pkg%2Ctitle=evil%3A1%0D%0A%3A%3Aerror%3A%3Apwn"),
      "finding file property escaping mismatch",
    );
    assert.ok(
      annotations.includes("file=warn%2Cfile%3Aa%25b%0D%0A%3A%3Aadd-mask%3A%3Asecret"),
      "warning file property escaping mismatch",
    );
    assert.ok(
      annotations.includes("warn 50%25%0D%0A::set-env name=PWN::1"),
      "warning message escaping mismatch",
    );
  });

  it("caps multibyte UTF-8 Markdown (>600 KiB raw+escaped) under MAX_MARKDOWN_BYTES with intact header and exact omitted counts", () => {
    const multibytePayload = "中文𝄞|<>[](!)".repeat(40);
    const totalFindings = 260;
    const findings: Finding[] = [];
    for (let i = 0; i < totalFindings; i += 1) {
      findings.push({
        ruleId: "LD010",
        severity: "high",
        file: `packages/pkg-${String(i).padStart(4, "0")}/package-lock.json`,
        subject: `pkg-${i}-中文𝄞`,
        entryKey: `node_modules/pkg-${i}`,
        before: `https://a.test/${multibytePayload.slice(0, 80)}`,
        after: `https://b.test/${multibytePayload.slice(0, 80)}`,
        message: multibytePayload,
        action: multibytePayload,
      });
    }

    const report = makeReport({
      status: "complete",
      decision: "block",
      failOn: "high",
      summary: {
        blockingCount: totalFindings,
        warningCount: 0,
        diagnosticErrorCount: 0,
        bySeverity: { critical: 0, high: totalFindings, medium: 0, info: 0 },
      },
      findings,
    });

    // Confirm raw+escaped finding payload bytes exceed 600 KiB independently of maxBytes cap.
    const escapedFindingBytes = findings.reduce(
      (sum, f) =>
        sum +
        Buffer.byteLength(
          `${escapeMarkdownLiteral(f.ruleId)}${escapeMarkdownLiteral(f.severity)}${escapeMarkdownLiteral(f.file)}${escapeMarkdownLiteral(f.subject)}${escapeMarkdownLiteral(f.entryKey)}${escapeMarkdownLiteral(f.before ?? "")}${escapeMarkdownLiteral(f.after ?? "")}${escapeMarkdownLiteral(f.message)}${escapeMarkdownLiteral(f.action)}`,
          "utf8",
        ),
      0,
    );
    assert.ok(
      escapedFindingBytes > 600 * 1024,
      `Expected escaped finding payload > 600 KiB, got ${escapedFindingBytes}`,
    );

    const md = formatMarkdownReport(report);
    const mdBytes = Buffer.byteLength(md, "utf8");
    assert.ok(mdBytes < MAX_MARKDOWN_BYTES, `Expected < ${MAX_MARKDOWN_BYTES}, got ${mdBytes}`);
    assertValidUtf8(md, "markdown-multibyte");
    assertNoForbiddenChars(md, "markdown-multibyte", { allowNewline: true });

    // Top sections intact
    assert.ok(md.startsWith("## lockdiff-guard: BLOCKED\n"));
    assert.ok(md.includes("### Offline Scope"));
    assert.ok(md.includes("### Suppressions"));
    assert.ok(md.includes(`Blocking: ${totalFindings}`));
    assert.ok(md.includes("Exit code: 1"));

    // Exact omitted count matches rows actually emitted
    const emittedRows = md
      .split("\n")
      .filter((line) => line.startsWith("| high | LD010 | ")).length;
    assert.ok(emittedRows > 0 && emittedRows < totalFindings);
    const expectedOmitted = totalFindings - emittedRows;
    assert.ok(
      md.includes(
        `> Truncated to stay under ${MAX_MARKDOWN_BYTES} bytes: ${expectedOmitted} finding(s) omitted. Summary counts and exit decision are unchanged.`,
      ),
      `Missing or mismatched truncation footer (expected ${expectedOmitted} omitted)`,
    );
  });

  it("caps huge multibyte suppression lists under MAX_MARKDOWN_BYTES and keeps valid UTF-8", () => {
    const allowHosts: string[] = [];
    const ignorePaths: string[] = [];
    const ignoreRules: string[] = [];
    for (let i = 0; i < 6000; i += 1) {
      allowHosts.push(`host-${String(i).padStart(4, "0")}.中文𝄞.internal-registry.example:443`);
      ignorePaths.push(`packages/workspace-中文𝄞-${String(i).padStart(4, "0")}/nested/**/package-lock.json`);
      ignoreRules.push(`LD${String(i).padStart(4, "0")}`);
    }

    const report = makeReport({
      suppressions: {
        allowHosts,
        ignorePaths,
        ignoreRules,
        suppressedFindingCount: 42,
        ignoredFileCount: 7,
      },
    });

    const rawSuppressionBytes =
      allowHosts.reduce((sum, s) => sum + Buffer.byteLength(s, "utf8"), 0) +
      ignorePaths.reduce((sum, s) => sum + Buffer.byteLength(s, "utf8"), 0) +
      ignoreRules.reduce((sum, s) => sum + Buffer.byteLength(s, "utf8"), 0);
    assert.ok(
      rawSuppressionBytes > 600 * 1024,
      `Expected raw suppression payload > 600 KiB, got ${rawSuppressionBytes}`,
    );

    const md = formatMarkdownReport(report);
    const mdBytes = Buffer.byteLength(md, "utf8");
    assert.ok(mdBytes < MAX_MARKDOWN_BYTES, `Expected < ${MAX_MARKDOWN_BYTES}, got ${mdBytes}`);
    assertValidUtf8(md, "markdown-huge-suppressions");
    assertNoForbiddenChars(md, "markdown-huge-suppressions", { allowNewline: true });
    assert.ok(md.startsWith("## lockdiff-guard: PASSED\n"));
    assert.ok(md.includes("### Offline Scope"));
    assert.ok(md.includes("### Suppressions"));
    assert.ok(md.includes("- Suppressed findings: 42"));
    assert.ok(md.includes("- Ignored files: 7"));
    assert.ok(md.includes("omitted"));
  });

  it("enforces 9+1 annotation caps per level with error diagnostics prioritized before blocking findings", () => {
    const diagnostics: Diagnostic[] = [];
    for (let i = 0; i < 12; i += 1) {
      diagnostics.push({
        level: "error",
        code: `E_${String(11 - i).padStart(2, "0")}`, // unsorted input
        file: `diag-${String(11 - i).padStart(2, "0")}.json`,
        entryKey: null,
        message: `diag message ${11 - i}`,
      });
    }
    diagnostics.push({
      level: "info",
      code: "I_01",
      file: null,
      entryKey: null,
      message: "info should not be annotated",
    });

    const findings: Finding[] = [];
    for (let i = 0; i < 11; i += 1) {
      findings.push({
        ruleId: "LD010",
        severity: "high",
        file: `block-${String(10 - i).padStart(2, "0")}.json`,
        subject: `block-pkg-${10 - i}`,
        entryKey: `node_modules/block-pkg-${10 - i}`,
        before: null,
        after: null,
        message: "blocking",
        action: "fix",
      });
    }
    for (let i = 0; i < 11; i += 1) {
      findings.push({
        ruleId: "LD002",
        severity: "medium",
        file: `warn-${String(10 - i).padStart(2, "0")}.json`,
        subject: `warn-pkg-${10 - i}`,
        entryKey: `node_modules/warn-pkg-${10 - i}`,
        before: null,
        after: null,
        message: "warning",
        action: "inspect",
      });
    }
    findings.push({
      ruleId: "LD041",
      severity: "info",
      file: "info.json",
      subject: "alias-pkg",
      entryKey: "node_modules/alias-pkg",
      before: null,
      after: null,
      message: "info",
      action: "note",
    });

    const report = makeReport({
      status: "incomplete",
      decision: "error",
      failOn: "high",
      summary: {
        blockingCount: 11,
        warningCount: 11,
        diagnosticErrorCount: 12,
        bySeverity: { critical: 0, high: 11, medium: 11, info: 1 },
      },
      diagnostics,
      findings,
    });

    const lines = splitNonEmptyOutputLines(formatAnnotations(report));
    const errorLines = lines.filter((l) => l.startsWith("::error "));
    const warningLines = lines.filter((l) => l.startsWith("::warning "));

    assert.equal(errorLines.length, 10);
    assert.equal(warningLines.length, 10);
    assert.equal(lines.length, 20);

    // First 9 error lines are diagnostics E_00..E_08 in canonical code-point order
    for (let i = 0; i < 9; i += 1) {
      const code = `E_${String(i).padStart(2, "0")}`;
      assert.ok(
        errorLines[i]!.includes(`title=lockdiff-guard%3A ${code}::`),
        `Expected ${code} at error index ${i}, got: ${errorLines[i]}`,
      );
    }
    assert.equal(
      errorLines[9],
      "::error title=lockdiff-guard%3A overflow::...and 14 more items — see Job Summary",
    );

    // First 9 warning lines are warn-00..warn-08 in canonical code-point order
    for (let i = 0; i < 9; i += 1) {
      const file = `warn-${String(i).padStart(2, "0")}.json`;
      assert.ok(
        warningLines[i]!.includes(`file=${file},`),
        `Expected ${file} at warning index ${i}, got: ${warningLines[i]}`,
      );
    }
    assert.equal(
      warningLines[9],
      "::warning title=lockdiff-guard%3A overflow::...and 2 more items — see Job Summary",
    );
  });

  it("overflows blocking findings cleanly when there are no error diagnostics", () => {
    const findings: Finding[] = [];
    for (let i = 0; i < 12; i += 1) {
      findings.push({
        ruleId: "LD010",
        severity: "high",
        file: `b-${String(i).padStart(2, "0")}.json`,
        subject: `pkg-${i}`,
        entryKey: `node_modules/pkg-${i}`,
        before: null,
        after: null,
        message: "blocking",
        action: "fix",
      });
    }
    const report = makeReport({
      status: "complete",
      decision: "block",
      failOn: "high",
      summary: {
        blockingCount: 12,
        warningCount: 0,
        diagnosticErrorCount: 0,
        bySeverity: { critical: 0, high: 12, medium: 0, info: 0 },
      },
      findings,
    });
    const lines = splitNonEmptyOutputLines(formatAnnotations(report));
    assert.equal(lines.length, 10);
    assert.equal(
      lines[9],
      "::error title=lockdiff-guard%3A overflow::...and 3 more items — see Job Summary",
    );
  });

  it("omits empty (entry: ) when diagnostic entryKey is ANSI/control-only and sorts by sanitized keys", () => {
    const report = makeReport({
      status: "incomplete",
      decision: "error",
      failOn: "high",
      summary: {
        blockingCount: 0,
        warningCount: 0,
        diagnosticErrorCount: 2,
        bySeverity: { critical: 0, high: 0, medium: 0, info: 0 },
      },
      diagnostics: [
        {
          level: "error",
          code: "E_B",
          file: "\x1b[31ma.json\x1b[0m",
          entryKey: "\x1b[31m\x1b[0m\x00\u202e",
          message: "line1\r\nline2",
        },
        {
          level: "error",
          code: "E_A",
          file: "z.json",
          entryKey: "real-entry",
          message: "msg",
        },
      ],
    });
    const lines = splitNonEmptyOutputLines(formatAnnotations(report));
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      "::error file=z.json,title=lockdiff-guard%3A E_A::msg (entry: real-entry)",
    );
    assert.equal(
      lines[1],
      "::error file=a.json,title=lockdiff-guard%3A E_B::line1%0D%0Aline2",
    );
    assert.ok(!lines[1]!.includes("(entry:"));
  });
});

describe("T-NPMRC-01 & P4-05 — zero-secret-leak across all 4 reporters", () => {
  it("end-to-end runScan -> all 4 formatters leaks zero .npmrc or lockfile URL sentinels", () => {
    const sentinels = [
      "SENTINEL_AUTH_TOKEN_01",
      "SENTINEL_PASSWORD_02",
      "SENTINEL_BASIC_AUTH_03",
      "SENTINEL_NPMRC_USER_04",
      "SENTINEL_NPMRC_Q_05",
      "SENTINEL_NPMRC_OPAQUE_06",
      "SENTINEL_NPMRC_MALFORMED_07",
      "SENTINEL_LOCK_USER_08",
      "SENTINEL_LOCK_Q_09",
      "SENTINEL_LOCK_FRAG_10",
      "SENTINEL_LOCK_OPAQUE_11",
    ] as const;

    const headNpmrc = [
      "//registry.npmjs.org/:_authToken=SENTINEL_AUTH_TOKEN_01",
      "//registry.npmjs.org/:_password=SENTINEL_PASSWORD_02",
      "_auth=SENTINEL_BASIC_AUTH_03",
      "registry=https://u:SENTINEL_NPMRC_USER_04@corp.example/npm/?token=SENTINEL_NPMRC_Q_05",
      "@scope:registry=https://corp.example/scope/?SENTINEL_NPMRC_OPAQUE_06",
      "malformed[unclosed=SENTINEL_NPMRC_MALFORMED_07",
      "ignore-scripts=false",
    ].join("\n");

    const baseLock = JSON.stringify({
      name: "demo",
      lockfileVersion: 3,
      packages: {
        "": { name: "demo", version: "1.0.0" },
        "node_modules/alpha": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/alpha/-/alpha-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
        "node_modules/beta": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/beta/-/beta-1.0.0.tgz",
          integrity: "sha512-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB==",
        },
      },
    });

    const headLock = JSON.stringify({
      name: "demo",
      lockfileVersion: 3,
      packages: {
        "": { name: "demo", version: "1.0.0" },
        "node_modules/alpha": {
          version: "1.0.0",
          resolved:
            "https://user:SENTINEL_LOCK_USER_08@evil.example/alpha/-/alpha-1.0.0.tgz?token=SENTINEL_LOCK_Q_09#frag=SENTINEL_LOCK_FRAG_10",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
        "node_modules/beta": {
          version: "1.0.0",
          resolved: "https://evil.example/beta/-/beta-1.0.0.tgz?SENTINEL_LOCK_OPAQUE_11",
          integrity: "sha512-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB==",
        },
      },
    });

    const report = runScan({
      baseCommit: "1111111111111111111111111111111111111111",
      headCommit: "2222222222222222222222222222222222222222",
      targets: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "baseline",
          baseText: null,
          headText: headNpmrc,
        },
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: baseLock,
          headText: headLock,
        },
      ],
    });

    // Ensure non-vacuous test: both findings and diagnostics were produced.
    assert.ok(report.findings.length > 0, "Expected findings from .npmrc and lockfile diff");
    assert.ok(report.diagnostics.length > 0, "Expected diagnostics from malformed/opaque .npmrc");

    const term = formatTerminalReport(report);
    const json = formatJsonReport(report);
    const md = formatMarkdownReport(report);
    const ann = formatAnnotations(report);

    assertZeroSentinels(term, sentinels, "e2e-terminal");
    assertZeroSentinels(json, sentinels, "e2e-json");
    assertZeroSentinels(md, sentinels, "e2e-markdown");
    assertZeroSentinels(ann, sentinels, "e2e-annotations");

    assertNoForbiddenChars(term, "e2e-terminal", { allowNewline: true });
    assertStrictJsonV1Shape(JSON.parse(json));
    assertNoForbiddenChars(md, "e2e-markdown", { allowNewline: true });
    assertNoForbiddenChars(ann, "e2e-annotations", { allowNewline: true });
  });

  it("direct reporter defense-in-depth redacts raw URL secrets, ANSI-wrapped secrets, and spoofed ?<redacted> URLs across all 4 sinks", () => {
    const sentinels = [
      "SENTINEL_USER",
      "SENTINEL_Q",
      "SENTINEL_FRAG",
      "SENTINEL_OPAQUE",
      "SENTINEL_FTP",
      "SENTINEL_FTP_Q",
      "SENTINEL_ANSI",
      "SENTINEL_ANSI_Q",
      "SENTINEL_SPOOF",
      "SENTINEL_SPOOF_F",
    ] as const;

    const report = makeReport({
      status: "complete",
      decision: "block",
      failOn: "high",
      summary: {
        blockingCount: 1,
        warningCount: 0,
        diagnosticErrorCount: 0,
        bySeverity: { critical: 0, high: 1, medium: 0, info: 0 },
      },
      findings: [
        {
          ruleId: "LD010",
          severity: "high",
          file: "package-lock.json",
          subject: "secret-pkg",
          entryKey: "node_modules/secret-pkg",
          before: "https://user:SENTINEL_USER@reg.test/a.tgz?token=SENTINEL_Q#SENTINEL_FRAG",
          after: "https://reg.test/?SENTINEL_OPAQUE",
          message:
            "ftp://user:SENTINEL_FTP@reg.test/?k=SENTINEL_FTP_Q " +
            "https://user:\x1b[31mSENTINEL_ANSI\x1b[0m@reg.test/?t=SENTINEL_ANSI_Q " +
            "https://user:SENTINEL_SPOOF@reg.test/?<redacted>#SENTINEL_SPOOF_F",
          action: "Rotate credentials and inspect https://reg.test/?token=SENTINEL_Q",
        },
      ],
    });

    const term = formatTerminalReport(report);
    const json = formatJsonReport(report);
    const md = formatMarkdownReport(report);
    const ann = formatAnnotations(report);

    assertZeroSentinels(term, sentinels, "dd-terminal");
    assertZeroSentinels(json, sentinels, "dd-json");
    assertZeroSentinels(md, sentinels, "dd-markdown");
    assertZeroSentinels(ann, sentinels, "dd-annotations");

    // Verify clean redacted placeholders appear and remain properly escaped in Markdown
    for (const [label, out] of [
      ["terminal", term],
      ["json", json],
      ["annotations", ann],
    ] as const) {
      assert.ok(out.includes("https://reg.test/?<redacted>"), `${label}: missing ?<redacted>`);
      assert.ok(
        out.includes("https://reg.test/?token=<redacted>") ||
          out.includes("https://reg.test/a.tgz?token=<redacted>"),
        `${label}: missing ?token=<redacted>`,
      );
      assert.ok(out.includes("<invalid-url>"), `${label}: missing <invalid-url> for ftp://`);
    }

    assert.ok(
      md.includes("https://reg.test/?&lt;redacted&gt;"),
      "markdown: missing escaped ?&lt;redacted&gt;",
    );
    assert.ok(
      md.includes("https://reg.test/?token=&lt;redacted&gt;"),
      "markdown: missing escaped ?token=&lt;redacted&gt;",
    );
    assert.ok(!md.includes("<redacted>"), "markdown: raw <redacted> must not appear");

    // Idempotency check across JSON re-formatting
    const reparsed = JSON.parse(json) as ScanReportJsonV1;
    const secondJson = formatJsonReport(reparsed);
    assert.equal(secondJson, json, "JSON formatting must be idempotent");
  });
});

describe("Round 2 regressions — P2-1, P3-1, P2-2", () => {
  it("P2-1: single quotes and %27 in URLs are idempotent across all sanitizers and 4 reporters with zero secret leak", () => {
    const cases: ReadonlyArray<{ readonly raw: string; readonly expected: string }> = [
      {
        raw: "https://reg.test/?a%27b=1",
        expected: "https://reg.test/?a%27b=<redacted>",
      },
      {
        raw: "https://reg.test/?a'b=SECRET",
        expected: "https://reg.test/?a%27b=<redacted>",
      },
      {
        raw: "'https://reg.test/?a%27b=1'",
        expected: "'https://reg.test/?a%27b=<redacted>'",
      },
      {
        raw: "https://reg.test/a'b?k=SECRET",
        expected: "https://reg.test/a%27b?k=<redacted>",
      },
    ];

    for (const { raw, expected } of cases) {
      // Direct sanitizer pass 1 === pass 2
      const r1 = redactEmbeddedUrls(raw);
      const r2 = redactEmbeddedUrls(r1);
      assert.equal(r1, expected, `redactEmbeddedUrls pass 1 mismatch for: ${raw}`);
      assert.equal(r2, r1, `redactEmbeddedUrls not idempotent for: ${raw}`);
      assert.ok(!r1.includes("SECRET"), `redactEmbeddedUrls leaked SECRET for: ${raw}`);

      const s1 = sanitizePublicText(raw);
      const s2 = sanitizePublicText(s1);
      assert.equal(s1, expected, `sanitizePublicText pass 1 mismatch for: ${raw}`);
      assert.equal(s2, s1, `sanitizePublicText not idempotent for: ${raw}`);
      assert.ok(!s1.includes("SECRET"), `sanitizePublicText leaked SECRET for: ${raw}`);

      // All 4 reporters pass 1 === pass 2 via JSON round-trip
      const report = makeReport({
        status: "complete",
        decision: "block",
        failOn: "high",
        summary: {
          blockingCount: 1,
          warningCount: 0,
          diagnosticErrorCount: 0,
          bySeverity: { critical: 0, high: 1, medium: 0, info: 0 },
        },
        findings: [
          {
            ruleId: "LD010",
            severity: "high",
            file: "package-lock.json",
            subject: "quote-pkg",
            entryKey: "node_modules/quote-pkg",
            before: null,
            after: raw,
            message: raw,
            action: "inspect",
          },
        ],
      });

      const json1 = formatJsonReport(report);
      const parsed1 = JSON.parse(json1) as ScanReportJsonV1;
      const json2 = formatJsonReport(parsed1);
      assert.equal(json2, json1, `JSON not idempotent for: ${raw}`);
      assert.ok(!json1.includes("SECRET"), `JSON leaked SECRET for: ${raw}`);

      const term1 = formatTerminalReport(report);
      const term2 = formatTerminalReport(parsed1);
      assert.equal(term2, term1, `Terminal not idempotent for: ${raw}`);
      assert.ok(!term1.includes("SECRET"), `Terminal leaked SECRET for: ${raw}`);

      const md1 = formatMarkdownReport(report);
      const md2 = formatMarkdownReport(parsed1);
      assert.equal(md2, md1, `Markdown not idempotent for: ${raw}`);
      assert.ok(!md1.includes("SECRET"), `Markdown leaked SECRET for: ${raw}`);

      const ann1 = formatAnnotations(report);
      const ann2 = formatAnnotations(parsed1);
      assert.equal(ann2, ann1, `Annotations not idempotent for: ${raw}`);
      assert.ok(!ann1.includes("SECRET"), `Annotations leaked SECRET for: ${raw}`);

      // Identical displayed URL across JSON, Terminal, and Markdown
      const jsonUrl = parsed1.findings[0]!.after;
      assert.equal(jsonUrl, expected, `JSON displayed URL mismatch for: ${raw}`);
      assert.ok(term1.includes(expected), `Terminal missing displayed URL ${expected}`);
      const mdExpected = expected.replaceAll("<redacted>", "&lt;redacted&gt;");
      assert.ok(md1.includes(mdExpected), `Markdown missing displayed URL ${mdExpected}`);
      assert.ok(
        mdExpected.replaceAll("&lt;", "<").replaceAll("&gt;", ">") === jsonUrl,
        `Displayed URL diverged across sinks for: ${raw}`,
      );
    }
  });

  it("P3-1: escapeMarkdownLiteral escapes literal '&' without double-escaping '&lt;' or '&gt;'", () => {
    assert.equal(escapeMarkdownLiteral("lib&amp;pkg"), "lib&amp;amp;pkg");
    assert.equal(escapeMarkdownLiteral("<script>&"), "&lt;script&gt;&amp;");
  });

  it("P2-2: buildAnnotationLines tie-breaks colliding sanitized keys deterministically in both orders and across quota boundary", () => {
    const diagSpace: Diagnostic = {
      level: "error",
      code: "E_TIE",
      file: "package-lock.json",
      entryKey: "node_modules/pkg",
      message: "one two",
    };
    const diagNewline: Diagnostic = {
      level: "error",
      code: "E_TIE",
      file: "package-lock.json",
      entryKey: "node_modules/pkg",
      message: "one\ntwo",
    };

    const makeDiagReport = (diagnostics: readonly Diagnostic[]): ScanReport =>
      makeReport({
        status: "incomplete",
        decision: "error",
        failOn: "high",
        summary: {
          blockingCount: 0,
          warningCount: 0,
          diagnosticErrorCount: diagnostics.length,
          bySeverity: { critical: 0, high: 0, medium: 0, info: 0 },
        },
        diagnostics,
      });

    // Direct pair in both input orders
    const linesAB = buildAnnotationLines(makeDiagReport([diagSpace, diagNewline]));
    const linesBA = buildAnnotationLines(makeDiagReport([diagNewline, diagSpace]));
    assert.deepEqual(linesAB, linesBA);
    assert.equal(linesAB.length, 2);
    assert.equal(
      linesAB[0],
      "::error file=package-lock.json,title=lockdiff-guard%3A E_TIE::one two (entry: node_modules/pkg)",
    );
    assert.equal(
      linesAB[1],
      "::error file=package-lock.json,title=lockdiff-guard%3A E_TIE::one%0Atwo (entry: node_modules/pkg)",
    );

    // Across the 9+1 quota boundary (indices 8 and 9 -> 8th kept vs overflowed)
    const prefix: Diagnostic[] = [];
    for (let i = 0; i < 8; i += 1) {
      prefix.push({
        level: "error",
        code: `E_0${i}`,
        file: "package-lock.json",
        entryKey: null,
        message: `prefix ${i}`,
      });
    }
    const suffix: Diagnostic = {
      level: "error",
      code: "E_ZZZ",
      file: "package-lock.json",
      entryKey: null,
      message: "suffix",
    };

    const qAB = buildAnnotationLines(makeDiagReport([...prefix, diagSpace, diagNewline, suffix]));
    const qBA = buildAnnotationLines(makeDiagReport([...prefix, diagNewline, diagSpace, suffix]));
    assert.deepEqual(qAB, qBA);
    assert.equal(qAB.length, 10);
    assert.equal(
      qAB[8],
      "::error file=package-lock.json,title=lockdiff-guard%3A E_TIE::one two (entry: node_modules/pkg)",
    );
    assert.equal(
      qAB[9],
      "::error title=lockdiff-guard%3A overflow::...and 2 more items — see Job Summary",
    );
  });

  it("Issue #3: enforces MAX_SCALAR_BYTES after encoding single quotes in redactEmbeddedUrls", () => {
    const origin = "https://example.org/";
    const exactOk = `${origin}${"a".repeat(MAX_SCALAR_BYTES - 23)}'`;
    const exactOkOut = redactEmbeddedUrls(exactOk);
    assert.equal(exactOkOut.endsWith("%27"), true);
    assert.equal(Buffer.byteLength(exactOkOut, "utf8"), MAX_SCALAR_BYTES);
    assert.equal(redactEmbeddedUrls(exactOkOut), exactOkOut);

    const overOne = `${origin}${"a".repeat(MAX_SCALAR_BYTES - 22)}'`;
    const overOneOut = redactEmbeddedUrls(overOne);
    assert.equal(overOneOut, "<invalid-url>");
    assert.equal(redactEmbeddedUrls(overOneOut), overOneOut);

    const quoteBomb = `${origin}${"'".repeat(500_000)}?token=SECRET`;
    const quoteBombOut = redactEmbeddedUrls(quoteBomb);
    assert.equal(quoteBombOut, "<invalid-url>");
    assert.equal(quoteBombOut.includes("SECRET"), false);
    assert.ok(Buffer.byteLength(quoteBombOut, "utf8") <= MAX_SCALAR_BYTES);

    const preRedactedOk = `${origin}${"a".repeat(MAX_SCALAR_BYTES - 34)}'?<redacted>`;
    const preRedactedOkOut = redactEmbeddedUrls(preRedactedOk);
    assert.equal(preRedactedOkOut.endsWith("%27?<redacted>"), true);
    assert.equal(Buffer.byteLength(preRedactedOkOut, "utf8"), MAX_SCALAR_BYTES);
    assert.equal(redactEmbeddedUrls(preRedactedOkOut), preRedactedOkOut);

    const preRedactedOver = `${origin}${"a".repeat(MAX_SCALAR_BYTES - 33)}'?<redacted>`;
    const preRedactedOverOut = redactEmbeddedUrls(preRedactedOver);
    assert.equal(preRedactedOverOut, "<invalid-url>");

    const opaqueOver = `${origin}${"a".repeat(MAX_SCALAR_BYTES - 33)}'?OPAQUE_SECRET`;
    const opaqueOverOut = redactEmbeddedUrls(opaqueOver);
    assert.equal(opaqueOverOut, "<invalid-url>");
    assert.equal(opaqueOverOut.includes("OPAQUE_SECRET"), false);
  });
});
