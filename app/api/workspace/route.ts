import { readConfig, resolveMode } from "@/lib/config";
import { readLiveSession } from "@/lib/session";
import { readWorkspace, writeWorkspace } from "@/lib/store";
import type { WorkspaceState } from "@/lib/types";

async function workspaceMode(request: Request): Promise<"demo" | "live"> {
  if (readConfig().demoForced) return "demo";
  if (await readLiveSession(request)) return "live";
  return resolveMode();
}

export async function GET(request: Request) {
  const workspace = await readWorkspace(await workspaceMode(request));
  return Response.json(workspace, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  let body: WorkspaceState;
  try {
    body = (await request.json()) as WorkspaceState;
  } catch {
    return Response.json({ error: "Workspace body must be JSON." }, { status: 400 });
  }
  if (!body || !Array.isArray(body.pipeline) || !Array.isArray(body.team) || !body.goals) {
    return Response.json({ error: "Workspace body is missing pipeline, team, or goals." }, { status: 400 });
  }
  if (!Array.isArray(body.calendar)) body.calendar = [];
  if (!Array.isArray(body.ideas)) body.ideas = [];
  const saved = await writeWorkspace(body, await workspaceMode(request));
  return Response.json(saved, { headers: { "Cache-Control": "no-store" } });
}
