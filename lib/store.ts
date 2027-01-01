import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dataDir, dataFile } from "./paths";
import {
  PIPELINE_COLUMNS,
  type FollowerPoint,
  type GoalsState,
  type PipelineCard,
  type PipelineColumn,
  type TeamMember,
  type WorkspaceState,
} from "./types";
import { demoWorkspace } from "./demo-data";

const WORKSPACE_FILE = "workspace.json";
const FOLLOWERS_FILE = "followers.json";

type StoredWorkspace = Partial<WorkspaceState> & { seed?: "demo" | "live" };

async function ensureDir(): Promise<void> {
  await mkdir(dataDir(), { recursive: true });
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    const raw = await readFile(dataFile(file), "utf8");
    return JSON.parse(raw) as T;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    throw error;
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await ensureDir();
  await writeFile(dataFile(file), JSON.stringify(value, null, 2) + "\n", "utf8");
}

function isDemoSeed(stored: StoredWorkspace): boolean {
  if (stored.seed === "demo") return true;
  const cards = Array.isArray(stored.pipeline) ? stored.pipeline : [];
  const team = Array.isArray(stored.team) ? stored.team : [];
  return cards.some((card) => card.source === "sample") || team.some((member) => typeof member.id === "string" && member.id.startsWith("sample-"));
}

function isColumn(value: unknown): value is PipelineColumn {
  return typeof value === "string" && (PIPELINE_COLUMNS as readonly string[]).includes(value);
}

function sanitizeCard(card: Partial<PipelineCard>, fallbackSource: PipelineCard["source"]): PipelineCard | null {
  if (!card || typeof card.id !== "string" || typeof card.title !== "string") return null;
  if (!isColumn(card.column)) return null;
  return {
    id: card.id,
    column: card.column,
    title: card.title.slice(0, 500),
    meta: typeof card.meta === "string" ? card.meta.slice(0, 200) : "",
    href: typeof card.href === "string" ? card.href : undefined,
    source: card.source === "live" || card.source === "sample" || card.source === "user" ? card.source : fallbackSource,
  };
}

function sanitizeTeam(member: Partial<TeamMember>): TeamMember | null {
  if (!member || typeof member.id !== "string" || typeof member.name !== "string") return null;
  const name = member.name.trim().slice(0, 80);
  if (!name) return null;
  return {
    id: member.id,
    name,
    role: typeof member.role === "string" ? member.role.trim().slice(0, 160) : "",
  };
}

function sanitizeGoals(goals: Partial<GoalsState> | undefined): GoalsState {
  const n = goals?.followerGoal;
  const followerGoal = typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  return {
    followerGoal,
    notes: typeof goals?.notes === "string" ? goals.notes.slice(0, 500) : "",
  };
}

export function emptyWorkspace(): WorkspaceState {
  return {
    pipeline: [],
    team: [],
    goals: { followerGoal: null, notes: "" },
  };
}

export async function readWorkspace(mode: "demo" | "live"): Promise<WorkspaceState> {
  const stored = await readJson<StoredWorkspace>(WORKSPACE_FILE);
  if (!stored) {
    const seed = mode === "demo" ? demoWorkspace() : emptyWorkspace();
    await writeJson(WORKSPACE_FILE, { ...seed, seed: mode });
    return seed;
  }
  if (mode === "live" && isDemoSeed(stored) && stored.seed !== "live") {
    const empty = emptyWorkspace();
    await writeJson(WORKSPACE_FILE, { ...empty, seed: "live" });
    return empty;
  }
  if (mode === "demo" && stored.seed === "live" && (!stored.pipeline || stored.pipeline.length === 0) && (!stored.team || stored.team.length === 0)) {
    const seed = demoWorkspace();
    await writeJson(WORKSPACE_FILE, { ...seed, seed: "demo" });
    return seed;
  }
  return {
    pipeline: Array.isArray(stored.pipeline)
      ? stored.pipeline.map((card) => sanitizeCard(card, "user")).filter((card): card is PipelineCard => card !== null)
      : [],
    team: Array.isArray(stored.team)
      ? stored.team.map(sanitizeTeam).filter((member): member is TeamMember => member !== null)
      : [],
    goals: sanitizeGoals(stored.goals),
  };
}

export async function writeWorkspace(next: WorkspaceState, seed: "demo" | "live" = "live"): Promise<WorkspaceState> {
  const clean: WorkspaceState = {
    pipeline: next.pipeline.map((card) => sanitizeCard(card, "user")).filter((card): card is PipelineCard => card !== null),
    team: next.team.map(sanitizeTeam).filter((member): member is TeamMember => member !== null),
    goals: sanitizeGoals(next.goals),
  };
  await writeJson(WORKSPACE_FILE, { ...clean, seed });
  return clean;
}

export async function readFollowerHistory(): Promise<FollowerPoint[]> {
  const stored = await readJson<FollowerPoint[]>(FOLLOWERS_FILE);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((point) => point && typeof point.day === "string" && typeof point.followers === "number")
    .sort((a, b) => a.day.localeCompare(b.day));
}

export async function recordFollowerSnapshot(day: string, followers: number): Promise<FollowerPoint[]> {
  const history = await readFollowerHistory();
  const next = history.filter((point) => point.day !== day);
  next.push({ day, followers });
  next.sort((a, b) => a.day.localeCompare(b.day));
  const trimmed = next.slice(-90);
  await writeJson(FOLLOWERS_FILE, trimmed);
  return trimmed;
}
