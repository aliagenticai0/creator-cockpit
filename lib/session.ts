import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dataDir, dataFile } from "./paths";
import { oauthApp, randomUrlSafe, refreshAccessToken, type TokenSet } from "./oauth2";
import type { AppConfig } from "./config";
import { readConfig } from "./config";

export const SESSION_COOKIE = "cc_session";
export const OAUTH_COOKIE = "cc_oauth";

export type StoredSession = TokenSet & { id: string };

type SessionFile = { sessions: StoredSession[] };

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

async function readSessions(): Promise<SessionFile> {
  try {
    const raw = await readFile(dataFile("sessions.json"), "utf8");
    const parsed = JSON.parse(raw) as SessionFile;
    return { sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [] };
  } catch {
    return { sessions: [] };
  }
}

async function writeSessions(file: SessionFile): Promise<void> {
  await mkdir(dataDir(), { recursive: true });
  await writeFile(dataFile("sessions.json"), JSON.stringify(file, null, 2) + "\n", "utf8");
}

export async function saveSession(tokens: TokenSet): Promise<StoredSession> {
  const file = await readSessions();
  const session: StoredSession = { id: randomUrlSafe(24), ...tokens };
  file.sessions = file.sessions.filter((item) => item.expiresAt > Date.now() - 7 * 864e5).slice(-40);
  file.sessions.push(session);
  await writeSessions(file);
  return session;
}

export async function deleteSession(id: string): Promise<void> {
  const file = await readSessions();
  file.sessions = file.sessions.filter((item) => item.id !== id);
  await writeSessions(file);
}

async function replaceSession(session: StoredSession): Promise<void> {
  const file = await readSessions();
  file.sessions = file.sessions.map((item) => (item.id === session.id ? session : item));
  await writeSessions(file);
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
  const file = await readSessions();
  const session = file.sessions.find((item) => item.id === id);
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
