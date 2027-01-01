import { addDays, formatWhen, zonedParts } from "./format";
import { emptyDay, lastNDays } from "./posts";
import type {
  AccountSnapshot,
  DashboardPayload,
  DayBucket,
  FollowerPoint,
  CalendarSlot,
  IdeaItem,
  PipelineCard,
  PostRow,
  TeamMember,
  WorkspaceState,
} from "./types";

const SAMPLE_POSTS: { daysAgo: number; hour: number; kind: PostRow["kind"]; text: string; impressions: number; likes: number; replies: number; reposts: number }[] = [
  { daysAgo: 0, hour: 9, kind: "Post", text: "Sample post: a short note on drafting in public and editing the next morning.", impressions: 420, likes: 18, replies: 4, reposts: 2 },
  { daysAgo: 0, hour: 11, kind: "Reply", text: "Sample reply: agreed, the second pass is where the idea usually gets clearer.", impressions: 86, likes: 3, replies: 1, reposts: 0 },
  { daysAgo: 1, hour: 16, kind: "Quote", text: "Sample quote: saving this checklist for the next draft review.", impressions: 310, likes: 12, replies: 2, reposts: 1 },
  { daysAgo: 1, hour: 18, kind: "Reply", text: "Sample reply: the outline helped more than another rewrite of the opening line.", impressions: 74, likes: 2, replies: 0, reposts: 0 },
  { daysAgo: 2, hour: 10, kind: "Post", text: "Sample post: three questions I ask before a piece is ready for review.", impressions: 540, likes: 24, replies: 6, reposts: 3 },
  { daysAgo: 2, hour: 14, kind: "Reply", text: "Sample reply: I keep a parking lot for ideas that are not ready yet.", impressions: 61, likes: 1, replies: 1, reposts: 0 },
  { daysAgo: 3, hour: 8, kind: "Post", text: "Sample post: publishing less often made the weekly review easier to keep.", impressions: 390, likes: 15, replies: 3, reposts: 1 },
  { daysAgo: 3, hour: 19, kind: "Reply", text: "Sample reply: a smaller batch is easier to finish than a long backlog.", impressions: 55, likes: 2, replies: 0, reposts: 0 },
  { daysAgo: 4, hour: 12, kind: "Post", text: "Sample post: notes from a quiet research day, mostly sources and discarded hooks.", impressions: 275, likes: 9, replies: 2, reposts: 0 },
  { daysAgo: 5, hour: 15, kind: "Quote", text: "Sample quote: this framing is close to the series I want to try next month.", impressions: 198, likes: 7, replies: 1, reposts: 1 },
  { daysAgo: 6, hour: 9, kind: "Post", text: "Sample post: weekly recap of drafts finished, replies sent, and one idea parked.", impressions: 460, likes: 20, replies: 5, reposts: 2 },
  { daysAgo: 6, hour: 17, kind: "Reply", text: "Sample reply: thanks for the pointer, I will try that structure on the next draft.", impressions: 48, likes: 1, replies: 0, reposts: 0 },
  { daysAgo: 8, hour: 13, kind: "Post", text: "Sample post: a simple content calendar is enough if the columns stay honest.", impressions: 330, likes: 11, replies: 2, reposts: 1 },
  { daysAgo: 9, hour: 10, kind: "Reply", text: "Sample reply: I review saved ideas once a week and drop the ones that went cold.", impressions: 52, likes: 2, replies: 0, reposts: 0 },
  { daysAgo: 11, hour: 18, kind: "Post", text: "Sample post: writing the ending first made the middle of this draft shorter.", impressions: 288, likes: 10, replies: 3, reposts: 0 },
  { daysAgo: 13, hour: 11, kind: "Post", text: "Sample post: collecting examples for a short series on editing openings.", impressions: 305, likes: 13, replies: 2, reposts: 1 },
  { daysAgo: 16, hour: 9, kind: "Reply", text: "Sample reply: the example with a concrete before-and-after was the useful part.", impressions: 44, likes: 1, replies: 0, reposts: 0 },
  { daysAgo: 18, hour: 14, kind: "Post", text: "Sample post: keeping a public notebook of half-formed ideas, labeled as such.", impressions: 260, likes: 8, replies: 2, reposts: 0 },
  { daysAgo: 21, hour: 16, kind: "Post", text: "Sample post: a reminder that sample metrics here are invented for the demo.", impressions: 190, likes: 6, replies: 1, reposts: 0 },
  { daysAgo: 24, hour: 12, kind: "Quote", text: "Sample quote: useful thread on keeping a research note next to every draft.", impressions: 175, likes: 5, replies: 1, reposts: 1 },
  { daysAgo: 27, hour: 10, kind: "Post", text: "Sample post: starting the month with one series idea and a short reply habit.", impressions: 240, likes: 9, replies: 2, reposts: 1 },
];

function isoAt(day: string, hour: number): string {
  return day + "T" + String(hour).padStart(2, "0") + ":15:00.000Z";
}

