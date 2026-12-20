import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { normalizePolicyPair } from "../../src/adapters/policy.js";

const SENTINELS = {
  authToken: "SENTINEL_NPMRC_AUTH_TOKEN_8f9a1b2c",
  password: "SENTINEL_NPMRC_PASSWORD_3d4e5f6a",
  auth: "SENTINEL_NPMRC_AUTH_7b8c9d0e",
  userinfo: "SENTINEL_NPMRC_USERINFO_1a2b3c4d",
  query: "SENTINEL_NPMRC_QUERY_5e6f7a8b",
  scopedQuery: "SENTINEL_NPMRC_SCOPED_QUERY_9c0d1e2f",
  fragment: "SENTINEL_NPMRC_FRAGMENT_3a4b5c6d",
  envKey: "SENTINEL_NPMRC_ENV_KEY_7e8f9a0b",
  envVal: "SENTINEL_NPMRC_ENV_VAL_1c2d3e4f",
  malformedQuote: "SENTINEL_NPMRC_MALFORMED_QUOTE_5a6b7c8d",
  badUrl: "SENTINEL_NPMRC_BAD_URL_9e0f1a2b",
  badBool: "SENTINEL_NPMRC_BAD_BOOL_3c4d5e6f",
  section: "SENTINEL_NPMRC_SECTION_7a8b9c0d",
  dupInvalidKey: "SENTINEL_NPMRC_DUP_INVALID_1e2f3a4b",
  dupVal: "SENTINEL_NPMRC_DUP_VAL_5c6d7e8f",
  nonCanon: "SENTINEL_NPMRC_NONCANON_9a0b1c2d",
  oversizedAuth: "SENTINEL_NPMRC_OVERSIZED_AUTH_3e4f5a6b",
  oversizedReg: "SENTINEL_NPMRC_OVERSIZED_REG_7c8d9e0f",
  ctrlChar: "SENTINEL_NPMRC_CTRL_CHAR_1a2b3c4e",
  b64Token: "U0VOVElORUxfQklOX0JBU0U2NF8xMjM",
} as const;

const ALL_SENTINELS = Object.values(SENTINELS);

function assertZeroSentinels(value: unknown, label: string): void {
  const serialized = JSON.stringify(value).toLowerCase();
  for (const sentinel of ALL_SENTINELS) {
    assert.equal(
      serialized.includes(sentinel.toLowerCase()),
      false,
      `Secret sentinel leaked in ${label}: ${sentinel}`,
    );
  }
}

