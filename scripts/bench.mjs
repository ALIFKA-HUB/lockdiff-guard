import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_PATH);
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const SCAN_MODULE_PATH = path.join(REPO_ROOT, "build", "src", "core", "scan.js");

const ENTRY_COUNT = 5_000;
const CHANGED_COUNT = 200;
const KIB_PER_MIB = 1024;
const WORKER_TIMEOUT_MS = 60_000;
const WORKER_MAX_BUFFER = 1024 * 1024;

const SCENARIOS = Object.freeze([
  Object.freeze({
    id: "npm-v3",
    label: "package-lock.json v3",
    filePath: "package-lock.json",
    format: "npm-v3",
    maxMs: 1_000,
    maxRssBudgetMiB: 150,
    expectedDecision: "block",
    expectedFindings: 40,
  }),
  Object.freeze({
    id: "pnpm-v9",
    label: "pnpm-lock.yaml v9.0",
    filePath: "pnpm-lock.yaml",
    format: "pnpm-v9",
    maxMs: 2_000,
    maxRssBudgetMiB: 256,
    expectedDecision: "block",
    expectedFindings: 40,
  }),
]);

const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));

function failUsage(message) {
  console.error(`Error: ${message}`);
  console.error(
    "Usage: node scripts/bench.mjs [--assert]\n       node scripts/bench.mjs --worker <npm-v3|pnpm-v9>",
  );
  process.exit(1);
}

function parseCliArgs(argv) {
  let assertMode = false;
  let workerId = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--assert") {
      if (workerId !== null) {
        failUsage('Cannot combine "--assert" with "--worker".');
      }
      if (assertMode) {
        failUsage('Duplicate "--assert" flag.');
      }
      assertMode = true;
    } else if (arg === "--worker") {
      if (assertMode) {
        failUsage('Cannot combine "--worker" with "--assert".');
      }
      if (workerId !== null) {
        failUsage('Duplicate "--worker" flag.');
      }
      const value = argv[i + 1];
      if (value === undefined || !SCENARIO_BY_ID.has(value)) {
        failUsage(
          `Invalid or missing "--worker" scenario. Expected one of: ${SCENARIOS.map((s) => s.id).join(", ")}.`,
        );
      }
      workerId = value;
      i += 1;
    } else {
      failUsage(`Unknown argument: ${arg}`);
    }
  }

  return { assertMode, workerId };
}

function ensureBuildExists() {
  if (!existsSync(SCAN_MODULE_PATH)) {
    console.error(
      'Missing build/src/core/scan.js. Run "npm run build:test" or "npm run bench" first.',
    );
    process.exit(1);
  }
}

function makeSri(index, variant) {
  const buf = Buffer.allocUnsafe(64);
  const seed = (index * 31 + variant * 17) & 0xff;
  for (let i = 0; i < 64; i += 1) {
    buf[i] = (seed + i * 7) & 0xff;
  }
  return `sha512-${buf.toString("base64")}`;
}

function generateNpmFixtures(totalEntries, changedCount) {
  const basePackages = {
    "": {
      name: "bench-app",
      version: "1.0.0",
    },
  };
  const headPackages = {
    "": {
      name: "bench-app",
      version: "1.0.0",
    },
  };

  for (let i = 0; i < totalEntries; i += 1) {
    const name = `pkg-${String(i).padStart(4, "0")}`;
    const key = `node_modules/${name}`;
    const baseEntry = {
      version: "1.0.0",
      resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
      integrity: makeSri(i, 0),
    };
    basePackages[key] = baseEntry;

    if (i < changedCount) {
      const host = i >= 20 && i < 40 ? "evil.example" : "registry.npmjs.org";
      const headEntry = {
        version: "1.0.1",
        resolved: `https://${host}/${name}/-/${name}-1.0.1.tgz`,
        integrity: makeSri(i, 1),
      };
      if (i < 20) {
        headEntry.hasInstallScript = true;
      }
      headPackages[key] = headEntry;
    } else {
      headPackages[key] = baseEntry;
    }
  }

  const baseText = JSON.stringify({
    name: "bench-app",
    lockfileVersion: 3,
    requires: true,
    packages: basePackages,
  });
  const headText = JSON.stringify({
    name: "bench-app",
    lockfileVersion: 3,
    requires: true,
    packages: headPackages,
  });

  return { baseText, headText };
}

