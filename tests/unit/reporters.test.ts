import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type {
  CandidateFinding,
  Diagnostic,
  FailOnLevel,
  Finding,
  ScanReport,
  ScannedFile,
  Severity,
} from "../../src/core/model.js";
import { DEFAULT_OFFLINE_SCOPE, runScan } from "../../src/core/scan.js";
import {
  MAX_ANNOTATIONS_PER_LEVEL,
  MAX_ITEMS_BEFORE_OVERFLOW,
  buildAnnotationLines,
  formatAnnotations,
} from "../../src/reporters/annotations.js";
import { formatJsonReport, toScanReportJsonV1 } from "../../src/reporters/json.js";
import {
  MAX_MARKDOWN_BYTES,
  formatMarkdownReport,
} from "../../src/reporters/markdown.js";
import {
  TERMINAL_MAX_WIDTH,
  formatTerminalReport,
} from "../../src/reporters/terminal.js";

const BASE_COMMIT = "1111111111111111111111111111111111111111";
const HEAD_COMMIT = "2222222222222222222222222222222222222222";
const SHA_A = `sha512-${"A".repeat(86)}==`;
const SHA_B = `sha512-${"B".repeat(86)}==`;
const SHA_C = `sha512-${"C".repeat(86)}==`;
const SHA_D = `sha512-${"D".repeat(86)}==`;

const GOLDEN_DIR = path.join(process.cwd(), "tests", "fixtures", "golden");
const PR_COMMENT_MARKER = "<!-- lockdiff-guard:report:v1 -->";
const FORBIDDEN_CLAIMS = [
  "All dependencies are safe",
  "Malicious postinstall detected",
  "Package hijacked",
] as const;
const EMOJI_RE = /\p{Extended_Pictographic}/u;

function loadGoldenFixture(filename: string): string {
  return readFileSync(path.join(GOLDEN_DIR, filename), "utf8").replaceAll("\r\n", "\n");
}

function hasLoneSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= text.length) return true;
      const next = text.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function npmLock(packages: Record<string, unknown>): string {
  return JSON.stringify(
    {
      name: "example-app",
      lockfileVersion: 3,
      packages: {
        "": { name: "example-app", version: "1.0.0" },
        ...packages,
      },
    },
    null,
    2,
  );
}

function buildPassReport(): ScanReport {
  return runScan(
    {
      baseCommit: BASE_COMMIT,
      headCommit: HEAD_COMMIT,
      targets: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: npmLock({
            "node_modules/lodash": {
              version: "4.17.20",
              resolved: "https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz",
              integrity: SHA_A,
            },
          }),
          headText: npmLock({
            "node_modules/lodash": {
              version: "4.17.21",
              resolved: "https://registry.npmjs.org/lodash/-/lodash-4.17.21.tgz",
              integrity: SHA_B,
            },
          }),
        },
      ],
    },
    { toolVersion: "0.1.0", failOn: "high" },
  );
}

function buildBlockReport(): ScanReport {
  return runScan(
    {
      baseCommit: BASE_COMMIT,
      headCommit: HEAD_COMMIT,
      ignoredFileCount: 1,
      files: [
        {
          path: "fixtures/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
      ],
      targets: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: npmLock({
            "node_modules/esbuild": {
              version: "0.24.0",
              resolved: "https://registry.npmjs.org/esbuild/-/esbuild-0.24.0.tgz",
              integrity: SHA_A,
            },
            "node_modules/internal-ui": {
              version: "1.0.0",
              resolved: "https://registry.npmjs.org/internal-ui/-/internal-ui-1.0.0.tgz",
              integrity: SHA_B,
            },
          }),
          headText: npmLock({
            "node_modules/esbuild": {
              version: "0.24.1",
              resolved: "https://registry.npmjs.org/esbuild/-/esbuild-0.24.1.tgz",
              integrity: SHA_C,
              hasInstallScript: true,
            },
            "node_modules/internal-ui": {
              version: "2.0.0",
              resolved: "https://packages.internal.example/internal-ui/-/internal-ui-2.0.0.tgz",
              integrity: SHA_D,
            },
            "node_modules/sharp": {
              version: "0.33.5",
              resolved: "https://registry.npmjs.org/sharp/-/sharp-0.33.5.tgz",
              integrity: SHA_B,
              hasInstallScript: true,
            },
            "node_modules/helper-cli": {
              version: "1.2.0",
              resolved: "https://registry.npmjs.org/helper-cli/-/helper-cli-1.2.0.tgz",
              integrity: SHA_A,
              bin: { "helper-cli": "bin/cli.js" },
            },
            "node_modules/fast-json": {
              name: "json-stable-stringify",
              version: "1.1.1",
              resolved: "https://registry.npmjs.org/json-stable-stringify/-/json-stable-stringify-1.1.1.tgz",
              integrity: SHA_C,
            },
          }),
        },
        {
          path: "pnpm-workspace.yaml",
          role: "policy",
          format: "pnpm-workspace",
          changeKind: "diff",
          baseText: "packages:\n  - packages/*\ndangerouslyAllowAllBuilds: false\n",
          headText: "packages:\n  - packages/*\ndangerouslyAllowAllBuilds: true\n",
        },
      ],
    },
    {
      toolVersion: "0.1.0",
      failOn: "high",
      allowHosts: ["packages.internal.example"],
      ignoreRules: ["LD030"],
      ignorePaths: ["fixtures/**"],
    },
  );
}