export function demoAccount(): AccountSnapshot {
  return {
    id: "sample-account",
    name: "Sample Creator",
    username: "sample_creator",
    followers: 1280,
    following: 214,
    posts: 86,
  };
}

export function demoWorkspace(): WorkspaceState {
  const pipeline: PipelineCard[] = [
    { id: "sample-idea-1", column: "Queue", title: "Sample card: weekly teardown series", meta: "Sample data · series idea", source: "sample", tag: "Series", owner: "Research helper", progress: 10, nextStep: "Collect examples" },
    { id: "sample-idea-2", column: "Queue", title: "Sample card: notes from reader questions", meta: "Sample data · inbox ideas", source: "sample", tag: "Inbox", owner: "Research helper", progress: 5, nextStep: "Sort questions" },
    { id: "sample-research-1", column: "Working", title: "Sample card: collect three opening examples", meta: "Sample data · research", source: "sample", tag: "Research", owner: "Research helper", progress: 45, nextStep: "Pick two openings" },
    { id: "sample-draft-1", column: "Ready", title: "Sample card: draft about editing the second paragraph first", meta: "Sample data · draft", source: "sample", tag: "Draft", owner: "Draft helper", progress: 62, nextStep: "Tighten the close" },
    { id: "sample-ready-1", column: "Approve", title: "Sample card: weekly recap ready for a final read", meta: "Sample data · needs review", source: "sample", tag: "Review", owner: "Review helper", progress: 90, nextStep: "Approve or edit" },
  ];
  const calendar: CalendarSlot[] = [
    { id: "sample-cal-1", weekday: 1, hour: 9, title: "Sample teardown note", kind: "Thread" },
    { id: "sample-cal-2", weekday: 2, hour: 12, title: "Sample reply block", kind: "Post" },
    { id: "sample-cal-3", weekday: 3, hour: 12, title: "Sample hook swipe", kind: "Post" },
    { id: "sample-cal-4", weekday: 4, hour: 9, title: "Sample 2026 note", kind: "Article" },
    { id: "sample-cal-5", weekday: 4, hour: 19, title: "Sample comparison", kind: "Graphic" },
    { id: "sample-cal-6", weekday: 5, hour: 9, title: "Sample short post", kind: "Post" },
    { id: "sample-cal-7", weekday: 5, hour: 15, title: "Sample series draft", kind: "Thread" },
    { id: "sample-cal-8", weekday: 5, hour: 19, title: "Sample weekly recap", kind: "Post" },
    { id: "sample-cal-9", weekday: 6, hour: 12, title: "Sample stop-scrolling note", kind: "Post" },
    { id: "sample-cal-10", weekday: 6, hour: 15, title: "Sample AI stack note", kind: "Article" },
    { id: "sample-cal-11", weekday: 0, hour: 12, title: "Sample best-times note", kind: "Article" },
    { id: "sample-cal-12", weekday: 0, hour: 19, title: "Sample brand teardown", kind: "Thread" },
  ];
  const ideas: IdeaItem[] = [
    { id: "sample-inbox-1", text: "Sample: gap found, nobody covers AI for coaches", tag: "Trend", meta: "Niche Research · 4 angles" },
    { id: "sample-inbox-2", text: "Sample: creator payouts breakdown", tag: "Idea", meta: "Idea Engine · 4 angles" },
    { id: "sample-inbox-3", text: "Sample swipe: image post outlier, 11x", tag: "Outlier", meta: "Added to swipe file" },
    { id: "sample-inbox-4", text: "Sample: competitor launched a newsletter", tag: "Swipe", meta: "Competitor Watch · updated" },
    { id: "sample-inbox-5", text: "Sample: stop scrolling for ideas", tag: "Hook", meta: "Hook Lab · closer" },
  ];
  const team: TeamMember[] = [
    { id: "sample-team-1", name: "Research helper", role: "Collects examples and source notes" },
    { id: "sample-team-2", name: "Draft helper", role: "Turns outlines into first drafts" },
    { id: "sample-team-3", name: "Reply helper", role: "Prepares reply drafts for review" },
    { id: "sample-team-4", name: "Review helper", role: "Checks metrics and weekly recaps" },
  ];
  return {
    pipeline,
    team,
    goals: {
      followerGoal: 2000,
      notes: "Sample goal for the demo workspace.",
    },
    calendar,
    ideas,
  };
}

export function demoBotEvents(now = new Date()): { id: string; at: string; actor: string; text: string }[] {
  const stamp = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60000).toISOString();
  return [
    { id: "bot-1", at: stamp(1), actor: "Research helper", text: "Sample: collected three opening examples" },
    { id: "bot-2", at: stamp(3), actor: "Draft helper", text: "Sample: drafted a weekly recap outline" },
    { id: "bot-3", at: stamp(6), actor: "Reply helper", text: "Sample: prepared two reply drafts" },
    { id: "bot-4", at: stamp(9), actor: "Review helper", text: "Sample: flagged one card for approval" },
  ];
}

