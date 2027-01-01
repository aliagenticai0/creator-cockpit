import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchAuthenticatedUser, fetchUserPosts, XApiError } from "../lib/x-api.ts";
import type { AppConfig } from "../lib/config.ts";

const bearerConfig: AppConfig = {
  demoForced: false,
  timezone: "UTC",
  cacheTtlSeconds: 600,
  dataDir: "data",
  authMode: "bearer",
  bearerToken: "test-token",
  accessToken: "",
  username: "sample_creator",
  apiKey: "",
  apiSecret: "",
  accessTokenSecret: "",
};

test("maps 401 responses to a clear unauthorized error", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ title: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  try {
    await assert.rejects(() => fetchAuthenticatedUser(bearerConfig), (error: unknown) => {
      assert.ok(error instanceof XApiError);
      assert.equal(error.detail.code, "unauthorized");
      return true;
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("maps 429 responses and keeps the reset time", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("rate limited", {
      status: 429,
      headers: {
        "x-rate-limit-limit": "300",
        "x-rate-limit-remaining": "0",
        "x-rate-limit-reset": "1800000000",
      },
    })) as typeof fetch;
  try {
    await assert.rejects(() => fetchAuthenticatedUser(bearerConfig), (error: unknown) => {
      assert.ok(error instanceof XApiError);
      assert.equal(error.detail.code, "rate_limited");
      assert.equal(error.detail.retryAt, new Date(1800000000 * 1000).toISOString());
      return true;
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("reads a user and paginated posts from mocked X API v2 responses", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/users/by/username/sample_creator")) {
      return Response.json({
        data: {
          id: "42",
          name: "Sample Creator",
          username: "sample_creator",
          public_metrics: { followers_count: 12, following_count: 3, tweet_count: 8 },
        },
      });
    }
    if (url.includes("/users/42/tweets") && !url.includes("pagination_token")) {
      return Response.json({
        data: [{ id: "100", text: "hello", created_at: "2027-01-01T00:00:00.000Z", public_metrics: { like_count: 1 } }],
        meta: { next_token: "page-2" },
      });
    }
    if (url.includes("pagination_token=page-2")) {
      return Response.json({
        data: [{ id: "99", text: "older", created_at: "2026-12-01T00:00:00.000Z" }],
        meta: {},
      });
    }
    return new Response("unexpected " + url, { status: 500 });
  }) as typeof fetch;

  try {
    const user = await fetchAuthenticatedUser(bearerConfig);
    assert.equal(user.id, "42");
    const posts = await fetchUserPosts(user.id, bearerConfig);
    assert.equal(posts.length, 2);
    assert.ok(calls.some((url) => url.startsWith("https://api.x.com/2/users/by/username/")));
    assert.ok(calls.some((url) => url.includes("/2/users/42/tweets")));
  } finally {
    globalThis.fetch = original;
  }
});