function buildIncompleteBlockingReport(): ScanReport {
  return runScan(
    {
      baseCommit: BASE_COMMIT,
      headCommit: HEAD_COMMIT,
      targets: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: npmLock({
            "node_modules/esbuild": {
              version: "0.24.0",
              resolved: "https://registry.npmjs.org/esbuild/-/esbuild-0.24.0.tgz",
              integrity: SHA_A,
            },
          }),
          headText: npmLock({
            "node_modules/esbuild": {
              version: "0.24.1",
              resolved: "https://registry.npmjs.org/esbuild/-/esbuild-0.24.1.tgz",
              integrity: SHA_B,
              hasInstallScript: true,
            },
          }),
        },
        {
          path: "pnpm-lock.yaml",
          role: "lockfile",
          format: "pnpm-v9",
          changeKind: "diff",
          baseText: "lockfileVersion: '9.0'\npackages: {}\n",
          headText: "lockfileVersion: '9.0'\npackages: [unclosed\n",
        },
      ],
    },
    { toolVersion: "0.1.0", failOn: "high" },
  );
}

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    ruleId: "LD001",
    severity: "high",
    file: "package-lock.json",
    subject: "pkg@1.0.0",
    entryKey: "node_modules/pkg",
    before: "absent",
    after: "true",
    message: "Install script flag appeared on existing package",
    action: "Review the package lifecycle script changes before approving.",
    ...overrides,
  };
}

function makeDiagnostic(overrides: Partial<Diagnostic> = {}): Diagnostic {
  return {
    level: "error",
    code: "PARSE_YAML_SYNTAX",
    file: "pnpm-lock.yaml",
    entryKey: null,
    message: "Invalid YAML syntax",
    ...overrides,
  };
}

function makeSyntheticReport(overrides: Partial<ScanReport> = {}): ScanReport {
  const failOn: FailOnLevel = overrides.failOn ?? "high";
  const findings = overrides.findings ?? [];
  const diagnostics = overrides.diagnostics ?? [];
  const files: readonly ScannedFile[] = overrides.files ?? [];
  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    info: 0,
  };
  let blockingCount = 0;
  let warningCount = 0;
  for (const f of findings) {
    bySeverity[f.severity] += 1;
    const isBlocking =
      failOn === "medium"
        ? f.severity !== "info"
        : failOn === "high"
          ? f.severity === "critical" || f.severity === "high"
          : failOn === "critical"
            ? f.severity === "critical"
            : false;
    if (isBlocking) blockingCount += 1;
    else if (f.severity !== "info") warningCount += 1;
  }
  const diagnosticErrorCount = diagnostics.filter((d) => d.level === "error").length;
  const status = overrides.status ?? (diagnosticErrorCount > 0 ? "incomplete" : "complete");
  const decision =
    overrides.decision ??
    (status === "incomplete" ? "error" : blockingCount > 0 ? "block" : "pass");

  return {
    toolVersion: overrides.toolVersion ?? "0.1.0",
    baseCommit: overrides.baseCommit === undefined ? BASE_COMMIT : overrides.baseCommit,
    headCommit: overrides.headCommit === undefined ? HEAD_COMMIT : overrides.headCommit,
    status,
    decision,
    failOn,
    summary: overrides.summary ?? {
      blockingCount,
      warningCount,
      diagnosticErrorCount,
      bySeverity,
    },
    files,
    findings,
    diagnostics,
    suppressions: overrides.suppressions ?? {
      allowHosts: [],
      ignorePaths: [],
      ignoreRules: [],
      suppressedFindingCount: 0,
      ignoredFileCount: 0,
    },
    offlineScope: overrides.offlineScope ?? DEFAULT_OFFLINE_SCOPE,
  };
}

function assertCleanPublicOutput(text: string, label: string): void {
  assert.equal(text.includes("\r"), false, `${label}: must contain zero CR characters`);
  assert.equal(text.includes("\u00b7"), false, `${label}: must contain zero middle-dots`);
  assert.equal(text.includes("\x1b"), false, `${label}: must contain zero ANSI escape codes`);
  assert.equal(EMOJI_RE.test(text), false, `${label}: must contain zero decorative emoji`);
  assert.equal(
    text.includes(PR_COMMENT_MARKER),
    false,
    `${label}: must not include PR comment marker`,
  );
  for (const claim of FORBIDDEN_CLAIMS) {
    assert.equal(
      text.includes(claim),
      false,
      `${label}: must not include forbidden claim "${claim}"`,
    );
  }
}

