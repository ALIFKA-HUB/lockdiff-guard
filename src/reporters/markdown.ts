import type { Diagnostic, Finding, ScanReport, ScannedFile } from "../core/model.js";
import {
  escapeMarkdownLiteral,
  exitCodeForReport,
  sanitizeAndSortReport,
} from "./sanitize.js";

export const MAX_MARKDOWN_BYTES = 512 * 1024;

export type MarkdownFormatOptions = {
  readonly maxBytes?: number;
};

const FULL_SHA_RE = /^[0-9a-fA-F]{40}$/;

function byteLength(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

function formatDecisionHeadline(decision: ScanReport["decision"]): string {
  if (decision === "pass") return "## lockdiff-guard: PASSED";
  if (decision === "block") return "## lockdiff-guard: BLOCKED";
  return "## lockdiff-guard: INCOMPLETE";
}

function formatHonestSummaryLine(report: ScanReport): string {
  const { blockingCount, warningCount, diagnosticErrorCount, bySeverity } = report.summary;
  const infoCount = bySeverity.info;

  if (report.decision === "error") {
    if (blockingCount > 0) {
      return `INCOMPLETE - ${diagnosticErrorCount} error diagnostic(s); ${blockingCount} blocking finding(s) also detected.`;
    }
    return `INCOMPLETE - ${diagnosticErrorCount} error diagnostic(s); scan incomplete.`;
  }

  if (report.decision === "block") {
    return `${blockingCount} blocking finding(s); ${warningCount} warning(s), ${infoCount} info.`;
  }

  if (report.findings.length === 0) {
    return "No risky structural or policy changes found.";
  }

  return `No blocking changes found; ${warningCount} warning(s), ${infoCount} info.`;
}

function formatCommit(commit: string | null): string {
  if (commit === null) return "unavailable";
  if (FULL_SHA_RE.test(commit)) return commit.slice(0, 12);
  return escapeMarkdownLiteral(commit);
}

function formatDiagnosticRow(diag: Diagnostic): string {
  const level = escapeMarkdownLiteral(diag.level);
  const code = escapeMarkdownLiteral(diag.code);
  const file = diag.file === null ? "n/a" : escapeMarkdownLiteral(diag.file);
  const entry = diag.entryKey === null ? "n/a" : escapeMarkdownLiteral(diag.entryKey);
  const message = escapeMarkdownLiteral(diag.message);
  return `| ${level} | ${code} | ${file} | ${entry} | ${message} |\n`;
}

function formatFindingChange(before: string | null, after: string | null): string {
  if (before === null && after === null) return "-";
  const left = before === null ? "(none)" : escapeMarkdownLiteral(before);
  const right = after === null ? "(none)" : escapeMarkdownLiteral(after);
  return `${left} -> ${right}`;
}

function formatFindingRow(finding: Finding): string {
  const severity = escapeMarkdownLiteral(finding.severity);
  const rule = escapeMarkdownLiteral(finding.ruleId);
  const file = escapeMarkdownLiteral(finding.file);
  const subject = escapeMarkdownLiteral(finding.subject);
  const change = formatFindingChange(finding.before, finding.after);
  const message = escapeMarkdownLiteral(finding.message);
  const action = escapeMarkdownLiteral(finding.action);
  return `| ${severity} | ${rule} | ${file} | ${subject} | ${change} | ${message} | ${action} |\n`;
}

function formatFileRow(file: ScannedFile): string {
  const filePath = escapeMarkdownLiteral(file.path);
  const role = escapeMarkdownLiteral(file.role);
  const format = escapeMarkdownLiteral(file.format);
  const change = escapeMarkdownLiteral(file.changeKind);
  return `| ${filePath} | ${role} | ${format} | ${change} |\n`;
}

function formatTruncationFooter(
  maxBytes: number,
  omittedDiagnostics: number,
  omittedFindings: number,
  omittedFiles: number,
): string {
  const parts: string[] = [];
  if (omittedDiagnostics > 0) {
    parts.push(`${omittedDiagnostics} diagnostic(s)`);
  }
  if (omittedFindings > 0) {
    parts.push(`${omittedFindings} finding(s)`);
  }
  if (omittedFiles > 0) {
    parts.push(`${omittedFiles} file(s)`);
  }
  return `\n> Truncated to stay under ${maxBytes} bytes: ${parts.join(", ")} omitted. Summary counts and exit decision are unchanged.\n`;
}

function tokenizeEscapedMarkdown(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("&amp;", i)) {
      tokens.push("&amp;");
      i += 5;
      continue;
    }
    if (text.startsWith("&lt;", i) || text.startsWith("&gt;", i)) {
      tokens.push(text.slice(i, i + 4));
      i += 4;
      continue;
    }
    const ch = text.charCodeAt(i);
    if (ch === 0x5c /* '\\' */ && i + 1 < text.length) {
      const cp = text.codePointAt(i + 1)!;
      const step = cp > 0xffff ? 2 : 1;
      tokens.push(text.slice(i, i + 1 + step));
      i += 1 + step;
      continue;
    }
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    tokens.push(text.slice(i, i + step));
    i += step;
  }
  return tokens;
}

