import { compareCodePoint } from "../core/canonical.js";
import type { Diagnostic, Finding, ScanReport } from "../core/model.js";
import {
  compareDiagnosticsForOutput,
  compareFindingsForOutput,
  escapeAnnotationMessage,
  escapeAnnotationProperty,
  isBlockingSeverity,
  sanitizePublicText,
} from "./sanitize.js";

export const MAX_ANNOTATIONS_PER_LEVEL = 10;
export const MAX_ITEMS_BEFORE_OVERFLOW = 9;

type AnnotationLevel = "error" | "warning";

function formatAnnotationLine(
  level: AnnotationLevel,
  rawFile: string | null,
  rawTitle: string,
  rawBody: string,
): string {
  const escapedTitle = escapeAnnotationProperty(rawTitle);
  const escapedBody = escapeAnnotationMessage(rawBody);
  if (rawFile !== null && rawFile.length > 0) {
    const escapedFile = escapeAnnotationProperty(rawFile);
    if (escapedFile.length > 0) {
      return `::${level} file=${escapedFile},title=${escapedTitle}::${escapedBody}`;
    }
  }
  return `::${level} title=${escapedTitle}::${escapedBody}`;
}

function diagnosticToLine(level: AnnotationLevel, diagnostic: Diagnostic): string {
  const body =
    diagnostic.entryKey !== null && escapeAnnotationMessage(diagnostic.entryKey).length > 0
      ? `${diagnostic.message} (entry: ${diagnostic.entryKey})`
      : diagnostic.message;
  return formatAnnotationLine(
    level,
    diagnostic.file,
    `lockdiff-guard: ${diagnostic.code}`,
    body,
  );
}

function findingToLine(level: AnnotationLevel, finding: Finding): string {
  return formatAnnotationLine(
    level,
    finding.file,
    `lockdiff-guard: ${finding.ruleId} (${finding.severity})`,
    `${finding.subject}: ${finding.message} Action: ${finding.action}`,
  );
}

function emitLevel(
  out: string[],
  level: AnnotationLevel,
  lines: readonly string[],
): void {
  const total = lines.length;
  if (total === 0) return;

  const hasOverflow = total > MAX_ANNOTATIONS_PER_LEVEL;
  const emitCount = hasOverflow ? MAX_ITEMS_BEFORE_OVERFLOW : total;

  for (let i = 0; i < emitCount; i += 1) {
    out.push(lines[i]!);
  }

  if (hasOverflow) {
    const remaining = total - MAX_ITEMS_BEFORE_OVERFLOW;
    out.push(
      formatAnnotationLine(
        level,
        null,
        "lockdiff-guard: overflow",
        `...and ${remaining} more items — see Job Summary`,
      ),
    );
  }
}

function sortByKey<T, K>(
  items: readonly T[],
  toKey: (item: T) => K,
  toLine: (item: T) => string,
  compare: (a: K, b: K) => number,
): string[] {
  const keyed = items.map((raw) => ({ key: toKey(raw), line: toLine(raw) }));
  keyed.sort((a, b) => compare(a.key, b.key) || compareCodePoint(a.line, b.line));
  return keyed.map((entry) => entry.line);
}

function diagnosticSortKey(d: Diagnostic): Diagnostic {
  return {
    level: d.level,
    code: sanitizePublicText(d.code),
    file: d.file === null ? null : sanitizePublicText(d.file),
    entryKey: d.entryKey === null ? null : sanitizePublicText(d.entryKey),
    message: sanitizePublicText(d.message),
  };
}

function findingSortKey(f: Finding): Finding {
  return {
    ruleId: sanitizePublicText(f.ruleId),
    severity: f.severity,
    file: sanitizePublicText(f.file),
    subject: sanitizePublicText(f.subject),
    entryKey: sanitizePublicText(f.entryKey),
    before: f.before === null ? null : sanitizePublicText(f.before),
    after: f.after === null ? null : sanitizePublicText(f.after),
    message: sanitizePublicText(f.message),
    action: sanitizePublicText(f.action),
  };
}

export function buildAnnotationLines(report: ScanReport): readonly string[] {
  // Sort by sanitized keys (matching sanitizeAndSortReport order) computed once per item,
  // tie-breaking on the precomputed escaped annotation line so ordering is independent of
  // input order even when normalized keys collide (e.g. "one two" vs "one\ntwo").
  const errorDiagnosticLines = sortByKey(
    report.diagnostics.filter((d) => d.level === "error"),
    diagnosticSortKey,
    (d) => diagnosticToLine("error", d),
    compareDiagnosticsForOutput,
  );
  const blockingFindingLines = sortByKey(
    report.findings.filter((f) => isBlockingSeverity(f.severity, report.failOn)),
    findingSortKey,
    (f) => findingToLine("error", f),
    compareFindingsForOutput,
  );
  const warningFindingLines = sortByKey(
    report.findings.filter(
      (f) => !isBlockingSeverity(f.severity, report.failOn) && f.severity !== "info",
    ),
    findingSortKey,
    (f) => findingToLine("warning", f),
    compareFindingsForOutput,
  );

  const errorLines = [...errorDiagnosticLines, ...blockingFindingLines];
  const lines: string[] = [];
  emitLevel(lines, "error", errorLines);
  emitLevel(lines, "warning", warningFindingLines);
  return lines;
}

export function formatAnnotations(report: ScanReport): string {
  const lines = buildAnnotationLines(report);
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}
