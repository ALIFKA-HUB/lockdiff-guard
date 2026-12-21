import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as esbuild from "esbuild";

const CREATE_REQUIRE_SHIM =
  'import { createRequire as __lockdiffCreateRequire } from "node:module";\nconst require = __lockdiffCreateRequire(import.meta.url);\n';

const WINDOWS_MODULE_COMMENT_RE = /\/\/ (?:src|node_modules)\\/;

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n*$/, "\n");
}

function buildBundleBanner(rootDir) {
  const pkgPath = path.join(rootDir, "node_modules", "yaml", "package.json");
  const licensePath = path.join(rootDir, "node_modules", "yaml", "LICENSE");

  if (!existsSync(pkgPath) || !existsSync(licensePath)) {
    throw new Error(
      "Missing node_modules/yaml/package.json or node_modules/yaml/LICENSE required for bundled third-party notice.",
    );
  }

  let pkg;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse node_modules/yaml/package.json: ${message}`);
  }

  for (const field of ["name", "version", "license"]) {
    if (typeof pkg?.[field] !== "string" || pkg[field].trim().length === 0) {
      throw new Error(`Missing or invalid "${field}" in node_modules/yaml/package.json.`);
    }
  }

  const licenseText = readFileSync(licensePath, "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trimEnd();

  if (licenseText.trim().length === 0) {
    throw new Error("node_modules/yaml/LICENSE is empty.");
  }
  if (licenseText.includes("*/")) {
    throw new Error(
      'node_modules/yaml/LICENSE contains "*/" which would prematurely terminate the banner comment.',
    );
  }

  const noticeLines = [
    "/*!",
    " * Third-party notices bundled in this artifact:",
    ` * ${pkg.name}@${pkg.version} (${pkg.license} License)`,
    " *",
    ...licenseText.split("\n").map((line) => (line.length === 0 ? " *" : ` * ${line}`)),
    " */",
  ];

  return `${noticeLines.join("\n")}\n${CREATE_REQUIRE_SHIM}`;
}

function assertNoLeakedHostPaths(code, rootDir) {
  if (WINDOWS_MODULE_COMMENT_RE.test(code)) {
    throw new Error("Bundle contains Windows backslash module path comment (// src\\ or // node_modules\\).");
  }

  const resolvedRoot = path.resolve(rootDir);
  if (resolvedRoot.length === 0) {
    return;
  }

  const forwardRoot = resolvedRoot.replace(/\\/g, "/");
  const backwardRoot = resolvedRoot.replace(/\//g, "\\");
  const candidates = new Set([resolvedRoot, forwardRoot, backwardRoot]);

  const haystack = process.platform === "win32" ? code.toLowerCase() : code;
  for (const candidate of candidates) {
    if (candidate.length === 0) continue;
    const needle = process.platform === "win32" ? candidate.toLowerCase() : candidate;
    if (haystack.includes(needle)) {
      throw new Error("Bundle contains leaked host absolute path.");
    }
  }
}

export async function buildActionBundle({ rootDir = process.cwd(), write = true } = {}) {
  const result = await esbuild.build({
    absWorkingDir: rootDir,
    entryPoints: ["src/action.ts"],
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    sourcemap: false,
    minify: false,
    keepNames: true,
    legalComments: "inline",
    metafile: true,
    write: false,
    banner: {
      js: buildBundleBanner(rootDir),
    },
  });

  if (!Array.isArray(result.outputFiles) || result.outputFiles.length !== 1) {
    throw new Error(`Expected exactly 1 esbuild output file, got ${result.outputFiles?.length ?? 0}.`);
  }

  const code = normalizeLineEndings(result.outputFiles[0].text);
  assertNoLeakedHostPaths(code, rootDir);

  const buf = Buffer.from(code, "utf8");
  const bytes = buf.byteLength;
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const outPath = path.join(rootDir, "dist", "index.js");

  if (write === true) {
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, code, "utf8");
  }

  return { code, bytes, sha256, metafile: result.metafile, outPath };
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
    const { bytes, sha256 } = await buildActionBundle({ write: true });
    console.log(`build:action OK: dist/index.js (${bytes} bytes, sha256=${sha256}).`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`build:action FAIL: ${message}`);
    process.exit(1);
  }
}
