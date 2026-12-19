import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalizeLocalPath,
  canonicalizeSriSet,
  canonicalizeUrl,
  matchPosixGlob,
  redactPublicUrl,
} from "../../src/core/canonical.js";
import { MAX_SCALAR_BYTES } from "../../src/core/limits.js";

describe("adversarial T-URL-01: URL normalization & lossy-equivalence prevention", () => {
  it("preserves case-sensitivity on custom git hosts while normalizing verified 4 hosts", () => {
    const customUpper = canonicalizeUrl("ssh://git@git.internal.example/Security/Core.git");
    const customLower = canonicalizeUrl("ssh://git@git.internal.example/security/core.git");
    assert.equal(customUpper.ok, true);
    assert.equal(customLower.ok, true);
    if (customUpper.ok && customLower.ok) {
      assert.notEqual(customUpper.value.gitRepoKey, customLower.value.gitRepoKey);
      assert.equal(customUpper.value.gitRepoKey, "git.internal.example:22/Security/Core");
      assert.equal(customLower.value.gitRepoKey, "git.internal.example:22/security/core");
    }

    const customUpperExt = canonicalizeUrl("git+https://git.internal.example/org/repo.GIT");
    assert.equal(customUpperExt.ok, true);
    if (customUpperExt.ok) {
      assert.equal(customUpperExt.value.gitRepoKey, "git.internal.example:443/org/repo.GIT");
    }

    const bbUpper = canonicalizeUrl("https://BITBUCKET.ORG/MyTeam/MyPkg.GIT");
    const bbLower = canonicalizeUrl("https://bitbucket.org/myteam/mypkg.git");
    assert.equal(bbUpper.ok, true);
    assert.equal(bbLower.ok, true);
    if (bbUpper.ok && bbLower.ok) {
      assert.equal(bbUpper.value.gitRepoKey, bbLower.value.gitRepoKey);
    }
  });

  it("distinguishes repeated query params, normalizes trailing dot & default port, rejects smuggling", () => {
    const a = canonicalizeUrl("https://registry.example.com.:443/pkg/-/pkg-1.0.0.tgz?a=1&a=2");
    const b = canonicalizeUrl("https://registry.example.com/pkg/-/pkg-1.0.0.tgz?a=2&a=1");
    const c = canonicalizeUrl("https://registry.example.com/pkg/-/pkg-1.0.0.tgz?a=1");
    assert.equal(a.ok && b.ok && c.ok, true);
    if (a.ok && b.ok && c.ok) {
      assert.equal(a.value.hostPort, b.value.hostPort);
      assert.equal(a.value.pathQuery, b.value.pathQuery);
      assert.notEqual(a.value.pathQuery, c.value.pathQuery);
    }

    const rejected = [
      "https://registry.example.com../pkg/-/pkg-1.0.0.tgz",
      "https://registry.example.com:0/pkg/-/pkg-1.0.0.tgz",
      "https://registry.example.com/pkg\t/-/pkg-1.0.0.tgz",
      "https://registry.example.com/pkg\r\n/-/pkg-1.0.0.tgz",
      " https://registry.example.com/pkg/-/pkg-1.0.0.tgz",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/plain;base64,SGVsbG8=",
      "git+https://host\\evil.com/org/repo.git",
      "git+https://host%2fevil.com/org/repo.git",
      "ssh://git@example.com:0/org/repo.git",
      // [P1-2] Prototype-inherited schemes and [P1-3] malformed UTF-8 query encoding
      "constructor://abc/x",
      "__proto__://abc/x",
      "https://h/p?a=%FF",
      "https://h/p?a=%FE",
      // [P2-5] Raw embedded whitespace
      "https://h/a b",
    ];
    for (const raw of rejected) {
      const res = canonicalizeUrl(raw);
      assert.equal(res.ok, false, `Expected rejection for ${JSON.stringify(raw)}`);
      if (!res.ok) {
        assert.equal(res.reason.includes(raw), false, "Error reason must never echo raw URL");
      }
    }
  });

  it("never echoes secret query values or userinfo in public URL redaction", () => {
    const sentinel = "SUPER_SECRET_TOKEN_XYZ_987";
    const urls = [
      `https://admin:${sentinel}@registry.example.com/pkg/-/pkg-1.0.0.tgz?token=${sentinel}`,
      `https://registry.example.com/pkg/-/pkg-1.0.0.tgz?a=${sentinel}&a=${sentinel}`,
      `not-a-url-${sentinel}`,
      `https://registry.example.com/bad\n${sentinel}`,
      // [P1] Backslash and extra leading slashes in HTTPS/HTTP authority must never leak credentials
      `https://domain\\user:${sentinel}@host/x`,
      `http://domain\\user:${sentinel}@host/x`,
      `https:///domain\\user:${sentinel}@host/x`,
      `https:////domain\\user:${sentinel}@host/x`,
      `http:///domain\\user:${sentinel}@host/x`,
      // [P1-1] Fragments and rejected opaque URLs must never echo sentinel
      `https://h/p#access_token=${sentinel}`,
      `git+https://github.com/org/repo.git#${sentinel}`,
      `ssh:user:${sentinel}@host/path`,
    ];
    for (const raw of urls) {
      assert.equal(redactPublicUrl(raw).includes(sentinel), false);
      const parsed = canonicalizeUrl(raw);
      if (parsed.ok) {
        assert.equal(parsed.value.publicUrl.includes(sentinel), false);
      } else {
        assert.equal(parsed.reason.includes(sentinel), false);
      }
    }
  });
});

