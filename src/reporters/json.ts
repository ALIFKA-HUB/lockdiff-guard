import type { ScanReport, ScanReportJsonV1 } from "../core/model.js";
import { sanitizeAndSortReport } from "./sanitize.js";

export function toScanReportJsonV1(report: ScanReport): ScanReportJsonV1 {
  const sanitized = sanitizeAndSortReport(report);

  return {
    schemaVersion: "1.0",
    toolVersion: sanitized.toolVersion,
    mode: "offline",
    baseCommit: sanitized.baseCommit,
    headCommit: sanitized.headCommit,
    status: sanitized.status,
    decision: sanitized.decision,
    failOn: sanitized.failOn,
    summary: {
      blockingCount: sanitized.summary.blockingCount,
      warningCount: sanitized.summary.warningCount,
      diagnosticErrorCount: sanitized.summary.diagnosticErrorCount,
      bySeverity: {
        critical: sanitized.summary.bySeverity.critical,
        high: sanitized.summary.bySeverity.high,
        medium: sanitized.summary.bySeverity.medium,
        info: sanitized.summary.bySeverity.info,
      },
    },
    files: sanitized.files.map((file) => ({
      path: file.path,
      role: file.role,
      format: file.format,
      changeKind: file.changeKind,
    })),
    findings: sanitized.findings.map((finding) => ({
      ruleId: finding.ruleId,
      severity: finding.severity,
      file: finding.file,
      subject: finding.subject,
      entryKey: finding.entryKey,
      before: finding.before,
      after: finding.after,
      message: finding.message,
      action: finding.action,
    })),
    diagnostics: sanitized.diagnostics.map((diagnostic) => ({
      level: diagnostic.level,
      code: diagnostic.code,
      file: diagnostic.file,
      entryKey: diagnostic.entryKey,
      message: diagnostic.message,
    })),
    suppressions: {
      allowHosts: [...sanitized.suppressions.allowHosts],
      ignorePaths: [...sanitized.suppressions.ignorePaths],
      ignoreRules: [...sanitized.suppressions.ignoreRules],
      suppressedFindingCount: sanitized.suppressions.suppressedFindingCount,
      ignoredFileCount: sanitized.suppressions.ignoredFileCount,
    },
    offlineScope: {
      npmV3: sanitized.offlineScope.npmV3,
      pnpmV9: sanitized.offlineScope.pnpmV9,
      provenanceAndCve: sanitized.offlineScope.provenanceAndCve,
    },
  };
}

export function formatJsonReport(report: ScanReport): string {
  return `${JSON.stringify(toScanReportJsonV1(report), null, 2)}\n`;
}
