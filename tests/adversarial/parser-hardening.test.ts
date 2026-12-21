import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { Worker } from "node:worker_threads";
import {
  isSafeObject,
  parseSafeJson,
  parseSafeYaml,
  type ParseOptions,
  type SafeParseResult,
} from "../../src/adapters/parse.js";
import { MAX_DEPTH, MAX_ENTRIES, MAX_SCALAR_BYTES } from "../../src/core/limits.js";

const SENTINEL = "SECRET_PARSE_SENTINEL_9a8b7c";
const PARSE_MODULE_URL = new URL("../../src/adapters/parse.js", import.meta.url).href;
const WORKER_SCRIPT = [
  'import { parentPort, workerData } from "node:worker_threads";',
  "const { parseSafeYaml, parseSafeJson } = await import(workerData.moduleUrl);",
  'const fn = workerData.format === "json" ? parseSafeJson : parseSafeYaml;',
  'const file = workerData.format === "json" ? "worker.json" : "worker.yaml";',
  "const result = fn(workerData.source, file, workerData.parseOptions);",
  "parentPort.postMessage(workerData.summaryOnly && result.ok ? { ok: true, value: null } : result);",
].join("\n");
const WORKER_MODULE_URL = new URL(
  `data:text/javascript;base64,${Buffer.from(WORKER_SCRIPT, "utf8").toString("base64")}`,
);

type BoundedWorkerOptions = {
  readonly maxOldGenerationSizeMb?: number;
  readonly maxYoungGenerationSizeMb?: number;
  readonly parseOptions?: ParseOptions;
  readonly summaryOnly?: boolean;
};

function runInBoundedWorker(
  format: "yaml" | "json",
  source: string,
  opts?: BoundedWorkerOptions,
): Promise<SafeParseResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_MODULE_URL, {
      workerData: {
        moduleUrl: PARSE_MODULE_URL,
        format,
        source,
        parseOptions: opts?.parseOptions,
        summaryOnly: opts?.summaryOnly ?? false,
      },
      resourceLimits: {
        maxOldGenerationSizeMb: opts?.maxOldGenerationSizeMb ?? 64,
        maxYoungGenerationSizeMb: opts?.maxYoungGenerationSizeMb ?? 8,
      },
    });
    let message: SafeParseResult | undefined;
    let workerError: Error | undefined;
    worker.once("message", (msg: SafeParseResult) => {
      message = msg;
    });
    worker.once("error", (err) => {
      workerError = err;
    });
    worker.once("exit", (code) => {
      if (workerError !== undefined) {
        reject(workerError);
      } else if (code !== 0) {
        reject(new Error(`Worker exited unexpectedly with code ${code}`));
      } else if (message === undefined) {
        reject(new Error("Worker exited cleanly without posting a result"));
      } else {
        resolve(message);
      }
    });
  });
}

function runYamlInBoundedWorker(
  source: string,
  opts?: BoundedWorkerOptions,
): Promise<SafeParseResult> {
  return runInBoundedWorker("yaml", source, opts);
}

function runJsonInBoundedWorker(
  source: string,
  opts?: BoundedWorkerOptions,
): Promise<SafeParseResult> {
  return runInBoundedWorker("json", source, opts);
}

function runBoundedYamlWorkerInChildProcess(
  source: string,
  opts?: BoundedWorkerOptions,
): SafeParseResult {
  const childScript = [
    'import fs from "node:fs";',
    'import { Worker } from "node:worker_threads";',
    'const source = fs.readFileSync(0, "utf8");',
    "const workerScript = process.env.LD_WORKER_SCRIPT;",
    "const workerUrl = new URL(`data:text/javascript;base64,${Buffer.from(workerScript, 'utf8').toString('base64')}`);",
    "const parseOptions = process.env.LD_PARSE_OPTIONS ? JSON.parse(process.env.LD_PARSE_OPTIONS) : undefined;",
    "const worker = new Worker(workerUrl, {",
    "  workerData: {",
    "    moduleUrl: process.env.LD_PARSE_URL,",
    '    format: "yaml",',
    "    source,",
    "    parseOptions,",
    '    summaryOnly: process.env.LD_SUMMARY_ONLY === "1",',
    "  },",
    "  resourceLimits: {",
    "    maxOldGenerationSizeMb: Number(process.env.LD_MAX_OLD_MB ?? 64),",
    "    maxYoungGenerationSizeMb: Number(process.env.LD_MAX_YOUNG_MB ?? 8),",
    "  },",
    "});",
    "let message;",
    "let workerError;",
    'worker.once("message", (msg) => { message = msg; });',
    'worker.once("error", (err) => { workerError = err; });',
    'worker.once("exit", (code) => {',
    "  if (workerError !== undefined) { process.stderr.write(String(workerError)); process.exit(2); }",
    "  if (code !== 0 || message === undefined) { process.exit(code || 3); }",
    "  process.stdout.write(JSON.stringify(message));",
    "});",
  ].join("\n");

  const res = spawnSync(process.execPath, ["--input-type=module", "-e", childScript], {
    input: source,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      LD_PARSE_URL: PARSE_MODULE_URL,
      LD_WORKER_SCRIPT: WORKER_SCRIPT,
      LD_PARSE_OPTIONS: opts?.parseOptions !== undefined ? JSON.stringify(opts.parseOptions) : "",
      LD_SUMMARY_ONLY: opts?.summaryOnly ? "1" : "0",
      LD_MAX_OLD_MB: String(opts?.maxOldGenerationSizeMb ?? 64),
      LD_MAX_YOUNG_MB: String(opts?.maxYoungGenerationSizeMb ?? 8),
    },
  });
  assert.equal(res.error, undefined, `Child process error: ${String(res.error)}`);
  assert.equal(res.signal, null, `Child process killed by signal ${String(res.signal)}`);
  assert.equal(res.status, 0, `Child process exited with status ${String(res.status)}: ${res.stderr}`);
  return JSON.parse(res.stdout) as SafeParseResult;
}

function assertDiagnosticError(result: SafeParseResult, expectedCode: string): void {
  assert.equal(result.ok, false, `Expected failure (${expectedCode}), got ok=true`);
  if (!result.ok) {
    assert.equal(result.diagnostic.level, "error");
    assert.equal(result.diagnostic.code, expectedCode);
    assert.equal(result.diagnostic.entryKey, null);
    assert.equal(
      result.diagnostic.message.includes(SENTINEL),
      false,
      "Diagnostic message must never leak raw input sentinel",
    );
  }
}

function buildNestedJsonObject(depth: number): string {
  return `${'{"a":'.repeat(depth)}1${"}".repeat(depth)}`;
}

function buildNestedJsonArray(depth: number): string {
  return `${"[".repeat(depth)}1${"]".repeat(depth)}`;
}

function buildNestedYamlBlockMap(depth: number): string {
  let out = "";
  for (let i = 0; i < depth; i += 1) {
    out += `${"  ".repeat(i)}a:`;
    out += i === depth - 1 ? " 1\n" : "\n";
  }
  return out;
}

function buildNestedYamlBlockSeq(depth: number): string {
  return `${"- ".repeat(depth)}1\n`;
}

function buildFlatJsonObject(count: number): string {
  const parts = new Array<string>(count);
  for (let i = 0; i < count; i += 1) {
    parts[i] = `"k${i}":${i}`;
  }
  return `{${parts.join(",")}}`;
}

function buildFlatJsonArray(count: number): string {
  const parts = new Array<string>(count);
  for (let i = 0; i < count; i += 1) {
    parts[i] = String(i);
  }
  return `[${parts.join(",")}]`;
}

function buildFlatYamlMap(count: number): string {
  const parts = new Array<string>(count);
  for (let i = 0; i < count; i += 1) {
    parts[i] = `k${i}: ${i}`;
  }
  return `${parts.join("\n")}\n`;
}

function buildFlatYamlSeq(count: number): string {
  const parts = new Array<string>(count);
  for (let i = 0; i < count; i += 1) {
    parts[i] = `- ${i}`;
  }
  return `${parts.join("\n")}\n`;
}

describe("isSafeObject", () => {
  it("accepts only null-prototype non-array objects", () => {
    assert.equal(isSafeObject(Object.create(null)), true);
    assert.equal(isSafeObject({}), false);
    assert.equal(isSafeObject([]), false);
    assert.equal(isSafeObject(null), false);
    assert.equal(isSafeObject(undefined), false);
    assert.equal(isSafeObject("str"), false);
    assert.equal(isSafeObject(42), false);
    assert.equal(isSafeObject(true), false);
    assert.equal(isSafeObject(new Map()), false);
  });
});