describe("reporters golden fixtures", () => {
  const passReport = buildPassReport();
  const blockReport = buildBlockReport();
  const incompleteBlockingReport = buildIncompleteBlockingReport();

  it("produces expected semantic preconditions via real runScan calls", () => {
    assert.equal(passReport.status, "complete");
    assert.equal(passReport.decision, "pass");
    assert.equal(passReport.findings.length, 0);
    assert.equal(passReport.diagnostics.length, 0);

    assert.equal(blockReport.status, "complete");
    assert.equal(blockReport.decision, "block");
    assert.ok(blockReport.summary.blockingCount > 0);
    assert.ok(blockReport.summary.warningCount > 0);
    assert.ok(blockReport.summary.bySeverity.info > 0);
    assert.ok(blockReport.suppressions.suppressedFindingCount > 0);
    assert.ok(blockReport.suppressions.ignoredFileCount > 0);

    assert.equal(incompleteBlockingReport.status, "incomplete");
    assert.equal(incompleteBlockingReport.decision, "error");
    assert.ok(incompleteBlockingReport.summary.diagnosticErrorCount > 0);
    assert.ok(incompleteBlockingReport.summary.blockingCount > 0);
  });

  const cases = [
    { name: "pass", report: passReport },
    { name: "block", report: blockReport },
    { name: "incomplete-blocking", report: incompleteBlockingReport },
  ] as const;

  for (const { name, report } of cases) {
    it(`matches golden fixtures byte-for-byte for ${name} (.txt, .md, .json)`, () => {
      const txt = formatTerminalReport(report);
      const md = formatMarkdownReport(report);
      const json = formatJsonReport(report);

      assert.equal(txt.includes("\r"), false);
      assert.equal(md.includes("\r"), false);
      assert.equal(json.includes("\r"), false);

      assert.equal(txt, loadGoldenFixture(`${name}.txt`));
      assert.equal(md, loadGoldenFixture(`${name}.md`));
      assert.equal(json, loadGoldenFixture(`${name}.json`));
    });
  }
});

describe("terminal reporter invariants", () => {
  it("keeps every line <= TERMINAL_MAX_WIDTH across golden scenarios and honest wording", () => {
    const pass = formatTerminalReport(buildPassReport());
    const block = formatTerminalReport(buildBlockReport());
    const incomplete = formatTerminalReport(buildIncompleteBlockingReport());

    for (const [label, out] of [
      ["pass", pass],
      ["block", block],
      ["incomplete-blocking", incomplete],
    ] as const) {
      assertCleanPublicOutput(out, `terminal:${label}`);
      assert.ok(out.endsWith("\n"));
      const lines = out.slice(0, -1).split("\n");
      for (let i = 0; i < lines.length; i += 1) {
        assert.ok(
          lines[i]!.length <= TERMINAL_MAX_WIDTH,
          `${label} line ${i + 1} exceeds ${TERMINAL_MAX_WIDTH}: len=${lines[i]!.length}`,
        );
      }
    }

    assert.ok(pass.includes("No risky structural or policy changes found."));

    const diagIdx = incomplete.indexOf("Diagnostics (");
    const findingsIdx = incomplete.indexOf("Findings (");
    assert.ok(diagIdx !== -1 && findingsIdx !== -1 && diagIdx < findingsIdx);
  });

  it("wraps extreme unbreakable strings, CJK, and 4-byte emoji without lone surrogates", () => {
    const longSri = `sha512-${"A".repeat(200)}==`;
    const longUrl = `https://registry.example.org/${"segment/".repeat(26)}pkg-1.0.0.tgz`;
    const longPkg = `${"very-long-package-name-".repeat(9)}end`;
    const cjkAndEmoji = `${"漢字".repeat(55)}${"😀🚀".repeat(55)}`;

    const report = makeSyntheticReport({
      findings: [
        makeFinding({
          subject: longPkg,
          entryKey: `node_modules/${longPkg}`,
          before: longSri,
          after: longUrl,
          message: `Detail ${cjkAndEmoji}`,
          action: `Inspect ${longUrl} and ${cjkAndEmoji}`,
        }),
      ],
      diagnostics: [
        makeDiagnostic({
          file: `packages/${"dir/".repeat(50)}pnpm-lock.yaml`,
          entryKey: cjkAndEmoji,
          message: longSri,
        }),
      ],
    });

    const out = formatTerminalReport(report);
    assert.equal(out.includes("\r"), false);
    assert.equal(out.includes("\x1b"), false);
    assert.equal(hasLoneSurrogate(out), false, "must never produce lone surrogates");

    const lines = out.slice(0, -1).split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      assert.ok(
        lines[i]!.length <= TERMINAL_MAX_WIDTH,
        `wrapped line ${i + 1} exceeds ${TERMINAL_MAX_WIDTH}: len=${lines[i]!.length}`,
      );
      assert.equal(hasLoneSurrogate(lines[i]!), false, `line ${i + 1} has lone surrogate`);
    }
  });

  it("renders unavailable commits and honest variants for warning-only pass and error-only incomplete", () => {
    const warningPass = makeSyntheticReport({
      baseCommit: null,
      headCommit: null,
      failOn: "high",
      findings: [makeFinding({ severity: "medium", ruleId: "LD002" })],
    });
    const outPass = formatTerminalReport(warningPass);
    assert.ok(outPass.includes("Commits: unavailable -> unavailable"));
    assert.ok(outPass.includes("No blocking changes found; 1 warning(s), 0 info."));

    const errorOnly = makeSyntheticReport({
      baseCommit: null,
      headCommit: null,
      diagnostics: [makeDiagnostic({ file: null, entryKey: null })],
    });
    const outErr = formatTerminalReport(errorOnly);
    assert.ok(outErr.includes("1 error diagnostic(s); scan incomplete."));
    assert.ok(outErr.includes("Exit code: 2 (error, status: incomplete, fail-on: high)"));
  });

  it("preserves exact leading and consecutive literal spaces while enforcing line width and no trailing spaces", () => {
    const report = makeSyntheticReport({
      findings: [
        makeFinding({
          file: "a  b/package-lock.json",
          entryKey: "  leading/pkg",
          before: "alpha  beta",
          after: "gamma   delta",
          message: "Double  space literal preserved",
        }),
      ],
    });

    const out = formatTerminalReport(report);
    assert.ok(out.includes("  File: a  b/package-lock.json\n"));
    assert.ok(out.includes("  Entry:   leading/pkg\n"));
    assert.ok(out.includes("  Change: alpha  beta -> gamma   delta\n"));
    assert.ok(out.includes("  Why: Double  space literal preserved\n"));

    const lines = out.slice(0, -1).split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      assert.ok(
        lines[i]!.length <= TERMINAL_MAX_WIDTH,
        `line ${i + 1} exceeds ${TERMINAL_MAX_WIDTH}: len=${lines[i]!.length}`,
      );
      assert.equal(lines[i]!.endsWith(" "), false, `line ${i + 1} has trailing space`);
    }
  });

  it("preserves leading literal spaces when the first word wraps and respects surrogate pairs (P2-3)", () => {
    const wrappedReport = makeSyntheticReport({
      findings: [
        makeFinding({
          file: `  ${"a".repeat(71)}`,
        }),
      ],
    });

    const wrappedOut = formatTerminalReport(wrappedReport);
    const wrappedLines = wrappedOut.slice(0, -1).split("\n");
    const fileIdx = wrappedLines.findIndex((l) => l.startsWith("  File: "));
    assert.ok(fileIdx !== -1);
    assert.equal(wrappedLines[fileIdx], `  File:   ${"a".repeat(69)}`);
    assert.equal(wrappedLines[fileIdx]!.length, 79);
    assert.equal(wrappedLines[fileIdx + 1], "        aa");

    for (let i = 0; i < wrappedLines.length; i += 1) {
      assert.ok(
        wrappedLines[i]!.length <= TERMINAL_MAX_WIDTH,
        `wrapped line ${i + 1} exceeds ${TERMINAL_MAX_WIDTH}: len=${wrappedLines[i]!.length}`,
      );
      assert.equal(
        wrappedLines[i]!.endsWith(" "),
        false,
        `wrapped line ${i + 1} has trailing space`,
      );
    }

    const emojiReport = makeSyntheticReport({
      findings: [
        makeFinding({
          file: `  ${"a".repeat(68)}😀b`,
        }),
      ],
    });

    const emojiOut = formatTerminalReport(emojiReport);
    assert.equal(hasLoneSurrogate(emojiOut), false, "must never split surrogate pair");
    const emojiLines = emojiOut.slice(0, -1).split("\n");
    const emojiFileIdx = emojiLines.findIndex((l) => l.startsWith("  File: "));
    assert.ok(emojiFileIdx !== -1);
    assert.equal(emojiLines[emojiFileIdx], `  File:   ${"a".repeat(68)}`);
    assert.equal(emojiLines[emojiFileIdx + 1], "        😀b");

    for (let i = 0; i < emojiLines.length; i += 1) {
      assert.ok(
        emojiLines[i]!.length <= TERMINAL_MAX_WIDTH,
        `emoji line ${i + 1} exceeds ${TERMINAL_MAX_WIDTH}: len=${emojiLines[i]!.length}`,
      );
      assert.equal(
        emojiLines[i]!.endsWith(" "),
        false,
        `emoji line ${i + 1} has trailing space`,
      );
    }
  });
});

