import type { ScanDecision, ScanReport } from "../core/model.js";
import { exitCodeForReport, sanitizeAndSortReport } from "./sanitize.js";

export const TERMINAL_MAX_WIDTH = 79;

const HEX_SHA_40_RE = /^[0-9a-fA-F]{40}$/;

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function trimTrailingSpaces(line: string): string {
  let end = line.length;
  while (end > 0 && line.charCodeAt(end - 1) === 0x20) {
    end -= 1;
  }
  return end === line.length ? line : line.slice(0, end);
}

function findSafeSplitEnd(
  text: string,
  start: number,
  limitEnd: number,
  maxLen: number,
): number {
  let end = start + maxLen;
  if (end >= limitEnd) return limitEnd;
  if (end > start) {
    const prevCode = text.charCodeAt(end - 1);
    const nextCode = text.charCodeAt(end);
    if (isHighSurrogate(prevCode) && isLowSurrogate(nextCode)) {
      end -= 1;
    }
  }
  if (end === start) {
    if (
      start + 1 < limitEnd &&
      isHighSurrogate(text.charCodeAt(start)) &&
      isLowSurrogate(text.charCodeAt(start + 1))
    ) {
      return start + 2;
    }
    return start + 1;
  }
  return end;
}

function safePrefix(prefix: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  const minContent = maxWidth >= 2 ? 2 : 1;
  const maxPrefix = maxWidth - minContent;
  if (prefix.length <= maxPrefix) return prefix;
  if (maxPrefix <= 0) return "";
  const end = findSafeSplitEnd(prefix, 0, prefix.length, maxPrefix);
  return prefix.slice(0, end);
}

function pushWrappedText(
  out: string[],
  text: string,
  firstPrefix: string,
  nextPrefix: string = firstPrefix,
  maxWidth: number = TERMINAL_MAX_WIDTH,
): void {
  const pFirst = safePrefix(firstPrefix, maxWidth);
  const pNext = safePrefix(nextPrefix, maxWidth);
  const len = text.length;
  const initialLen = out.length;

  let currentPrefix = pFirst;
  let currentLine = "";
  let hasContent = false;
  let i = 0;

  const flushLine = (): void => {
    out.push(trimTrailingSpaces(currentPrefix + currentLine));
    currentPrefix = pNext;
    currentLine = "";
    hasContent = false;
  };

  while (i < len) {
    const spaceStart = i;
    while (i < len && text.charCodeAt(i) === 0x20) {
      i += 1;
    }
    const spaceEnd = i;
    if (i >= len) {
      break;
    }

    const wordStart = i;
    while (i < len && text.charCodeAt(i) !== 0x20) {
      i += 1;
    }
    const wordEnd = i;

    const spaceLen = spaceEnd - spaceStart;
    const wordLen = wordEnd - wordStart;
    const available = maxWidth - currentPrefix.length;

    let pos = wordStart;
    if (!hasContent) {
      if (spaceLen + wordLen <= available) {
        currentLine = text.slice(spaceStart, wordEnd);
        hasContent = true;
        continue;
      }
      if (spaceLen > 0) {
        const firstCharLen =
          wordStart + 1 < wordEnd &&
          isHighSurrogate(text.charCodeAt(wordStart)) &&
          isLowSurrogate(text.charCodeAt(wordStart + 1))
            ? 2
            : 1;
        if (spaceLen + firstCharLen <= available) {
          const chunkEnd = findSafeSplitEnd(text, wordStart, wordEnd, available - spaceLen);
          out.push(
            trimTrailingSpaces(
              currentPrefix + " ".repeat(spaceLen) + text.slice(wordStart, chunkEnd),
            ),
          );
          currentPrefix = pNext;
          pos = chunkEnd;
        }
      }
    } else if (currentLine.length + spaceLen + wordLen <= available) {
      currentLine += text.slice(spaceStart, wordEnd);
      continue;
    } else {
      flushLine();
    }

    while (pos < wordEnd) {
      const lineAvail = maxWidth - currentPrefix.length;
      if (wordEnd - pos <= lineAvail) {
        currentLine = text.slice(pos, wordEnd);
        hasContent = true;
        break;
      }
      const chunkEnd = findSafeSplitEnd(text, pos, wordEnd, lineAvail);
      out.push(trimTrailingSpaces(currentPrefix + text.slice(pos, chunkEnd)));
      currentPrefix = pNext;
      pos = chunkEnd;
    }
  }

  if (hasContent) {
    flushLine();
  } else if (out.length === initialLen) {
    out.push(trimTrailingSpaces(pFirst));
  }
}

function decisionHeadline(decision: ScanDecision): string {
  switch (decision) {
    case "pass":
      return "lockdiff-guard: PASSED";
    case "block":
      return "lockdiff-guard: BLOCKED";
    case "error":
      return "lockdiff-guard: INCOMPLETE";
  }
}

