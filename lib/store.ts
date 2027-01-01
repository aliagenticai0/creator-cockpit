import { readFile } from "node:fs/promises";
import { dataFile } from "./paths";
import { sql } from "./db";
import {
  LEGACY_COLUMNS,
  PIPELINE_COLUMNS,
  type CalendarSlot,
  type FollowerPoint,
  type GoalsState,
  type IdeaItem,
  type PipelineCard,
  type PipelineColumn,
  type TeamMember,
  type WorkspaceState,
} from "./types";
import { demoWorkspace } from "./demo-data";

const WORKSPACE_FILE = "workspace.json";
const FOLLOWERS_FILE = "followers.json";

type StoredWorkspace = Partial<WorkspaceState> & { seed?: "demo" | "live" };

async function readJson<T>(file: string): Promise<T | null> {
  const rows = await sql<{ value: T }>("select value from app_kv where key = $1", [file]);
  if (rows[0]) {
    const value = rows[0].value;
    return typeof value === "string" ? (JSON.parse(value) as T) : value;
  }
  try {
    const raw = await readFile(dataFile(file), "utf8");
    const parsed = JSON.parse(raw) as T;
    await writeJson(file, parsed);
    return parsed;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    throw error;
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await sql(
    `insert into app_kv (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [file, JSON.stringify(value)],
  );
}

function isDemoSeed(stored: StoredWorkspace): boolean {
  if (stored.seed === "demo") return true;
  const cards = Array.isArray(stored.pipeline) ? stored.pipeline : [];
  const team = Array.isArray(stored.team) ? stored.team : [];
  return cards.some((card) => card.source === "sample") || team.some((member) => typeof member.id === "string" && member.id.startsWith("sample-"));
}

function normalizeColumn(value: unknown): PipelineColumn | null {
  if (typeof value !== "string") return null;
  if ((PIPELINE_COLUMNS as readonly string[]).includes(value)) return value as PipelineColumn;
  return LEGACY_COLUMNS[value] ?? null;
}

function sanitizeCard(card: Partial<PipelineCard>, fallbackSource: PipelineCard["source"]): PipelineCard | null {
  if (!card || typeof card.id !== "string" || typeof card.title !== "string") return null;
  const column = normalizeColumn(card.column);
  if (!column) return null;
  return {
    id: card.id,
    column,
    title: card.title.slice(0, 500),
    meta: typeof card.meta === "string" ? card.meta.slice(0, 200) : "",
    href: typeof card.href === "string" ? card.href : undefined,
    source: card.source === "live" || card.source === "sample" || card.source === "user" ? card.source : fallbackSource,
    tag: typeof card.tag === "string" ? card.tag.slice(0, 40) : undefined,
    owner: typeof card.owner === "string" ? card.owner.slice(0, 80) : undefined,
    progress: typeof card.progress === "number" && Number.isFinite(card.progress) ? Math.max(0, Math.min(100, Math.round(card.progress))) : undefined,
    nextStep: typeof card.nextStep === "string" ? card.nextStep.slice(0, 80) : undefined,
  };
}

function sanitizeSlot(slot: Partial<CalendarSlot>): CalendarSlot | null {
  if (!slot || typeof slot.id !== "string" || typeof slot.title !== "string") return null;
  const weekday = typeof slot.weekday === "number" ? Math.max(0, Math.min(6, Math.round(slot.weekday))) : 0;
  const hour = typeof slot.hour === "number" ? Math.max(0, Math.min(23, Math.round(slot.hour))) : 9;
  return {
    id: slot.id,
    weekday,
    hour,
    title: slot.title.slice(0, 120),
    kind: typeof slot.kind === "string" ? slot.kind.slice(0, 40) : "Post",
  };
}

function sanitizeIdea(idea: Partial<IdeaItem>): IdeaItem | null {
  if (!idea || typeof idea.id !== "string" || typeof idea.text !== "string") return null;
  const text = idea.text.trim().slice(0, 240);
  if (!text) return null;
  return {
    id: idea.id,
    text,
    tag: typeof idea.tag === "string" ? idea.tag.slice(0, 24) : "Idea",
    meta: typeof idea.meta === "string" ? idea.meta.slice(0, 80) : "",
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
    calendar: [],
    ideas: [],
  };
}

function workspaceFromStored(stored: StoredWorkspace, mode: "demo" | "live"): WorkspaceState {
  const demo = mode === "demo" ? demoWorkspace() : emptyWorkspace();
  return {
    pipeline: Array.isArray(stored.pipeline)
      ? stored.pipeline.map((card) => sanitizeCard(card, "user")).filter((card): card is PipelineCard => card !== null)
      : demo.pipeline,
    team: Array.isArray(stored.team)
      ? stored.team.map(sanitizeTeam).filter((member): member is TeamMember => member !== null)
      : demo.team,
    goals: sanitizeGoals(stored.goals ?? demo.goals),
    calendar: Array.isArray(stored.calendar)
      ? stored.calendar.map(sanitizeSlot).filter((slot): slot is CalendarSlot => slot !== null)
      : demo.calendar,
    ideas: Array.isArray(stored.ideas)
      ? stored.ideas.map(sanitizeIdea).filter((idea): idea is IdeaItem => idea !== null)
      : demo.ideas,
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
  const next = workspaceFromStored(stored, mode);
  const staleDemoCalendar = mode === "demo" && next.calendar.length > 0 && next.calendar.every((slot) => slot.id.startsWith("sample-cal-")) && next.calendar.length < 8;
  const staleDemoIdeas = mode === "demo" && next.ideas.length > 0 && next.ideas.every((idea) => idea.id.startsWith("sample-inbox-")) && next.ideas.length < 5;
  if (staleDemoCalendar || staleDemoIdeas) {
    const seed = demoWorkspace();
    if (staleDemoCalendar) next.calendar = seed.calendar;
    if (staleDemoIdeas) next.ideas = seed.ideas;
  }
  if (mode === "demo" && (!Array.isArray(stored.calendar) || !Array.isArray(stored.ideas) || staleDemoCalendar || staleDemoIdeas)) {
    await writeJson(WORKSPACE_FILE, { ...next, seed: stored.seed ?? "demo" });
  }
  return next;
}

export async function writeWorkspace(next: WorkspaceState, seed: "demo" | "live" = "live"): Promise<WorkspaceState> {
  const clean: WorkspaceState = {
    pipeline: next.pipeline.map((card) => sanitizeCard(card, "user")).filter((card): card is PipelineCard => card !== null),
    team: next.team.map(sanitizeTeam).filter((member): member is TeamMember => member !== null),
    goals: sanitizeGoals(next.goals),
    calendar: Array.isArray(next.calendar) ? next.calendar.map(sanitizeSlot).filter((slot): slot is CalendarSlot => slot !== null) : [],
    ideas: Array.isArray(next.ideas) ? next.ideas.map(sanitizeIdea).filter((idea): idea is IdeaItem => idea !== null) : [],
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
