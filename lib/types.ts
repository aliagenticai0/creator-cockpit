export const PIPELINE_COLUMNS = [
  "Queue",
  "Working",
  "Ready",
  "Approve",
  "Scheduled",
] as const;

export const LEGACY_COLUMNS: Record<string, (typeof PIPELINE_COLUMNS)[number]> = {
  Idea: "Queue",
  Researching: "Working",
  Drafting: "Working",
  "Ready for approval": "Approve",
  Posted: "Scheduled",
};

export type PipelineColumn = (typeof PIPELINE_COLUMNS)[number];

export type PostKind = "Post" | "Reply" | "Quote" | "Repost";

export type DayBucket = {
  day: string;
  posts: number;
  originals: number;
  repliesMade: number;
  impressions: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  bookmarks: number;
  engagements: number;
  follows: number;
  unfollows: number;
  profileClicks: number;
  linkClicks: number;
  detailExpands: number;
  mediaViews: number;
};

export type PostRow = {
  id: string;
  createdAt: string;
  when: string;
  kind: PostKind;
  text: string;
  impressions: number | null;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  bookmarks: number;
  href: string | null;
};

export type AccountSnapshot = {
  id: string;
  name: string;
  username: string;
  followers: number;
  following: number;
  posts: number;
};

export type PipelineCard = {
  id: string;
  column: PipelineColumn;
  title: string;
  meta: string;
  href?: string;
  source: "user" | "sample" | "live";
  tag?: string;
  owner?: string;
  progress?: number;
  nextStep?: string;
};

export type CalendarSlot = {
  id: string;
  weekday: number;
  hour: number;
  title: string;
  kind: string;
};

export type IdeaItem = {
  id: string;
  text: string;
  tag: string;
  meta: string;
};

export type BotEvent = {
  id: string;
  at: string;
  actor: string;
  text: string;
};

export type TeamMember = {
  id: string;
  name: string;
  role: string;
};

export type GoalsState = {
  followerGoal: number | null;
  notes: string;
};

export type WorkspaceState = {
  pipeline: PipelineCard[];
  team: TeamMember[];
  goals: GoalsState;
  calendar: CalendarSlot[];
  ideas: IdeaItem[];
};

export type FollowerPoint = {
  day: string;
  followers: number;
};

export type DashboardMode = "demo" | "live";

export type DashboardError = {
  code:
    | "missing_credentials"
    | "unauthorized"
    | "forbidden"
    | "rate_limited"
    | "not_found"
    | "upstream"
    | "network"
    | "invalid_response";
  message: string;
  retryAt?: string;
};

export type EngagementBreakdown = {
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  bookmarks: number;
  profileClicks: number | null;
  linkClicks: number | null;
  detailExpands: number | null;
  mediaViews: number | null;
  shares: number | null;
};

export type DemographicSlice = {
  label: string;
  pct: number;
};

export type Demographics = {
  available: boolean;
  sample: boolean;
  note: string;
  countries: DemographicSlice[];
  ages: DemographicSlice[];
  gender: DemographicSlice[];
};

export type DashboardPayload = {
  mode: DashboardMode;
  sample: boolean;
  fetchedAt: string;
  timezone: string;
  account: AccountSnapshot | null;
  daily: DayBucket[];
  followerHistory: FollowerPoint[];
  activity: PostRow[];
  topPosts: PostRow[];
  livePosted: PipelineCard[];
  impressionsAvailable: boolean;
  followsAvailable: boolean;
  engagement: EngagementBreakdown;
  demographics: Demographics;
  cache: {
    hit: boolean;
    ttlSeconds: number;
    ageSeconds: number;
  };
  error: DashboardError | null;
  notice: string | null;
  connect: {
    oauthReady: boolean;
    connected: boolean;
    source: "session" | "env" | null;
  };
};

export type RawPost = {
  id: string;
  text?: string;
  created_at?: string;
  note_tweet?: { text?: string };
  referenced_tweets?: { type?: string; id?: string }[];
  public_metrics?: {
    impression_count?: number;
    like_count?: number;
    reply_count?: number;
    retweet_count?: number;
    quote_count?: number;
    bookmark_count?: number;
  };
};
