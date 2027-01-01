import assert from "node:assert/strict";
import { test } from "node:test";
import { hasLiveCredentials, readConfig, resolveMode } from "../lib/config.ts";

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(vars)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("demo mode is the default when no credentials are set", () => {
  withEnv(
    {
      CREATOR_COCKPIT_DEMO: undefined,
      X_BEARER_TOKEN: undefined,
      X_USERNAME: undefined,
      X_ACCESS_TOKEN: undefined,
      X_API_KEY: undefined,
      X_API_SECRET: undefined,
      X_ACCESS_TOKEN_SECRET: undefined,
    },
    () => {
      assert.equal(resolveMode(), "demo");
      assert.equal(hasLiveCredentials(), false);
    },
  );
});

test("bearer token plus username enables live mode", () => {
  withEnv(
    {
      CREATOR_COCKPIT_DEMO: undefined,
      X_BEARER_TOKEN: "test-bearer",
      X_USERNAME: "@sample_handle",
      X_ACCESS_TOKEN: undefined,
      X_API_KEY: undefined,
      X_API_SECRET: undefined,
      X_ACCESS_TOKEN_SECRET: undefined,
    },
    () => {
      const config = readConfig();
      assert.equal(config.username, "sample_handle");
      assert.equal(config.authMode, "bearer");
      assert.equal(resolveMode(), "live");
    },
  );
});

test("forced demo wins over credentials", () => {
  withEnv(
    {
      CREATOR_COCKPIT_DEMO: "true",
      X_BEARER_TOKEN: "test-bearer",
      X_USERNAME: "sample_handle",
    },
    () => {
      assert.equal(resolveMode(), "demo");
    },
  );
});