function sliceToUtf8Bytes(text: string, maxContentBytes: number): string {
  if (maxContentBytes <= 0 || text.length === 0) return "";
  if (byteLength(text) <= maxContentBytes) return text;
  const tokens = tokenizeEscapedMarkdown(text);
  let out = "";
  let used = 0;
  for (const token of tokens) {
    const size = byteLength(token);
    if (used + size > maxContentBytes) break;
    out += token;
    used += size;
  }
  return out;
}

function buildCompactFallback(
  headline: string,
  summaryLine: string,
  maxAllowedBytes: number,
  maxBytes: number,
  totalDiagnostics: number,
  totalFindings: number,
  totalFiles: number,
): string {
  if (maxAllowedBytes <= 0) return "";
  if (maxAllowedBytes === 1) return "\n";

  const candidates: string[] = [];
  if (totalDiagnostics + totalFindings + totalFiles > 0) {
    const parts: string[] = [];
    if (totalDiagnostics > 0) parts.push(`${totalDiagnostics} diagnostic(s)`);
    if (totalFindings > 0) parts.push(`${totalFindings} finding(s)`);
    if (totalFiles > 0) parts.push(`${totalFiles} file(s)`);
    const shortNotice = `> Truncated: ${parts.join(", ")} omitted.\n`;
    const fullFooter = formatTruncationFooter(
      maxBytes,
      totalDiagnostics,
      totalFindings,
      totalFiles,
    );
    candidates.push(
      `${headline}\n\n${summaryLine}\n${fullFooter}`,
      `${headline}\n${summaryLine}\n${shortNotice}`,
      `${headline}\n${shortNotice}`,
    );
  }
  candidates.push(`${headline}\n${summaryLine}\n`, `${headline}\n`);

  for (const candidate of candidates) {
    if (byteLength(candidate) <= maxAllowedBytes) {
      return candidate;
    }
  }

  return `${sliceToUtf8Bytes(headline, maxAllowedBytes - 1)}\n`;
}

function formatBoundedSuppressionList(
  label: string,
  items: readonly string[],
  budgetBytes: number,
): string {
  const prefix = `- ${label}: `;
  if (items.length === 0) {
    return `${prefix}none`;
  }

  const escaped = items.map(escapeMarkdownLiteral);
  const fullLine = `${prefix}${escaped.join(", ")}`;
  if (byteLength(fullLine) <= budgetBytes) {
    return fullLine;
  }

  const worstSuffixBytes = byteLength(`, ${escaped.length} omitted`);
  let used = byteLength(prefix);
  let shown = 0;

  for (const item of escaped) {
    const sepBytes = shown === 0 ? 0 : 2; // ", "
    const addedBytes = sepBytes + byteLength(item);
    if (used + addedBytes + worstSuffixBytes > budgetBytes) {
      break;
    }
    used += addedBytes;
    shown += 1;
  }

  const omitted = escaped.length - shown;
  if (shown === 0) {
    return `${prefix}${omitted} omitted`;
  }
  return `${prefix}${escaped.slice(0, shown).join(", ")}, ${omitted} omitted`;
}