describe("JSON v1 reporter invariants", () => {
  const EXPECTED_ROOT_KEYS = [
    "baseCommit",
    "decision",
    "diagnostics",
    "failOn",
    "files",
    "findings",
    "headCommit",
    "mode",
    "offlineScope",
    "schemaVersion",
    "status",
    "summary",
    "suppressions",
    "toolVersion",
  ];
  const EXPECTED_SUMMARY_KEYS = [
    "blockingCount",
    "bySeverity",
    "diagnosticErrorCount",
    "warningCount",
  ];
  const EXPECTED_SEVERITY_KEYS = ["critical", "high", "info", "medium"];
  const EXPECTED_FILE_KEYS = ["changeKind", "format", "path", "role"];
  const EXPECTED_FINDING_KEYS = [
    "action",
    "after",
    "before",
    "entryKey",
    "file",
    "message",
    "ruleId",
    "severity",
    "subject",
  ];
  const EXPECTED_DIAGNOSTIC_KEYS = ["code", "entryKey", "file", "level", "message"];
  const EXPECTED_SUPPRESSION_KEYS = [
    "allowHosts",
    "ignorePaths",
    "ignoreRules",
    "ignoredFileCount",
    "suppressedFindingCount",
  ];
  const EXPECTED_OFFLINE_SCOPE_KEYS = ["npmV3", "pnpmV9", "provenanceAndCve"];

  it("enforces exact key sets and strips CandidateFinding internal fields", () => {
    const candidateWithInternalFields: CandidateFinding = {
      ...makeFinding(),
      changeKey: "internal-change-key",
      allowHostTarget: "packages.internal.example:443",
    };

    const report = makeSyntheticReport({
      files: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
        },
      ],
      findings: [candidateWithInternalFields as Finding],
      diagnostics: [makeDiagnostic()],
    });

    const jsonText = formatJsonReport(report);
    assert.equal(jsonText.includes("\r"), false);
    assert.equal(jsonText.includes("changeKey"), false);
    assert.equal(jsonText.includes("allowHostTarget"), false);

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    assert.equal(parsed.schemaVersion, "1.0");
    assert.equal(parsed.mode, "offline");
    assert.deepEqual(Object.keys(parsed).sort(), EXPECTED_ROOT_KEYS);

    const summary = parsed.summary as Record<string, unknown>;
    assert.deepEqual(Object.keys(summary).sort(), EXPECTED_SUMMARY_KEYS);
    assert.deepEqual(
      Object.keys(summary.bySeverity as Record<string, unknown>).sort(),
      EXPECTED_SEVERITY_KEYS,
    );

    const files = parsed.files as Array<Record<string, unknown>>;
    assert.equal(files.length, 1);
    assert.deepEqual(Object.keys(files[0]!).sort(), EXPECTED_FILE_KEYS);

    const findings = parsed.findings as Array<Record<string, unknown>>;
    assert.equal(findings.length, 1);
    assert.deepEqual(Object.keys(findings[0]!).sort(), EXPECTED_FINDING_KEYS);
    assert.equal("changeKey" in findings[0]!, false);
    assert.equal("allowHostTarget" in findings[0]!, false);

    const diagnostics = parsed.diagnostics as Array<Record<string, unknown>>;
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(Object.keys(diagnostics[0]!).sort(), EXPECTED_DIAGNOSTIC_KEYS);

    assert.deepEqual(
      Object.keys(parsed.suppressions as Record<string, unknown>).sort(),
      EXPECTED_SUPPRESSION_KEYS,
    );
    assert.deepEqual(
      Object.keys(parsed.offlineScope as Record<string, unknown>).sort(),
      EXPECTED_OFFLINE_SCOPE_KEYS,
    );

    // Direct object helper matches parsed JSON text
    assert.deepEqual(toScanReportJsonV1(report), parsed);
  });

  it("sorts arrays in deterministic code-point order ('Z' before 'a')", () => {
    const report = makeSyntheticReport({
      files: [
        { path: "a/package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
        { path: "Z/package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
        { path: "b/pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9", changeKind: "diff" },
      ],
      findings: [
        makeFinding({ severity: "high", file: "a/package-lock.json", ruleId: "LD001", subject: "a-pkg" }),
        makeFinding({ severity: "high", file: "Z/package-lock.json", ruleId: "LD001", subject: "Z-pkg" }),
        makeFinding({ severity: "critical", file: "z/pnpm-workspace.yaml", ruleId: "LD006", subject: "dangerouslyAllowAllBuilds" }),
      ],
      diagnostics: [
        makeDiagnostic({ level: "info", code: "INFO_Z", file: "a", entryKey: null }),
        makeDiagnostic({ level: "error", code: "ERR_a", file: "a", entryKey: null }),
        makeDiagnostic({ level: "error", code: "ERR_Z", file: "a", entryKey: null }),
      ],
      suppressions: {
        allowHosts: ["a.example:443", "Z.example:443"],
        ignorePaths: ["a/**", "Z/**"],
        ignoreRules: ["LD041", "LD001"],
        suppressedFindingCount: 0,
        ignoredFileCount: 0,
      },
    });

    const out = toScanReportJsonV1(report);
    assert.deepEqual(
      out.files.map((f) => f.path),
      ["Z/package-lock.json", "a/package-lock.json", "b/pnpm-lock.yaml"],
    );
    assert.deepEqual(
      out.findings.map((f) => `${f.severity}:${f.file}`),
      ["critical:z/pnpm-workspace.yaml", "high:Z/package-lock.json", "high:a/package-lock.json"],
    );
    assert.deepEqual(
      out.diagnostics.map((d) => `${d.level}:${d.code}`),
      ["error:ERR_Z", "error:ERR_a", "info:INFO_Z"],
    );
    assert.deepEqual(out.suppressions.allowHosts, ["Z.example:443", "a.example:443"]);
    assert.deepEqual(out.suppressions.ignorePaths, ["Z/**", "a/**"]);
    assert.deepEqual(out.suppressions.ignoreRules, ["LD001", "LD041"]);
  });

  it("emits valid JSON for pass, block, and incomplete with null commits", () => {
    const nullIncomplete = makeSyntheticReport({
      baseCommit: null,
      headCommit: null,
      diagnostics: [makeDiagnostic({ file: null, entryKey: null })],
    });
    for (const report of [buildPassReport(), buildBlockReport(), nullIncomplete]) {
      const text = formatJsonReport(report);
      const parsed = JSON.parse(text) as { schemaVersion: string; mode: string };
      assert.equal(parsed.schemaVersion, "1.0");
      assert.equal(parsed.mode, "offline");
    }
    const parsedNull = JSON.parse(formatJsonReport(nullIncomplete)) as {
      baseCommit: string | null;
      headCommit: string | null;
      status: string;
      decision: string;
    };
    assert.equal(parsedNull.baseCommit, null);
    assert.equal(parsedNull.headCommit, null);
    assert.equal(parsedNull.status, "incomplete");
    assert.equal(parsedNull.decision, "error");
  });
});