describe("adversarial T-DOS-01: linear-time matchers and MAX_SCALAR_BYTES enforcement", () => {
  it("evaluates adversarial ReDoS-style glob inputs quickly without backtracking", () => {
    const start = Date.now();
    const evilText = "a".repeat(2_000) + "!";
    const evilGlob = "a*".repeat(40) + "b";
    assert.equal(matchPosixGlob(evilText, evilGlob), false);

    const deepPath = Array.from({ length: 120 }, () => "a").join("/") + "/x";
    const deepGlob = Array.from({ length: 40 }, () => "**/a").join("/") + "/y";
    assert.equal(matchPosixGlob(deepPath, deepGlob), false);

    // [P2-9] Late mismatch inside wildcard chunk with 50k '?' prefix
    const lateStart = Date.now();
    assert.equal(matchPosixGlob("a".repeat(100_000), "*" + "?".repeat(50_000) + "b*"), false);
    assert.equal(matchPosixGlob("a".repeat(100_000) + "b", "*" + "?".repeat(50_000) + "b*"), true);
    assert.equal(matchPosixGlob("a".repeat(49_999) + "b", "?".repeat(50_000) + "b"), false);
    assert.equal(matchPosixGlob("a".repeat(50_000) + "b", "?".repeat(50_000) + "b"), true);
    const lateElapsedMs = Date.now() - lateStart;
    assert.ok(lateElapsedMs < 500, `Wildcard chunk search took too long: ${lateElapsedMs}ms`);

    // [P2] Alternating-pivot parity mismatch and 20k-segment paths stay bounded
    const pivotStart = Date.now();
    const r = "ab".repeat(20_000);
    assert.equal(matchPosixGlob(r.repeat(3), "*" + r + "?" + r + "*"), false);
    assert.equal(matchPosixGlob(r.repeat(10), "*" + r + "?" + r + "*"), false);
    assert.equal(matchPosixGlob(r + "x" + r, "*" + r + "?" + r + "*"), true);
    const rSmall = "ab".repeat(1_200);
    assert.equal(matchPosixGlob(rSmall.repeat(3) + "x" + rSmall, "*" + rSmall + "?" + rSmall + "*"), true);
    const pivotElapsedMs = Date.now() - pivotStart;
    assert.ok(pivotElapsedMs < 250, `Alternating-pivot glob took too long: ${pivotElapsedMs}ms`);

    const segStart = Date.now();
    const manySegs = "a/".repeat(20_000) + "a";
    assert.equal(matchPosixGlob(manySegs, manySegs), true);
    assert.equal(matchPosixGlob(manySegs, "**/a"), true);
    assert.equal(matchPosixGlob(manySegs, "**/b"), false);
    const n = 4_000;
    assert.equal(matchPosixGlob("a/".repeat(n) + "z", "**/" + "a*".repeat(n) + "z"), false);
    assert.equal(matchPosixGlob("a/".repeat(n) + "z", "**/" + "a*".repeat(n) + "z/**"), false);
    const segElapsedMs = Date.now() - segStart;
    assert.ok(segElapsedMs < 250, `20k-segment / preprocessing glob took too long: ${segElapsedMs}ms`);

    const elapsedMs = Date.now() - start;
    assert.ok(elapsedMs < 1_000, `Glob matcher took too long: ${elapsedMs}ms`);
  });

  it("handles oversized URL, SRI, local path, and glob inputs in bounded time", () => {
    const oversized = "a".repeat(MAX_SCALAR_BYTES + 1);

    const urlRes = canonicalizeUrl("https://example.com/" + oversized);
    assert.equal(urlRes.ok, false);
    if (!urlRes.ok) assert.equal(urlRes.code, "LIMIT_SCALAR_TOO_LARGE");

    const sriRes = canonicalizeSriSet("sha512-" + oversized);
    assert.equal(sriRes.ok, false);
    if (!sriRes.ok) assert.equal(sriRes.code, "LIMIT_SCALAR_TOO_LARGE");

    const pathRes = canonicalizeLocalPath("file:" + oversized);
    assert.equal(pathRes.kind, "unknown");
    if (pathRes.kind === "unknown") assert.equal(pathRes.code, "LIMIT_SCALAR_TOO_LARGE");

    assert.equal(matchPosixGlob(oversized, "*"), false);
    assert.equal(matchPosixGlob("a", oversized), false);
    assert.equal(redactPublicUrl("https://example.com/" + oversized), "<invalid-url>");
  });

  it("validates long registry tarball URLs and long SRI tokens linearly", () => {
    const start = Date.now();
    const longUrl =
      "https://registry.example.com/" +
      "prefix/".repeat(5_000) +
      "pkg/-/pkg-1.0.0.tgz";
    const urlRes = canonicalizeUrl(longUrl);
    assert.equal(urlRes.ok, true);
    if (urlRes.ok) {
      assert.equal(urlRes.value.isStandardRegistryTarball, true);
      assert.equal(urlRes.value.registryPkg, "pkg");
    }

    const longSri = "sha512-" + "A".repeat(200_000) + "==";
    const sriRes = canonicalizeSriSet(longSri);
    assert.equal(sriRes.ok, true);

    const elapsedMs = Date.now() - start;
    assert.ok(elapsedMs < 1_000, `URL/SRI canonicalizer took too long: ${elapsedMs}ms`);
  });
});
