import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import * as ast from "typescript/ast";
import { API, ScriptKind, ScriptTarget } from "typescript/sync";
import { buildActionBundle } from "./build-action.mjs";
import { scanSourceForForbiddenHttp } from "./verify-deps.mjs";

export const ALLOWED_BUNDLE_MODULES = new Set([
  "buffer",
  "node:buffer",
  "node:child_process",
  "node:crypto",
  "node:fs",
  "node:module",
  "node:path",
  "node:process",
  "node:url",
  "process",
]);

export const REQUIRED_YAML_NOTICE_STRINGS = [
  "Copyright Eemeli Aro <eemeli@gmail.com>",
  "Permission to use, copy, modify, and/or distribute this software for any purpose",
  'THE SOFTWARE IS PROVIDED "AS IS"',
];

const FORBIDDEN_ELEMENT_KEYS = new Set([
  "getBuiltinModule",
  "createRequire",
  "__require",
  "__lockdiffCreateRequire",
  "fetch",
  "require",
  "XMLHttpRequest",
  "WebSocket",
]);

const FORBIDDEN_GLOBAL_ELEMENT_KEYS = new Set([
  "process",
  "module",
  "Buffer",
]);

const GLOBAL_IDENTIFIERS = new Set([
  "globalThis",
  "global",
  "window",
  "self",
]);

const LOADER_NAMES = new Set([
  "require",
  "__require",
  "createRequire",
  "__lockdiffCreateRequire",
  "getBuiltinModule",
]);

const DISALLOWED_INPUT_DIR_SEGMENTS = new Set([
  "tests",
  "test",
  "scripts",
]);

const CANONICAL_ESBUILD_REQUIRE_DECL =
  '__require = ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, { get: (a, b) => (typeof require !== "undefined" ? require : a)[b] }) : x)(function(x) { if (typeof require !== "undefined") return require.apply(this, arguments); throw Error(\'Dynamic require of "\' + x + \'" is not supported\'); })';