function generatePnpmFixtures(totalEntries, changedCount) {
  const basePkgLines = ["lockfileVersion: '9.0'", "", "packages:"];
  const baseSnapLines = ["", "snapshots:"];
  const headPkgLines = ["lockfileVersion: '9.0'", "", "packages:"];
  const headSnapLines = ["", "snapshots:"];

  for (let i = 0; i < totalEntries; i += 1) {
    const name = `pkg-${String(i).padStart(4, "0")}`;
    const baseKey = `${name}@1.0.0`;
    const baseSri = makeSri(i, 0);

    basePkgLines.push(
      `  ${baseKey}:`,
      "    resolution:",
      `      integrity: ${baseSri}`,
    );
    baseSnapLines.push(`  ${baseKey}: {}`);

    if (i < changedCount) {
      if (i < 160) {
        const headKey = `${name}@1.0.1`;
        const headSri = makeSri(i, 1);
        headPkgLines.push(
          `  ${headKey}:`,
          "    resolution:",
          `      integrity: ${headSri}`,
        );
        headSnapLines.push(`  ${headKey}: {}`);
      } else if (i < 180) {
        const headSri = makeSri(i, 1);
        headPkgLines.push(
          `  ${baseKey}:`,
          "    resolution:",
          `      integrity: ${headSri}`,
          "    prepare: true",
        );
        headSnapLines.push(`  ${baseKey}: {}`);
      } else {
        headPkgLines.push(
          `  ${baseKey}:`,
          "    resolution:",
          `      integrity: ${baseSri}`,
        );
        headSnapLines.push(
          `  ${baseKey}:`,
          "    patched: true",
        );
      }
    } else {
      headPkgLines.push(
        `  ${baseKey}:`,
        "    resolution:",
        `      integrity: ${baseSri}`,
      );
      headSnapLines.push(`  ${baseKey}: {}`);
    }
  }

  return {
    baseText: `${basePkgLines.join("\n")}\n${baseSnapLines.join("\n")}\n`,
    headText: `${headPkgLines.join("\n")}\n${headSnapLines.join("\n")}\n`,
  };
}

function evaluateResult(scenario, raw) {
  const correctnessOk =
    raw.status === "complete" &&
    raw.diagnosticErrorCount === 0 &&
    raw.decision === scenario.expectedDecision &&
    raw.findings === scenario.expectedFindings;
  const budgetOk = raw.ms < scenario.maxMs && raw.maxRssMiB < scenario.maxRssBudgetMiB;
  const ok = correctnessOk && budgetOk;
  return { correctnessOk, budgetOk, ok };
}

