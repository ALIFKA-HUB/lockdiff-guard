import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalizeAllowHost,
  canonicalizeBin,
  canonicalizeLocalPath,
  canonicalizeNestedTree,
  canonicalizeSriSet,
  canonicalizeUrl,
  compareCodePoint,
  compareSriSets,
  matchPosixGlob,
  redactPublicUrl,
} from "../../src/core/canonical.js";
import {
  BudgetTracker,
  LIMITS,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_GIT_TIMEOUT_MS,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_SCALAR_BYTES,
  MAX_TOTAL_BYTES,
  checkFileSize,
  checkScalarBytes,
} from "../../src/core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  SEVERITY_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
} from "../../src/core/model.js";

describe("model helpers and ranking constants", () => {
  it("constructs frozen 4-state Evidence values cleanly", () => {
    const p = evidencePresent("hello");
    assert.deepEqual(p, { status: "present", value: "hello" });
    assert.equal(Object.isFrozen(p), true);

    const a = evidenceAbsent();
    assert.deepEqual(a, { status: "absent" });
    assert.equal(Object.isFrozen(a), true);

    const u1 = evidenceUnsupported();
    assert.deepEqual(u1, { status: "unsupported" });
    assert.equal("reason" in u1, false);

    const u2 = evidenceUnsupported("pnpm registry scripts");
    assert.deepEqual(u2, { status: "unsupported", reason: "pnpm registry scripts" });

    const k1 = evidenceUnknown("Invalid SRI");
    assert.deepEqual(k1, { status: "unknown", reason: "Invalid SRI" });
    assert.equal("code" in k1, false);

    const k2 = evidenceUnknown("Scalar too large", "LIMIT_SCALAR_TOO_LARGE");
    assert.deepEqual(k2, {
      status: "unknown",
      reason: "Scalar too large",
      code: "LIMIT_SCALAR_TOO_LARGE",
    });
  });

  it("exports frozen severity and diagnostic ranking constants", () => {
    assert.equal(Object.isFrozen(SEVERITY_RANK), true);
    assert.deepEqual(SEVERITY_RANK, { critical: 0, high: 1, medium: 2, info: 3 });

    assert.equal(Object.isFrozen(DIAGNOSTIC_LEVEL_RANK), true);
    assert.deepEqual(DIAGNOSTIC_LEVEL_RANK, { error: 0, info: 1 });
  });
});

