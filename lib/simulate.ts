import { PIPELINE_COLUMNS, type BotEvent, type DashboardPayload, type PipelineCard, type WorkspaceState } from "./types";

const NEXT_COLUMN: Record<string, (typeof PIPELINE_COLUMNS)[number] | null> = {
  Queue: "Working",
  Working: "Ready",
  Ready: "Approve",
  Approve: "Scheduled",
  Scheduled: null,
};

const SAMPLE_EVENTS = [
  { actor: "Research helper", text: "Sample: found two new opening examples" },
  { actor: "Draft helper", text: "Sample: moved a draft forward" },
  { actor: "Reply helper", text: "Sample: queued a reply draft" },
  { actor: "Review helper", text: "Sample: checked this week's recap" },
];

export function tickDemoDashboard(payload: DashboardPayload, step: number): DashboardPayload {
  if (!payload.sample || !payload.account) return payload;
  const bump = 1 + (step % 3);
  const daily = payload.daily.map((day, index) => {
    if (index !== payload.daily.length - 1) return day;
    return {
      ...day,
      impressions: day.impressions + 8 + (step % 5),
      engagements: day.engagements + (step % 2),
      likes: day.likes + (step % 2),
      follows: day.follows + (step % 2),
    };
  });
  const followerHistory = payload.followerHistory.map((point, index) =>
    index === payload.followerHistory.length - 1 ? { ...point, followers: point.followers + (step % 2) } : point,
  );
  return {
    ...payload,
    fetchedAt: new Date().toISOString(),
    account: {
      ...payload.account,
      followers: payload.account.followers + (step % 2),
    },
    daily,
    followerHistory,
    engagement: {
      ...payload.engagement,
      likes: payload.engagement.likes + (step % 2),
    },
    activity: payload.activity.map((row, index) =>
      index === 0 && row.impressions !== null ? { ...row, impressions: row.impressions + bump } : row,
    ),
    topPosts: payload.topPosts.map((row, index) =>
      index === 0 && row.impressions !== null ? { ...row, impressions: row.impressions + bump } : row,
    ),
  };
}

export function tickDemoWorkspace(workspace: WorkspaceState, step: number): { workspace: WorkspaceState; event: BotEvent } {
  const movable = workspace.pipeline.filter((card) => card.source === "sample" && NEXT_COLUMN[card.column]);
  const recyclable = workspace.pipeline.filter((card) => card.source === "sample" && card.column === "Scheduled" && card.meta.includes("auto-moved"));
  const target = movable[step % Math.max(1, movable.length)] ?? recyclable[0];
  const pipeline = workspace.pipeline.map((card) => {
    if (!target || card.id !== target.id) {
      if (typeof card.progress === "number" && card.column !== "Scheduled") {
        return { ...card, progress: Math.min(96, card.progress + 4) };
      }
      return card;
    }
    if (card.column === "Scheduled") {
      return {
        ...card,
        column: "Queue" as const,
        progress: 8,
        nextStep: "Collect examples",
        meta: "Sample data · recycled",
      } satisfies PipelineCard;
    }
    const next = NEXT_COLUMN[card.column];
    if (!next) return card;
    return {
      ...card,
      column: next,
      progress: next === "Scheduled" ? 100 : Math.min(92, (card.progress ?? 20) + 18),
      nextStep: next === "Scheduled" ? "Scheduled in sample mode" : "Continue sample workflow",
      meta: "Sample data · auto-moved",
    } satisfies PipelineCard;
  });

  const openSample = pipeline.filter((card) => card.source === "sample" && card.column !== "Scheduled");
  if (openSample.length < 2) {
    const recycle = pipeline.find((card) => card.source === "sample" && card.column === "Scheduled" && (card.meta.includes("auto-moved") || card.meta.includes("recycled")));
    if (recycle) {
      const index = pipeline.findIndex((card) => card.id === recycle.id);
      pipeline[index] = {
        ...recycle,
        column: "Queue",
        progress: 8,
        nextStep: "Collect examples",
        meta: "Sample data · recycled",
      };
    }
  }

  const ideas = workspace.ideas.filter((idea) => idea.meta !== "Sample simulation");
  if (step % 3 === 0) {
    ideas.unshift({
      id: "sample-inbox-live-" + step,
      text: "Sample idea: a fresh inbox note from the demo simulation.",
      tag: step % 2 === 0 ? "Hook" : "Post",
      meta: "Sample simulation",
    });
  }

  const sample = SAMPLE_EVENTS[step % SAMPLE_EVENTS.length];
  return {
    workspace: {
      ...workspace,
      pipeline,
      ideas: ideas.slice(0, 8),
    },
    event: {
      id: "bot-live-" + step + "-" + Date.now(),
      at: new Date().toISOString(),
      actor: sample.actor,
      text: sample.text,
    },
  };
}
