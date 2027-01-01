import { SESSION_COOKIE, clearCookieHeader, deleteSession, readCookie } from "@/lib/session";

export async function POST(request: Request) {
  const id = readCookie(request, SESSION_COOKIE);
  if (id) await deleteSession(id);
  const response = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.headers.append("Set-Cookie", clearCookieHeader(request, SESSION_COOKIE));
  return response;
}