const MACHINE_COMMENT_PATTERNS = [
  { label: "Windows drive comment path", regex: /\/\/ [A-Za-z]:/ },
  { label: "macOS user comment path", regex: /\/\/ \/Users\// },
  { label: "Linux home comment path", regex: /\/\/ \/home\// },
  { label: "Windows backslash module comment", regex: /\/\/ (?:src|node_modules)\\/ },
];

const FATAL_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function collectPathVariants(rawPath, { appendSeparator = false } = {}) {
  const trimmed = rawPath.replace(/[\\/]+$/, "");
  if (trimmed.length === 0) {
    return [];
  }
  const forward = trimmed.replace(/\\/g, "/");
  const backward = trimmed.replace(/\//g, "\\");
  const set = new Set();
  if (appendSeparator) {
    set.add(`${forward}/`);
    set.add(`${backward}\\`);
    set.add(`${trimmed}/`);
    set.add(`${trimmed}\\`);
  } else {
    set.add(trimmed);
    set.add(forward);
    set.add(backward);
  }
  return [...set];
}

function unwrapExpression(node) {
  let current = node;
  while (
    current &&
    (ast.isParenthesizedExpression(current) ||
      ast.isAsExpression(current) ||
      ast.isTypeAssertion(current) ||
      ast.isSatisfiesExpression(current) ||
      ast.isNonNullExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

function unwrapCallCallee(node) {
  let current = unwrapExpression(node);
  while (
    current &&
    ast.isBinaryExpression(current) &&
    current.operatorToken.kind === ast.SyntaxKind.CommaToken
  ) {
    current = unwrapExpression(current.right);
  }
  return current;
}

function getStaticStringLiteral(node) {
  if (!node) {
    return null;
  }
  const unwrapped = unwrapExpression(node);
  if (ast.isStringLiteral(unwrapped) || ast.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return unwrapped.text;
  }
  return null;
}

function isImportMetaUrl(node) {
  const unwrapped = unwrapExpression(node);
  if (!unwrapped || !ast.isPropertyAccessExpression(unwrapped) || unwrapped.questionDotToken) {
    return false;
  }
  const expr = unwrapExpression(unwrapped.expression);
  return (
    ast.isMetaProperty(expr) &&
    expr.keywordToken === ast.SyntaxKind.ImportKeyword &&
    expr.name.text === "meta" &&
    unwrapped.name.text === "url"
  );
}

function normalizeDeclText(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s*([(),{}:;[\]])\s*/g, "$1")
    .trim();
}

const NORMALIZED_CANONICAL_REQUIRE_DECL = normalizeDeclText(CANONICAL_ESBUILD_REQUIRE_DECL);

function findAllowedShimNodes(sourceFile, bundleText) {
  const allowedImportSpecifiers = new Set();
  const allowedCreateRequireIdentifiers = new Set();
  let allowedCreateRequireCall = null;
  let allowedEsbuildRequireApplyCall = null;
  let sawCreateRequireImport = false;
  let sawEsbuildRequireDecl = false;

  for (const stmt of sourceFile.statements) {
    if (
      ast.isImportDeclaration(stmt) &&
      stmt.moduleSpecifier &&
      ast.isStringLiteral(stmt.moduleSpecifier) &&
      stmt.moduleSpecifier.text === "node:module" &&
      stmt.importClause?.namedBindings &&
      ast.isNamedImports(stmt.importClause.namedBindings)
    ) {
      for (const spec of stmt.importClause.namedBindings.elements) {
        if (
          spec.propertyName?.text === "createRequire" &&
          spec.name.text === "__lockdiffCreateRequire"
        ) {
          if (!sawCreateRequireImport) {
            sawCreateRequireImport = true;
            allowedImportSpecifiers.add(spec.propertyName);
            allowedCreateRequireIdentifiers.add(spec.name);
          }
        }
      }
    }

    if (
      ast.isVariableStatement(stmt) &&
      stmt.declarationList.declarations.length === 1
    ) {
      const decl = stmt.declarationList.declarations[0];
      if (
        ast.isIdentifier(decl.name) &&
        decl.name.text === "require" &&
        decl.initializer &&
        allowedCreateRequireCall === null
      ) {
        const init = unwrapExpression(decl.initializer);
        if (
          ast.isCallExpression(init) &&
          !init.questionDotToken &&
          ast.isIdentifier(unwrapExpression(init.expression)) &&
          unwrapExpression(init.expression).text === "__lockdiffCreateRequire" &&
          init.arguments.length === 1 &&
          isImportMetaUrl(init.arguments[0])
        ) {
          allowedCreateRequireCall = init;
          allowedCreateRequireIdentifiers.add(unwrapExpression(init.expression));
        }
      }

      if (
        ast.isIdentifier(decl.name) &&
        decl.name.text === "__require" &&
        !sawEsbuildRequireDecl
      ) {
        const rawDecl = bundleText.slice(decl.getStart(sourceFile), decl.getEnd());
        if (normalizeDeclText(rawDecl) === NORMALIZED_CANONICAL_REQUIRE_DECL) {
          sawEsbuildRequireDecl = true;
          const init = unwrapExpression(decl.initializer);
          if (ast.isCallExpression(init) && init.arguments.length === 1) {
            const fnExpr = unwrapExpression(init.arguments[0]);
            if (ast.isFunctionExpression(fnExpr) && fnExpr.body) {
              for (const bodyStmt of fnExpr.body.statements) {
                if (
                  ast.isIfStatement(bodyStmt) &&
                  ast.isReturnStatement(bodyStmt.thenStatement) &&
                  bodyStmt.thenStatement.expression
                ) {
                  const retExpr = unwrapExpression(bodyStmt.thenStatement.expression);
                  if (
                    ast.isCallExpression(retExpr) &&
                    !retExpr.questionDotToken &&
                    ast.isPropertyAccessExpression(retExpr.expression) &&
                    !retExpr.expression.questionDotToken &&
                    ast.isIdentifier(retExpr.expression.expression) &&
                    retExpr.expression.expression.text === "require" &&
                    retExpr.expression.name.text === "apply" &&
                    retExpr.arguments.length === 2 &&
                    retExpr.arguments[0].kind === ast.SyntaxKind.ThisKeyword &&
                    ast.isIdentifier(retExpr.arguments[1]) &&
                    retExpr.arguments[1].text === "arguments"
                  ) {
                    allowedEsbuildRequireApplyCall = retExpr;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return {
    allowedImportSpecifiers,
    allowedCreateRequireIdentifiers,
    allowedCreateRequireCall: sawCreateRequireImport ? allowedCreateRequireCall : null,
    allowedEsbuildRequireApplyCall,
    sawCreateRequireImport,
  };
}

function isLoaderTarget(expr) {
  const unwrapped = unwrapExpression(expr);
  if (!unwrapped) {
    return false;
  }
  if (ast.isIdentifier(unwrapped) && LOADER_NAMES.has(unwrapped.text)) {
    return true;
  }
  if (ast.isPropertyAccessExpression(unwrapped) && LOADER_NAMES.has(unwrapped.name.text)) {
    return true;
  }
  return false;
}

function auditBundleAst(bundleText, errors) {
  // Verify the bundle parses as valid ESM JavaScript without syntax errors.
  try {
    esbuild.transformSync(bundleText, {
      loader: "js",
      format: "esm",
      target: "node24",
    });
  } catch (err) {
    const details = Array.isArray(err?.errors)
      ? err.errors
          .map((e) => {
            const loc = e.location ? `${e.location.line}:${e.location.column}` : "unknown";
            return `${loc} ${e.text}`;
          })
          .join("; ")
      : err instanceof Error
        ? err.message
        : String(err);
    errors.push(`Bundle failed JavaScript syntax check: ${details}`);
    return;
  }

  const api = new API();
  let retained;
  try {
    retained = api.createSourceFile("dist/index.js", bundleText, {
      scriptKind: ScriptKind.JS,
      languageVersion: ScriptTarget.ESNext,
    });
    const sourceFile = retained.sourceFile;
    const shim = findAllowedShimNodes(sourceFile, bundleText);

    // If the banner shim is present, ensure __lockdiffCreateRequire is only used by its exact init call.
    const allowedCreateRequireCall = shim.allowedCreateRequireCall;

    // Iterative (explicit stack) AST walk — no deep recursion.
    const stack = [sourceFile];
    while (stack.length > 0) {
      const node = stack.pop();

      if (ast.isImportDeclaration(node) || ast.isExportDeclaration(node)) {
        if (node.moduleSpecifier) {
          const line = lineOf(sourceFile, node.moduleSpecifier);
          if (!ast.isStringLiteral(node.moduleSpecifier)) {
            errors.push(
              `Non-literal module specifier in import/export declaration at dist/index.js:${line}.`,
            );
          } else if (!ALLOWED_BUNDLE_MODULES.has(node.moduleSpecifier.text)) {
            errors.push(
              `Disallowed external module specifier "${node.moduleSpecifier.text}" at dist/index.js:${line}.`,
            );
          }
        }
      } else if (ast.isCallExpression(node)) {
        const expr = unwrapCallCallee(node.expression);
        const line = lineOf(sourceFile, node);

        if (expr.kind === ast.SyntaxKind.ImportKeyword) {
          const spec = node.arguments.length === 1 ? getStaticStringLiteral(node.arguments[0]) : null;
          if (spec !== null) {
            errors.push(
              `Disallowed dynamic import("${spec}") at dist/index.js:${line}.`,
            );
          } else {
            errors.push(
              `Disallowed dynamic import() with non-static specifier at dist/index.js:${line}.`,
            );
          }
        } else if (ast.isIdentifier(expr)) {
          const name = expr.text;
          if (name === "require" || name === "__require") {
            const spec = node.arguments.length === 1 ? getStaticStringLiteral(node.arguments[0]) : null;
            if (spec === null) {
              errors.push(
                `Disallowed dynamic ${name}() call with non-static specifier at dist/index.js:${line}.`,
              );
            } else if (!ALLOWED_BUNDLE_MODULES.has(spec)) {
              errors.push(
                `Disallowed external module specifier "${spec}" in ${name}() at dist/index.js:${line}.`,
              );
            }
          } else if (name === "__lockdiffCreateRequire") {
            if (node !== allowedCreateRequireCall) {
              errors.push(
                `Disallowed __lockdiffCreateRequire() call at dist/index.js:${line}.`,
              );
            }
          } else if (name === "createRequire") {
            errors.push(`Disallowed createRequire() call at dist/index.js:${line}.`);
          } else if (name === "getBuiltinModule") {
            const spec = node.arguments.length === 1 ? getStaticStringLiteral(node.arguments[0]) : null;
            if (spec === null) {
              errors.push(
                `Disallowed dynamic getBuiltinModule() call at dist/index.js:${line}.`,
              );
            } else if (!ALLOWED_BUNDLE_MODULES.has(spec)) {
              errors.push(
                `Disallowed external module specifier "${spec}" in getBuiltinModule() at dist/index.js:${line}.`,
              );
            }
          }
        } else if (ast.isPropertyAccessExpression(expr)) {
          const propName = expr.name.text;
          if (propName === "require" || propName === "__require") {
            const spec = node.arguments.length === 1 ? getStaticStringLiteral(node.arguments[0]) : null;
            if (spec === null) {
              errors.push(
                `Disallowed dynamic *.${propName}() call with non-static specifier at dist/index.js:${line}.`,
              );
            } else if (!ALLOWED_BUNDLE_MODULES.has(spec)) {
              errors.push(
                `Disallowed external module specifier "${spec}" in *.${propName}() at dist/index.js:${line}.`,
              );
            }
          } else if (propName === "createRequire" || propName === "__lockdiffCreateRequire") {
            errors.push(`Disallowed *.${propName}() call at dist/index.js:${line}.`);
          } else if (propName === "getBuiltinModule") {
            const spec = node.arguments.length === 1 ? getStaticStringLiteral(node.arguments[0]) : null;
            if (spec === null) {
              errors.push(
                `Disallowed dynamic *.getBuiltinModule() call at dist/index.js:${line}.`,
              );
            } else if (!ALLOWED_BUNDLE_MODULES.has(spec)) {
              errors.push(
                `Disallowed external module specifier "${spec}" in *.getBuiltinModule() at dist/index.js:${line}.`,
              );
            }
          } else if (
            (propName === "call" || propName === "apply") &&
            isLoaderTarget(expr.expression)
          ) {
            if (node !== shim.allowedEsbuildRequireApplyCall) {
              errors.push(
                `Disallowed loader .${propName}() invocation at dist/index.js:${line}.`,
              );
            }
          }
        }
      } else if (ast.isElementAccessExpression(node)) {
        const key = getStaticStringLiteral(node.argumentExpression);
        if (key !== null) {
          const line = lineOf(sourceFile, node);
          if (FORBIDDEN_ELEMENT_KEYS.has(key)) {
            errors.push(
              `Disallowed bracket access ["${key}"] at dist/index.js:${line}.`,
            );
          } else if (FORBIDDEN_GLOBAL_ELEMENT_KEYS.has(key)) {
            const target = unwrapExpression(node.expression);
            if (ast.isIdentifier(target) && GLOBAL_IDENTIFIERS.has(target.text)) {
              errors.push(
                `Disallowed global bracket access ${target.text}["${key}"] at dist/index.js:${line}.`,
              );
            }
          }
        }
      } else if (ast.isIdentifier(node)) {
        if (node.text === "__lockdiffCreateRequire") {
          const isAllowed =
            shim.allowedCreateRequireIdentifiers.has(node) &&
            (shim.sawCreateRequireImport && allowedCreateRequireCall !== null);
          if (!isAllowed) {
            errors.push(
              `Disallowed __lockdiffCreateRequire reference at dist/index.js:${lineOf(sourceFile, node)}.`,
            );
          }
        } else if (node.text === "createRequire") {
          if (!shim.allowedImportSpecifiers.has(node)) {
            errors.push(
              `Disallowed createRequire reference at dist/index.js:${lineOf(sourceFile, node)}.`,
            );
          }
        }
      }

      const children = [];
      node.forEachChild((child) => {
        children.push(child);
      });
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i]);
      }
    }
  } finally {
    retained?.dispose();
    api.close();
  }
}

export function auditMetafile(metafile) {
  const errors = [];

  // 1. Validate metafile.inputs strictly by normalized path segments
  const inputs = metafile?.inputs;
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) {
    errors.push("Missing or invalid esbuild metafile.inputs.");
  } else {
    const keys = Object.keys(inputs).sort();
    if (keys.length === 0) {
      errors.push("esbuild metafile.inputs must be non-empty.");
    }
    for (const rawKey of keys) {
      if (rawKey.includes("\0")) {
        errors.push(`Disallowed NUL byte in bundle metafile input path: ${JSON.stringify(rawKey)}`);
        continue;
      }
      if (rawKey.includes("\\")) {
        errors.push(`Disallowed backslash in bundle metafile input path: ${rawKey}`);
        continue;
      }
      if (rawKey.startsWith("/")) {
        errors.push(`Disallowed absolute leading "/" in bundle metafile input path: ${rawKey}`);
        continue;
      }
      if (/^[a-zA-Z]:/.test(rawKey)) {
        errors.push(`Disallowed Windows drive prefix in bundle metafile input path: ${rawKey}`);
        continue;
      }

      const segments = rawKey.split("/");
      if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
        errors.push(`Disallowed empty or relative segment in bundle metafile input path: ${rawKey}`);
        continue;
      }

      let subSegments = null;
      if (segments[0] === "src" && segments.length >= 2) {
        subSegments = segments.slice(1);
      } else if (
        segments[0] === "node_modules" &&
        segments[1] === "yaml" &&
        segments.length >= 3
      ) {
        subSegments = segments.slice(2);
      } else {
        errors.push(
          `Disallowed input in bundle metafile (must be under src/ or node_modules/yaml/): ${rawKey}`,
        );
        continue;
      }

      if (subSegments.includes("node_modules")) {
        errors.push(`Disallowed nested node_modules segment in bundle metafile input: ${rawKey}`);
        continue;
      }

      const dirSegments = subSegments.slice(0, -1);
      if (dirSegments.some((seg) => DISALLOWED_INPUT_DIR_SEGMENTS.has(seg))) {
        errors.push(`Unexpected non-runtime directory segment in bundle metafile input: ${rawKey}`);
      }
    }
  }

  // 2. Validate metafile.outputs: exactly 1 output entry and all imports allowlisted
  const outputs = metafile?.outputs;
  if (!outputs || typeof outputs !== "object" || Array.isArray(outputs)) {
    errors.push("Missing or invalid esbuild metafile.outputs.");
  } else {
    const outputKeys = Object.keys(outputs);
    if (outputKeys.length !== 1) {
      errors.push(`Expected exactly 1 esbuild metafile output entry, got ${outputKeys.length}.`);
    } else {
      const outputKey = outputKeys[0];
      const output = outputs[outputKey];
      if (!output || typeof output !== "object" || Array.isArray(output)) {
        errors.push(`Invalid esbuild metafile output entry: ${outputKey}`);
      } else if (!Array.isArray(output.imports)) {
        errors.push(`Missing or invalid imports array in esbuild metafile output: ${outputKey}`);
      } else {
        for (const imp of output.imports) {
          if (!imp || typeof imp !== "object" || typeof imp.path !== "string" || imp.path.length === 0) {
            errors.push(`Invalid import entry in esbuild metafile output: ${outputKey}`);
            continue;
          }
          if (!ALLOWED_BUNDLE_MODULES.has(imp.path)) {
            errors.push(
              `Disallowed external import "${imp.path}" in esbuild metafile output ${outputKey}.`,
            );
          }
        }
      }
    }
  }

  return errors;
}

export function auditBundleContent(bundleText, metafile, options = {}) {
  const errors = [];

  if (typeof bundleText !== "string" || bundleText.length === 0) {
    errors.push("Bundle content must be a non-empty string.");
    return errors;
  }

  // 1. Forbidden HTTP client usage check (shared with verify-deps.mjs)
  const httpViolations = scanSourceForForbiddenHttp(bundleText, "dist/index.js");
  for (const v of httpViolations) {
    errors.push(
      `Forbidden HTTP client usage (${v.rule}) at ${v.file}:${v.line}: ${v.snippet}`,
    );
  }

  // 2. Syntax-aware AST audit of imports, dynamic loaders, shims, and bracket accesses
  auditBundleAst(bundleText, errors);

  // 3. Required verbatim upstream yaml ISC license notice strings
  for (const notice of REQUIRED_YAML_NOTICE_STRINGS) {
    if (!bundleText.includes(notice)) {
      errors.push(`Missing required yaml ISC license notice string: ${JSON.stringify(notice)}.`);
    }
  }

  // 4. Audit metafile.inputs and metafile.outputs strictly
  for (const err of auditMetafile(metafile)) {
    errors.push(err);
  }

  // 5. Reject leaked machine-specific comment or absolute paths
  for (const { label, regex } of MACHINE_COMMENT_PATTERNS) {
    if (regex.test(bundleText)) {
      errors.push(`Bundle contains leaked ${label}.`);
    }
  }

  const caseInsensitive = (options.platform ?? process.platform) === "win32";
  const haystack = caseInsensitive ? bundleText.toLowerCase() : bundleText;

  if (typeof options.rootDir === "string" && options.rootDir.length > 0) {
    const variants = collectPathVariants(options.rootDir, { appendSeparator: false });
    for (const variant of variants) {
      const needle = caseInsensitive ? variant.toLowerCase() : variant;
      if (needle.length > 0 && haystack.includes(needle)) {
        errors.push("Bundle contains leaked workspace root path.");
        break;
      }
    }
  }

  const homeDir =
    options.homeDir !== undefined ? options.homeDir : os.homedir();
  if (typeof homeDir === "string" && homeDir.length >= 4) {
    const variants = collectPathVariants(homeDir, { appendSeparator: true });
    for (const variant of variants) {
      const needle = caseInsensitive ? variant.toLowerCase() : variant;
      if (needle.length > 0 && haystack.includes(needle)) {
        errors.push("Bundle contains leaked user home directory path.");
        break;
      }
    }
  }

  return errors;
}

export function compareBundleBytes(diskBuf, expectedCode, platform = process.platform) {
  if (!Buffer.isBuffer(diskBuf) || typeof expectedCode !== "string") {
    return false;
  }

  if (platform !== "win32") {
    return Buffer.compare(diskBuf, Buffer.from(expectedCode, "utf8")) === 0;
  }

  let diskText;
  try {
    diskText = FATAL_UTF8_DECODER.decode(diskBuf);
  } catch {
    return false;
  }

  if (/\r(?!\n)/.test(diskText)) {
    return false;
  }

  return diskText.replaceAll("\r\n", "\n") === expectedCode;
}

export async function runVerifyBundle(rootDir = process.cwd(), options = {}) {
  let outPath;
  let displayPath = "dist/index.js";

  if (options?.bundlePath !== undefined) {
    if (typeof options.bundlePath !== "string" || options.bundlePath.length === 0) {
      return {
        ok: false,
        errors: ["Invalid options.bundlePath: must be a non-empty string."],
        sha256: "",
        bytes: 0,
        inputCount: 0,
      };
    }
    outPath = path.isAbsolute(options.bundlePath)
      ? options.bundlePath
      : path.resolve(rootDir, options.bundlePath);
    const rel = path.relative(rootDir, outPath);
    displayPath = rel && !rel.startsWith("..") ? rel.replaceAll("\\", "/") : outPath;
  } else {
    outPath = path.join(rootDir, "dist", "index.js");
  }

  if (!existsSync(outPath)) {
    return {
      ok: false,
      errors: [`Missing bundle file at ${displayPath} (${outPath}).`],
      sha256: "",
      bytes: 0,
      inputCount: 0,
    };
  }

  let st;
  try {
    st = statSync(outPath);
  } catch {
    return {
      ok: false,
      errors: [`Unable to stat ${displayPath}.`],
      sha256: "",
      bytes: 0,
      inputCount: 0,
    };
  }
  if (!st.isFile()) {
    return {
      ok: false,
      errors: [`${displayPath} must be a regular file.`],
      sha256: "",
      bytes: 0,
      inputCount: 0,
    };
  }

  const diskBuf = readFileSync(outPath);
  const expected = await buildActionBundle({ rootDir, write: false });
  const inputCount = Object.keys(expected.metafile?.inputs ?? {}).length;
  const auditOptions = { rootDir, homeDir: os.homedir() };

  const errors = [];
  for (const err of auditBundleContent(expected.code, expected.metafile, auditOptions)) {
    errors.push(`[rebuilt] ${err}`);
  }

  let diskText = null;
  try {
    diskText = FATAL_UTF8_DECODER.decode(diskBuf);
  } catch {
    errors.push(`[disk] ${displayPath} is not valid UTF-8.`);
  }

  if (diskText !== null) {
    for (const err of auditBundleContent(diskText, expected.metafile, auditOptions)) {
      errors.push(`[disk] ${err}`);
    }
  }

  if (!compareBundleBytes(diskBuf, expected.code)) {
    errors.push(
      `${displayPath} does not match deterministic rebuild from source. Run \`npm run build:action\`.`,
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    sha256: expected.sha256,
    bytes: expected.bytes,
    inputCount,
  };
}

function parseCliArgs(argv) {
  let targetDir = process.cwd();
  let bundlePath;
  let sawTargetDir = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--bundle") {
      if (bundlePath !== undefined) {
        throw new Error("Duplicate --bundle flag.");
      }
      const value = argv[i + 1];
      if (typeof value !== "string" || value.length === 0 || value.startsWith("-")) {
        throw new Error("Missing value for --bundle flag.");
      }
      bundlePath = path.resolve(process.cwd(), value);
      i += 1;
    } else if (arg.startsWith("--bundle=")) {
      if (bundlePath !== undefined) {
        throw new Error("Duplicate --bundle flag.");
      }
      const value = arg.slice("--bundle=".length);
      if (value.length === 0) {
        throw new Error("Missing value for --bundle flag.");
      }
      bundlePath = path.resolve(process.cwd(), value);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown CLI argument: ${arg}`);
    } else {
      if (sawTargetDir) {
        throw new Error(`Unexpected extra CLI argument: ${arg}`);
      }
      targetDir = path.resolve(arg);
      sawTargetDir = true;
    }
  }

  return { targetDir, bundlePath };
}

function isMainEntrypoint(moduleUrl) {
  const invoked = process.argv[1];
  if (typeof invoked !== "string" || invoked.length === 0) {
    return false;
  }
  const modulePath = fileURLToPath(moduleUrl);
  const resolvedInvoked = path.resolve(invoked);
  try {
    const realModule = realpathSync(modulePath);
    const realInvoked = realpathSync(resolvedInvoked);
    if (process.platform === "win32") {
      return realModule.toLowerCase() === realInvoked.toLowerCase();
    }
    return realModule === realInvoked;
  } catch {
    return pathToFileURL(resolvedInvoked).href === moduleUrl;
  }
}

if (isMainEntrypoint(import.meta.url)) {
  try {
    const { targetDir, bundlePath } = parseCliArgs(process.argv.slice(2));
    const options = bundlePath !== undefined ? { bundlePath } : {};
    const result = await runVerifyBundle(targetDir, options);
    if (!result.ok) {
      for (const err of result.errors) {
        console.error(`verify:bundle FAIL: ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `verify:bundle OK: dist/index.js (${result.bytes} bytes, sha256=${result.sha256}, ${result.inputCount} inputs in src/+yaml, 0 HTTP imports, exact rebuild match).`,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`verify:bundle FAIL: ${message}`);
    process.exit(1);
  }
}