function formatSummarySentence(report: ScanReport): string {
  const { blockingCount, warningCount, diagnosticErrorCount, bySeverity } = report.summary;
  const infoCount = bySeverity.info;

  if (report.decision === "pass") {
    if (report.findings.length === 0) {
      return "No risky structural or policy changes found.";
    }
    return `No blocking changes found; ${warningCount} warning(s), ${infoCount} info.`;
  }

  if (report.decision === "block") {
    return `${blockingCount} blocking finding(s); ${warningCount} warning(s), ${infoCount} info.`;
  }

  if (blockingCount > 0) {
    return `${diagnosticErrorCount} error diagnostic(s); ${blockingCount} blocking finding(s) also detected.`;
  }
  return `${diagnosticErrorCount} error diagnostic(s); scan incomplete.`;
}

function formatCommit(commit: string | null): string {
  if (commit === null) return "unavailable";
  if (HEX_SHA_40_RE.test(commit)) return commit.slice(0, 12);
  return commit;
}

function formatList(items: readonly string[]): string {
  return items.length === 0 ? "none" : items.join(", ");
}

export function formatTerminalReport(report: ScanReport): string {
  const safe = sanitizeAndSortReport(report);
  const exitCode = exitCodeForReport(safe);
  const lines: string[] = [];

  let lockfileCount = 0;
  let policyCount = 0;
  let ignoredFileCount = 0;
  for (const file of safe.files) {
    if (file.changeKind === "ignored") {
      ignoredFileCount += 1;
    } else if (file.role === "lockfile") {
      lockfileCount += 1;
    } else {
      policyCount += 1;
    }
  }

  // 1. Headline
  lines.push(decisionHeadline(safe.decision));
  pushWrappedText(lines, formatSummarySentence(safe), "", "");
  pushWrappedText(
    lines,
    `${formatCommit(safe.baseCommit)} -> ${formatCommit(safe.headCommit)}`,
    "Commits: ",
    "         ",
  );
  pushWrappedText(
    lines,
    `${safe.files.length} (${lockfileCount} lockfile, ${policyCount} policy, ${ignoredFileCount} ignored)`,
    "Files: ",
    "       ",
  );

  // 2. Diagnostics (before Findings so exit 2 root causes appear first)
  if (safe.diagnostics.length > 0) {
    lines.push("");
    lines.push(`Diagnostics (${safe.diagnostics.length})`);
    for (const diag of safe.diagnostics) {
      const level = diag.level === "error" ? "ERROR" : "INFO";
      pushWrappedText(lines, `[${level}] ${diag.code}`, "", "  ");
      if (diag.file !== null) {
        pushWrappedText(lines, diag.file, "  File: ", "        ");
      }
      if (diag.entryKey !== null) {
        pushWrappedText(lines, diag.entryKey, "  Entry: ", "         ");
      }
      pushWrappedText(lines, diag.message, "  Detail: ", "          ");
    }
  }

  // 3. Findings
  if (safe.findings.length > 0) {
    lines.push("");
    lines.push(`Findings (${safe.findings.length})`);
    for (const finding of safe.findings) {
      const severity = finding.severity.toUpperCase();
      pushWrappedText(
        lines,
        `[${severity}] ${finding.ruleId} ${finding.subject}`,
        "",
        "  ",
      );
      pushWrappedText(lines, finding.file, "  File: ", "        ");
      pushWrappedText(lines, finding.entryKey, "  Entry: ", "         ");
      if (finding.before !== null || finding.after !== null) {
        const beforeText = finding.before ?? "(none)";
        const afterText = finding.after ?? "(none)";
        pushWrappedText(
          lines,
          `${beforeText} -> ${afterText}`,
          "  Change: ",
          "          ",
        );
      }
      pushWrappedText(lines, finding.message, "  Why: ", "       ");
      pushWrappedText(lines, finding.action, "  Action: ", "          ");
    }
  }

  // 4. Offline scope
  lines.push("");
  lines.push("Offline scope");
  pushWrappedText(lines, safe.offlineScope.npmV3, "- npm v3: ", "  ");
  pushWrappedText(lines, safe.offlineScope.pnpmV9, "- pnpm v9: ", "  ");
  pushWrappedText(
    lines,
    safe.offlineScope.provenanceAndCve,
    "- Provenance/CVE: ",
    "  ",
  );

  // 5. Suppressions
  lines.push("");
  lines.push("Suppressions");
  pushWrappedText(
    lines,
    String(safe.suppressions.suppressedFindingCount),
    "  Suppressed findings: ",
    "  ",
  );
  pushWrappedText(
    lines,
    String(safe.suppressions.ignoredFileCount),
    "  Ignored files: ",
    "  ",
  );
  pushWrappedText(
    lines,
    formatList(safe.suppressions.allowHosts),
    "  Allow hosts: ",
    "               ",
  );
  pushWrappedText(
    lines,
    formatList(safe.suppressions.ignoreRules),
    "  Ignore rules: ",
    "                ",
  );
  pushWrappedText(
    lines,
    formatList(safe.suppressions.ignorePaths),
    "  Ignore paths: ",
    "                ",
  );

  // 6. Footer
  lines.push("");
  pushWrappedText(
    lines,
    `${exitCode} (${safe.decision}, status: ${safe.status}, fail-on: ${safe.failOn})`,
    "Exit code: ",
    "  ",
  );

  return `${lines.join("\n")}\n`;
}