describe("markdown reporter invariants", () => {
  it("places headline, Offline Scope, and Suppressions before Diagnostics and Findings", () => {
    const incomplete = formatMarkdownReport(buildIncompleteBlockingReport());
    assertCleanPublicOutput(incomplete, "markdown:incomplete-blocking");

    const headlineIdx = incomplete.indexOf("## lockdiff-guard: INCOMPLETE");
    const scopeIdx = incomplete.indexOf("### Offline Scope");
    const suppressionsIdx = incomplete.indexOf("### Suppressions");
    const diagIdx = incomplete.indexOf("### Diagnostics");
    const findingsIdx = incomplete.indexOf("### Findings");

    assert.ok(headlineIdx !== -1);
    assert.ok(scopeIdx > headlineIdx);
    assert.ok(suppressionsIdx > scopeIdx);
    assert.ok(diagIdx > suppressionsIdx);
    assert.ok(findingsIdx > diagIdx);

    const pass = formatMarkdownReport(buildPassReport());
    const block = formatMarkdownReport(buildBlockReport());
    assertCleanPublicOutput(pass, "markdown:pass");
    assertCleanPublicOutput(block, "markdown:block");
  });

  it("enforces strict < MAX_MARKDOWN_BYTES and tight custom maxBytes with exact omitted counts", () => {
    const largeFindings = Array.from({ length: 30 }, (_, i) =>
      makeFinding({
        subject: `pkg-${String(i).padStart(2, "0")}@1.0.0`,
        entryKey: `node_modules/pkg-${String(i).padStart(2, "0")}`,
        message: "Install script flag appeared on existing package with extended description text",
      }),
    );
    const largeDiagnostics = Array.from({ length: 5 }, (_, i) =>
      makeDiagnostic({
        code: `PARSE_ERR_${String(i).padStart(2, "0")}`,
        file: `packages/app-${i}/pnpm-lock.yaml`,
      }),
    );
    const largeFiles: ScannedFile[] = Array.from({ length: 5 }, (_, i) => ({
      path: `packages/app-${i}/pnpm-lock.yaml`,
      role: "lockfile",
      format: "pnpm-v9",
      changeKind: "diff",
    }));

    const report = makeSyntheticReport({
      diagnostics: largeDiagnostics,
      findings: largeFindings,
      files: largeFiles,
    });

    const defaultOut = formatMarkdownReport(report);
    assert.ok(Buffer.byteLength(defaultOut, "utf8") < MAX_MARKDOWN_BYTES);

    const tight1200 = formatMarkdownReport(report, { maxBytes: 1200 });
    assert.ok(Buffer.byteLength(tight1200, "utf8") < 1200);
    assert.ok(tight1200.includes("## lockdiff-guard: INCOMPLETE"));
    assert.ok(tight1200.includes("Blocking: 30, Warnings: 0, Info: 0, Diagnostic errors: 5, Files: 5"));
    assert.ok(tight1200.includes("Summary counts and exit decision are unchanged."));

    // Verify omitted counts match actual rows omitted from the markdown output
    const diagRowsShown = (tight1200.match(/^\| error \| PARSE\\_ERR\\_/gm) ?? []).length;
    const findingRowsShown = (tight1200.match(/^\| high \| LD001 \|/gm) ?? []).length;
    const fileRowsShown = (tight1200.match(/^\| packages\/app-\d\/pnpm-lock\.yaml \| lockfile \|/gm) ?? []).length;
    const expectedOmittedDiags = largeDiagnostics.length - diagRowsShown;
    const expectedOmittedFindings = largeFindings.length - findingRowsShown;
    const expectedOmittedFiles = largeFiles.length - fileRowsShown;
    if (expectedOmittedDiags > 0) {
      assert.ok(tight1200.includes(`${expectedOmittedDiags} diagnostic(s)`));
    }
    if (expectedOmittedFindings > 0) {
      assert.ok(tight1200.includes(`${expectedOmittedFindings} finding(s)`));
    }
    if (expectedOmittedFiles > 0) {
      assert.ok(tight1200.includes(`${expectedOmittedFiles} file(s)`));
    }

    for (const cap of [256, 64, 1] as const) {
      const capped = formatMarkdownReport(report, { maxBytes: cap });
      assert.ok(
        Buffer.byteLength(capped, "utf8") < cap,
        `expected byteLength < ${cap}, got ${Buffer.byteLength(capped, "utf8")}`,
      );
      assert.equal(capped.includes("\r"), false);
      assert.equal(hasLoneSurrogate(capped), false);
    }
  });

  it("throws RangeError for invalid maxBytes options", () => {
    const report = buildPassReport();
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => formatMarkdownReport(report, { maxBytes: bad }), RangeError);
    }
  });

  it("clamps maxBytes above MAX_MARKDOWN_BYTES to the 512 KiB ceiling (P2-01)", () => {
    const block = buildBlockReport();
    const oversizedReport = makeSyntheticReport({
      ...block,
      findings: [
        makeFinding({ message: "x".repeat(530_000) }),
        ...block.findings,
      ],
    });

    const md = formatMarkdownReport(oversizedReport, { maxBytes: 600_000 });
    assert.ok(
      Buffer.byteLength(md, "utf8") < MAX_MARKDOWN_BYTES,
      `expected < ${MAX_MARKDOWN_BYTES}, got ${Buffer.byteLength(md, "utf8")}`,
    );
    assert.ok(md.includes("Truncated to stay under"));
    assert.ok(md.includes("Summary counts and exit decision are unchanged."));
  });

  it("includes exact omission notice in compact fallback for tight maxBytes (P3-01)", () => {
    const block = buildBlockReport();
    const md = formatMarkdownReport(block, { maxBytes: 512 });
    const bytes = Buffer.from(md, "utf8");
    assert.ok(bytes.byteLength < 512, `expected < 512 bytes, got ${bytes.byteLength}`);
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    assert.equal(decoded, md);
    assert.ok(md.includes("## lockdiff-guard: BLOCKED"));
    assert.ok(md.includes("blocking finding(s)"));
    assert.ok(md.includes("4 finding(s)"));
    assert.ok(md.includes("3 file(s)"));
  });

  it("escapes literal ampersands without splitting &amp; entities under tight maxBytes (P3-1)", () => {
    const report = makeSyntheticReport({
      findings: [
        makeFinding({
          subject: "lib&amp;pkg",
          message: "Literal lib&amp;pkg reference preserved",
        }),
      ],
    });

    const fullMd = formatMarkdownReport(report);
    assert.ok(fullMd.includes("| lib&amp;amp;pkg |"));
    assert.ok(fullMd.includes("| Literal lib&amp;amp;pkg reference preserved |"));

    for (let cap = 1; cap <= 900; cap += 17) {
      const md = formatMarkdownReport(report, { maxBytes: cap });
      const bytes = Buffer.from(md, "utf8");
      assert.ok(bytes.byteLength < cap, `expected < ${cap} bytes, got ${bytes.byteLength}`);
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      assert.equal(decoded, md);
      assert.equal(hasLoneSurrogate(md), false);
      // Every emitted "&" must be a complete &amp; entity (never truncated mid-entity).
      for (let i = 0; i < md.length; i += 1) {
        if (md[i] === "&") {
          assert.ok(
            md.startsWith("&amp;", i) || md.startsWith("&lt;", i) || md.startsWith("&gt;", i),
            `found split HTML entity at offset ${i} for maxBytes=${cap}: ${md.slice(i, i + 8)}`,
          );
        }
      }
    }
  });
});

