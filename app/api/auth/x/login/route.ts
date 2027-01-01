import { authorizeUrl, oauthApp, randomUrlSafe } from "@/lib/oauth2";
import { OAUTH_COOKIE, cookieHeader, encodePending, requestOrigin } from "@/lib/session";

export async function GET(request: Request) {
  const origin = requestOrigin(request);
  const app = oauthApp(origin + "/api/auth/x/callback");
  if (!app) {
    return new Response(null, { status: 302, headers: { Location: origin + "/?auth=missing" } });
  }

  const pending = {
    state: randomUrlSafe(24),
    verifier: randomUrlSafe(48),
    redirectUri: app.redirectUri,
  };
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl(app, pending.state, pending.verifier),
      "Set-Cookie": cookieHeader(request, OAUTH_COOKIE, encodePending(pending), 600),
    },
  });
}
