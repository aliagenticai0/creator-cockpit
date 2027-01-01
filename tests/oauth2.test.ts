import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizeUrl, codeChallenge, oauthApp } from "../lib/oauth2.ts";
import { decodePending, encodePending, readCookie } from "../lib/session.ts";

test("PKCE challenge is base64url SHA-256 of the verifier", () => {
  assert.equal(codeChallenge("verifier"), "iMnq5o6zALKXGivsnlom_0F5_WYda32GHkxlV7mq7hQ");
});

test("authorize URL asks X for a user login with PKCE", () => {
  const url = new URL(
    authorizeUrl(
      { clientId: "client-123", clientSecret: "", redirectUri: "http://localhost:3000/api/auth/x/callback" },
      "state-1",
      "verifier",
    ),
  );
  assert.equal(url.origin + url.pathname, "https://x.com/i/oauth2/authorize");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("client_id"), "client-123");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), codeChallenge("verifier"));
  assert.match(url.searchParams.get("scope") ?? "", /tweet\.read/);
  assert.match(url.searchParams.get("scope") ?? "", /users\.read/);
  assert.match(url.searchParams.get("scope") ?? "", /offline\.access/);
});

test("oauth app is unavailable until a client id is set", () => {
  const previous = process.env.X_CLIENT_ID;
  delete process.env.X_CLIENT_ID;
  try {
    assert.equal(oauthApp("http://localhost:3000/api/auth/x/callback"), null);
    process.env.X_CLIENT_ID = "client-123";
    assert.equal(oauthApp("http://localhost:3000/api/auth/x/callback")?.clientId, "client-123");
  } finally {
    if (previous === undefined) delete process.env.X_CLIENT_ID;
    else process.env.X_CLIENT_ID = previous;
  }
});

test("pending OAuth state round-trips and cookies can be read", () => {
  const encoded = encodePending({
    state: "abc",
    verifier: "verifier",
    redirectUri: "http://localhost:3000/api/auth/x/callback",
  });
  assert.deepEqual(decodePending(encoded), {
    state: "abc",
    verifier: "verifier",
    redirectUri: "http://localhost:3000/api/auth/x/callback",
  });
  const request = new Request("http://localhost:3000", { headers: { cookie: "cc_session=session-1; other=2" } });
  assert.equal(readCookie(request, "cc_session"), "session-1");
});