describe("annotations reporter invariants", () => {
  it("prioritizes error diagnostics before blocking findings with exact 9+1 overflow", () => {
    const diagnostics = Array.from({ length: 3 }, (_, i) =>
      makeDiagnostic({ code: `DIAG_ERR_${i}`, file: `bad-${i}.yaml` }),
    );
    const findings = Array.from({ length: 12 }, (_, i) =>
      makeFinding({
        ruleId: `LD00${i < 10 ? 1 : 3}`,
        subject: `pkg-${String(i).padStart(2, "0")}`,
        file: `package-lock.json`,
        entryKey: `node_modules/pkg-${String(i).padStart(2, "0")}`,
      }),
    );

    const lines = buildAnnotationLines(makeSyntheticReport({ diagnostics, findings }));
    assert.equal(lines.length, MAX_ANNOTATIONS_PER_LEVEL);

    for (let i = 0; i < 3; i += 1) {
      assert.ok(lines[i]!.startsWith(`::error file=bad-${i}.yaml,title=lockdiff-guard%3A DIAG_ERR_${i}::`));
    }
    for (let i = 3; i < MAX_ITEMS_BEFORE_OVERFLOW; i += 1) {
      assert.ok(lines[i]!.startsWith("::error file=package-lock.json,title=lockdiff-guard%3A LD001 (high)::"));
    }
    assert.equal(
      lines[9],
      "::error title=lockdiff-guard%3A overflow::...and 6 more items — see Job Summary",
    );
  });

  it("enforces exact boundary counts N = 0, 1, 9, 10, 11, 25 for both error and warning", () => {
    for (const n of [0, 1, 9, 10, 11, 25]) {
      const errorFindings = Array.from({ length: n }, (_, i) =>
        makeFinding({ severity: "high", subject: `err-${String(i).padStart(2, "0")}` }),
      );
      const warnFindings = Array.from({ length: n }, (_, i) =>
        makeFinding({ severity: "medium", ruleId: "LD002", subject: `warn-${String(i).padStart(2, "0")}` }),
      );
      const report = makeSyntheticReport({
        failOn: "high",
        findings: [...errorFindings, ...warnFindings],
      });

      const lines = buildAnnotationLines(report);
      const errorLines = lines.filter((l) => l.startsWith("::error "));
      const warnLines = lines.filter((l) => l.startsWith("::warning "));
      const expected = Math.min(n, MAX_ANNOTATIONS_PER_LEVEL);

      assert.equal(errorLines.length, expected, `error count mismatch for N=${n}`);
      assert.equal(warnLines.length, expected, `warning count mismatch for N=${n}`);

      if (n > MAX_ANNOTATIONS_PER_LEVEL) {
        const remaining = n - MAX_ITEMS_BEFORE_OVERFLOW;
        assert.ok(
          errorLines[9]!.includes(`...and ${remaining} more items — see Job Summary`),
        );
        assert.ok(
          warnLines[9]!.includes(`...and ${remaining} more items — see Job Summary`),
        );
      } else {
        assert.equal(errorLines.some((l) => l.includes("overflow")), false);
        assert.equal(warnLines.some((l) => l.includes("overflow")), false);
      }
    }
  });

  it("omits info findings/diagnostics and handles failOn=none cleanly", () => {
    const report = makeSyntheticReport({
      failOn: "none",
      diagnostics: [
        makeDiagnostic({ level: "error", code: "PARSE_ERR", file: null, entryKey: "entries.foo" }),
        makeDiagnostic({ level: "info", code: "INFO_DIAG", file: "info.yaml" }),
      ],
      findings: [
        makeFinding({ severity: "critical", ruleId: "LD006" }),
        makeFinding({ severity: "high", ruleId: "LD001" }),
        makeFinding({ severity: "medium", ruleId: "LD002" }),
        makeFinding({ severity: "info", ruleId: "LD041" }),
      ],
    });

    const text = formatAnnotations(report);
    assert.equal(text.includes("\r"), false);
    assert.ok(text.endsWith("\n"));
    assert.equal(text.endsWith("\n\n"), false);

    const lines = text.slice(0, -1).split("\n");
    assert.equal(lines.length, 4);
    assert.equal(lines[0]!.includes("file="), false);
    assert.ok(lines[0]!.startsWith("::error title=lockdiff-guard%3A PARSE_ERR::"));
    assert.ok(lines[0]!.includes("(entry: entries.foo)"));

    for (let i = 1; i < 4; i += 1) {
      assert.ok(lines[i]!.startsWith("::warning "));
    }
    assert.equal(text.includes("LD041"), false);
    assert.equal(text.includes("INFO_DIAG"), false);
  });

  it("returns empty string when no annotations exist", () => {
    assert.equal(formatAnnotations(buildPassReport()), "");
    const infoOnly = makeSyntheticReport({
      findings: [makeFinding({ severity: "info", ruleId: "LD041" })],
      diagnostics: [makeDiagnostic({ level: "info", code: "INFO_ONLY" })],
    });
    assert.equal(formatAnnotations(infoOnly), "");
  });

  it("omits empty (entry: ) for ANSI-only entryKey and sorts ANSI-prefixed findings canonically", () => {
    const ansiOnlyDiag = makeDiagnostic({
      level: "error",
      code: "PARSE_ANSI",
      file: "bad.yaml",
      entryKey: "\x1b[31m",
      message: "Parse failed",
    });

    const diagLines = buildAnnotationLines(
      makeSyntheticReport({ diagnostics: [ansiOnlyDiag] }),
    );
    assert.equal(diagLines.length, 1);
    assert.equal(diagLines[0]!.includes("(entry:"), false);

    const findingA = makeFinding({
      severity: "high",
      ruleId: "LD001",
      file: "\x1b[31ma/package-lock.json",
      subject: "a-pkg",
    });
    const findingZ = makeFinding({
      severity: "high",
      ruleId: "LD001",
      file: "z/package-lock.json",
      subject: "z-pkg",
    });
    const sanitizedA = makeFinding({
      severity: "high",
      ruleId: "LD001",
      file: "a/package-lock.json",
      subject: "a-pkg",
    });

    const rawLines = buildAnnotationLines(
      makeSyntheticReport({ findings: [findingZ, findingA] }),
    );
    const cleanLines = buildAnnotationLines(
      makeSyntheticReport({ findings: [findingZ, sanitizedA] }),
    );
    assert.deepEqual(rawLines, cleanLines);
  });
});

