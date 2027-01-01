import { sql } from "./db";
import { oauthApp, randomUrlSafe, refreshAccessToken, type TokenSet } from "./oauth2";
import type { AppConfig } from "./config";
import { readConfig } from "./config";

export const SESSION_COOKIE = "cc_session";
export const OAUTH_COOKIE = "cc_oauth";

export type StoredSession = TokenSet & { id: string };

export type PendingOAuth = {
  state: string;
  verifier: string;
  redirectUri: string;
};

function cookieSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const split = trimmed.indexOf("=");
    if (split === -1) continue;
    if (trimmed.slice(0, split) === name) return decodeURIComponent(trimmed.slice(split + 1));
  }
  return null;
}

export function cookieHeader(request: Request, name: string, value: string, maxAge: number): string {
  const parts = [
    name + "=" + encodeURIComponent(value),
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=" + String(maxAge),
  ];
  if (cookieSecure(request)) parts.push("Secure");
  return parts.join("; ");
}

export function clearCookieHeader(request: Request, name: string): string {
  return cookieHeader(request, name, "", 0);
}

type SessionRow = {
  id: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | number;
  scope: string;
};

function sessionFromRow(row: SessionRow): StoredSession {
  return {
    id: row.id,
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    expiresAt: Number(row.expires_at),
    scope: row.scope,
  };
}

export async function saveSession(tokens: TokenSet): Promise<StoredSession> {
  const session: StoredSession = { id: randomUrlSafe(24), ...tokens };
  await sql("delete from x_sessions where expires_at < $1", [Date.now() - 7 * 864e5]);
  await sql(
    `insert into x_sessions (id, access_token, refresh_token, expires_at, scope)
     values ($1, $2, $3, $4, $5)`,
    [session.id, session.accessToken, session.refreshToken, session.expiresAt, session.scope],
  );
  return session;
}

export async function deleteSession(id: string): Promise<void> {
  await sql("delete from x_sessions where id = $1", [id]);
}

async function replaceSession(session: StoredSession): Promise<void> {
  await sql(
    `update x_sessions
     set access_token = $2, refresh_token = $3, expires_at = $4, scope = $5
     where id = $1`,
    [session.id, session.accessToken, session.refreshToken, session.expiresAt, session.scope],
  );
}

async function findSession(id: string): Promise<StoredSession | null> {
  const rows = await sql<SessionRow>(
    "select id, access_token, refresh_token, expires_at, scope from x_sessions where id = $1",
    [id],
  );
  return rows[0] ? sessionFromRow(rows[0]) : null;
}

export function configFromSession(session: StoredSession, base: AppConfig = readConfig()): AppConfig {
  return {
    ...base,
    authMode: "oauth2_user",
    accessToken: session.accessToken,
    accessTokenSecret: "",
  };
}

export async function readLiveSession(request: Request): Promise<StoredSession | null> {
  const id = readCookie(request, SESSION_COOKIE);
  if (!id) return null;
  const session = await findSession(id);
  if (!session) return null;
  if (session.expiresAt > Date.now() + 60_000) return session;
  if (!session.refreshToken) return session.expiresAt > Date.now() ? session : null;

  const redirectUri = oauthApp(new URL(request.url).origin + "/api/auth/x/callback")?.redirectUri;
  const app = redirectUri ? oauthApp(redirectUri) : null;
  if (!app) return session.expiresAt > Date.now() ? session : null;
  try {
    const tokens = await refreshAccessToken(app, session.refreshToken);
    const next = { ...session, ...tokens };
    await replaceSession(next);
    return next;
  } catch {
    return session.expiresAt > Date.now() ? session : null;
  }
}

export function encodePending(pending: PendingOAuth): string {
  return Buffer.from(JSON.stringify(pending)).toString("base64url");
}

export function decodePending(value: string | null): PendingOAuth | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as PendingOAuth;
    if (!parsed.state || !parsed.verifier || !parsed.redirectUri) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost && forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() + "://" + forwardedHost.split(",")[0]?.trim();
  }
  return url.origin;
}
