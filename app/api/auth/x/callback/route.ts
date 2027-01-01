import { exchangeCode, oauthApp } from "@/lib/oauth2";
import {
  OAUTH_COOKIE,
  SESSION_COOKIE,
  clearCookieHeader,
  cookieHeader,
  decodePending,
  readCookie,
  requestOrigin,
  saveSession,
} from "@/lib/session";

function redirectHome(request: Request, query: string, sessionCookie?: string): Response {
  const headers = new Headers({ Location: requestOrigin(request) + "/" + query });
  headers.append("Set-Cookie", clearCookieHeader(request, OAUTH_COOKIE));
  if (sessionCookie) headers.append("Set-Cookie", sessionCookie);
  return new Response(null, { status: 302, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("error")) {
    return redirectHome(request, "?auth=denied");
  }

  const pending = decodePending(readCookie(request, OAUTH_COOKIE));
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!pending || !state || !code || pending.state !== state) {
    return redirectHome(request, "?auth=invalid");
  }

  const app = oauthApp(pending.redirectUri);
  if (!app) return redirectHome(request, "?auth=missing");

  try {
    const tokens = await exchangeCode(app, code, pending.verifier);
    const session = await saveSession(tokens);
    return redirectHome(request, "?auth=connected", cookieHeader(request, SESSION_COOKIE, session.id, 60 * 60 * 24 * 30));
  } catch {
    return redirectHome(request, "?auth=failed");
  }
}