describe("cross-formatter determinism", () => {
  it("produces byte-for-byte identical outputs across repeated calls on shuffled input arrays", () => {
    const base = buildBlockReport();
    const diagA = makeDiagnostic({ level: "error", code: "ERR_A", file: "a.yaml" });
    const diagB = makeDiagnostic({ level: "error", code: "ERR_B", file: "Z.yaml" });

    const forward = makeSyntheticReport({
      ...base,
      files: [...base.files],
      findings: [...base.findings],
      diagnostics: [diagA, diagB],
      suppressions: {
        ...base.suppressions,
        allowHosts: ["a.example:443", "Z.example:443"],
        ignorePaths: ["a/**", "Z/**"],
        ignoreRules: ["LD001", "LD030"],
      },
    });
    const reversed = makeSyntheticReport({
      ...base,
      files: [...base.files].reverse(),
      findings: [...base.findings].reverse(),
      diagnostics: [diagB, diagA],
      suppressions: {
        ...base.suppressions,
        allowHosts: ["Z.example:443", "a.example:443"],
        ignorePaths: ["Z/**", "a/**"],
        ignoreRules: ["LD030", "LD001"],
      },
    });

    assert.equal(formatTerminalReport(forward), formatTerminalReport(reversed));
    assert.equal(formatMarkdownReport(forward), formatMarkdownReport(reversed));
    assert.equal(formatJsonReport(forward), formatJsonReport(reversed));
    assert.equal(formatAnnotations(forward), formatAnnotations(reversed));
  });
});
