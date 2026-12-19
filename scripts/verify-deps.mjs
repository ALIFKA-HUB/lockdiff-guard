import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED_PROD_DEPS = ["yaml"];
const SOURCE_EXTENSIONS = new Set([".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"]);

const FORBIDDEN_MODULES =
  "(?:node:)?https?2?|undici(?:\\/[^'\"]*)?|node-fetch(?:\\/[^'\"]*)?|axios(?:\\/[^'\"]*)?|got(?:\\/[^'\"]*)?|superagent(?:\\/[^'\"]*)?|@octokit(?:\\/[^'\"]*)?|@actions\\/(?:http-client|github)(?:\\/[^'\"]*)?";

const FORBIDDEN_MODULE_PATTERNS = [
  {
    rule: "forbidden-http-import",
    regex: new RegExp(
      `(?:^|[^\\w$])(?:from\\s+|import\\s*\\(\\s*|require\\s*\\(\\s*|getBuiltinModule\\s*\\(\\s*)['"](${FORBIDDEN_MODULES})['"]`,
      "g",
    ),
  },
  {
    rule: "forbidden-http-side-effect-import",
    regex: new RegExp(`(?:^|[^\\w$])import\\s+['"](${FORBIDDEN_MODULES})['"]`, "g"),
  },
  {
    rule: "forbidden-global-fetch-bracket",
    regex: /\b(?:globalThis|global|window)\s*(?:\?\.)?\s*\[\s*['"`]fetch['"`]\s*\]/g,
  },
];

const FORBIDDEN_CODE_PATTERNS = [
  {
    rule: "forbidden-fetch-call",
    regex: /(?:^|[^\w$.])fetch\s*(?:<[^>\n]*>\s*)?\(/g,
  },
  {
    rule: "forbidden-global-fetch-member",
    regex: /\b(?:globalThis|global|window)\s*\??\.\s*fetch\b/g,
  },
  {
    rule: "forbidden-browser-http-client",
    regex: /(?:^|[^\w$.])(?:XMLHttpRequest|WebSocket)\b/g,
  },
];

const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "typeof",
  "void",
  "delete",
  "in",
  "of",
  "await",
  "yield",
  "new",
  "else",
  "do",
]);

function isIdentPart(ch) {
  return /[A-Za-z0-9_$]/.test(ch);
}

function canStartRegex(lastToken) {
  if (lastToken === "") {
    return true;
  }
  if (REGEX_PRECEDING_KEYWORDS.has(lastToken)) {
    return true;
  }
  return /[(\[{,;:!=?&|+\-*%<>~^]$/.test(lastToken);
}

/**
 * Single-pass linear lexer that preserves line breaks and produces:
 * - noComments: comments stripped, strings/templates kept intact (for module specifiers)
 * - codeOnly: comments, strings, regexes, and non-expression template text stripped
 */
export function stripCommentsAndStrings(source) {
  const noComments = [];
  const codeOnly = [];
  const templateBraceStack = [];
  let inTemplateText = false;
  let lastToken = "";

  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1] ?? "";

    if (inTemplateText) {
      if (ch === "\\" && i + 1 < source.length) {
        noComments.push(ch, next);
        codeOnly.push(" ", next === "\n" ? "\n" : " ");
        i += 2;
        continue;
      }
      if (ch === "`") {
        noComments.push(ch);
        codeOnly.push(ch);
        inTemplateText = false;
        lastToken = "`";
        i += 1;
        continue;
      }
      if (ch === "$" && next === "{") {
        noComments.push("${");
        codeOnly.push("${");
        templateBraceStack.push(0);
        inTemplateText = false;
        lastToken = "{";
        i += 2;
        continue;
      }
      noComments.push(ch);
      codeOnly.push(ch === "\n" ? "\n" : " ");
      i += 1;
      continue;
    }

    // Line comment
    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") {
        noComments.push(" ");
        codeOnly.push(" ");
        i += 1;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      noComments.push(" ", " ");
      codeOnly.push(" ", " ");
      i += 2;
      while (i < source.length) {
        if (source[i] === "*" && source[i + 1] === "/") {
          noComments.push(" ", " ");
          codeOnly.push(" ", " ");
          i += 2;
          break;
        }
        const c = source[i] === "\n" ? "\n" : " ";
        noComments.push(c);
        codeOnly.push(c);
        i += 1;
      }
      continue;
    }

    // Regex literal
    if (ch === "/" && canStartRegex(lastToken)) {
      noComments.push(ch);
      codeOnly.push(" ");
      i += 1;
      let inCharClass = false;
      while (i < source.length) {
        const rc = source[i];
        if (rc === "\\" && i + 1 < source.length) {
          noComments.push(rc, source[i + 1]);
          codeOnly.push(" ", source[i + 1] === "\n" ? "\n" : " ");
          i += 2;
          continue;
        }
        if (rc === "[") {
          inCharClass = true;
        } else if (rc === "]") {
          inCharClass = false;
        } else if (rc === "/" && !inCharClass) {
          noComments.push(rc);
          codeOnly.push(" ");
          i += 1;
          while (i < source.length && /[A-Za-z]/.test(source[i])) {
            noComments.push(source[i]);
            codeOnly.push(" ");
            i += 1;
          }
          break;
        } else if (rc === "\n") {
          noComments.push("\n");
          codeOnly.push("\n");
          i += 1;
          break;
        }
        noComments.push(rc);
        codeOnly.push(" ");
        i += 1;
      }
      lastToken = ")";
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      noComments.push(quote);
      codeOnly.push(quote);
      i += 1;
      while (i < source.length) {
        const sc = source[i];
        if (sc === "\\" && i + 1 < source.length) {
          noComments.push(sc, source[i + 1]);
          codeOnly.push(" ", source[i + 1] === "\n" ? "\n" : " ");
          i += 2;
          continue;
        }
        noComments.push(sc);
        if (sc === quote) {
          codeOnly.push(quote);
          i += 1;
          break;
        }
        codeOnly.push(sc === "\n" ? "\n" : " ");
        i += 1;
      }
      lastToken = quote;
      continue;
    }

    // Template literal start
    if (ch === "`") {
      noComments.push(ch);
      codeOnly.push(ch);
      inTemplateText = true;
      i += 1;
      continue;
    }

    // Track braces for template expressions `${ ... }`
    if (ch === "{" && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1] += 1;
    } else if (ch === "}" && templateBraceStack.length > 0) {
      const depth = templateBraceStack[templateBraceStack.length - 1];
      if (depth === 0) {
        templateBraceStack.pop();
        inTemplateText = true;
        noComments.push(ch);
        codeOnly.push(ch);
        i += 1;
        continue;
      }
      templateBraceStack[templateBraceStack.length - 1] = depth - 1;
    }

    // Identifier/keyword tracking for regex detection
    if (isIdentPart(ch)) {
      let end = i + 1;
      while (end < source.length && isIdentPart(source[end])) {
        end += 1;
      }
      const ident = source.slice(i, end);
      noComments.push(ident);
      codeOnly.push(ident);
      lastToken = ident;
      i = end;
      continue;
    }

    noComments.push(ch);
    codeOnly.push(ch);
    if (!/\s/.test(ch)) {
      lastToken = ch;
    }
    i += 1;
  }

  return {
    noComments: noComments.join(""),
    codeOnly: codeOnly.join(""),
  };
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text[i] === "\n") {
      line += 1;
    }
  }
  return line;
}