describe("limits and BudgetTracker", () => {
  it("exports exact normative resource caps", () => {
    assert.equal(MAX_FILE_BYTES, 26_214_400);
    assert.equal(MAX_TOTAL_BYTES, 67_108_864);
    assert.equal(MAX_LOCKFILES, 50);
    assert.equal(MAX_POLICY_FILES, 500);
    assert.equal(MAX_GIT_TIMEOUT_MS, 10_000);
    assert.equal(MAX_DEPTH, 64);
    assert.equal(MAX_ENTRIES, 100_000);
    assert.equal(MAX_SCALAR_BYTES, 1_048_576);
    assert.equal(Object.isFrozen(LIMITS), true);
    assert.equal(LIMITS.MAX_FILE_BYTES, MAX_FILE_BYTES);
    assert.equal(LIMITS.MAX_TOTAL_BYTES, MAX_TOTAL_BYTES);
    assert.equal(LIMITS.MAX_LOCKFILES, MAX_LOCKFILES);
    assert.equal(LIMITS.MAX_POLICY_FILES, MAX_POLICY_FILES);
    assert.equal(LIMITS.MAX_GIT_TIMEOUT_MS, MAX_GIT_TIMEOUT_MS);
    assert.equal(LIMITS.MAX_DEPTH, MAX_DEPTH);
    assert.equal(LIMITS.MAX_ENTRIES, MAX_ENTRIES);
    assert.equal(LIMITS.MAX_SCALAR_BYTES, MAX_SCALAR_BYTES);
  });

  it("checks file size at exact limit, limit+1, and invalid inputs", () => {
    assert.deepEqual(checkFileSize(0), { ok: true });
    assert.deepEqual(checkFileSize(MAX_FILE_BYTES), { ok: true });

    const over = checkFileSize(MAX_FILE_BYTES + 1);
    assert.equal(over.ok, false);
    if (!over.ok) assert.equal(over.code, "LIMIT_FILE_TOO_LARGE");

    assert.equal(checkFileSize(-1).ok, false);
    assert.equal(checkFileSize(Number.NaN).ok, false);
    assert.equal(checkFileSize(1.5).ok, false);
    assert.equal(checkFileSize(Number.POSITIVE_INFINITY).ok, false);
  });

  it("checks MAX_SCALAR_BYTES using exact UTF-8 byte length for ASCII and multibyte", () => {
    // 1-byte ASCII
    const asciiExact = "a".repeat(MAX_SCALAR_BYTES);
    assert.deepEqual(checkScalarBytes(asciiExact), { ok: true, byteLength: MAX_SCALAR_BYTES });
    const asciiOver = checkScalarBytes(asciiExact + "a");
    assert.equal(asciiOver.ok, false);
    if (!asciiOver.ok) assert.equal(asciiOver.code, "LIMIT_SCALAR_TOO_LARGE");

    // 2-byte UTF-8 ('é' = 0xC3 0xA9)
    const twoByteExact = "é".repeat(MAX_SCALAR_BYTES / 2);
    assert.deepEqual(checkScalarBytes(twoByteExact), { ok: true, byteLength: MAX_SCALAR_BYTES });
    const twoByteOver = checkScalarBytes(twoByteExact + "é");
    assert.equal(twoByteOver.ok, false);
    if (!twoByteOver.ok) {
      assert.equal(twoByteOver.code, "LIMIT_SCALAR_TOO_LARGE");
      assert.equal(twoByteOver.byteLength, MAX_SCALAR_BYTES + 2);
    }

    // 3-byte UTF-8 ('€' = 0xE2 0x82 0xAC)
    const threeByteCount = Math.floor(MAX_SCALAR_BYTES / 3);
    const threeByteExact = "€".repeat(threeByteCount);
    assert.deepEqual(checkScalarBytes(threeByteExact), {
      ok: true,
      byteLength: threeByteCount * 3,
    });
    const threeByteOver = checkScalarBytes(threeByteExact + "€");
    assert.equal(threeByteOver.ok, false);
    if (!threeByteOver.ok) {
      assert.equal(threeByteOver.code, "LIMIT_SCALAR_TOO_LARGE");
      assert.equal(threeByteOver.byteLength, (threeByteCount + 1) * 3);
    }

    // 4-byte UTF-8 surrogate pair ('😀' = 2 UTF-16 code units, 4 UTF-8 bytes)
    const fourByteExact = "😀".repeat(MAX_SCALAR_BYTES / 4);
    assert.deepEqual(checkScalarBytes(fourByteExact), { ok: true, byteLength: MAX_SCALAR_BYTES });
    const fourByteOver = checkScalarBytes(fourByteExact + "😀");
    assert.equal(fourByteOver.ok, false);
    if (!fourByteOver.ok) {
      assert.equal(fourByteOver.code, "LIMIT_SCALAR_TOO_LARGE");
      assert.equal(fourByteOver.byteLength, MAX_SCALAR_BYTES + 4);
    }

    // Mixed-width exact limit + 1 byte
    const mixedOver = checkScalarBytes("é".repeat(MAX_SCALAR_BYTES / 2 - 1) + "aaa");
    assert.equal(mixedOver.ok, false);
    if (!mixedOver.ok) {
      assert.equal(mixedOver.code, "LIMIT_SCALAR_TOO_LARGE");
      assert.equal(mixedOver.byteLength, MAX_SCALAR_BYTES + 1);
    }

    // [P3-10] Fast-reject / small maxBytes still reports exact UTF-8 byte length, not UTF-16 length
    const smallLimitMultibyte = checkScalarBytes("éé", 1);
    assert.equal(smallLimitMultibyte.ok, false);
    if (!smallLimitMultibyte.ok) {
      assert.equal(smallLimitMultibyte.code, "LIMIT_SCALAR_TOO_LARGE");
      assert.equal(smallLimitMultibyte.byteLength, 4);
    }
  });

  it("enforces BudgetTracker exact limits and limit+1 without mutating counters on failure", () => {
    const tracker = new BudgetTracker();
    assert.equal(tracker.maxLockfiles, MAX_LOCKFILES);
    assert.equal(tracker.maxPolicyFiles, MAX_POLICY_FILES);
    assert.equal(tracker.maxTotalBytes, MAX_TOTAL_BYTES);

    for (let i = 0; i < MAX_LOCKFILES; i += 1) {
      assert.deepEqual(tracker.consumeLockfile(), { ok: true });
    }
    assert.equal(tracker.lockfilesUsed, MAX_LOCKFILES);
    const lockOver = tracker.consumeLockfile();
    assert.equal(lockOver.ok, false);
    if (!lockOver.ok) assert.equal(lockOver.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.equal(tracker.lockfilesUsed, MAX_LOCKFILES);

    for (let i = 0; i < MAX_POLICY_FILES; i += 1) {
      assert.deepEqual(tracker.consumePolicyFile(), { ok: true });
    }
    assert.equal(tracker.policyFilesUsed, MAX_POLICY_FILES);
    const policyOver = tracker.consumePolicyFile();
    assert.equal(policyOver.ok, false);
    if (!policyOver.ok) assert.equal(policyOver.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.equal(tracker.policyFilesUsed, MAX_POLICY_FILES);

    assert.deepEqual(tracker.consumeBytes(MAX_TOTAL_BYTES - 10), { ok: true });
    assert.equal(tracker.remainingBytes, 10);
    assert.deepEqual(tracker.consumeBytes(10), { ok: true });
    assert.equal(tracker.bytesUsed, MAX_TOTAL_BYTES);
    assert.equal(tracker.remainingBytes, 0);

    const bytesOver = tracker.consumeBytes(1);
    assert.equal(bytesOver.ok, false);
    if (!bytesOver.ok) assert.equal(bytesOver.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.equal(tracker.bytesUsed, MAX_TOTAL_BYTES);

    // Invalid / overflow-prone byte counts fail closed
    assert.equal(tracker.consumeBytes(-1).ok, false);
    assert.equal(tracker.consumeBytes(1.25).ok, false);
    assert.equal(tracker.consumeBytes(Number.NaN).ok, false);
    assert.equal(tracker.consumeBytes(Number.MAX_SAFE_INTEGER).ok, false);
    assert.equal(tracker.bytesUsed, MAX_TOTAL_BYTES);
  });
});

describe("compareCodePoint", () => {
  it("orders strictly by JS UTF-16 lexicographic comparison per 03-spec.md §7.2, not locale", () => {
    assert.equal(compareCodePoint("B", "a"), -1);
    assert.equal(compareCodePoint("a", "B"), 1);
    assert.equal(compareCodePoint("10", "2"), -1);
    assert.equal(compareCodePoint("2", "10"), 1);
    assert.equal(compareCodePoint("same", "same"), 0);
    // [P3-11] JS UTF-16 code-unit order places surrogate pair U+10000 (0xD800 0xDC00) before BMP U+E000
    assert.equal(compareCodePoint("\u{10000}", "\uE000"), -1);
    assert.equal(compareCodePoint("\uE000", "\u{10000}"), 1);
  });
});

describe("canonicalizeUrl, canonicalizeAllowHost, and redactPublicUrl", () => {
  it("normalizes standard npm registry tarballs (unscoped, scoped, encoded, prefixed)", () => {
    const unscoped = canonicalizeUrl(
      "https://user:secret@Registry.NPMJS.ORG.:443/lodash/-/lodash-4.17.21.tgz",
    );
    assert.equal(unscoped.ok, true);
    if (unscoped.ok) {
      assert.equal(unscoped.value.scheme, "https");
      assert.equal(unscoped.value.hostname, "registry.npmjs.org");
      assert.equal(unscoped.value.effectivePort, 443);
      assert.equal(unscoped.value.hostPort, "registry.npmjs.org:443");
      assert.equal(unscoped.value.pathQuery, "/lodash/-/lodash-4.17.21.tgz");
      assert.equal(
        unscoped.value.publicUrl,
        "https://registry.npmjs.org/lodash/-/lodash-4.17.21.tgz",
      );
      assert.equal(unscoped.value.registryPkg, "lodash");
      assert.equal(unscoped.value.isStandardRegistryTarball, true);
      assert.equal(unscoped.value.isGitHosted, false);
      assert.equal(unscoped.value.gitRepoKey, null);
    }

    const scopedUnencoded = canonicalizeUrl(
      "https://registry.npmjs.org/@scope/pkg/-/pkg-1.0.0.tgz",
    );
    assert.equal(scopedUnencoded.ok, true);
    if (scopedUnencoded.ok) {
      assert.equal(scopedUnencoded.value.registryPkg, "@scope/pkg");
      assert.equal(scopedUnencoded.value.isStandardRegistryTarball, true);
    }

    const scopedUpper = canonicalizeUrl(
      "https://registry.example.com/@scope%2Fpkg/-/pkg-1.0.0.tgz",
    );
    assert.equal(scopedUpper.ok, true);
    if (scopedUpper.ok) {
      assert.equal(scopedUpper.value.registryPkg, "@scope/pkg");
      assert.equal(scopedUpper.value.isStandardRegistryTarball, true);
    }

    const scopedLower = canonicalizeUrl(
      "https://registry.example.com/@scope%2fpkg/-/pkg-1.0.0.tgz",
    );
    assert.equal(scopedLower.ok, true);
    if (scopedLower.ok) {
      assert.equal(scopedLower.value.registryPkg, "@scope/pkg");
      assert.equal(scopedLower.value.isStandardRegistryTarball, true);
    }

    const corpPrefixedScoped = canonicalizeUrl(
      "https://jfrog.corp.internal/artifactory/api/npm/virtual/@scope%2Fpkg/-/pkg-1.0.0.tgz",
    );
    assert.equal(corpPrefixedScoped.ok, true);
    if (corpPrefixedScoped.ok) {
      assert.equal(corpPrefixedScoped.value.registryPkg, "@scope/pkg");
      assert.equal(corpPrefixedScoped.value.isStandardRegistryTarball, true);
    }

    const corpPrefixedUnscoped = canonicalizeUrl(
      "https://jfrog.corp.internal/npm/lodash/-/lodash-1.0.0.tgz",
    );
    assert.equal(corpPrefixedUnscoped.ok, true);
    if (corpPrefixedUnscoped.ok) {
      assert.equal(corpPrefixedUnscoped.value.registryPkg, "lodash");
      assert.equal(corpPrefixedUnscoped.value.isStandardRegistryTarball, true);
    }

    // [P2-7] Prefix containing /-/ still matches terminal /-/ tarball separator
    const prefixWithDashSep = canonicalizeUrl("https://h/-/prefix/pkg/-/x.tgz");
    assert.equal(prefixWithDashSep.ok, true);
    if (prefixWithDashSep.ok) {
      assert.equal(prefixWithDashSep.value.registryPkg, "pkg");
      assert.equal(prefixWithDashSep.value.isStandardRegistryTarball, true);
    }
  });

  it("rejects http:// and malformed segments as standard registry tarballs", () => {
    const httpTarball = canonicalizeUrl("http://registry.npmjs.org/lodash/-/lodash-4.17.21.tgz");
    assert.equal(httpTarball.ok, true);
    if (httpTarball.ok) {
      assert.equal(httpTarball.value.effectivePort, 80);
      assert.equal(httpTarball.value.isStandardRegistryTarball, false);
      assert.equal(httpTarball.value.registryPkg, null);
    }

    const badCases = [
      "https://registry.npmjs.org/pkg/-/a/b.tgz",
      "https://registry.npmjs.org/pkg/-/.tgz",
      "https://registry.npmjs.org/pkg/-/pkg-1.0.0.tar.gz",
      "https://registry.npmjs.org/@scope/-/pkg-1.0.0.tgz",
      "https://registry.npmjs.org/@scope%2F/-/pkg-1.0.0.tgz",
      "https://registry.npmjs.org/@scope%2Fpkg%2Fextra/-/pkg-1.0.0.tgz",
    ];
    for (const url of badCases) {
      const res = canonicalizeUrl(url);
      assert.equal(res.ok, true, `Expected parse ok for ${url}`);
      if (res.ok) {
        assert.equal(res.value.isStandardRegistryTarball, false, `Expected non-registry for ${url}`);
        assert.equal(res.value.registryPkg, null);
      }
    }
  });

  it("sorts repeated query params internally and redacts every value publicly", () => {
    const res = canonicalizeUrl(
      "https://user:pass@registry.example.com/pkg/-/pkg-1.0.0.tgz?token=SECRET123&a=2&a=1",
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.value.pathQuery, "/pkg/-/pkg-1.0.0.tgz?a=1&a=2&token=SECRET123");
      assert.equal(
        res.value.publicUrl,
        "https://registry.example.com/pkg/-/pkg-1.0.0.tgz?a=<redacted>&a=<redacted>&token=<redacted>",
      );
      assert.equal(res.value.publicUrl.includes("SECRET123"), false);
      assert.equal(res.value.publicUrl.includes("pass"), false);
    }

    assert.equal(
      redactPublicUrl("https://u:p@example.com/x?token=TOPSECRET&b=2&b=1"),
      "https://example.com/x?b=<redacted>&b=<redacted>&token=<redacted>",
    );
    assert.equal(redactPublicUrl("not a valid url with SECRET"), "<invalid-url>");
    assert.equal(redactPublicUrl("https://example.com/a\tb?token=SECRET"), "<invalid-url>");
    assert.equal(redactPublicUrl("file:///tmp/x?token=TOPSECRET"), "<invalid-url>");
    // [P1-1] Fragments are stripped and rejected opaque URLs fail closed to <invalid-url>
    assert.equal(redactPublicUrl("https://h/p#access_token=SECRET"), "https://h/p");
    assert.equal(
      redactPublicUrl("git+https://github.com/org/repo.git#SECRET"),
      "git+https://github.com/org/repo.git",
    );
    assert.equal(redactPublicUrl("ssh:user:SECRET@host/path"), "<invalid-url>");
    // [P1] Backslash and extra leading slashes inside HTTPS/HTTP authority must fail closed
    for (const badAuth of [
      "https://domain\\user:SECRET@host/x",
      "http://domain\\user:SECRET@host/x",
      "https:///domain\\user:SECRET@host/x",
      "https:////domain\\user:SECRET@host/x",
      "http:///domain\\user:SECRET@host/x",
      "http:////domain\\user:SECRET@host/x",
    ]) {
      assert.equal(canonicalizeUrl(badAuth).ok, false, `Expected reject for ${badAuth}`);
      assert.equal(redactPublicUrl(badAuth), "<invalid-url>", `Expected redaction for ${badAuth}`);
    }

    // [P1-2] Prototype-inherited scheme names rejected
    for (const scheme of ["constructor", "toString", "__proto__", "valueOf"]) {
      const protoRes = canonicalizeUrl(`${scheme}://abc/x`);
      assert.equal(protoRes.ok, false, `Expected rejection for scheme ${scheme}`);
      if (!protoRes.ok) assert.equal(protoRes.code, "INVALID_URL");
    }

    // [P1-3] Malformed / null query percent-encodings rejected; valid UTF-8 accepted
    for (const badQuery of [
      "https://h/p?a=%FF",
      "https://h/p?a=%FE",
      "https://h/p?a=%2",
      "https://h/p?a=%ZZ",
      "https://h/p?a=%00",
    ]) {
      const badRes = canonicalizeUrl(badQuery);
      assert.equal(badRes.ok, false, `Expected INVALID_URL for ${badQuery}`);
      if (!badRes.ok) assert.equal(badRes.code, "INVALID_URL");
    }
    const validUtf8Query = canonicalizeUrl("https://h/p?a=%C3%A9");
    assert.equal(validUtf8Query.ok, true);
    // [P2] Lone UTF-16 surrogates rejected instead of collapsing to U+FFFD
    assert.equal(canonicalizeUrl("https://h/p?a=\uD800").ok, false);
    assert.equal(canonicalizeUrl("https://h/p?a=\uDC00").ok, false);
    assert.equal(canonicalizeUrl("https://h/p?a=%EF%BF%BD").ok, true);

    // [P2-5] Uniform IDNA normalization across special & non-special schemes + reject embedded/boundary whitespace
    const idnHttps = canonicalizeUrl("https://bücher.example/org/repo");
    const idnGit = canonicalizeUrl("git+https://bücher.example/org/repo");
    assert.equal(idnHttps.ok, true);
    assert.equal(idnGit.ok, true);
    if (idnHttps.ok && idnGit.ok) {
      assert.equal(idnHttps.value.hostname, "xn--bcher-kva.example");
      assert.equal(idnGit.value.hostname, "xn--bcher-kva.example");
    }
    assert.equal(canonicalizeUrl("https://h/a b").ok, false);
    assert.equal(canonicalizeUrl("https://h/p\u00A0").ok, false);
    assert.equal(canonicalizeUrl("\u00A0https://h/p").ok, false);
  });

  it("applies case-insensitive git repo keys only for the 4 verified hosts (P4-07)", () => {
    const gh = canonicalizeUrl("git+https://USER:PASS@GitHub.COM/MyOrg/MyRepo.git");
    assert.equal(gh.ok, true);
    if (gh.ok) {
      assert.equal(gh.value.isGitHosted, true);
      assert.equal(gh.value.gitRepoKey, "github.com:443/myorg/myrepo");
    }

    const gl = canonicalizeUrl(
      "https://GitLab.com/Group/SubGroup/MyRepo/-/archive/main/MyRepo-main.tar.gz",
    );
    assert.equal(gl.ok, true);
    if (gl.ok) {
      assert.equal(gl.value.isGitHosted, true);
      assert.equal(gl.value.gitRepoKey, "gitlab.com:443/group/subgroup/myrepo");
    }

    const customA = canonicalizeUrl("git+https://git.corp.internal/Team/Repo.git");
    const customB = canonicalizeUrl("git+https://git.corp.internal/team/repo.git");
    assert.equal(customA.ok, true);
    assert.equal(customB.ok, true);
    if (customA.ok && customB.ok) {
      assert.equal(customA.value.gitRepoKey, "git.corp.internal:443/Team/Repo");
      assert.equal(customB.value.gitRepoKey, "git.corp.internal:443/team/repo");
      assert.notEqual(customA.value.gitRepoKey, customB.value.gitRepoKey);
    }

    const customFlag = canonicalizeUrl("https://mirror.corp.internal/Team/Archive.tgz", {
      gitHosted: true,
    });
    assert.equal(customFlag.ok, true);
    if (customFlag.ok) {
      assert.equal(customFlag.value.isGitHosted, true);
      assert.equal(customFlag.value.gitRepoKey, "mirror.corp.internal:443/Team/Archive.tgz");
    }

    // [P2] Custom git hosts must not collapse empty path segments (preserve distinct paths)
    const doubleSlash = canonicalizeUrl("ssh://git@h/Team//Repo.git");
    const singleSlash = canonicalizeUrl("ssh://git@h/Team/Repo.git");
    assert.equal(doubleSlash.ok, true);
    assert.equal(singleSlash.ok, true);
    if (doubleSlash.ok && singleSlash.ok) {
      assert.equal(doubleSlash.value.gitRepoKey, "h:22/Team//Repo");
      assert.equal(singleSlash.value.gitRepoKey, "h:22/Team/Repo");
      assert.notEqual(doubleSlash.value.gitRepoKey, singleSlash.value.gitRepoKey);
    }
  });

  it("canonicalizes allow-host entries strictly", () => {
    assert.deepEqual(canonicalizeAllowHost("Registry.Example.COM."), {
      ok: true,
      hostPort: "registry.example.com:443",
    });
    assert.deepEqual(canonicalizeAllowHost("artifactory.local:8443"), {
      ok: true,
      hostPort: "artifactory.local:8443",
    });
    assert.deepEqual(canonicalizeAllowHost("[::1]:8443"), {
      ok: true,
      hostPort: "[::1]:8443",
    });

    const invalidHosts = [
      "",
      "*.example.com",
      "https://example.com",
      "example.com/path",
      "example.com?a=1",
      "example.com#frag",
      "user@example.com",
      "example.com:0",
      "example.com:70000",
      "example.com..",
      "example.com\n",
      "example.com\u00A0",
      // [P2-6] Fullwidth asterisk normalizes to ASCII '*'
      "\uFF0A.example",
    ];
    for (const h of invalidHosts) {
      const res = canonicalizeAllowHost(h);
      assert.equal(res.ok, false, `Expected invalid allow-host for ${JSON.stringify(h)}`);
      if (!res.ok) assert.equal(res.code, "INVALID_ALLOW_HOST");
    }
  });
});

describe("canonicalizeLocalPath (LD013)", () => {
  it("accepts clean relative paths within repo root", () => {
    assert.deepEqual(canonicalizeLocalPath("file:../shared", "packages/app"), {
      kind: "within_repo",
      normalizedPath: "packages/shared",
    });
    assert.deepEqual(canonicalizeLocalPath("file:..\\shared\\pkg", "packages\\app"), {
      kind: "within_repo",
      normalizedPath: "packages/shared/pkg",
    });
    assert.deepEqual(canonicalizeLocalPath("packages/a/./b/../c"), {
      kind: "within_repo",
      normalizedPath: "packages/a/c",
    });
    assert.deepEqual(canonicalizeLocalPath("file:."), {
      kind: "within_repo",
      normalizedPath: ".",
    });
  });

  it("classifies POSIX absolute, UNC, Windows drive absolute/relative, and escapes", () => {
    assert.deepEqual(canonicalizeLocalPath("file:///etc/passwd"), {
      kind: "unsafe_escape",
      reason: "posix_absolute",
    });
    assert.deepEqual(canonicalizeLocalPath("file:/etc/passwd"), {
      kind: "unsafe_escape",
      reason: "posix_absolute",
    });
    assert.deepEqual(canonicalizeLocalPath("\\\\server\\share\\pkg"), {
      kind: "unsafe_escape",
      reason: "unc_path",
    });
    assert.deepEqual(canonicalizeLocalPath("file://server/share/pkg"), {
      kind: "unsafe_escape",
      reason: "unc_path",
    });
    assert.deepEqual(canonicalizeLocalPath("file:C:\\Windows\\System32"), {
      kind: "unsafe_escape",
      reason: "windows_drive_absolute",
    });
    assert.deepEqual(canonicalizeLocalPath("file:C:relative"), {
      kind: "unsafe_escape",
      reason: "windows_drive_relative",
    });
    assert.deepEqual(canonicalizeLocalPath("file:C:"), {
      kind: "unsafe_escape",
      reason: "windows_drive_relative",
    });
    assert.deepEqual(canonicalizeLocalPath("file:..%2F..%2F"), {
      kind: "unsafe_escape",
      reason: "escapes_repo_root",
    });
    assert.deepEqual(canonicalizeLocalPath("file:%2e%2e"), {
      kind: "unsafe_escape",
      reason: "escapes_repo_root",
    });
    assert.deepEqual(canonicalizeLocalPath("file:../../secret", "packages/app"), {
      kind: "within_repo",
      normalizedPath: "secret",
    });
    assert.deepEqual(canonicalizeLocalPath("file:../../../secret", "packages/app"), {
      kind: "unsafe_escape",
      reason: "escapes_repo_root",
    });
    // [P1-4] Drive prefixes emerging after lexical dot-segment normalization
    assert.deepEqual(canonicalizeLocalPath("file:./C:/x"), {
      kind: "unsafe_escape",
      reason: "windows_drive_absolute",
    });
    assert.deepEqual(canonicalizeLocalPath("file:x/../C:foo"), {
      kind: "unsafe_escape",
      reason: "windows_drive_relative",
    });
    assert.deepEqual(canonicalizeLocalPath("file:./C:"), {
      kind: "unsafe_escape",
      reason: "windows_drive_relative",
    });
    assert.deepEqual(canonicalizeLocalPath("file:../C:/x", "packages"), {
      kind: "unsafe_escape",
      reason: "windows_drive_absolute",
    });
    assert.equal(canonicalizeLocalPath("file:./pkg", "./C:/dir").kind, "unknown");
    assert.equal(canonicalizeLocalPath("file:./pkg", "../outside").kind, "unknown");
    assert.equal(canonicalizeLocalPath("file:./pkg", "C:\\abs").kind, "unknown");
  });

  it("handles double percent-encoding, null bytes, and malformed encodings fail-closed", () => {
    assert.deepEqual(canonicalizeLocalPath("file:%252e%252e%252fetc%252fpasswd"), {
      kind: "unsafe_escape",
      reason: "double_encoded_escape",
    });
    assert.deepEqual(canonicalizeLocalPath("file:%252fetc%252fpasswd"), {
      kind: "unsafe_escape",
      reason: "double_encoded_escape",
    });
    assert.equal(canonicalizeLocalPath("file:foo%2520bar").kind, "unknown");
    assert.equal(canonicalizeLocalPath("file:foo%00bar").kind, "unknown");
    assert.equal(canonicalizeLocalPath("file:../../%00").kind, "unsafe_escape");
    assert.equal(canonicalizeLocalPath("file:foo%ZZbar").kind, "unknown");
    assert.equal(canonicalizeLocalPath("file:foo%C0%AFbar").kind, "unknown");
    // [P2] Preserve UTF-8 BOM consistently between percent-encoded and literal forms
    assert.deepEqual(canonicalizeLocalPath("file:a%EF%BB%BFb"), {
      kind: "within_repo",
      normalizedPath: "a\uFEFFb",
    });
    assert.deepEqual(
      canonicalizeLocalPath("file:%EF%BB%BF../x"),
      canonicalizeLocalPath("file:\uFEFF../x"),
    );
    assert.deepEqual(canonicalizeLocalPath("file:%EF%BB%BF../x"), {
      kind: "within_repo",
      normalizedPath: "\uFEFF../x",
    });
  });
});

describe("canonicalizeSriSet and compareSriSets (CRIT-8)", () => {
  it("normalizes whitespace, algorithm casing, deduplication, and rejects invalid tokens", () => {
    const res = canonicalizeSriSet("  SHA512-AbCd==\tsha1-ef01=\nsha512-AbCd==  ");
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.value, [
        { alg: "sha1", digest: "ef01=" },
        { alg: "sha512", digest: "AbCd==" },
      ]);
    }

    // [P2-8] Strict ASCII whitespace includes FF (\f) and CRLF (\r\n), rejects Unicode NBSP
    const ffRes = canonicalizeSriSet("sha512-AbCd==\fsha1-ef01=");
    assert.equal(ffRes.ok, true);
    if (ffRes.ok) {
      assert.deepEqual(ffRes.value, [
        { alg: "sha1", digest: "ef01=" },
        { alg: "sha512", digest: "AbCd==" },
      ]);
    }
    const crlfRes = canonicalizeSriSet("sha512-AbCd==\r\nsha1-ef01=");
    assert.equal(crlfRes.ok, true);

    const badTokens = [
      "",
      "   ",
      "\u00A0sha512-AbCd==",
      "sha512-AbCd==\u00A0",
      "md5-abcd==",
      "sha512-",
      "sha512-ab=cd",
      "sha512-abcd?opt=1",
      "sha512-==",
    ];
    for (const token of badTokens) {
      const parsed = canonicalizeSriSet(token);
      assert.equal(parsed.ok, false, `Expected invalid SRI for ${JSON.stringify(token)}`);
    }
  });

  it("enforces the normative SRI decision table including CRIT-8 weak_append_only", () => {
    const s512A = [{ alg: "sha512", digest: "AAAA==" }] as const;
    const s512B = [{ alg: "sha512", digest: "BBBB==" }] as const;
    const s1A = [{ alg: "sha1", digest: "1111=" }] as const;
    const s1B = [{ alg: "sha1", digest: "2222=" }] as const;

    assert.equal(compareSriSets(s512A, [...s512A]), "identical");
    assert.equal(compareSriSets([...s512A, ...s1A], [...s1A, ...s512A]), "identical");
    // CRIT-8: sha512 unchanged, only appended sha1
    assert.equal(compareSriSets(s512A, [...s512A, ...s1A]), "weak_append_only");
    assert.equal(compareSriSets([...s512A, ...s1A], [...s512A, ...s1A, ...s1B]), "weak_append_only");
    // Removed all
    assert.equal(compareSriSets(s512A, []), "removed_all");
    // Downgraded to sha1 only
    assert.equal(compareSriSets(s512A, s1A), "downgraded_to_sha1");
    // Changed strong digest or swapped sha1
    assert.equal(compareSriSets(s512A, s512B), "changed");
    assert.equal(compareSriSets(s512A, [...s512B, ...s1A]), "changed");
    assert.equal(compareSriSets([...s512A, ...s1A], [...s512A, ...s1B]), "changed");
    assert.equal(compareSriSets(s1A, s1B), "changed");
    // Empty/empty and duplicate inputs
    assert.equal(compareSriSets([], []), "identical");
    assert.equal(compareSriSets([...s512A, ...s512A], s512A), "identical");
    // sha384/sha256 without sha512 and mixed strong digest changes
    const s256A = [{ alg: "sha256", digest: "XXXX=" }] as const;
    const s256B = [{ alg: "sha256", digest: "YYYY=" }] as const;
    const s384A = [{ alg: "sha384", digest: "ZZZZ=" }] as const;
    assert.equal(compareSriSets(s256A, [...s256A, ...s1A]), "changed");
    assert.equal(compareSriSets(s384A, [...s384A, ...s1A]), "changed");
    assert.equal(compareSriSets([...s512A, ...s256A], [...s512A, ...s256B]), "changed");
    assert.equal(
      compareSriSets([...s512A, ...s256A], [...s512A, ...s256A, ...s1A]),
      "weak_append_only",
    );
  });
});