type TableSection = {
  readonly kind: "diagnostics" | "findings" | "files";
  readonly header: string;
  readonly rows: readonly string[];
};

function computeRemainingTableBytes(
  tables: readonly TableSection[],
  tableIndex: number,
  rowIndex: number,
  includeCurrentHeader: boolean,
): number {
  let total = 0;
  for (let t = tableIndex; t < tables.length; t += 1) {
    const table = tables[t]!;
    const startRow = t === tableIndex ? rowIndex : 0;
    if (t > tableIndex || includeCurrentHeader) {
      total += byteLength(table.header);
    }
    for (let r = startRow; r < table.rows.length; r += 1) {
      total += byteLength(table.rows[r]!);
    }
  }
  return total;
}

export function formatMarkdownReport(
  report: ScanReport,
  options?: MarkdownFormatOptions,
): string {
  const rawMaxBytes = options?.maxBytes ?? MAX_MARKDOWN_BYTES;
  if (!Number.isSafeInteger(rawMaxBytes) || rawMaxBytes <= 0) {
    throw new RangeError("maxBytes must be a positive safe integer");
  }
  const maxBytes = Math.min(rawMaxBytes, MAX_MARKDOWN_BYTES);

  const maxAllowedBytes = maxBytes - 1;
  const sanitized = sanitizeAndSortReport(report);
  const { summary, suppressions, offlineScope } = sanitized;
  const exitCode = exitCodeForReport(sanitized);

  const headline = formatDecisionHeadline(sanitized.decision);
  const summaryLine = formatHonestSummaryLine(sanitized);

  const baseCommit = formatCommit(sanitized.baseCommit);
  const headCommit = formatCommit(sanitized.headCommit);

  const fixedBeforeLists = [
    headline,
    "",
    summaryLine,
    "",
    `- Status: ${escapeMarkdownLiteral(sanitized.status)}, Decision: ${escapeMarkdownLiteral(sanitized.decision)}, Fail-on: ${escapeMarkdownLiteral(sanitized.failOn)}, Exit code: ${exitCode}`,
    `- Commits: ${baseCommit} -> ${headCommit}`,
    `- Blocking: ${summary.blockingCount}, Warnings: ${summary.warningCount}, Info: ${summary.bySeverity.info}, Diagnostic errors: ${summary.diagnosticErrorCount}, Files: ${sanitized.files.length}`,
    "",
    "### Offline Scope",
    "",
    `- npm v3: ${escapeMarkdownLiteral(offlineScope.npmV3)}`,
    `- pnpm v9: ${escapeMarkdownLiteral(offlineScope.pnpmV9)}`,
    `- Provenance and CVE: ${escapeMarkdownLiteral(offlineScope.provenanceAndCve)}`,
    "",
    "### Suppressions",
    "",
    `- Suppressed findings: ${suppressions.suppressedFindingCount}`,
    `- Ignored files: ${suppressions.ignoredFileCount}`,
    "",
  ].join("\n");

  const totalDiagnostics = sanitized.diagnostics.length;
  const totalFindings = sanitized.findings.length;
  const totalFiles = sanitized.files.length;
  const worstCaseFooterBytes =
    totalDiagnostics + totalFindings + totalFiles === 0
      ? 0
      : byteLength(
          formatTruncationFooter(maxBytes, totalDiagnostics, totalFindings, totalFiles),
        );

  const listSpecs = [
    { label: "Allow hosts", items: suppressions.allowHosts },
    { label: "Ignore rules", items: suppressions.ignoreRules },
    { label: "Ignore paths", items: suppressions.ignorePaths },
  ] as const;

  const minLines = listSpecs.map((spec) =>
    spec.items.length === 0
      ? `- ${spec.label}: none`
      : `- ${spec.label}: ${spec.items.length} omitted`,
  );
  const fixedHeaderBytes =
    byteLength(fixedBeforeLists) + byteLength(minLines.join("\n")) + 1;

  if (fixedHeaderBytes + worstCaseFooterBytes > maxAllowedBytes) {
    return buildCompactFallback(
      headline,
      summaryLine,
      maxAllowedBytes,
      maxBytes,
      totalDiagnostics,
      totalFindings,
      totalFiles,
    );
  }

  let listBudget = maxAllowedBytes - worstCaseFooterBytes - byteLength(fixedBeforeLists) - 1;
  const renderedLists: string[] = [];
  for (let i = 0; i < listSpecs.length; i += 1) {
    const spec = listSpecs[i]!;
    const newlineBytes = i === 0 ? 0 : 1;
    let reserveAfter = 0;
    for (let j = i + 1; j < listSpecs.length; j += 1) {
      reserveAfter += byteLength(minLines[j]!) + 1;
    }
    const thisBudget = listBudget - newlineBytes - reserveAfter;
    const line = formatBoundedSuppressionList(spec.label, spec.items, thisBudget);
    renderedLists.push(line);
    listBudget -= newlineBytes + byteLength(line);
  }

  let output = `${fixedBeforeLists}${renderedLists.join("\n")}\n`;
  let usedBytes = byteLength(output);

  const tables: TableSection[] = [];
  if (totalDiagnostics > 0) {
    tables.push({
      kind: "diagnostics",
      header:
        "\n### Diagnostics\n\n| Level | Code | File | Entry | Message |\n| --- | --- | --- | --- | --- |\n",
      rows: sanitized.diagnostics.map(formatDiagnosticRow),
    });
  }
  if (totalFindings > 0) {
    tables.push({
      kind: "findings",
      header:
        "\n### Findings\n\n| Severity | Rule | File | Subject | Change | Message | Action |\n| --- | --- | --- | --- | --- | --- | --- |\n",
      rows: sanitized.findings.map(formatFindingRow),
    });
  }
  if (totalFiles > 0) {
    tables.push({
      kind: "files",
      header:
        "\n### Scanned Files\n\n| Path | Role | Format | Change |\n| --- | --- | --- | --- |\n",
      rows: sanitized.files.map(formatFileRow),
    });
  }

  let omittedDiagnostics = 0;
  let omittedFindings = 0;
  let omittedFiles = 0;

  const recordOmitted = (kind: TableSection["kind"], count: number): void => {
    if (count <= 0) return;
    if (kind === "diagnostics") omittedDiagnostics += count;
    else if (kind === "findings") omittedFindings += count;
    else omittedFiles += count;
  };

  let truncated = false;
  let emitAllRemaining = false;

  for (let t = 0; t < tables.length; t += 1) {
    const table = tables[t]!;
    if (truncated) {
      recordOmitted(table.kind, table.rows.length);
      continue;
    }

    const headerBytes = byteLength(table.header);
    const firstRowBytes = byteLength(table.rows[0]!);

    if (!emitAllRemaining) {
      if (usedBytes + headerBytes + firstRowBytes + worstCaseFooterBytes > maxAllowedBytes) {
        const remainingBytes = computeRemainingTableBytes(tables, t, 0, true);
        if (usedBytes + remainingBytes <= maxAllowedBytes) {
          emitAllRemaining = true;
        } else {
          truncated = true;
          recordOmitted(table.kind, table.rows.length);
          continue;
        }
      }
    }

    output += table.header;
    usedBytes += headerBytes;

    for (let r = 0; r < table.rows.length; r += 1) {
      const row = table.rows[r]!;
      const rowBytes = byteLength(row);

      if (!emitAllRemaining) {
        if (usedBytes + rowBytes + worstCaseFooterBytes > maxAllowedBytes) {
          const remainingBytes = computeRemainingTableBytes(tables, t, r, false);
          if (usedBytes + remainingBytes <= maxAllowedBytes) {
            emitAllRemaining = true;
          } else {
            truncated = true;
            recordOmitted(table.kind, table.rows.length - r);
            break;
          }
        }
      }

      output += row;
      usedBytes += rowBytes;
    }
  }

  if (truncated) {
    const footer = formatTruncationFooter(
      maxBytes,
      omittedDiagnostics,
      omittedFindings,
      omittedFiles,
    );
    output += footer;
  }

  return output;
}