export function verifyPackageDependencies(pkg) {
  const errors = [];
  const depsObj = pkg?.dependencies;
  if (!depsObj || typeof depsObj !== "object" || Array.isArray(depsObj)) {
    errors.push('package.json "dependencies" must be an object containing only ["yaml"].');
    return errors;
  }

  const depKeys = Object.keys(depsObj).sort();
  if (
    depKeys.length !== ALLOWED_PROD_DEPS.length ||
    depKeys.some((key, idx) => key !== ALLOWED_PROD_DEPS[idx])
  ) {
    errors.push(
      `package.json "dependencies" must be strictly ${JSON.stringify(ALLOWED_PROD_DEPS)}, found ${JSON.stringify(depKeys)}.`,
    );
  } else if (typeof depsObj.yaml !== "string" || depsObj.yaml.trim().length === 0) {
    errors.push('package.json "dependencies.yaml" must be a non-empty version string.');
  }

  for (const field of ["optionalDependencies", "peerDependencies"]) {
    const val = pkg?.[field];
    if (val && typeof val === "object" && Object.keys(val).length > 0) {
      errors.push(
        `package.json "${field}" must be absent or empty, found ${JSON.stringify(Object.keys(val))}.`,
      );
    }
  }

  return errors;
}

export function scanSourceForForbiddenHttp(sourceText, relFile) {
  const violations = [];
  const { noComments, codeOnly } = stripCommentsAndStrings(sourceText);

  for (const { rule, regex } of FORBIDDEN_MODULE_PATTERNS) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(noComments)) !== null) {
      violations.push({
        file: relFile,
        line: lineNumberAt(noComments, match.index),
        rule,
        snippet: match[0].trim(),
      });
    }
  }

  for (const { rule, regex } of FORBIDDEN_CODE_PATTERNS) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(codeOnly)) !== null) {
      violations.push({
        file: relFile,
        line: lineNumberAt(codeOnly, match.index),
        rule,
        snippet: match[0].trim(),
      });
    }
  }

  return violations;
}

function collectSourceFiles(dir) {
  const files = [];
  if (!existsSync(dir)) {
    return files;
  }
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

export function runVerifyDeps(rootDir = process.cwd()) {
  const pkgPath = path.join(rootDir, "package.json");
  if (!existsSync(pkgPath)) {
    return {
      ok: false,
      scannedFiles: 0,
      errors: [`Missing package.json at ${pkgPath}`],
    };
  }

  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const errors = verifyPackageDependencies(pkg);

  const srcDir = path.join(rootDir, "src");
  const files = collectSourceFiles(srcDir);
  for (const fullPath of files) {
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join("/");
    const content = readFileSync(fullPath, "utf8");
    const violations = scanSourceForForbiddenHttp(content, relPath);
    for (const v of violations) {
      errors.push(
        `Forbidden HTTP client usage (${v.rule}) at ${v.file}:${v.line}: ${v.snippet}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    scannedFiles: files.length,
    errors,
  };
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
  const result = runVerifyDeps(targetDir);
  if (!result.ok) {
    for (const err of result.errors) {
      console.error(`verify:deps FAIL: ${err}`);
    }
    process.exit(1);
  }
  console.log(
    `verify:deps OK: dependencies=["yaml"], scanned ${result.scannedFiles} source file(s) in src/, 0 forbidden HTTP client usages.`,
  );
}