describe("parseSafeJson: T-PARSER-01 hardening", () => {
  it("rejects duplicate keys including escaped, surrogate-pair, __proto__, and nested duplicates", () => {
    const cases = [
      '{"a":1,"a":2}',
      '{"\\u0061":1,"a":2}',
      '{"\\uD83D\\uDE00":1,"😀":2}',
      '{"__proto__":1,"__proto__":2}',
      '{"x":{"k":1,"k":2}}',
      '{"\\u005f\\u005fproto__":{"a":1},"__proto__":{"b":2}}',
    ];
    for (const input of cases) {
      assertDiagnosticError(parseSafeJson(input, "dup.json"), "PARSE_DUPLICATE_KEY");
    }
  });

  it("materializes null-prototype objects safely without prototype pollution", () => {
    const res = parseSafeJson(
      '{"__proto__":{"polluted":true},"constructor":"c","prototype":"p","toString":"t","hasOwnProperty":"h"}',
      "proto.json",
    );
    assert.equal(res.ok, true);
    assert.equal(({} as Record<string, unknown>)["polluted"], undefined);
    if (res.ok) {
      assert.equal(isSafeObject(res.value), true);
      assert.equal(Object.getPrototypeOf(res.value), null);
      const obj = res.value as Record<string, unknown>;
      assert.equal(Object.hasOwn(obj, "__proto__"), true);
      assert.equal(Object.hasOwn(obj, "constructor"), true);
      assert.equal(Object.hasOwn(obj, "prototype"), true);
      assert.equal(Object.hasOwn(obj, "toString"), true);
      assert.equal(Object.hasOwn(obj, "hasOwnProperty"), true);
      assert.equal(isSafeObject(obj["__proto__"]), true);
      assert.equal(Object.getPrototypeOf(obj["__proto__"]), null);
      assert.equal((obj["__proto__"] as Record<string, unknown>)["polluted"], true);
    }
  });

  it("enforces strict RFC 8259 syntax and rejects non-finite numbers", () => {
    const invalid = [
      "",
      "   ",
      '\uFEFF{"a":1}',
      '{"a":1,}',
      "[1,2,]",
      '{"a":1} // comment',
      "/* comment */ {}",
      "{'a':1}",
      "{} trailing",
      "\v{}",
      "\f{}",
      '"raw\ttab"',
      '"raw\nnewline"',
      '"raw\rreturn"',
      '"raw\x00nul"',
      '"raw\x1fctl"',
      '"bad\\a"',
      '"bad\\x41"',
      '"bad\\u123"',
      '"bad\\u123g"',
      "01",
      "-01",
      "00",
      "+1",
      ".5",
      "1.",
      "1e",
      "1e+",
      "1e-",
      "1e309",
      "-1e309",
      '{"a":1e309}',
      "tru",
      "fals",
      "nul",
      "[,1]",
      "{:1}",
      '{"a":}',
      '{"a" 1}',
    ];
    for (const input of invalid) {
      assertDiagnosticError(parseSafeJson(input, "bad.json"), "PARSE_JSON_SYNTAX");
    }
  });

  it("parses valid root primitives, escaped NUL, exponents, and CRLF/LF identically", () => {
    const prims: Array<[string, unknown]> = [
      ["null", null],
      ["true", true],
      ["false", false],
      ["0", 0],
      ["42", 42],
      ["1.5e-2", 0.015],
      ['"hi"', "hi"],
      ['"\\u0000"', "\u0000"],
      ['"\\u0041\\u00E9\\u20AC\\uD83D\\uDE00"', "Aé€😀"],
    ];
    for (const [src, expected] of prims) {
      const res = parseSafeJson(src, "prim.json");
      assert.equal(res.ok, true, `Expected valid JSON for ${src}`);
      if (res.ok) {
        assert.deepEqual(res.value, expected);
      }
    }

    const lf = parseSafeJson('{\n  "a": 1,\n  "b": [true, false, null]\n}\n', "lf.json");
    const crlf = parseSafeJson('{\r\n  "a": 1,\r\n  "b": [true, false, null]\r\n}\r\n', "crlf.json");
    assert.equal(lf.ok && crlf.ok, true);
    if (lf.ok && crlf.ok) {
      assert.deepEqual(lf.value, crlf.value);
    }
  });

  it("counts lone surrogates accurately as 3 UTF-8 bytes matching Buffer.byteLength", () => {
    const loneHigh = '"\\uD83D"'; // 3 UTF-8 bytes
    assert.equal(parseSafeJson(loneHigh, "lone.json", { maxScalarBytes: 3 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(loneHigh, "lone.json", { maxScalarBytes: 2 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );

    const highHighLow = '"\\uD83D\\uD83D\\uDE00"'; // 3 + 4 = 7 bytes
    assert.equal(Buffer.byteLength("\uD83D\uD83D\uDE00", "utf8"), 7);
    assert.equal(parseSafeJson(highHighLow, "hhl.json", { maxScalarBytes: 7 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(highHighLow, "hhl.json", { maxScalarBytes: 6 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );

    const highAscii = '"\\uD83Da"'; // 3 + 1 = 4 bytes
    assert.equal(Buffer.byteLength("\uD83Da", "utf8"), 4);
    assert.equal(parseSafeJson(highAscii, "ha.json", { maxScalarBytes: 4 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(highAscii, "ha.json", { maxScalarBytes: 3 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );

    const loneLow = '"\\uDE00"'; // 3 UTF-8 bytes
    assert.equal(parseSafeJson(loneLow, "ll.json", { maxScalarBytes: 3 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(loneLow, "ll.json", { maxScalarBytes: 2 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
  });

  it("rejects invalid ParseOptions fail-closed", () => {
    const badOptions = [
      { maxFileBytes: -1 },
      { maxFileBytes: 1.5 },
      { maxFileBytes: Number.NaN },
      { maxFileBytes: Number.POSITIVE_INFINITY },
      { maxEntries: -1 },
      { maxEntries: 1.5 },
      { maxScalarBytes: -1 },
      { maxScalarBytes: Number.NaN },
      { maxDepth: 0 },
      { maxDepth: -1 },
      { maxDepth: 1.5 },
      { maxDepth: Number.POSITIVE_INFINITY },
    ];
    for (const opts of badOptions) {
      assertDiagnosticError(parseSafeJson("{}", "opts.json", opts), "PARSE_INVALID_OPTIONS");
    }
  });
});

describe("parseSafeYaml: T-PARSER-01 hardening", () => {
  it("rejects multi-document YAML while accepting single-doc markers", () => {
    assertDiagnosticError(parseSafeYaml("---\na: 1\n---\nb: 2\n", "multi.yaml"), "PARSE_YAML_MULTI_DOC");
    assertDiagnosticError(parseSafeYaml("a: 1\n...\nb: 2\n", "multi.yaml"), "PARSE_YAML_MULTI_DOC");
    assertDiagnosticError(parseSafeYaml("---\n---\n", "multi.yaml"), "PARSE_YAML_MULTI_DOC");

    const withStart = parseSafeYaml("---\na: 1\n", "single1.yaml");
    const withEnd = parseSafeYaml("a: 1\n...\n", "single2.yaml");
    assert.equal(withStart.ok, true);
    assert.equal(withEnd.ok, true);
  });

  it("rejects aliases in value and key positions including billion-laughs bomb", () => {
    assertDiagnosticError(parseSafeYaml("a: &x 1\nb: *x\n", "alias.yaml"), "PARSE_YAML_ALIAS_DISALLOWED");
    assertDiagnosticError(parseSafeYaml("a: &x foo\n*x : 1\n", "alias-key.yaml"), "PARSE_YAML_ALIAS_DISALLOWED");
    assertDiagnosticError(parseSafeYaml("a: &x foo\n? *x\n: 1\n", "alias-ekey.yaml"), "PARSE_YAML_ALIAS_DISALLOWED");

    const bomb = [
      "a: &a [1, 1]",
      "b: &b [*a, *a]",
      "c: &c [*b, *b]",
      "d: &d [*c, *c]",
      "e: &e [*d, *d]",
      "f: &f [*e, *e]",
      "g: &g [*f, *f]",
      "h: &h [*g, *g]",
      "i: &i [*h, *h]",
      "j: &j [*i, *i]",
      "k: &k [*j, *j]",
    ].join("\n");
    assertDiagnosticError(parseSafeYaml(bomb, "bomb.yaml"), "PARSE_YAML_ALIAS_DISALLOWED");
  });

  it("rejects custom and non-core YAML tags while accepting core 1.2 tags", () => {
    const rejected = [
      "a: !foo 1\n",
      'a: !!js/function "() => {}"\n',
      "a: !!binary abc\n",
      "a: !!timestamp 2020-01-01\n",
      "a: !!merge {}\n",
      "!foo bar: 1\n",
    ];
    for (const input of rejected) {
      assertDiagnosticError(parseSafeYaml(input, "tag.yaml"), "PARSE_YAML_UNSUPPORTED_TAG");
    }

    const core = parseSafeYaml(
      [
        "s: !!str 123",
        'i: !!int "42"',
        'f: !!float "1.5"',
        'b: !!bool "true"',
        'n: !!null ""',
        "m: !!map { x: 1 }",
        "q: !!seq [1, 2]",
      ].join("\n"),
      "core.yaml",
    );
    assert.equal(core.ok, true);
    if (core.ok) {
      assert.equal(isSafeObject(core.value), true);
      const obj = core.value as Record<string, unknown>;
      assert.equal(obj["s"], "123");
      assert.equal(obj["i"], 42);
      assert.equal(obj["f"], 1.5);
      assert.equal(obj["b"], true);
      assert.equal(obj["n"], null);
      assert.equal(isSafeObject(obj["m"]), true);
      assert.deepEqual(obj["q"], [1, 2]);
    }
  });

  it("rejects non-string mapping keys while accepting quoted string keys", () => {
    const nonString = [
      "123: a\n",
      "true: a\n",
      "false: a\n",
      "null: a\n",
      "~: a\n",
      ": a\n",
      "[1]: a\n",
      "{a: 1}: b\n",
    ];
    for (const input of nonString) {
      assertDiagnosticError(parseSafeYaml(input, "nonstring.yaml"), "PARSE_YAML_NON_STRING_KEY");
    }

    const quoted = parseSafeYaml('"123": a\n\'true\': b\n\'9.0\': c\n"null": d\n"~": e\n', "quoted.yaml");
    assert.equal(quoted.ok, true);
    if (quoted.ok) {
      const obj = quoted.value as Record<string, unknown>;
      assert.equal(obj["123"], "a");
      assert.equal(obj["true"], "b");
      assert.equal(obj["9.0"], "c");
      assert.equal(obj["null"], "d");
      assert.equal(obj["~"], "e");
    }
  });

  it("rejects duplicate keys in block and flow maps including escaped and __proto__", () => {
    const dups = [
      "a: 1\na: 2\n",
      '"\\u0061": 1\na: 2\n',
      "__proto__: 1\n__proto__: 2\n",
      "x:\n  k: 1\n  k: 2\n",
      "{a: 1, a: 2}\n",
    ];
    for (const input of dups) {
      assertDiagnosticError(parseSafeYaml(input, "dup.yaml"), "PARSE_DUPLICATE_KEY");
    }
  });

  it("rejects non-finite float values (.inf, -.inf, .nan, 1e309)", () => {
    for (const val of [".inf", "-.inf", ".nan", "1e309", "-1e309"]) {
      assertDiagnosticError(parseSafeYaml(`a: ${val}\n`, "float.yaml"), "PARSE_YAML_INVALID_VALUE");
    }
  });

  it("materializes null-prototype objects without prototype pollution", () => {
    const res = parseSafeYaml(
      [
        "__proto__:",
        "  polluted: true",
        "constructor: c",
        "prototype: p",
        "toString: t",
        "hasOwnProperty: h",
      ].join("\n"),
      "proto.yaml",
    );
    assert.equal(res.ok, true);
    assert.equal(({} as Record<string, unknown>)["polluted"], undefined);
    if (res.ok) {
      assert.equal(isSafeObject(res.value), true);
      assert.equal(Object.getPrototypeOf(res.value), null);
      const obj = res.value as Record<string, unknown>;
      assert.equal(Object.hasOwn(obj, "__proto__"), true);
      assert.equal(Object.hasOwn(obj, "constructor"), true);
      assert.equal(Object.hasOwn(obj, "prototype"), true);
      assert.equal(Object.hasOwn(obj, "toString"), true);
      assert.equal(Object.hasOwn(obj, "hasOwnProperty"), true);
      assert.equal(isSafeObject(obj["__proto__"]), true);
      assert.equal((obj["__proto__"] as Record<string, unknown>)["polluted"], true);
    }
  });

  it("handles empty/comment-only YAML, CRLF/LF, %YAML 1.1 core safety, raw NUL, and explicit key", () => {
    const empty = parseSafeYaml("", "empty.yaml");
    assert.equal(empty.ok, true);
    if (empty.ok) {
      assert.equal(empty.value, null);
    }

    const comments = parseSafeYaml("# comment only\n# line 2\n", "comments.yaml");
    assert.equal(comments.ok, true);
    if (comments.ok) {
      assert.equal(comments.value, null);
    }

    const lf = parseSafeYaml("a: 1\nb:\n  - true\n  - null\n", "lf.yaml");
    const crlf = parseSafeYaml("a: 1\r\nb:\r\n  - true\r\n  - null\r\n", "crlf.yaml");
    assert.equal(lf.ok && crlf.ok, true);
    if (lf.ok && crlf.ok) {
      assert.deepEqual(lf.value, crlf.value);
    }

    const yaml11 = parseSafeYaml("%YAML 1.1\n---\na: yes\nb: no\n", "y11.yaml");
    assert.equal(yaml11.ok, true);
    if (yaml11.ok) {
      const obj = yaml11.value as Record<string, unknown>;
      assert.equal(obj["a"], "yes");
      assert.equal(obj["b"], "no");
    }

    assertDiagnosticError(parseSafeYaml("a: hello\0world\n", "nul.yaml"), "PARSE_YAML_SYNTAX");

    const explicitKey = parseSafeYaml("? foo\n", "explicit.yaml");
    assert.equal(explicitKey.ok, true);
    if (explicitKey.ok) {
      assert.equal(isSafeObject(explicitKey.value), true);
      assert.equal((explicitKey.value as Record<string, unknown>)["foo"], null);
    }
  });

  it("does not confuse scalar/comment punctuation with lexer structural tokens", () => {
    const text = [
      "# comment: , - ? [] {}",
      'a: "quoted: , - ? [] {}"',
      "b: 'single: , - ? [] {}'",
      "c: |",
      "  block: , - ? [] {}",
      "  more: , - ? [] {}",
    ].join("\n");
    const res = parseSafeYaml(text, "punct.yaml", { maxDepth: 1, maxEntries: 3 });
    assert.equal(res.ok, true);
  });

  it("rejects invalid ParseOptions fail-closed", () => {
    for (const opts of [{ maxFileBytes: -1 }, { maxEntries: 1.5 }, { maxScalarBytes: -1 }, { maxDepth: 0 }]) {
      assertDiagnosticError(parseSafeYaml("a: 1\n", "opts.yaml", opts), "PARSE_INVALID_OPTIONS");
    }
  });
});

describe("§5.1 Parser boundary tests: JSON & YAML", () => {
  it("enforces MAX_DEPTH (64 pass, 65 fail) for JSON objects and arrays", () => {
    assert.equal(parseSafeJson(buildNestedJsonObject(MAX_DEPTH), "d64.json").ok, true);
    assertDiagnosticError(parseSafeJson(buildNestedJsonObject(MAX_DEPTH + 1), "d65.json"), "PARSE_DEPTH_EXCEEDED");
    assert.equal(parseSafeJson(buildNestedJsonArray(MAX_DEPTH), "a64.json").ok, true);
    assertDiagnosticError(parseSafeJson(buildNestedJsonArray(MAX_DEPTH + 1), "a65.json"), "PARSE_DEPTH_EXCEEDED");
  });

  it("enforces MAX_DEPTH (64 pass, 65 fail) for YAML block/flow collections and aborts 2000-deep flow bomb", () => {
    assert.equal(parseSafeYaml(buildNestedYamlBlockMap(MAX_DEPTH), "m64.yaml").ok, true);
    assertDiagnosticError(parseSafeYaml(buildNestedYamlBlockMap(MAX_DEPTH + 1), "m65.yaml"), "PARSE_DEPTH_EXCEEDED");

    assert.equal(parseSafeYaml(buildNestedYamlBlockSeq(MAX_DEPTH), "s64.yaml").ok, true);
    assertDiagnosticError(parseSafeYaml(buildNestedYamlBlockSeq(MAX_DEPTH + 1), "s65.yaml"), "PARSE_DEPTH_EXCEEDED");

    const flow64 = `${"[".repeat(MAX_DEPTH)}1${"]".repeat(MAX_DEPTH)}`;
    const flow65 = `${"[".repeat(MAX_DEPTH + 1)}1${"]".repeat(MAX_DEPTH + 1)}`;
    assert.equal(parseSafeYaml(flow64, "f64.yaml").ok, true);
    assertDiagnosticError(parseSafeYaml(flow65, "f65.yaml"), "PARSE_DEPTH_EXCEEDED");

    const flowBomb = `${"[".repeat(2000)}1${"]".repeat(2000)}`;
    const start = performance.now();
    assertDiagnosticError(parseSafeYaml(flowBomb, "bomb2000.yaml"), "PARSE_DEPTH_EXCEEDED");
    assert.ok(performance.now() - start < 2_000, "Flow depth bomb should abort quickly");
  });

  it("enforces MAX_ENTRIES (100_000 pass, 100_001 fail) in linear time for JSON", () => {
    const start = performance.now();
    assert.equal(parseSafeJson(buildFlatJsonObject(MAX_ENTRIES), "e100k.json").ok, true);
    assertDiagnosticError(
      parseSafeJson(buildFlatJsonObject(MAX_ENTRIES + 1), "e100k1.json"),
      "LIMIT_ENTRIES_EXCEEDED",
    );
    assert.equal(parseSafeJson(buildFlatJsonArray(MAX_ENTRIES), "ea100k.json").ok, true);
    assertDiagnosticError(
      parseSafeJson(buildFlatJsonArray(MAX_ENTRIES + 1), "ea100k1.json"),
      "LIMIT_ENTRIES_EXCEEDED",
    );
    assert.ok(performance.now() - start < 15_000, "JSON 100k entry checks must complete linearly");
  });

  it("enforces MAX_ENTRIES (100_000 pass, 100_001 fail) in linear time for YAML and aborts entry-flood DoS", () => {
    const start = performance.now();
    assert.equal(parseSafeYaml(buildFlatYamlMap(MAX_ENTRIES), "ym100k.yaml").ok, true);
    assertDiagnosticError(
      parseSafeYaml(buildFlatYamlMap(MAX_ENTRIES + 1), "ym100k1.yaml"),
      "LIMIT_ENTRIES_EXCEEDED",
    );
    assert.equal(parseSafeYaml(buildFlatYamlSeq(MAX_ENTRIES), "ys100k.yaml").ok, true);
    assertDiagnosticError(
      parseSafeYaml(buildFlatYamlSeq(MAX_ENTRIES + 1), "ys100k1.yaml"),
      "LIMIT_ENTRIES_EXCEEDED",
    );
    assert.ok(performance.now() - start < 25_000, "YAML 100k entry checks must complete linearly");

    // Entry-flood DoS: > 250k flow items aborted fast by streaming Lexer pre-guard
    const flood = `[${"1,".repeat(320_000)}1]`;
    const floodStart = performance.now();
    assertDiagnosticError(parseSafeYaml(flood, "flood.yaml"), "LIMIT_ENTRIES_EXCEEDED");
    assert.ok(performance.now() - floodStart < 2_000, "YAML entry flood must abort quickly");
  });

  it("enforces MAX_SCALAR_BYTES (1_048_576 pass, 1_048_577 fail) for ASCII and multibyte UTF-8 in JSON & YAML", () => {
    const samples: ReadonlyArray<{ label: string; exact: string; over: string }> = [
      {
        label: "ascii-1B",
        exact: "a".repeat(MAX_SCALAR_BYTES),
        over: "a".repeat(MAX_SCALAR_BYTES + 1),
      },
      {
        label: "latin-2B",
        exact: "é".repeat(MAX_SCALAR_BYTES / 2),
        over: `${"é".repeat(MAX_SCALAR_BYTES / 2)}a`,
      },
      {
        label: "euro-3B",
        exact: `${"€".repeat(Math.floor(MAX_SCALAR_BYTES / 3))}a`,
        over: `${"€".repeat(Math.floor(MAX_SCALAR_BYTES / 3))}aa`,
      },
      {
        label: "emoji-4B",
        exact: "😀".repeat(MAX_SCALAR_BYTES / 4),
        over: `${"😀".repeat(MAX_SCALAR_BYTES / 4)}a`,
      },
    ];

    for (const s of samples) {
      assert.equal(Buffer.byteLength(s.exact, "utf8"), MAX_SCALAR_BYTES, s.label);
      assert.equal(Buffer.byteLength(s.over, "utf8"), MAX_SCALAR_BYTES + 1, s.label);

      // JSON value & key
      assert.equal(parseSafeJson(`{"v":"${s.exact}"}`, `${s.label}-jv.json`).ok, true);
      assertDiagnosticError(
        parseSafeJson(`{"v":"${s.over}"}`, `${s.label}-jv-over.json`),
        "LIMIT_SCALAR_TOO_LARGE",
      );
      assert.equal(parseSafeJson(`{"${s.exact}":1}`, `${s.label}-jk.json`).ok, true);
      assertDiagnosticError(
        parseSafeJson(`{"${s.over}":1}`, `${s.label}-jk-over.json`),
        "LIMIT_SCALAR_TOO_LARGE",
      );

      // YAML value & explicit key (YAML 1.2 §8.2.2 limits implicit keys to 1024 chars)
      assert.equal(parseSafeYaml(`v: "${s.exact}"\n`, `${s.label}-yv.yaml`).ok, true);
      assertDiagnosticError(
        parseSafeYaml(`v: "${s.over}"\n`, `${s.label}-yv-over.yaml`),
        "LIMIT_SCALAR_TOO_LARGE",
      );
      assert.equal(parseSafeYaml(`? "${s.exact}"\n: 1\n`, `${s.label}-yk.yaml`).ok, true);
      assertDiagnosticError(
        parseSafeYaml(`? "${s.over}"\n: 1\n`, `${s.label}-yk-over.yaml`),
        "LIMIT_SCALAR_TOO_LARGE",
      );
    }

    // YAML 1.2 implicit key >1024 chars is rejected strictly as PARSE_YAML_SYNTAX
    assertDiagnosticError(parseSafeYaml(`"${"a".repeat(1025)}": 1\n`, "impkey.yaml"), "PARSE_YAML_SYNTAX");

    // JSON escaped \uXXXX multibyte counting
    const escapedExact = "\\u00E9".repeat(8); // 16 UTF-8 bytes decoded
    assert.equal(parseSafeJson(`"${escapedExact}"`, "esc.json", { maxScalarBytes: 16 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(`"${escapedExact}a"`, "esc-over.json", { maxScalarBytes: 16 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );

    const escapedEmoji = "\\uD83D\\uDE00".repeat(4); // 16 UTF-8 bytes decoded
    assert.equal(parseSafeJson(`"${escapedEmoji}"`, "esc-emoji.json", { maxScalarBytes: 16 }).ok, true);
    assertDiagnosticError(
      parseSafeJson(`"${escapedEmoji}a"`, "esc-emoji-over.json", { maxScalarBytes: 16 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );

    // Numeric scalar byte length
    assert.equal(parseSafeJson("12345678", "num-ok.json", { maxScalarBytes: 8 }).ok, true);
    assertDiagnosticError(
      parseSafeJson("123456789", "num-over.json", { maxScalarBytes: 8 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
    assert.equal(parseSafeYaml("n: 12345678\n", "num-ok.yaml", { maxScalarBytes: 8 }).ok, true);
    assertDiagnosticError(
      parseSafeYaml("n: 123456789\n", "num-over.yaml", { maxScalarBytes: 8 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
  });

  it("enforces MAX_FILE_BYTES using UTF-8 byte length for JSON and YAML", () => {
    // "ééé" = 3 chars, 6 UTF-8 bytes
    assert.equal(parseSafeJson('"ééé"', "ok.json", { maxFileBytes: 8 }).ok, true);
    assertDiagnosticError(parseSafeJson('"ééé"', "over.json", { maxFileBytes: 7 }), "LIMIT_FILE_TOO_LARGE");

    assert.equal(parseSafeYaml("ééé", "ok.yaml", { maxFileBytes: 6 }).ok, true);
    assertDiagnosticError(parseSafeYaml("ééé", "over.yaml", { maxFileBytes: 5 }), "LIMIT_FILE_TOO_LARGE");
  });
});

describe("P4-05: Zero raw exception or sentinel leak", () => {
  it("never leaks sentinel input in JSON or YAML diagnostic messages", () => {
    assertDiagnosticError(parseSafeJson(`{"bad": ${SENTINEL}`, "s1.json"), "PARSE_JSON_SYNTAX");
    assertDiagnosticError(parseSafeJson(`{"${SENTINEL}":1,"${SENTINEL}":2}`, "s2.json"), "PARSE_DUPLICATE_KEY");
    assertDiagnosticError(parseSafeJson(`"${SENTINEL}"`, "s3.json", { maxScalarBytes: 4 }), "LIMIT_SCALAR_TOO_LARGE");

    assertDiagnosticError(parseSafeYaml(`a: [${SENTINEL}`, "s4.yaml"), "PARSE_YAML_SYNTAX");
    assertDiagnosticError(parseSafeYaml(`${SENTINEL}: 1\n${SENTINEL}: 2\n`, "s5.yaml"), "PARSE_DUPLICATE_KEY");
    assertDiagnosticError(parseSafeYaml(`123: ${SENTINEL}\n`, "s6.yaml"), "PARSE_YAML_NON_STRING_KEY");
    assertDiagnosticError(parseSafeYaml(`a: !${SENTINEL} 1\n`, "s7.yaml"), "PARSE_YAML_UNSUPPORTED_TAG");
    assertDiagnosticError(parseSafeYaml(`a: &${SENTINEL} 1\nb: *${SENTINEL}\n`, "s8.yaml"), "PARSE_YAML_ALIAS_DISALLOWED");
    assertDiagnosticError(parseSafeYaml(`a: "${SENTINEL}"\n`, "s9.yaml", { maxScalarBytes: 4 }), "LIMIT_SCALAR_TOO_LARGE");
    assertDiagnosticError(parseSafeYaml(`a: .inf\nb: ${SENTINEL}\n`, "s10.yaml"), "PARSE_YAML_INVALID_VALUE");
    assertDiagnosticError(parseSafeYaml(`---\na: ${SENTINEL}\n---\nb: 2\n`, "s11.yaml"), "PARSE_YAML_MULTI_DOC");
  });
});

describe("Parser audit regressions (F-01 through F-06)", () => {
  it("F-01: aborts deep block sequences, block maps, and mixed block/flow nesting before quadratic unwind", () => {
    const deepSeqComments = `${"- ".repeat(16_000)}1\n${"# comment\n".repeat(2000)}`;
    const t0 = performance.now();
    assertDiagnosticError(parseSafeYaml(deepSeqComments, "f01-seq.yaml"), "PARSE_DEPTH_EXCEEDED");
    assert.ok(performance.now() - t0 < 500, "Deep block sequence with comments must abort immediately");

    const deepMapComments =
      Array.from({ length: 2000 }, (_, i) => `${" ".repeat(i)}a:`).join("\n") +
      " 1\n\n# trailing\n";
    const t1 = performance.now();
    assertDiagnosticError(parseSafeYaml(deepMapComments, "f01-map.yaml"), "PARSE_DEPTH_EXCEEDED");
    assert.ok(performance.now() - t1 < 500, "Deep block map with trailing blank/comment must abort immediately");

    // Mixed block + flow nesting exact 64 PASS vs 65 FAIL
    const mixed64 = `${buildNestedYamlBlockMap(32).replace(" 1\n", ` ${"[".repeat(32)}1${"]".repeat(32)}\n`)}`;
    const mixed65 = `${buildNestedYamlBlockMap(32).replace(" 1\n", ` ${"[".repeat(33)}1${"]".repeat(33)}\n`)}`;
    assert.equal(parseSafeYaml(mixed64, "mix64.yaml").ok, true);
    assertDiagnosticError(parseSafeYaml(mixed65, "mix65.yaml"), "PARSE_DEPTH_EXCEEDED");
  });

  it("F-02: handles invalid escapes, multiline scalar floods, and blank-line bombs within a 64 MiB worker", async () => {
    const invalidEscapes = await runYamlInBoundedWorker(`a: "${"\\z".repeat(150_000)}"\n`);
    assertDiagnosticError(invalidEscapes, "PARSE_YAML_SYNTAX");

    const escapedNewlines = await runYamlInBoundedWorker(`a: "${"\\\n".repeat(500_000)}"\n`);
    assertDiagnosticError(escapedNewlines, "PARSE_YAML_SYNTAX");

    for (const [header, expectedCode] of [
      ["|", "PARSE_YAML_COMPLEXITY_LIMIT"],
      ["|-", "PARSE_YAML_COMPLEXITY_LIMIT"],
      ["|+", "LIMIT_SCALAR_TOO_LARGE"],
    ] as const) {
      const blanks = await runYamlInBoundedWorker(`a: ${header}\n${"\n".repeat(1_100_000)}`);
      assertDiagnosticError(blanks, expectedCode);
    }

    const innerBlanks = await runYamlInBoundedWorker(`a: |\n  x\n${"\n".repeat(100_000)}  y\n`);
    assertDiagnosticError(innerBlanks, "LIMIT_SCALAR_TOO_LARGE");

    const commentFlood = await runYamlInBoundedWorker(`${"# c\n".repeat(1_000_000)}`);
    assertDiagnosticError(commentFlood, "PARSE_YAML_COMPLEXITY_LIMIT");

    // Valid escaped double-quoted scalar: exact 1_048_576 decoded bytes PASS, +1 FAIL
    const dqExact = await runYamlInBoundedWorker(`a: "${"\\n".repeat(MAX_SCALAR_BYTES)}"\n`);
    assert.equal(dqExact.ok, true);
    const dqOver = await runYamlInBoundedWorker(`a: "${"\\n".repeat(MAX_SCALAR_BYTES + 1)}"\n`);
    assertDiagnosticError(dqOver, "LIMIT_SCALAR_TOO_LARGE");

    // Valid single-quoted scalar: '' decodes to 1 byte ('), exact 1_048_576 PASS, +1 FAIL
    const sqExact = await runYamlInBoundedWorker(`a: '${"''".repeat(MAX_SCALAR_BYTES)}'\n`);
    assert.equal(sqExact.ok, true);
    const sqOver = await runYamlInBoundedWorker(`a: '${"''".repeat(MAX_SCALAR_BYTES)}a'\n`);
    assertDiagnosticError(sqOver, "LIMIT_SCALAR_TOO_LARGE");
  });

  it("F-03: fails closed without leaking to stdout/stderr when LOG_TOKENS or LOG_STREAM is set (including '0')", () => {
    const cases: ReadonlyArray<{ readonly envKey: "LOG_TOKENS" | "LOG_STREAM"; readonly envVal: string; readonly yaml: string }> = [
      { envKey: "LOG_TOKENS", envVal: "1", yaml: `a: https://example.test/?token=${SENTINEL}\n` },
      { envKey: "LOG_TOKENS", envVal: "0", yaml: `a: https://example.test/?token=${SENTINEL}\n` },
      { envKey: "LOG_STREAM", envVal: "1", yaml: `a: [${SENTINEL}` },
      { envKey: "LOG_STREAM", envVal: "0", yaml: `a: [${SENTINEL}` },
    ];

    const script = [
      "const { parseSafeYaml } = await import(process.env.LD_PARSE_URL);",
      "const result = parseSafeYaml(process.env.LD_YAML_INPUT, 'env.yaml');",
      "const sentinel = process.env.LD_SENTINEL;",
      "const ok = result.ok === false",
      "  && result.diagnostic.level === 'error'",
      "  && result.diagnostic.code === 'PARSE_YAML_UNSAFE_ENV'",
      "  && result.diagnostic.entryKey === null",
      "  && !result.diagnostic.message.includes(sentinel);",
      "process.exit(ok ? 0 : 1);",
    ].join("\n");

    for (const tc of cases) {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        LD_PARSE_URL: PARSE_MODULE_URL,
        LD_YAML_INPUT: tc.yaml,
        LD_SENTINEL: SENTINEL,
      };
      delete env["LOG_TOKENS"];
      delete env["LOG_STREAM"];
      env[tc.envKey] = tc.envVal;

      const res = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
        env,
        windowsHide: true,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      assert.equal(res.error, undefined, `Subprocess error for ${tc.envKey}=${tc.envVal}`);
      assert.equal(res.status, 0, `Expected PARSE_YAML_UNSAFE_ENV for ${tc.envKey}=${tc.envVal}`);
      assert.equal(res.stdout, "", `stdout must be empty when ${tc.envKey}=${tc.envVal}`);
      assert.equal(res.stderr, "", `stderr must be empty when ${tc.envKey}=${tc.envVal}`);
    }
  });

  it("F-04: rejects prohibited raw control characters, noncharacters, and lone surrogates in YAML", () => {
    const rejected = [
      "a: \u001f\n",
      'a: "abc\u001fdef"\n',
      "a: \u0002\n",
      "a: test\u001b[31m\n",
      "a: \u007f\n",
      "a: \u009b31m\n",
      "a: \ufffe\n",
      "a: \ud800\n",
      "a: \ude00\n",
    ];
    for (const input of rejected) {
      assertDiagnosticError(parseSafeYaml(input, "ctl.yaml"), "PARSE_YAML_SYNTAX");
    }

    // Valid escaped representations and allowed whitespace/Unicode remain accepted.
    const escaped = parseSafeYaml('a: "x\\x1fy\\nz\\0w"\nb:\t"ok"\r\nc: "😀"\n', "esc-ok.yaml");
    assert.equal(escaped.ok, true);
    if (escaped.ok) {
      const obj = escaped.value as Record<string, unknown>;
      assert.equal(obj["a"], "x\x1fy\nz\0w");
      assert.equal(obj["b"], "ok");
      assert.equal(obj["c"], "😀");
    }
  });

  it("F-05: rejects empty verbatim tags, repeated/dangling directives, and duplicate %TAG handles", () => {
    assertDiagnosticError(parseSafeYaml("a: !<> 1\n", "v1.yaml"), "PARSE_YAML_UNSUPPORTED_TAG");
    assertDiagnosticError(parseSafeYaml("!<> abc: 3\n", "v2.yaml"), "PARSE_YAML_UNSUPPORTED_TAG");
    assertDiagnosticError(parseSafeYaml("a: !<unclosed 1\n", "v3.yaml"), "PARSE_YAML_UNSUPPORTED_TAG");
    assertDiagnosticError(
      parseSafeYaml("a: !<tag:example.com,2000:foo> 1\n", "v4.yaml"),
      "PARSE_YAML_UNSUPPORTED_TAG",
    );

    assertDiagnosticError(
      parseSafeYaml("%YAML 1.1\n%YAML 1.2\n---\nyes: 1\n", "d1.yaml"),
      "PARSE_YAML_SYNTAX",
    );
    assertDiagnosticError(parseSafeYaml("a: 1\n...\n%YAML 1.2\n", "d2.yaml"), "PARSE_YAML_SYNTAX");
    assertDiagnosticError(parseSafeYaml("%YAML 1.2\n", "d3.yaml"), "PARSE_YAML_SYNTAX");
    assertDiagnosticError(
      parseSafeYaml(
        "%TAG !s! tag:yaml.org,2002:\n%TAG !s! tag:example.com,2000:\n---\na: 1\n",
        "d4.yaml",
      ),
      "PARSE_YAML_SYNTAX",
    );

    // Valid directives and verbatim core tag remain accepted.
    assert.equal(parseSafeYaml("%YAML 1.1\n---\nyes: 1\n", "ok1.yaml").ok, true);
    const tagged = parseSafeYaml("%TAG !s! tag:yaml.org,2002:\n---\na: !s!str 123\n", "ok2.yaml");
    assert.equal(tagged.ok, true);
    if (tagged.ok) {
      assert.equal((tagged.value as Record<string, unknown>)["a"], "123");
    }
    const verbCore = parseSafeYaml("a: !<tag:yaml.org,2002:str> 123\n", "ok3.yaml");
    assert.equal(verbCore.ok, true);
    if (verbCore.ok) {
      assert.equal((verbCore.value as Record<string, unknown>)["a"], "123");
    }
    assert.equal(parseSafeYaml("a: 1\n...\n# trailing comment\n", "ok4.yaml").ok, true);
  });

  it("F-06: enforces custom maxScalarBytes on JSON true, false, and null literals", () => {
    assert.equal(parseSafeJson("true", "t4.json", { maxScalarBytes: 4 }).ok, true);
    assertDiagnosticError(
      parseSafeJson("true", "t3.json", { maxScalarBytes: 3 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
    assert.equal(parseSafeJson("false", "f5.json", { maxScalarBytes: 5 }).ok, true);
    assertDiagnosticError(
      parseSafeJson("false", "f4.json", { maxScalarBytes: 4 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
    assert.equal(parseSafeJson("null", "n4.json", { maxScalarBytes: 4 }).ok, true);
    assertDiagnosticError(
      parseSafeJson("null", "n3.json", { maxScalarBytes: 3 }),
      "LIMIT_SCALAR_TOO_LARGE",
    );
    assertDiagnosticError(
      parseSafeJson("truefoo", "tf.json", { maxScalarBytes: 0 }),
      "PARSE_JSON_SYNTAX",
    );
  });

  it("R2-01: rejects repeated anchor/tag properties and unknown/excessive directives within a 64 MiB worker", async () => {
    const repeatedAnchorsSameLine = await runYamlInBoundedWorker(`${"&a ".repeat(400_000)}1\n`);
    assertDiagnosticError(repeatedAnchorsSameLine, "PARSE_YAML_SYNTAX");

    const repeatedAnchorsNewlines = await runYamlInBoundedWorker(`${"&a\n".repeat(400_000)}1\n`);
    assertDiagnosticError(repeatedAnchorsNewlines, "PARSE_YAML_SYNTAX");

    const repeatedTags = await runYamlInBoundedWorker(`${"!!str ".repeat(200_000)}1\n`);
    assertDiagnosticError(repeatedTags, "PARSE_YAML_SYNTAX");

    const unknownDirectives = await runYamlInBoundedWorker(`${"%FOO\n".repeat(240_000)}---\na: 1\n`);
    assertDiagnosticError(unknownDirectives, "PARSE_YAML_SYNTAX");

    const manyTagDirectives = Array.from({ length: 80 }, (_, i) => `%TAG !h${i}! tag:example.com,2000:p${i}/`).join("\n") + "\n---\na: 1\n";
    assertDiagnosticError(await runYamlInBoundedWorker(manyTagDirectives), "PARSE_YAML_SYNTAX");

    // Valid anchor+tag combinations and nested anchors across newlines remain accepted.
    assert.equal(parseSafeYaml("a: &x !!str 1\n", "ok-anchor-tag.yaml").ok, true);
    assert.equal(parseSafeYaml("a: !!str &x 1\n", "ok-tag-anchor.yaml").ok, true);
    assert.equal(parseSafeYaml("a: &m\n  &k b: 1\n", "ok-nested-anchor.yaml").ok, true);
  });

  it("R2-02: validates YAML 1.2.2 %TAG handle and prefix syntax strictly", () => {
    const invalidTagDirectives = [
      "%TAG !a_b! tag:yaml.org,2002:\n---\na: !a_b!str 123\n",
      "%TAG !s! %ZZ\n---\na: 1\n",
      "%TAG invalid tag:yaml.org,2002:\n---\na: 1\n",
      "%TAG !s! ,bad\n---\na: 1\n",
      "%TAG !s! tag:example.com/%2G\n---\na: 1\n",
    ];
    for (const input of invalidTagDirectives) {
      assertDiagnosticError(parseSafeYaml(input, "bad-tag-dir.yaml"), "PARSE_YAML_SYNTAX");
    }

    const namedOk = parseSafeYaml("%TAG !e-1! tag:yaml.org,2002:\n---\na: !e-1!str 123\n", "ok-named.yaml");
    assert.equal(namedOk.ok, true);
    if (namedOk.ok) {
      assert.equal((namedOk.value as Record<string, unknown>)["a"], "123");
    }
    assert.equal(parseSafeYaml("%TAG ! !local/\n---\na: 1\n", "ok-local.yaml").ok, true);
  });

  it("R2-03: does not count whitespace-padded empty flow collections as extra entries", () => {
    assert.equal(parseSafeYaml("[[],[],[],[]]", "a.yaml", { maxEntries: 4, maxDepth: 2 }).ok, true);
    assert.equal(parseSafeYaml("[[ ],[ ],[ ],[ ]]", "b.yaml", { maxEntries: 4, maxDepth: 2 }).ok, true);
    assert.equal(parseSafeYaml("[{ },{ },{ },{ }]", "c.yaml", { maxEntries: 4, maxDepth: 2 }).ok, true);
    assert.equal(parseSafeYaml(`[${"[ ],".repeat(50_032)}[ ]]`, "d.yaml").ok, true);
  });

  it("R2-04: allows exact 32_768 block scalar content lines with or without trailing newline (LF/CRLF)", () => {
    assert.equal(parseSafeYaml(`a: |-\n${"  x\n".repeat(32_768)}`, "b32768-lf.yaml").ok, true);
    assert.equal(parseSafeYaml(`a: |-\r\n${"  x\r\n".repeat(32_768)}`, "b32768-crlf.yaml").ok, true);
    assert.equal(parseSafeYaml(`a: |-\n${"  x\n".repeat(32_767)}  x`, "b32768-notrail.yaml").ok, true);
    assertDiagnosticError(
      parseSafeYaml(`a: |-\n${"  x\n".repeat(32_769)}`, "b32769-lf.yaml"),
      "LIMIT_SCALAR_TOO_LARGE",
    );
  });

  it("R3-01: parses full 100k-entry YAML boundary fixtures within explicit 384 MiB worker budget", async () => {
    const workerBudget = { maxOldGenerationSizeMb: 384, maxYoungGenerationSizeMb: 32 };
    const tagged100k =
      Array.from({ length: MAX_ENTRIES }, (_, i) => `!!str k${i}: &v${i} !!str 1`).join("\n") + "\n";

    assert.equal(
      (await runYamlInBoundedWorker(`[${"[ ],".repeat(50_032)}[ ]]`, workerBudget)).ok,
      true,
    );
    assert.equal(
      (await runYamlInBoundedWorker(buildFlatYamlMap(MAX_ENTRIES), workerBudget)).ok,
      true,
    );
    assert.equal(
      (await runYamlInBoundedWorker(buildFlatYamlSeq(MAX_ENTRIES), workerBudget)).ok,
      true,
    );
    assert.equal((await runYamlInBoundedWorker(tagged100k, workerBudget)).ok, true);
    assertDiagnosticError(
      await runYamlInBoundedWorker(buildFlatYamlMap(MAX_ENTRIES + 1), workerBudget),
      "LIMIT_ENTRIES_EXCEEDED",
    );
  });

  it("R3-02: rejects Unicode trailing or internal whitespace in directives (LF/CRLF)", () => {
    const invalid = [
      "%TAG !s! tag:yaml.org,2002:\u00a0\n---\na: !s!str 123\n",
      "%TAG !s! tag:yaml.org,2002:\u00a0\r\n---\r\na: !s!str 123\r\n",
      "%YAML 1.2\uFEFF\n---\na: 1\n",
      "%YAML 1.2\uFEFF\r\n---\r\na: 1\r\n",
      "%YAML\u00a01.2\n---\na: 1\n",
    ];
    for (const input of invalid) {
      assertDiagnosticError(parseSafeYaml(input, "dir-ws.yaml"), "PARSE_YAML_SYNTAX");
    }

    assert.equal(parseSafeYaml("%YAML 1.2 \t\n---\na: 1\n", "dir-ascii-lf.yaml").ok, true);
    assert.equal(parseSafeYaml("%YAML 1.2 \t\r\n---\r\na: 1\r\n", "dir-ascii-crlf.yaml").ok, true);
  });

  it("R3-03: reports distinct PARSE_YAML_COMPLEXITY_LIMIT when structural budget trips below maxEntries", () => {
    const manyTrivia = Array.from(
      { length: 10 },
      (_, i) => `k${i}: ${i}\n${"# c\n".repeat(7_000)}`,
    ).join("");
    assertDiagnosticError(
      parseSafeYaml(manyTrivia, "complexity.yaml", { maxEntries: 100 }),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
  });

  it("R4-01: rejects distributed comments under default options within a 64 MiB worker (LF/CRLF)", async () => {
    const lf = Array.from({ length: 58 }, (_, i) => `k${i}: ${i}\n${"# c\n".repeat(7_000)}`).join("");
    const crlf = Array.from(
      { length: 58 },
      (_, i) => `k${i}: ${i}\r\n${"# c\r\n".repeat(7_000)}`,
    ).join("");
    assertDiagnosticError(await runYamlInBoundedWorker(lf), "PARSE_YAML_COMPLEXITY_LIMIT");
    assertDiagnosticError(await runYamlInBoundedWorker(crlf), "PARSE_YAML_COMPLEXITY_LIMIT");
  });

  it("R4-02: rejects directive with excessive arguments within a 64 MiB worker without allocating all parts (LF/CRLF)", async () => {
    const args = " a".repeat(2_500_000);
    assertDiagnosticError(
      await runYamlInBoundedWorker(`%YAML 1.2${args}\n---\na: 1\n`),
      "PARSE_YAML_SYNTAX",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`%YAML 1.2${args}\r\n---\r\na: 1\r\n`),
      "PARSE_YAML_SYNTAX",
    );
  });

  it("R5-01: bounds cumulative quoted-scalar composition work within a 64 MiB worker (LF/CRLF)", async () => {
    const dqEsc = "\\n".repeat(MAX_SCALAR_BYTES);
    const sqEsc = "''".repeat(MAX_SCALAR_BYTES);
    const dqRaw = "a".repeat(MAX_SCALAR_BYTES);

    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: "${dqEsc}"\nb: "${dqEsc}"\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: "${dqEsc}"\r\nb: "${dqEsc}"\r\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: '${sqEsc}'\nb: '${sqEsc}'\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: '${sqEsc}'\r\nb: '${sqEsc}'\r\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: "${dqRaw}"\nb: "${"b".repeat(MAX_SCALAR_BYTES)}"\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(
        Array.from({ length: 2_000 }, (_, i) => `k${i}: "${"a".repeat(1_000)}"`).join("\n") + "\n",
      ),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );

    // Positive controls: within cumulative budget, pass cleanly inside 64/8 MiB worker.
    const halfDqEsc = "\\n".repeat(MAX_SCALAR_BYTES / 2);
    const halfSqEsc = "''".repeat(MAX_SCALAR_BYTES / 2);
    assert.equal(
      (await runYamlInBoundedWorker(`a: "${halfDqEsc}"\nb: "${halfDqEsc}"\n`)).ok,
      true,
    );
    assert.equal(
      (await runYamlInBoundedWorker(`a: '${halfSqEsc}'\nb: '${halfSqEsc}'\n`)).ok,
      true,
    );
    assert.equal(
      (await runYamlInBoundedWorker(`a: '${dqRaw}'\nb: '${dqRaw}'\n`)).ok,
      true,
    );
  });

  it("R5-02: counts implicit null block-sequence entries accurately at 100_000 and 100_001 (LF/CRLF)", async () => {
    const workerBudget = { maxOldGenerationSizeMb: 384, maxYoungGenerationSizeMb: 32 };
    assert.equal((await runYamlInBoundedWorker("-\n".repeat(MAX_ENTRIES), workerBudget)).ok, true);
    assert.equal((await runYamlInBoundedWorker("-\r\n".repeat(MAX_ENTRIES), workerBudget)).ok, true);
    assertDiagnosticError(
      await runYamlInBoundedWorker("-\n".repeat(MAX_ENTRIES + 1), workerBudget),
      "LIMIT_ENTRIES_EXCEEDED",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker("-\r\n".repeat(MAX_ENTRIES + 1), workerBudget),
      "LIMIT_ENTRIES_EXCEEDED",
    );
  });

  it("R6-01 / R7-03: bounds mixed literal and escaped single-quoted composition work within a 64 MiB worker (LF/CRLF)", async () => {
    const mixed1M = "a''".repeat(MAX_SCALAR_BYTES / 2);
    const mixed512K = "a''".repeat(MAX_SCALAR_BYTES / 4);

    for (const nl of ["\n", "\r\n"]) {
      assert.equal((await runYamlInBoundedWorker(`a: '${mixed1M}'${nl}`)).ok, true);
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: '${mixed1M}'${nl}b: '${mixed1M}'${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assert.equal(
        (await runYamlInBoundedWorker(`a: '${mixed512K}'${nl}b: '${mixed512K}'${nl}`)).ok,
        true,
      );
    }
  });

  it("R6-02: ignores discarded trailing whitespace before folded double-quoted newlines at exact MAX_SCALAR_BYTES (LF/CRLF)", () => {
    const prefix = "a".repeat(MAX_SCALAR_BYTES - 2);
    const expected = `${prefix} b`;
    assert.equal(Buffer.byteLength(expected, "utf8"), MAX_SCALAR_BYTES);

    for (const nl of ["\n", "\r\n"]) {
      for (const trailingWs of ["", " ", "\t", " \t "]) {
        const res = parseSafeYaml(`a: "${prefix}${trailingWs}${nl}  b"${nl}`, "dq-fold-ws.yaml");
        assert.equal(res.ok, true, `Expected ok for trailingWs=${JSON.stringify(trailingWs)} nl=${JSON.stringify(nl)}`);
        if (res.ok) {
          assert.equal((res.value as Record<string, unknown>)["a"], expected);
        }
      }
    }
  });

  it("R7-01: bounds cumulative block-scalar composition work within a 64 MiB worker (LF/CRLF)", async () => {
    for (const nl of ["\n", "\r\n"]) {
      const literal32k = `- |-${nl}${`  x${nl}`.repeat(32_768)}`;
      const folded32k = `- >-${nl}${`  x${nl}`.repeat(32_768)}`;
      const extraIndent32k = `- |-${nl}  a${nl}${`   x${nl}`.repeat(32_767)}`;

      assertDiagnosticError(
        await runYamlInBoundedWorker(literal32k.repeat(32)),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(folded32k.repeat(32)),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(extraIndent32k.repeat(16)),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(literal32k.repeat(9)),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );

      // Positive controls: 8 * 32,768 = 262,144 lines sits at exact cumulative budget.
      assert.equal((await runYamlInBoundedWorker(literal32k.repeat(8))).ok, true);
      assert.equal((await runYamlInBoundedWorker(folded32k.repeat(8))).ok, true);
    }
  });

  it("R7-02: ignores discarded whitespace around folded single-quoted newlines at exact MAX_SCALAR_BYTES (LF/CRLF)", async () => {
    const pairCount = MAX_SCALAR_BYTES / 2 - 1;
    const prefix = "a''".repeat(pairCount);
    const decodedPrefix = "a'".repeat(pairCount);
    const expectedFolded = `${decodedPrefix} b`;
    const expectedBlank = `${decodedPrefix}\nb`;
    assert.equal(Buffer.byteLength(expectedFolded, "utf8"), MAX_SCALAR_BYTES);
    assert.equal(Buffer.byteLength(expectedBlank, "utf8"), MAX_SCALAR_BYTES);

    const halfPlusBlank = MAX_SCALAR_BYTES / 2 + 4;

    for (const nl of ["\n", "\r\n"]) {
      for (const trailingWs of ["", " ", "\t", " \t "]) {
        const foldedRes = parseSafeYaml(
          `a: '${prefix}${trailingWs}${nl}  b'${nl}`,
          "sq-fold-ws.yaml",
        );
        assert.equal(
          foldedRes.ok,
          true,
          `Expected ok for folded sq trailingWs=${JSON.stringify(trailingWs)} nl=${JSON.stringify(nl)}`,
        );
        if (foldedRes.ok) {
          assert.equal((foldedRes.value as Record<string, unknown>)["a"], expectedFolded);
        }

        const blankRes = parseSafeYaml(
          `a: '${prefix}${trailingWs}${nl} \t ${nl}  b'${nl}`,
          "sq-blank-ws.yaml",
        );
        assert.equal(
          blankRes.ok,
          true,
          `Expected ok for blank-line sq trailingWs=${JSON.stringify(trailingWs)} nl=${JSON.stringify(nl)}`,
        );
        if (blankRes.ok) {
          assert.equal((blankRes.value as Record<string, unknown>)["a"], expectedBlank);
        }
      }

      const exactBlankPlain = `a: x${nl.repeat(MAX_SCALAR_BYTES - 1)}  y${nl}`;
      const exactBlankSq = `a: 'x${nl.repeat(MAX_SCALAR_BYTES - 1)}  y'${nl}`;
      assert.equal((await runYamlInBoundedWorker(exactBlankPlain)).ok, true);
      assert.equal((await runYamlInBoundedWorker(exactBlankSq)).ok, true);

      const overBlankPlain = `a: x${nl.repeat(halfPlusBlank)}  y${nl}b: x${nl.repeat(halfPlusBlank)}  y${nl}`;
      const overBlankSq = `a: 'x${nl.repeat(halfPlusBlank)}  y'${nl}b: 'x${nl.repeat(halfPlusBlank)}  y'${nl}`;
      assertDiagnosticError(
        await runYamlInBoundedWorker(overBlankPlain),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(overBlankSq),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
    }
  });

  it("R8-01: bounds cumulative multi-byte Unicode scalar composition within a 64 MiB worker (LF/CRLF)", async () => {
    const escU2_1M = "\\u0101".repeat(524_288);
    const escU2_512K = "\\u0101".repeat(262_144);
    const escU3_1M = "\\u20ac".repeat(349_525);
    const escU4_1M = "\\U0001F600".repeat(262_144);
    const rawU2_1M = "\u0101".repeat(524_288);
    const rawU4_1M = "\u{1F600}".repeat(262_144);
    const escPair_1M = "\\uD83D\\uDE00".repeat(262_144);
    const escLone_1M = "\\uD800".repeat(349_525);
    const sqAsciiCopy_1M = `${"a".repeat(524_287)}''${"a".repeat(524_287)}`;
    const sqMixedU2x4 = `${"\u0101".repeat(4)}''`.repeat(65_536);
    const rawU2Half = "\u0101".repeat(262_143);

    for (const nl of ["\n", "\r\n"]) {
      // Negative controls: exceed cumulative 1 MiB decoded-byte budget inside 64/8 MiB Worker.
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: "${escU2_1M}"${nl}b: "${escU2_1M}"${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: "${escU3_1M}"${nl}b: "${escU3_1M}"${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: "${escU4_1M}"${nl}b: "${escU4_1M}"${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: "${rawU2_1M}"${nl}b: "${rawU2_1M}"${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(`a: "${rawU4_1M}"${nl}b: "${rawU4_1M}"${nl}`),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );

      // Positive controls: single exact 1 MiB Unicode scalar and 2 * 512 KiB pass with full result transfer.
      assert.equal((await runYamlInBoundedWorker(`a: "${escU2_1M}"${nl}`)).ok, true);
      assert.equal((await runYamlInBoundedWorker(`a: "${escU4_1M}"${nl}`)).ok, true);
      assert.equal((await runYamlInBoundedWorker(`a: "${rawU2_1M}"${nl}`)).ok, true);
      assert.equal((await runYamlInBoundedWorker(`a: "${rawU4_1M}"${nl}`)).ok, true);
      assert.equal(
        (await runYamlInBoundedWorker(`a: "${escU2_512K}"${nl}b: "${escU2_512K}"${nl}`)).ok,
        true,
      );
    }

    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: "${escPair_1M}"\nb: "${escPair_1M}"\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(`a: "${escLone_1M}"\nb: "${escLone_1M}"\n`),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(
        `u: \u0101\n${Array.from({ length: 16 }, (_, i) => `k${i}: '${sqAsciiCopy_1M}'`).join("\n")}\n`,
      ),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(
        `${Array.from({ length: 8 }, (_, i) => `k${i}: '${sqMixedU2x4}'`).join("\n")}\n`,
      ),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runYamlInBoundedWorker(
        `k0: |-\n  ${rawU2Half}\n  ${rawU2Half}\nk1: |-\n  ${rawU2Half}\n  ${rawU2Half}\n`,
      ),
      "PARSE_YAML_COMPLEXITY_LIMIT",
    );
  });

  it("R8-02: scans repeated comment blocks in block maps and sequences in linear time without losing semantic tracking", () => {
    const start = performance.now();

    const mapComments = parseSafeYaml(`a: 1\n${"# c\n".repeat(8_000)}b: 2\n`, "map-comments.yaml");
    assert.equal(mapComments.ok, true);
    if (mapComments.ok) {
      assert.equal(isSafeObject(mapComments.value), true);
      const obj = mapComments.value as Record<string, unknown>;
      assert.equal(obj["a"], 1);
      assert.equal(obj["b"], 2);
    }

    const seqComments = parseSafeYaml(`- 1\n${"# c\n".repeat(8_000)}- 2\n`, "seq-comments.yaml");
    assert.equal(seqComments.ok, true);
    if (seqComments.ok) {
      assert.deepEqual(seqComments.value, [1, 2]);
    }

    const indentedMapComments = parseSafeYaml(
      `a: 1\n${"  # c\n".repeat(4_000)}b: 2\n`,
      "indented-map-comments.yaml",
    );
    assert.equal(indentedMapComments.ok, true);
    if (indentedMapComments.ok) {
      const obj = indentedMapComments.value as Record<string, unknown>;
      assert.equal(obj["a"], 1);
      assert.equal(obj["b"], 2);
    }

    const interleavedSource = Array.from(
      { length: 16 },
      (_, i) => `k${i}: 1\n${"# c\n".repeat(400)}`,
    ).join("");
    const interleaved = parseSafeYaml(interleavedSource, "interleaved-comments.yaml");
    assert.equal(interleaved.ok, true);
    if (interleaved.ok) {
      const obj = interleaved.value as Record<string, unknown>;
      assert.equal(Object.keys(obj).length, 16);
      assert.equal(obj["k0"], 1);
      assert.equal(obj["k15"], 1);
    }

    const elapsedMs = performance.now() - start;
    assert.equal(
      elapsedMs < 1_500,
      true,
      `Expected linear-time comment scanning (<1500ms), got ${elapsedMs.toFixed(1)}ms`,
    );
  });

  it("R9-01: accounts for retained V8 source storage alongside scalar composition within a 64 MiB worker (LF/CRLF)", async () => {
    for (const nl of ["\n", "\r\n"]) {
      const twoByte16M = `"\u0101${"a".repeat(MAX_SCALAR_BYTES - 2)}\\${nl}${" ".repeat(16 * MAX_SCALAR_BYTES)}"${nl}`;
      const asciiEqualBytes16M = `"aa${"a".repeat(MAX_SCALAR_BYTES - 2)}\\${nl}${" ".repeat(16 * MAX_SCALAR_BYTES)}"${nl}`;
      const sliced16M = (`\uFEFF${asciiEqualBytes16M}`).slice(1);
      const ascii23M = `"aa${"a".repeat(MAX_SCALAR_BYTES - 2)}\\${nl}${" ".repeat(23 * MAX_SCALAR_BYTES)}"${nl}`;
      const wideBlock = `- |-${nl}${`${" ".repeat(88)}x${nl}`.repeat(32_768)}`;
      const wideTwoByteBlock8x = wideBlock.repeat(8).replace("x", "\u0101");

      assertDiagnosticError(
        await runYamlInBoundedWorker(twoByte16M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(asciiEqualBytes16M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(sliced16M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(ascii23M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(wideTwoByteBlock8x),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );

      // Backing-invariant positive controls: 7 MiB padding + 1 MiB double-quoted stays within 50 MiB worst-case.
      const twoByte7M = `"\u0101${"a".repeat(MAX_SCALAR_BYTES - 2)}\\${nl}${" ".repeat(7 * MAX_SCALAR_BYTES)}"${nl}`;
      const ascii7M = `"aa${"a".repeat(MAX_SCALAR_BYTES - 2)}\\${nl}${" ".repeat(7 * MAX_SCALAR_BYTES)}"${nl}`;
      const sliced7M = (`\uFEFF${ascii7M}`).slice(1);
      assert.equal((await runYamlInBoundedWorker(twoByte7M)).ok, true);
      assert.equal((await runYamlInBoundedWorker(ascii7M)).ok, true);
      assert.equal((await runYamlInBoundedWorker(sliced7M)).ok, true);
    }

    const nearMaxTwoByte =
      `u: \u0101\na: "${"a".repeat(4_096)}"\n` +
      Array.from({ length: 24 }, (_, i) => `k${i}: ${"a".repeat(MAX_SCALAR_BYTES)}`).join("\n") +
      `\nk24: ${"a".repeat(1_040_000)}\n`;
    assert.equal((await runYamlInBoundedWorker(nearMaxTwoByte)).ok, true);
  });

  it("R9-02 / R10-04: reports PARSE_YAML_COMPLEXITY_LIMIT consistently for mapping and root trailing blank lines (LF/CRLF)", () => {
    for (const nl of ["\n", "\r\n"]) {
      for (const header of ["|", "|-", ">", ">-"] as const) {
        const mapAtLimit = parseSafeYaml(
          `a: ${header}${nl}  x${nl}${nl.repeat(16_384)}`,
          "map-trailing-ok.yaml",
        );
        assert.equal(
          mapAtLimit.ok,
          true,
          `Expected ok at 16,384 mapping trailing blank lines for header=${header} nl=${JSON.stringify(nl)}`,
        );
        assertDiagnosticError(
          parseSafeYaml(`a: ${header}${nl}  x${nl}${nl.repeat(16_385)}`, "map-trailing-over.yaml"),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );

        const rootAtLimit = parseSafeYaml(
          `${header}${nl}  x${nl}${nl.repeat(16_384)}`,
          "root-trailing-ok.yaml",
        );
        assert.equal(
          rootAtLimit.ok,
          true,
          `Expected ok at 16,384 root trailing blank lines for header=${header} nl=${JSON.stringify(nl)}`,
        );
        assertDiagnosticError(
          parseSafeYaml(`${header}${nl}  x${nl}${nl.repeat(16_385)}`, "root-trailing-over.yaml"),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
      }
    }
  });

  it("R10-01: accounts for single-line non-strip block scalar copies within a 64 MiB worker (LF/CRLF)", async () => {
    const body = "a".repeat(MAX_SCALAR_BYTES - 1);
    for (const nl of ["\n", "\r\n"]) {
      for (const header of ["|", ">", "|+", ">+"] as const) {
        const source = `- \u0101${nl}${`- ${header}${nl}  ${body}${nl}`.repeat(24)}`;
        assertDiagnosticError(
          await runYamlInBoundedWorker(source),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
      }

      for (const stripHeader of ["|-", ">-"] as const) {
        const stripSource = `- \u0101${nl}${`- ${stripHeader}${nl}  ${body}${nl}`.repeat(24)}`;
        assert.equal((await runYamlInBoundedWorker(stripSource)).ok, true);
      }

      const positive12 = `- \u0101${nl}${`- |${nl}  ${body}${nl}`.repeat(12)}`;
      assert.equal((await runYamlInBoundedWorker(positive12)).ok, true);
    }
  });

  it("R10-02: accounts for cumulative mapping key storage before Set hashing in YAML and JSON within a 64 MiB worker (LF/CRLF)", async () => {
    const keyTail = "a".repeat(MAX_SCALAR_BYTES - 1);
    const makeYamlKeys = (count: number, nl: string): string =>
      `u: \u0101${nl}` +
      Array.from(
        { length: count },
        (_, i) => `? ${String.fromCharCode(65 + i)}${keyTail}${nl}: x${nl}`,
      ).join("");

    for (const nl of ["\n", "\r\n"]) {
      assertDiagnosticError(
        await runYamlInBoundedWorker(makeYamlKeys(24, nl)),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assert.equal((await runYamlInBoundedWorker(makeYamlKeys(12, nl))).ok, true);
    }

    const makeJsonKeys = (count: number): string =>
      `{"u":"\u0101",${Array.from({ length: count }, (_, i) => `"${String.fromCharCode(65 + i)}${keyTail}":1`).join(",")}}`;
    const makeJsonValues = (count: number): string =>
      `{"u":"\u0101",${Array.from({ length: count }, (_, i) => `"k${i}":"${"a".repeat(MAX_SCALAR_BYTES)}"`).join(",")}}`;

    assertDiagnosticError(
      await runJsonInBoundedWorker(makeJsonKeys(24)),
      "PARSE_JSON_COMPLEXITY_LIMIT",
    );
    assertDiagnosticError(
      await runJsonInBoundedWorker(makeJsonValues(24)),
      "PARSE_JSON_COMPLEXITY_LIMIT",
    );
    assert.equal((await runJsonInBoundedWorker(makeJsonKeys(12))).ok, true);
    assert.equal((await runJsonInBoundedWorker(makeJsonValues(12))).ok, true);
  });

  it("R10-03: remains invariant to V8 sliced TwoByte string backing on pure ASCII inputs (LF/CRLF)", async () => {
    for (const nl of ["\n", "\r\n"]) {
      const ascii16M = `"${"a".repeat(MAX_SCALAR_BYTES)}\\${nl}${" ".repeat(16 * MAX_SCALAR_BYTES)}"${nl}`;
      const sliced16M = (`\uFEFF${ascii16M}`).slice(1);
      assert.equal(sliced16M === ascii16M, true);
      assertDiagnosticError(
        await runYamlInBoundedWorker(ascii16M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );
      assertDiagnosticError(
        await runYamlInBoundedWorker(sliced16M),
        "PARSE_YAML_COMPLEXITY_LIMIT",
      );

      const ascii7M = `"${"a".repeat(MAX_SCALAR_BYTES)}\\${nl}${" ".repeat(7 * MAX_SCALAR_BYTES)}"${nl}`;
      const sliced7M = (`\uFEFF${ascii7M}`).slice(1);
      assert.equal(sliced7M === ascii7M, true);
      assert.equal((await runYamlInBoundedWorker(ascii7M)).ok, true);
      assert.equal((await runYamlInBoundedWorker(sliced7M)).ok, true);
    }
  });

  it("R11-01: charges single-line explicit-indent strip blocks when keptIndent > 0 within 64 MiB workers (LF/CRLF)", async () => {
    const body = "a".repeat(MAX_SCALAR_BYTES - 1);
    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        for (const header of ["|2-", ">2-", "|-2", ">-2"] as const) {
          const extraIndentSource = `- \u0101${nl}${`- ${header}${nl}   ${body}${nl}`.repeat(24)}`;
          assertDiagnosticError(
            await runYamlInBoundedWorker(extraIndentSource, { summaryOnly }),
            "PARSE_YAML_COMPLEXITY_LIMIT",
          );
        }
      }

      for (const header of ["|2-", ">2-"] as const) {
        const exactIndentSource = `- \u0101${nl}${`- ${header}${nl}  ${body}${nl}`.repeat(24)}`;
        assert.equal((await runYamlInBoundedWorker(exactIndentSource)).ok, true);
      }

      const positive12 = `- \u0101${nl}${`- |2-${nl}   ${body}${nl}`.repeat(12)}`;
      assert.equal((await runYamlInBoundedWorker(positive12)).ok, true);
    }
  });

  it("R11-02: bounds temporary JSON escaped-key decoding before chunk accumulation in 64 MiB workers (LF/CRLF)", async () => {
    const allEscapedKey = "\\n".repeat(MAX_SCALAR_BYTES);
    const mixedEscapedKey = "a\\n".repeat(MAX_SCALAR_BYTES / 2);

    for (const nl of ["\n", "\r\n"]) {
      const padding = " ".repeat(22 * MAX_SCALAR_BYTES);
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          await runJsonInBoundedWorker(
            `{"u":"\u0101",${nl}${padding}"${allEscapedKey}":1}`,
            { summaryOnly },
          ),
          "PARSE_JSON_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runJsonInBoundedWorker(
            `{"u":"\u0101",${nl}${padding}"${mixedEscapedKey}":1}`,
            { summaryOnly },
          ),
          "PARSE_JSON_COMPLEXITY_LIMIT",
        );
      }
    }

    const standaloneAll = await runJsonInBoundedWorker(`{"${allEscapedKey}":1}`);
    assert.equal(standaloneAll.ok, true);
    if (standaloneAll.ok) {
      assert.equal(Object.keys(standaloneAll.value as Record<string, unknown>)[0]?.length, MAX_SCALAR_BYTES);
    }

    const standaloneMixed = await runJsonInBoundedWorker(`{"${mixedEscapedKey}":1}`);
    assert.equal(standaloneMixed.ok, true);
    if (standaloneMixed.ok) {
      assert.equal(Object.keys(standaloneMixed.value as Record<string, unknown>)[0]?.length, MAX_SCALAR_BYTES);
    }
  });

  it("R11-03: charges worst-case TwoByte storage for JSON string values in 64 MiB workers (LF/CRLF)", async () => {
    const wideVal = `\u0101${"a".repeat(MAX_SCALAR_BYTES - 2)}`;
    const escWideVal = `\\u0101${"a".repeat(MAX_SCALAR_BYTES - 2)}`;
    const makeArray = (count: number, val: string, nl: string): string =>
      `["\u0101",${nl}${Array.from({ length: count }, () => `"${val}"`).join(`,${nl}`)}]`;

    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          await runJsonInBoundedWorker(makeArray(16, wideVal, nl), { summaryOnly }),
          "PARSE_JSON_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runJsonInBoundedWorker(makeArray(16, escWideVal, nl), { summaryOnly }),
          "PARSE_JSON_COMPLEXITY_LIMIT",
        );
      }
      assert.equal((await runJsonInBoundedWorker(makeArray(12, wideVal, nl))).ok, true);
      assert.equal((await runJsonInBoundedWorker(makeArray(12, escWideVal, nl))).ok, true);
    }
  });

  it("R12-01: bounds YAML shorthand tag length and expansion before Composer in 64 MiB workers (LF/CRLF)", async () => {
    const literal24M = "a".repeat(24 * MAX_SCALAR_BYTES);
    const pct24M = "%61".repeat(8 * MAX_SCALAR_BYTES);
    const tag1M = "a".repeat(MAX_SCALAR_BYTES - 1);

    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          await runYamlInBoundedWorker(`# \u0101${nl}!${literal24M} v${nl}`, { summaryOnly }),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runYamlInBoundedWorker(`# \u0101${nl}!${pct24M} v${nl}`, { summaryOnly }),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runYamlInBoundedWorker(
            `- \u0101${nl}${`- !${tag1M} 1${nl}`.repeat(24)}`,
            { summaryOnly },
          ),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
      }

      const positive = await runYamlInBoundedWorker(
        `%TAG !h! tag:yaml.org,2002:${nl}---${nl}!h!str \u0101${nl}`,
      );
      assert.equal(positive.ok, true);
      if (positive.ok) {
        assert.equal(positive.value, "\u0101");
      }
    }
  });

  it("R12-02: charges YAML %TAG directive handle and prefix storage before Set/Map hashing in 64 MiB workers (LF/CRLF)", async () => {
    const handle24M = "a".repeat(24 * MAX_SCALAR_BYTES);
    const makeHandles = (count: number, bodyLen: number, nl: string): string => {
      const body = "a".repeat(bodyLen);
      return (
        Array.from({ length: count }, (_, i) => `%TAG !k${i}${body}! tag:yaml.org,2002:${nl}`).join("") +
        `---${nl}\u0101${nl}`
      );
    };

    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          await runYamlInBoundedWorker(
            `%TAG !${handle24M}! tag:yaml.org,2002:${nl}---${nl}\u0101${nl}`,
            { summaryOnly },
          ),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runYamlInBoundedWorker(makeHandles(48, MAX_SCALAR_BYTES / 2, nl), { summaryOnly }),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
        assertDiagnosticError(
          await runYamlInBoundedWorker(makeHandles(16, MAX_SCALAR_BYTES, nl), { summaryOnly }),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
      }
      assert.equal((await runYamlInBoundedWorker(makeHandles(12, MAX_SCALAR_BYTES, nl))).ok, true);
    }
  });

  it("R13-01: rejects oversized verbatim tags before slicing or Set hashing in isolated 64 MiB workers (LF/CRLF)", () => {
    const tag24M = "a".repeat(24 * MAX_SCALAR_BYTES);
    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          runBoundedYamlWorkerInChildProcess(`!<${tag24M}> \u0101${nl}`, { summaryOnly }),
          "PARSE_YAML_UNSUPPORTED_TAG",
        );
      }
    }

    const positive = parseSafeYaml("!<tag:yaml.org,2002:str> \u0101\n", "verbatim-ok.yaml");
    assert.equal(positive.ok, true);
    if (positive.ok) {
      assert.equal(positive.value, "\u0101");
    }
  });

  it("R13-02: charges shorthand tag heap budget before handle slicing/Map lookup even with overridden maxScalarBytes (LF/CRLF)", () => {
    const handle24M = "a".repeat(24 * MAX_SCALAR_BYTES);
    for (const nl of ["\n", "\r\n"]) {
      for (const summaryOnly of [false, true]) {
        assertDiagnosticError(
          runBoundedYamlWorkerInChildProcess(
            `%TAG !h! tag:yaml.org,2002:${nl}---${nl}!${handle24M}!str \u0101${nl}`,
            { summaryOnly, parseOptions: { maxScalarBytes: 25 * MAX_SCALAR_BYTES } },
          ),
          "PARSE_YAML_COMPLEXITY_LIMIT",
        );
      }
    }
  });

  it("R13-03: validates long %TAG prefixes iteratively without RegExp stack overflow (LF/CRLF)", async () => {
    const prefix8M = "a".repeat(8 * MAX_SCALAR_BYTES);
    for (const nl of ["\n", "\r\n"]) {
      const globalRes = await runYamlInBoundedWorker(
        `%TAG !h! ${prefix8M}${nl}---${nl}\u0101${nl}`,
      );
      assert.equal(globalRes.ok, true);
      if (globalRes.ok) {
        assert.equal(globalRes.value, "\u0101");
      }

      const localRes = await runYamlInBoundedWorker(
        `%TAG !h! !${prefix8M}${nl}---${nl}\u0101${nl}`,
      );
      assert.equal(localRes.ok, true);
      if (localRes.ok) {
        assert.equal(localRes.value, "\u0101");
      }

      assertDiagnosticError(
        parseSafeYaml(`%TAG !h! ${"a".repeat(100_000)}%ZZ${nl}---${nl}1${nl}`, "bad-pct.yaml"),
        "PARSE_YAML_SYNTAX",
      );
      assertDiagnosticError(
        parseSafeYaml(`%TAG !h! [foo${nl}---${nl}1${nl}`, "bad-first.yaml"),
        "PARSE_YAML_SYNTAX",
      );
    }
  });

  it("R14-01 (Issue #5): rejects percent-encoded shorthand YAML tag suffixes before core-tag allowlist (LF/CRLF)", () => {
    const rejectedInputs = [
      "!!%73tr hello",
      "!!%73%74%72 hello",
      "!!%69nt 42",
      "!!%66loat 1.5",
      "!!%62ool true",
      '!!%6eull ""',
      "!!%6dap { a: 1 }",
      "!!%73eq [1]",
      "%TAG !t! tag:yaml.org,2002:{NL}---{NL}!t!%73tr hello",
      "%TAG ! tag:yaml.org,2002:{NL}---{NL}!%73tr hello",
      "%TAG !t! tag:yaml.org,2002:{NL}---{NL}!%73!tr hello",
      "%TAG !t! tag:yaml.org,2002:%73{NL}---{NL}!t!tr hello",
      "!<tag:yaml.org,2002:%73tr> hello",
    ];

    for (const nl of ["\n", "\r\n"]) {
      for (const tmpl of rejectedInputs) {
        const src = `${tmpl.replaceAll("{NL}", nl)}${nl}`;
        assertDiagnosticError(
          parseSafeYaml(src, "pct-tag.yaml"),
          "PARSE_YAML_UNSUPPORTED_TAG",
        );
      }

      const validCases = [
        "!!str 123",
        '!!int "42"',
        '!!float "1.5"',
        '!!bool "true"',
        '!!null ""',
        "!!map { a: 1 }",
        "!!seq [1]",
        `%TAG !t! tag:yaml.org,2002:${nl}---${nl}!t!str 123`,
        "!<tag:yaml.org,2002:str> 123",
      ];
      for (const src of validCases) {
        assert.equal(parseSafeYaml(`${src}${nl}`, "valid-tag.yaml").ok, true, `Expected ok: ${src}`);
      }
    }

    const start = performance.now();
    const manyValid = Array.from({ length: 20_000 }, (_, i) => `k${i}: !!str v${i}`).join("\n") + "\n";
    assert.equal(parseSafeYaml(manyValid, "many-valid-tags.yaml").ok, true);
    const elapsedMs = performance.now() - start;
    assert.equal(
      elapsedMs < 1_500,
      true,
      `Expected linear-time shorthand tag check (<1500ms), got ${elapsedMs.toFixed(1)}ms`,
    );
  });
});