describe("adversarial T-NPMRC-01: zero-secret leakage in policy adapter", () => {
  it("never leaks any secret sentinel across base, head, or diagnostics (LF & CRLF)", () => {
    const scenarios: readonly { readonly name: string; readonly text: string }[] = [
      {
        name: "credentials + userinfo + query + fragment",
        text: [
          `//registry.npmjs.org/:_authToken=${SENTINELS.authToken}`,
          `//registry.npmjs.org/:_password=${SENTINELS.password}`,
          `//registry.npmjs.org/:_auth=${SENTINELS.auth}`,
          `registry=https://user:${SENTINELS.userinfo}@reg.test/?token=${SENTINELS.query}#token=${SENTINELS.fragment}`,
          `@myorg:registry=https://reg.test/npm/?apiKey=${SENTINELS.scopedQuery}`,
          "ignore-scripts=true",
        ].join("\n"),
      },
      {
        name: "env interpolation in key and value",
        text: [
          `\${${SENTINELS.envKey}}=true`,
          `ignore-scripts=\${${SENTINELS.envVal}}`,
          `//reg.test/:_authToken=\${${SENTINELS.authToken}}`,
        ].join("\n"),
      },
      {
        name: "malformed lines, bad URL, bad bool, duplicate, non-canonical key",
        text: [
          `"ignore-scripts=${SENTINELS.malformedQuote}`,
          `registry=ftp://${SENTINELS.badUrl}.invalid/`,
          `ignore-scripts=${SENTINELS.badBool}`,
          `ignore-scripts=${SENTINELS.dupVal}`,
          `@bad:Registry=https://reg.test/?k=${SENTINELS.dupInvalidKey}`,
          `@bad:Registry=https://reg.test/?k=${SENTINELS.dupInvalidKey}`,
          `IGNORE-SCRIPTS=${SENTINELS.nonCanon}`,
        ].join("\n"),
      },
      {
        name: "INI section header",
        text: [
          `[${SENTINELS.section}]`,
          `ignore-scripts=${SENTINELS.badBool}`,
        ].join("\n"),
      },
      {
        name: "oversized lines with sentinels",
        text: [
          `_authToken=${SENTINELS.oversizedAuth}${"x".repeat(256)}`,
          `registry=https://reg.test/?p=${SENTINELS.oversizedReg}${"y".repeat(256)}`,
        ].join("\n"),
      },
      {
        name: "invalid control char line",
        text: `ignore-scripts=true\x07${SENTINELS.ctrlChar}\n`,
      },
      {
        name: "authority semicolon unquoted default",
        text: `registry=https://${SENTINELS.userinfo}:1234;abc@reg.test/`,
      },
      {
        name: "authority semicolon unquoted scoped",
        text: `@myorg:registry=https://${SENTINELS.scopedQuery}:1234;abc@reg.test/`,
      },
      {
        name: "authority hash unquoted default",
        text: `registry=https://${SENTINELS.fragment}:1234#abc@reg.test/`,
      },
      {
        name: "authority hash quoted default",
        text: `registry="https://${SENTINELS.badUrl}:1234#abc@reg.test/"`,
      },
      {
        name: "authority space semicolon default",
        text: `registry=https://${SENTINELS.auth}:1234 ;abc@reg.test/`,
      },
      {
        name: "opaque query default",
        text: `registry=https://reg.test/?${SENTINELS.query}`,
      },
      {
        name: "opaque query scoped",
        text: `@myorg:registry=https://reg.test/?${SENTINELS.scopedQuery}`,
      },
      {
        name: "mixed opaque query default",
        text: `registry=https://reg.test/?a=1&${SENTINELS.query}`,
      },
      {
        name: "empty key query default",
        text: `registry=https://reg.test/?=${SENTINELS.query}`,
      },
      {
        name: "opaque query single padding unquoted default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=`,
      },
      {
        name: "opaque query double padding unquoted default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}==`,
      },
      {
        name: "opaque query single padding quoted default",
        text: `registry="https://reg.test/?${SENTINELS.b64Token}="`,
      },
      {
        name: "opaque query double padding scoped",
        text: `@myorg:registry=https://reg.test/?${SENTINELS.b64Token}==`,
      },
      {
        name: "opaque query mixed padded unquoted default",
        text: `registry=https://reg.test/?a=1&${SENTINELS.b64Token}=`,
      },
      {
        name: "opaque query percent-encoded padding default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%3D`,
      },
      {
        name: "opaque query encoded CRLF unquoted default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%0D%0A`,
      },
      {
        name: "opaque query encoded CRLF quoted default",
        text: `registry="https://reg.test/?${SENTINELS.b64Token}=%0D%0A"`,
      },
      {
        name: "opaque query encoded CRLF scoped",
        text: `@myorg:registry=https://reg.test/?${SENTINELS.b64Token}=%0D%0A`,
      },
      {
        name: "opaque query mixed encoded LF default",
        text: `registry=https://reg.test/?a=1&${SENTINELS.b64Token}=%0A`,
      },
      {
        name: "opaque query encoded padding plus CRLF default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%3D%0D%0A`,
      },
      {
        name: "opaque query encoded NBSP default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%C2%A0`,
      },
      {
        name: "opaque query U+0085 unquoted default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%C2%85`,
      },
      {
        name: "opaque query U+0085 quoted default",
        text: `registry="https://reg.test/?${SENTINELS.b64Token}=%C2%85"`,
      },
      {
        name: "opaque query U+0085 scoped",
        text: `@myorg:registry=https://reg.test/?${SENTINELS.b64Token}=%C2%85`,
      },
      {
        name: "opaque query mixed padding U+0085 default",
        text: `registry=https://reg.test/?a=1&${SENTINELS.b64Token}=%3D%C2%85`,
      },
      {
        name: "opaque query U+2060 word joiner default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%E2%81%A0`,
      },
      {
        name: "opaque query U+3164 hangul filler default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%E3%85%A4`,
      },
      {
        name: "opaque query U+2800 braille blank default",
        text: `registry=https://reg.test/?${SENTINELS.b64Token}=%E2%A0%80`,
      },
    ];

    for (const eol of ["LF", "CRLF"] as const) {
      for (const scenario of scenarios) {
        const text = eol === "CRLF" ? scenario.text.replaceAll("\n", "\r\n") : scenario.text;
        const options = scenario.name.includes("oversized") ? { maxScalarBytes: 64 } : undefined;

        const diffDelta = normalizePolicyPair(".npmrc", "npmrc", text, text, options);
        assertZeroSentinels(diffDelta, `${scenario.name} [diff/${eol}]`);

        const deletedDelta = normalizePolicyPair(".npmrc", "npmrc", text, null, options);
        assertZeroSentinels(deletedDelta, `${scenario.name} [deleted/${eol}]`);

        if (scenario.name === "credentials + userinfo + query + fragment") {
          assert.deepEqual(diffDelta.diagnostics, []);
          assert.equal(diffDelta.head.defaultRegistry.status, "present");
          assert.match(
            diffDelta.head.defaultRegistry.value.pathQuery,
            /^\/\?token=sha256:[0-9a-f]{64}$/,
          );
          assert.equal(
            diffDelta.head.defaultRegistry.value.publicUrl,
            "https://reg.test/?token=<redacted>",
          );
          const unsaltedQueryHash = createHash("sha256").update(SENTINELS.query).digest("hex");
          assert.equal(
            diffDelta.head.defaultRegistry.value.pathQuery.includes(unsaltedQueryHash),
            false,
            "Unsalted SHA-256 of query sentinel must not appear in pathQuery",
          );
          assert.equal(diffDelta.head.scopedRegistries.status, "present");
          const scopedPathQuery = diffDelta.head.scopedRegistries.value["@myorg"]?.pathQuery;
          assert.ok(scopedPathQuery !== undefined);
          assert.match(scopedPathQuery, /^\/npm\/\?apiKey=sha256:[0-9a-f]{64}$/);
          const unsaltedScopedQueryHash = createHash("sha256")
            .update(SENTINELS.scopedQuery)
            .digest("hex");
          assert.equal(
            scopedPathQuery.includes(unsaltedScopedQueryHash),
            false,
            "Unsalted SHA-256 of scoped query sentinel must not appear in pathQuery",
          );
        } else {
          assert.ok(
            diffDelta.diagnostics.length > 0,
            `Expected fail-closed diagnostics for ${scenario.name} [${eol}]`,
          );
          if (
            scenario.name.startsWith("authority ") ||
            scenario.name.includes("opaque query") ||
            scenario.name.includes("empty key query")
          ) {
            assert.equal(diffDelta.diagnostics[0]?.code, "NPMRC_INVALID_REGISTRY_URL", scenario.name);
            if (scenario.name.includes("scoped")) {
              assert.equal(diffDelta.head.scopedRegistries.status, "unknown", scenario.name);
            } else {
              assert.equal(diffDelta.head.defaultRegistry.status, "unknown", scenario.name);
            }
          }
        }
      }
    }

    // Positive control: quoted userinfo containing ';' is parsed and redacted safely.
    for (const eol of ["LF", "CRLF"] as const) {
      const content = `registry="https://user:${SENTINELS.userinfo};abc@reg.test/"${eol === "CRLF" ? "\r\n" : "\n"}`;
      const delta = normalizePolicyPair(".npmrc", "npmrc", null, content);
      assert.deepEqual(delta.diagnostics, []);
      assertZeroSentinels(delta, `quoted userinfo semicolon positive [${eol}]`);
      assert.equal(delta.head.defaultRegistry.status, "present");
      assert.equal(delta.head.defaultRegistry.value.publicUrl, "https://reg.test/");
    }

    // Positive control: normal key=value query with base64 padding is redacted safely.
    for (const eol of ["LF", "CRLF"] as const) {
      const content = `registry=https://reg.test/?token=${SENTINELS.b64Token}==${eol === "CRLF" ? "\r\n" : "\n"}`;
      const delta = normalizePolicyPair(".npmrc", "npmrc", null, content);
      assert.deepEqual(delta.diagnostics, []);
      assertZeroSentinels(delta, `key=value b64 query positive [${eol}]`);
      assert.equal(delta.head.defaultRegistry.status, "present");
      assert.equal(
        delta.head.defaultRegistry.value.publicUrl,
        "https://reg.test/?token=<redacted>",
      );
    }

    // Explicit regression for Round 1 P1: semicolon before '@' in unquoted URL must fail closed with 0 leaks.
    for (const eol of ["LF", "CRLF"] as const) {
      const content = `registry=https://${SENTINELS.userinfo}:1234;abc@reg.test/${eol === "CRLF" ? "\r\n" : "\n"}`;
      const delta = normalizePolicyPair(".npmrc", "npmrc", null, content);
      assert.equal(delta.head.defaultRegistry.status, "unknown");
      assert.equal(delta.diagnostics[0]?.code, "NPMRC_INVALID_REGISTRY_URL");
      assertZeroSentinels(delta, `unquoted userinfo semicolon [${eol}]`);
    }
  });
});