describe("canonicalizeBin (CRIT-10)", () => {
  it("normalizes string bin by stripping @scope/ and normalizing POSIX relative path", () => {
    const res = canonicalizeBin(".\\bin\\./cli.js", "@my-scope/my-tool");
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(Object.getPrototypeOf(res.value), null);
      assert.equal(res.value["my-tool"], "bin/cli.js");
    }

    const obj = canonicalizeBin({ z: "./z.js", a: "sub/../a.js" }, "pkg");
    assert.equal(obj.ok, true);
    if (obj.ok) {
      assert.equal(Object.getPrototypeOf(obj.value), null);
      assert.deepEqual(Object.keys(obj.value), ["a", "z"]);
      assert.equal(obj.value["a"], "a.js");
      assert.equal(obj.value["z"], "z.js");
    }
  });

  it("rejects escaping, absolute, or invalid bin entries", () => {
    assert.equal(canonicalizeBin("../evil.js", "pkg").ok, false);
    assert.equal(canonicalizeBin("/usr/bin/node", "pkg").ok, false);
    assert.equal(canonicalizeBin("C:\\evil.exe", "pkg").ok, false);
    // [P1-4] Drive prefixes emerging after lexical dot-segment normalization
    assert.equal(canonicalizeBin("./C:/x", "x").ok, false);
    assert.equal(canonicalizeBin("a/../C:foo", "x").ok, false);
    assert.equal(canonicalizeBin("./C:", "x").ok, false);
    assert.equal(canonicalizeBin(".", "pkg").ok, false);
    assert.equal(canonicalizeBin("./cli.js", "@scope/../evil").ok, false);
    assert.equal(canonicalizeBin({ "a/b": "./cli.js" }, "pkg").ok, false);
    assert.equal(canonicalizeBin(123, "pkg").ok, false);
  });
});

