import { loadDashboard } from "@/lib/dashboard";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";
  const forceDemo = url.searchParams.get("mode") === "demo";
  const payload = await loadDashboard({ refresh, forceDemo, request });
  return Response.json(payload, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
