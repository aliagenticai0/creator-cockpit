import { createHash, randomBytes } from "node:crypto";

export const X_AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
export const X_TOKEN_URL = "https://api.x.com/2/oauth2/token";
export const X_OAUTH_SCOPES = "tweet.read users.read offline.access";

export type OAuthApp = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type TokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  scope: string;
};

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function oauthApp(redirectUri: string): OAuthApp | null {
  const clientId = env("X_CLIENT_ID");
  if (!clientId) return null;
  return {
    clientId,
    clientSecret: env("X_CLIENT_SECRET"),
    redirectUri: env("X_REDIRECT_URI") || redirectUri,
  };
}

export function randomUrlSafe(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function authorizeUrl(app: OAuthApp, state: string, verifier: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: app.clientId,
    redirect_uri: app.redirectUri,
    scope: X_OAUTH_SCOPES,
    state,
    code_challenge: codeChallenge(verifier),
    code_challenge_method: "S256",
  });
  return X_AUTHORIZE_URL + "?" + params.toString();
}

function tokenBody(app: OAuthApp, fields: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams(fields);
  if (!app.clientSecret) body.set("client_id", app.clientId);
  return body;
}

function tokenHeaders(app: OAuthApp): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "CreatorCockpit/0.1",
  };
  if (app.clientSecret) {
    headers.Authorization = "Basic " + Buffer.from(app.clientId + ":" + app.clientSecret).toString("base64");
  }
  return headers;
}

async function readTokenResponse(response: Response): Promise<TokenSet> {
  const text = await response.text();
  let parsed: { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string } = {};
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    throw new Error("X returned a token response that was not JSON.");
  }
  if (!response.ok || !parsed.access_token) {
    throw new Error(parsed.error_description || parsed.error || "X rejected the authorization.");
  }
  const lifetime = typeof parsed.expires_in === "number" && parsed.expires_in > 0 ? parsed.expires_in : 7200;
  return {
    accessToken: parsed.access_token,
    refreshToken: parsed.refresh_token ?? null,
    expiresAt: Date.now() + lifetime * 1000,
    scope: parsed.scope ?? X_OAUTH_SCOPES,
  };
}

export async function exchangeCode(app: OAuthApp, code: string, verifier: string): Promise<TokenSet> {
  const response = await fetch(X_TOKEN_URL, {
    method: "POST",
    headers: tokenHeaders(app),
    body: tokenBody(app, {
      grant_type: "authorization_code",
      code,
      redirect_uri: app.redirectUri,
      code_verifier: verifier,
    }),
    cache: "no-store",
  });
  return readTokenResponse(response);
}

export async function refreshAccessToken(app: OAuthApp, refreshToken: string): Promise<TokenSet> {
  const response = await fetch(X_TOKEN_URL, {
    method: "POST",
    headers: tokenHeaders(app),
    body: tokenBody(app, {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    cache: "no-store",
  });
  const tokens = await readTokenResponse(response);
  return { ...tokens, refreshToken: tokens.refreshToken ?? refreshToken };
}