describe("canonicalizeNestedTree (CRIT-7)", () => {
  it("serializes keys in JS UTF-16 lexicographic order rather than JS integer-key JSON.stringify order", () => {
    const input = { b: 1, "10": 2, "2": 3, a: -0, nested: { z: true, "100": null, "20": false } };
    const jsString = JSON.stringify(input);
    // Sanity check that native JSON.stringify puts "2" before "10"
    assert.ok(jsString.indexOf('"2"') < jsString.indexOf('"10"'));

    const res = canonicalizeNestedTree(input);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(
        res.serialized,
        '{"10":2,"2":3,"a":0,"b":1,"nested":{"100":null,"20":false,"z":true}}',
      );
      assert.equal(Object.getPrototypeOf(res.tree), null);
    }

    // [P3-11] Astral key U+10000 sorts before BMP U+E000 under JS UTF-16 comparator
    const astralRes = canonicalizeNestedTree({ "\uE000": 1, "\u{10000}": 2 });
    assert.equal(astralRes.ok, true);
    if (astralRes.ok) {
      assert.equal(astralRes.serialized, '{"\u{10000}":2,"\uE000":1}');
    }
  });

  it("supports Map and rejects circular refs, non-finite numbers, and class instances", () => {
    const m = new Map<string, unknown>([
      ["b", 2],
      ["a", 1],
    ]);
    const mapRes = canonicalizeNestedTree(m);
    assert.equal(mapRes.ok, true);
    if (mapRes.ok) {
      assert.equal(mapRes.serialized, '{"a":1,"b":2}');
    }

    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    assert.equal(canonicalizeNestedTree(circular).ok, false);

    assert.equal(canonicalizeNestedTree({ x: Number.NaN }).ok, false);
    assert.equal(canonicalizeNestedTree({ x: Number.POSITIVE_INFINITY }).ok, false);
    assert.equal(canonicalizeNestedTree({ x: undefined }).ok, false);
    assert.equal(canonicalizeNestedTree(new Date()).ok, false);
    assert.equal(canonicalizeNestedTree({ x: new Map([[123, "bad"]]) }).ok, false);
  });

  it("enforces maxDepth and maxEntries caps", () => {
    let deep: unknown = "leaf";
    for (let i = 0; i < MAX_DEPTH; i += 1) {
      deep = { k: deep };
    }
    assert.equal(canonicalizeNestedTree(deep).ok, true);
    assert.equal(canonicalizeNestedTree({ extra: deep }).ok, false);

    assert.equal(canonicalizeNestedTree([1, 2, 3], { maxEntries: 4 }).ok, true);
    assert.equal(canonicalizeNestedTree([1, 2, 3, 4], { maxEntries: 4 }).ok, false);

    const overKey = canonicalizeNestedTree({ ["k".repeat(MAX_SCALAR_BYTES + 1)]: 1 });
    assert.equal(overKey.ok, false);
    if (!overKey.ok) assert.equal(overKey.code, "LIMIT_SCALAR_TOO_LARGE");

    const overVal = canonicalizeNestedTree({ ok: "v".repeat(MAX_SCALAR_BYTES + 1) });
    assert.equal(overVal.ok, false);
    if (!overVal.ok) assert.equal(overVal.code, "LIMIT_SCALAR_TOO_LARGE");
  });
});