async function runWorker(scenarioId) {
  ensureBuildExists();
  const scenario = SCENARIO_BY_ID.get(scenarioId);
  const { runScan } = await import(pathToFileURL(SCAN_MODULE_PATH).href);

  const fixtures =
    scenario.id === "npm-v3"
      ? generateNpmFixtures(ENTRY_COUNT, CHANGED_COUNT)
      : generatePnpmFixtures(ENTRY_COUNT, CHANGED_COUNT);

  // Measure wall-clock elapsed time strictly around runScan(...) only.
  const startNs = process.hrtime.bigint();
  const report = runScan({
    targets: [
      {
        path: scenario.filePath,
        role: "lockfile",
        format: scenario.format,
        changeKind: "diff",
        baseText: fixtures.baseText,
        headText: fixtures.headText,
      },
    ],
  });
  const elapsedNs = process.hrtime.bigint() - startNs;
  const ms = Number(elapsedNs) / 1e6;

  // process.resourceUsage().maxRSS is in KiB (libuv uv_getrusage) on POSIX and Windows.
  // It tracks this isolated worker process's high-water mark (including fixture
  // generation, parsing, and scanning).
  const maxRssMiB = process.resourceUsage().maxRSS / KIB_PER_MIB;
  const diagnosticErrorCount = report.diagnostics.filter((d) => d.level === "error").length;
  const findings = report.findings.length;
  const status = report.status;
  const decision = report.decision;

  const { correctnessOk, budgetOk, ok } = evaluateResult(scenario, {
    status,
    decision,
    diagnosticErrorCount,
    findings,
    ms,
    maxRssMiB,
  });

  const payload = {
    scenario: scenario.id,
    label: scenario.label,
    ms,
    maxRssMiB,
    maxMs: scenario.maxMs,
    maxRssBudgetMiB: scenario.maxRssBudgetMiB,
    status,
    decision,
    diagnosticErrorCount,
    findings,
    expectedDecision: scenario.expectedDecision,
    expectedFindings: scenario.expectedFindings,
    correctnessOk,
    budgetOk,
    ok,
  };

  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseWorkerOutput(scenario, stdout) {
  const trimmed = stdout.trim();
  if (trimmed.length === 0) {
    throw new Error(`Worker "${scenario.id}" produced empty stdout.`);
  }
  const lines = trimmed.split(/\r?\n/);
  if (lines.length !== 1) {
    throw new Error(
      `Worker "${scenario.id}" expected 1 JSON line on stdout, got ${lines.length}.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(lines[0]);
  } catch (err) {
    throw new Error(
      `Worker "${scenario.id}" emitted invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Worker "${scenario.id}" emitted non-object JSON payload.`);
  }
  if (parsed.scenario !== scenario.id) {
    throw new Error(
      `Worker "${scenario.id}" returned mismatched scenario id "${String(parsed.scenario)}".`,
    );
  }
  if (
    typeof parsed.label !== "string" ||
    !isFiniteNumber(parsed.ms) ||
    parsed.ms < 0 ||
    !isFiniteNumber(parsed.maxRssMiB) ||
    parsed.maxRssMiB < 0 ||
    !isFiniteNumber(parsed.maxMs) ||
    !isFiniteNumber(parsed.maxRssBudgetMiB) ||
    typeof parsed.status !== "string" ||
    typeof parsed.decision !== "string" ||
    !isNonNegativeInteger(parsed.diagnosticErrorCount) ||
    !isNonNegativeInteger(parsed.findings) ||
    typeof parsed.expectedDecision !== "string" ||
    !isNonNegativeInteger(parsed.expectedFindings) ||
    typeof parsed.correctnessOk !== "boolean" ||
    typeof parsed.budgetOk !== "boolean" ||
    typeof parsed.ok !== "boolean"
  ) {
    throw new Error(`Worker "${scenario.id}" emitted malformed JSON fields.`);
  }

  const { correctnessOk, budgetOk, ok } = evaluateResult(scenario, parsed);
  return {
    ...parsed,
    maxMs: scenario.maxMs,
    maxRssBudgetMiB: scenario.maxRssBudgetMiB,
    expectedDecision: scenario.expectedDecision,
    expectedFindings: scenario.expectedFindings,
    correctnessOk,
    budgetOk,
    ok,
  };
}

function runParent(assertMode) {
  ensureBuildExists();

  const results = [];
  for (const scenario of SCENARIOS) {
    const child = spawnSync(
      process.execPath,
      [SCRIPT_PATH, "--worker", scenario.id],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        timeout: WORKER_TIMEOUT_MS,
        maxBuffer: WORKER_MAX_BUFFER,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    if (child.error) {
      console.error(
        `Worker "${scenario.id}" failed to execute: ${child.error.message}`,
      );
      process.exit(1);
    }
    if (child.signal !== null) {
      console.error(`Worker "${scenario.id}" terminated by signal ${child.signal}.`);
      if (child.stderr) {
        console.error(child.stderr.trimEnd());
      }
      process.exit(1);
    }
    if (child.status !== 0) {
      console.error(`Worker "${scenario.id}" exited with status ${String(child.status)}.`);
      if (child.stderr) {
        console.error(child.stderr.trimEnd());
      }
      process.exit(1);
    }

    let result;
    try {
      result = parseWorkerOutput(scenario, child.stdout ?? "");
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      if (child.stderr) {
        console.error(child.stderr.trimEnd());
      }
      process.exit(1);
    }

    results.push(result);
  }

  const header = [
    "Scenario".padEnd(10),
    "Time (ms) / Budget".padStart(21),
    "maxRSS (MiB) / Budget".padStart(23),
    "Status".padStart(10),
    "Decision".padStart(9),
    "DiagErr".padStart(7),
    "Findings".padStart(8),
    "Result".padStart(6),
  ].join("  ");
  const divider = "-".repeat(header.length);

  console.log(
    `lockdiff-guard benchmark (Node ${process.version}, ${process.platform}/${process.arch})`,
  );
  console.log(
    "Mode: isolated subprocess per scenario; maxRSS = worker process peak RSS (incl. fixture gen/parse/scan)",
  );
  console.log(divider);
  console.log(header);
  console.log(divider);

  const failures = [];
  for (const r of results) {
    if (!r.ok) {
      failures.push(r);
    }
    const timeCol = `${r.ms.toFixed(1)} / <${r.maxMs}`;
    const rssCol = `${r.maxRssMiB.toFixed(1)} / <${r.maxRssBudgetMiB}`;
    const row = [
      r.scenario.padEnd(10),
      timeCol.padStart(21),
      rssCol.padStart(23),
      r.status.padStart(10),
      r.decision.padStart(9),
      String(r.diagnosticErrorCount).padStart(7),
      String(r.findings).padStart(8),
      (r.ok ? "PASS" : "FAIL").padStart(6),
    ].join("  ");
    console.log(row);
  }
  console.log(divider);

  if (assertMode && failures.length > 0) {
    for (const r of failures) {
      const reasons = [];
      if (!r.correctnessOk) {
        reasons.push(
          `correctness (status=${r.status}, diagnosticErrorCount=${r.diagnosticErrorCount}, decision=${r.decision} expected ${r.expectedDecision}, findings=${r.findings} expected ${r.expectedFindings})`,
        );
      }
      if (!r.budgetOk) {
        reasons.push(
          `budget (ms=${r.ms.toFixed(1)} < ${r.maxMs}, maxRssMiB=${r.maxRssMiB.toFixed(1)} < ${r.maxRssBudgetMiB})`,
        );
      }
      console.error(`Benchmark assertion failed for ${r.scenario}: ${reasons.join("; ")}`);
    }
    process.exit(1);
  }
}

const { assertMode, workerId } = parseCliArgs(process.argv.slice(2));
if (workerId !== null) {
  await runWorker(workerId);
} else {
  runParent(assertMode);
}