export function buildDemoDashboard(timeZone: string, cacheTtlSeconds: number): DashboardPayload {
  const now = new Date();
  const today = zonedParts(now, timeZone).day;
  const days = lastNDays(today, 30);
  const dailyMap = new Map(days.map((day) => [day, emptyDay(day)]));
  const activity: PostRow[] = [];

  SAMPLE_POSTS.forEach((item, index) => {
    const day = addDays(today, -item.daysAgo);
    const createdAt = isoAt(day, item.hour);
    const row: PostRow = {
      id: "sample-" + (index + 1),
      createdAt,
      when: formatWhen(createdAt, timeZone),
      kind: item.kind,
      text: item.text,
      impressions: item.impressions,
      likes: item.likes,
      replies: item.replies,
      reposts: item.reposts,
      quotes: item.kind === "Quote" ? 1 : 0,
      bookmarks: Math.max(0, Math.round(item.likes / 4)),
      href: null,
    };
    activity.push(row);
    const bucket = dailyMap.get(day);
    if (!bucket) return;
    bucket.posts += 1;
    if (item.kind === "Reply") bucket.repliesMade += 1;
    else bucket.originals += 1;
    bucket.impressions += item.impressions;
    bucket.likes += item.likes;
    bucket.replies += item.replies;
    bucket.reposts += item.reposts;
    bucket.quotes += row.quotes;
    bucket.bookmarks += row.bookmarks;
    bucket.engagements += item.likes + item.replies + item.reposts + row.quotes + row.bookmarks;
  });

  days.forEach((day, index) => {
    const bucket = dailyMap.get(day);
    if (!bucket) return;
    bucket.follows = 2 + (index % 4);
    bucket.unfollows = index % 5 === 0 ? 1 : 0;
    bucket.profileClicks = Math.round(bucket.impressions * 0.04);
    bucket.linkClicks = Math.round(bucket.impressions * 0.02);
    bucket.detailExpands = Math.round(bucket.impressions * 0.08);
    bucket.mediaViews = Math.round(bucket.impressions * 0.35);
  });

  const daily: DayBucket[] = days.map((day) => dailyMap.get(day) ?? emptyDay(day));
  const followerHistory: FollowerPoint[] = days.map((day, index) => ({
    day,
    followers: 1180 + index * 3 + (index % 5),
  }));
  followerHistory[followerHistory.length - 1] = { day: today, followers: demoAccount().followers };

  const originals = activity.filter((row) => row.kind !== "Reply");
  const livePosted: PipelineCard[] = originals.slice(0, 8).map((row) => ({
    id: "sample-posted-" + row.id,
    column: "Scheduled",
    title: row.text,
    meta: "Sample data · " + row.kind + " · " + row.when + " · " + (row.impressions ?? 0) + " impressions",
    source: "sample",
  }));

  return {
    mode: "demo",
    sample: true,
    connect: { oauthReady: false, connected: false, source: null },
    fetchedAt: now.toISOString(),
    timezone: timeZone,
    account: demoAccount(),
    daily,
    followerHistory,
    activity: activity.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    topPosts: [...activity].sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0)).slice(0, 6),
    livePosted,
    impressionsAvailable: true,
    followsAvailable: true,
    engagement: {
      likes: daily.reduce((sum, day) => sum + day.likes, 0),
      replies: daily.reduce((sum, day) => sum + day.replies, 0),
      reposts: daily.reduce((sum, day) => sum + day.reposts, 0),
      quotes: daily.reduce((sum, day) => sum + day.quotes, 0),
      bookmarks: daily.reduce((sum, day) => sum + day.bookmarks, 0),
      profileClicks: daily.reduce((sum, day) => sum + day.profileClicks, 0),
      linkClicks: daily.reduce((sum, day) => sum + day.linkClicks, 0),
      detailExpands: daily.reduce((sum, day) => sum + day.detailExpands, 0),
      mediaViews: daily.reduce((sum, day) => sum + day.mediaViews, 0),
      shares: daily.reduce((sum, day) => sum + day.reposts + day.quotes, 0),
    },
    demographics: {
      available: true,
      sample: true,
      note: "Sample demographics for the demo. X API v2 does not return audience age, gender, or country.",
      countries: [
        { label: "United States", pct: 34 },
        { label: "United Kingdom", pct: 12 },
        { label: "India", pct: 11 },
        { label: "Canada", pct: 8 },
        { label: "Other", pct: 35 },
      ],
      ages: [
        { label: "18-24", pct: 22 },
        { label: "25-34", pct: 41 },
        { label: "35-44", pct: 23 },
        { label: "45+", pct: 14 },
      ],
      gender: [
        { label: "Women", pct: 46 },
        { label: "Men", pct: 49 },
        { label: "Other / unknown", pct: 5 },
      ],
    },
    cache: { hit: false, ttlSeconds: cacheTtlSeconds, ageSeconds: 0 },
    error: null,
    notice: "Sample data is shown so you can try the dashboard without X credentials. These numbers, posts, and names are invented.",
  };
}