describe("matchPosixGlob", () => {
  it("matches POSIX globs cleanly and normalizes Windows separators", () => {
    assert.equal(matchPosixGlob("packages/app/package-lock.json", "**/package-lock.json"), true);
    assert.equal(matchPosixGlob("package-lock.json", "**/package-lock.json"), true);
    assert.equal(
      matchPosixGlob("packages\\app\\package-lock.json", "packages/*/package-lock.json"),
      true,
    );
    assert.equal(matchPosixGlob("packages//a///package-lock.json", "packages/*/package-lock.json"), true);
    assert.equal(matchPosixGlob("packages/a/b/package-lock.json", "packages/*/package-lock.json"), false);
    assert.equal(matchPosixGlob("./packages/a/pnpm-lock.yaml", "packages/**/pnpm-lock.yaml"), true);
    assert.equal(matchPosixGlob("packages/a/pnpm-lock.yaml", "packages/?/pnpm-lock.yaml"), true);
    assert.equal(matchPosixGlob("packages/ab/pnpm-lock.yaml", "packages/?/pnpm-lock.yaml"), false);
    assert.equal(matchPosixGlob("", "*"), false);
    assert.equal(matchPosixGlob("a", ""), false);
    assert.equal(matchPosixGlob("a\x00b", "a*b"), false);
    // [P2] Valid glob matches must not hit false negatives from work exhaustion or suffix mismatch
    assert.equal(
      matchPosixGlob("a/".repeat(2_000) + "a".repeat(2_500), "**/" + "a".repeat(2_500)),
      true,
    );
    const r = "ab".repeat(1_200);
    assert.equal(matchPosixGlob(r.repeat(3) + "x" + r, "*" + r + "?" + r + "*"), true);
    assert.equal(
      matchPosixGlob("a/".repeat(4_000) + "package.json", "**/" + "a/".repeat(1_500) + "package.json"),
      true,
    );
    assert.equal(
      matchPosixGlob(
        "a/".repeat(4_000) + "package.json/x",
        "**/" + "a/".repeat(1_500) + "package.json/**",
      ),
      true,
    );
  });
});
