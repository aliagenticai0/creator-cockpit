import { readCache, readStaleCache, writeCache } from "./cache";
import { readConfig, resolveMode, type AppConfig } from "./config";
import { oauthApp } from "./oauth2";
import { configFromSession, readLiveSession, requestOrigin } from "./session";
import { buildDemoDashboard } from "./demo-data";
import { zonedParts } from "./format";
import { aggregateDays, kindOf, lastNDays, toRow } from "./posts";
import { recordFollowerSnapshot, readFollowerHistory } from "./store";
import type { DashboardPayload, PipelineCard, RawPost } from "./types";
import { fetchAuthenticatedUser, fetchPostAnalytics, fetchUserPosts, XApiError, type AnalyticsRow } from "./x-api";
import type { Demographics, EngagementBreakdown } from "./types";

function emptyLivePayload(partial: Partial<DashboardPayload> & Pick<DashboardPayload, "error" | "timezone" | "cache">): DashboardPayload {
  return {
    mode: "live",
    sample: false,
    fetchedAt: new Date().toISOString(),
    account: null,
    daily: [],
    followerHistory: [],
    activity: [],
    topPosts: [],
    livePosted: [],
    impressionsAvailable: false,
    followsAvailable: false,
    engagement: emptyEngagement(),
    demographics: unavailableDemographics(),
    notice: null,
    connect: { oauthReady: false, connected: false, source: null },
    ...partial,
  };
}

function emptyEngagement(): EngagementBreakdown {
  return {
    likes: 0,
    replies: 0,
    reposts: 0,
    quotes: 0,
    bookmarks: 0,
    profileClicks: null,
    linkClicks: null,
    detailExpands: null,
    mediaViews: null,
    shares: null,
  };
}

function unavailableDemographics(): Demographics {
  return {
    available: false,
    sample: false,
    note: "X API v2 does not return audience age, gender, or country demographics, even for your own account.",
    countries: [],
    ages: [],
    gender: [],
  };
}

function engagementFromDays(daily: DashboardPayload["daily"], analytics: boolean): EngagementBreakdown {
  return {
    likes: daily.reduce((sum, day) => sum + day.likes, 0),
    replies: daily.reduce((sum, day) => sum + day.replies, 0),
    reposts: daily.reduce((sum, day) => sum + day.reposts, 0),
    quotes: daily.reduce((sum, day) => sum + day.quotes, 0),
    bookmarks: daily.reduce((sum, day) => sum + day.bookmarks, 0),
    profileClicks: analytics ? daily.reduce((sum, day) => sum + day.profileClicks, 0) : null,
    linkClicks: analytics ? daily.reduce((sum, day) => sum + day.linkClicks, 0) : null,
    detailExpands: analytics ? daily.reduce((sum, day) => sum + day.detailExpands, 0) : null,
    mediaViews: analytics ? daily.reduce((sum, day) => sum + day.mediaViews, 0) : null,
    shares: analytics ? daily.reduce((sum, day) => sum + day.reposts + day.quotes, 0) : null,
  };
}

function applyAnalytics(daily: DashboardPayload["daily"], rows: AnalyticsRow[], timeZone: string): boolean {
  let used = false;
  const byDay = new Map(daily.map((day) => [day.day, day]));
  for (const row of rows) {
    for (const bucket of row.timestamped_metrics ?? []) {
      if (!bucket.timestamp || !bucket.metrics) continue;
      const day = zonedParts(new Date(bucket.timestamp), timeZone).day;
      const target = byDay.get(day);
      if (!target) continue;
      const metrics = bucket.metrics;
      if (typeof metrics.follows === "number") {
        target.follows += metrics.follows;
        used = true;
      }
      if (typeof metrics.unfollows === "number") {
        target.unfollows += metrics.unfollows;
        used = true;
      }
      if (typeof metrics.user_profile_clicks === "number") target.profileClicks += metrics.user_profile_clicks;
      if (typeof metrics.url_clicks === "number") target.linkClicks += metrics.url_clicks;
      if (typeof metrics.detail_expands === "number") target.detailExpands += metrics.detail_expands;
      if (typeof metrics.media_views === "number") target.mediaViews += metrics.media_views;
      if (typeof metrics.engagements === "number") target.engagements = Math.max(target.engagements, 0);
    }
  }
  return used;
}

async function buildLiveDashboard(refresh: boolean, config: AppConfig, cacheKey: string): Promise<DashboardPayload> {
  const timezone = config.timezone;
  const ttl = config.cacheTtlSeconds;

  if (!refresh) {
    const cached = await readCache<DashboardPayload>(cacheKey, ttl);
    if (cached) {
      return {
        ...cached.value,
        cache: { hit: true, ttlSeconds: ttl, ageSeconds: cached.ageSeconds },
      };
    }
  }

  try {
    const user = await fetchAuthenticatedUser(config);
    const posts = await fetchUserPosts(user.id, config);
    const today = zonedParts(new Date(), timezone).day;
    const days = lastNDays(today, 30);
    const daily = aggregateDays(posts, days, timezone);
    let followsAvailable = false;
    let analyticsNote: string | null = null;
    try {
      const start = days[0] + "T00:00:00Z";
      const end = new Date().toISOString();
      const analytics = await fetchPostAnalytics(posts.map((post) => post.id), start, end, config);
      followsAvailable = applyAnalytics(daily, analytics, timezone);
      if (!followsAvailable) analyticsNote = "X analytics did not return follows or unfollows for these posts.";
    } catch (analyticsError) {
      analyticsNote =
        analyticsError instanceof XApiError
          ? "Follows, unfollows, and click breakdown need X post analytics. " + analyticsError.detail.message
          : "Follows, unfollows, and click breakdown could not be loaded from X analytics.";
    }
    const rows = posts
      .filter((post) => kindOf(post) !== "Repost")
      .map((post) => toRow(post, timezone, user.username))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const impressionsAvailable = posts.some((post) => typeof post.public_metrics?.impression_count === "number");
    const followers = user.public_metrics?.followers_count ?? 0;
    const followerHistory = await recordFollowerSnapshot(today, followers);
    const originals = rows.filter((row) => row.kind === "Post" || row.kind === "Quote");
    const livePosted: PipelineCard[] = originals.slice(0, 20).map((row) => ({
      id: "x-" + row.id,
      column: "Scheduled",
      title: row.text || "(no text)",
      meta: row.kind + " · " + row.when + (row.impressions !== null ? " · " + row.impressions + " impressions" : ""),
      href: row.href ?? undefined,
      source: "live",
    }));

    const payload: DashboardPayload = {
      mode: "live",
      sample: false,
      fetchedAt: new Date().toISOString(),
      timezone,
      account: {
        id: user.id,
        name: user.name,
        username: user.username,
        followers,
        following: user.public_metrics?.following_count ?? 0,
        posts: user.public_metrics?.tweet_count ?? 0,
      },
      daily,
      followerHistory,
      activity: rows.slice(0, 40),
      topPosts: [...rows]
        .sort((a, b) => (b.impressions ?? b.likes) - (a.impressions ?? a.likes))
        .slice(0, 6),
      livePosted,
      impressionsAvailable,
      followsAvailable,
      engagement: engagementFromDays(daily, followsAvailable),
      demographics: unavailableDemographics(),
      cache: { hit: false, ttlSeconds: ttl, ageSeconds: 0 },
      error: null,
      notice: [impressionsAvailable ? null : "X did not return impression counts for these posts. Impression cards and the chart stay empty instead of showing guessed numbers.", analyticsNote]
        .filter(Boolean)
        .join(" ") || null,
      connect: { oauthReady: false, connected: false, source: null },
    };
    await writeCache(cacheKey, payload);
    return payload;
  } catch (error) {
    const stale = await readStaleCache<DashboardPayload>(cacheKey);
    const detail =
      error instanceof XApiError
        ? error.detail
        : { code: "upstream" as const, message: "Could not load live X data." };

    if (stale && !stale.value.error) {
      return {
        ...stale.value,
        cache: { hit: true, ttlSeconds: ttl, ageSeconds: stale.ageSeconds },
        error: detail,
        notice: "Showing the last cached X response because a fresh read failed. " + detail.message,
      };
    }

    const history = await readFollowerHistory();
    return emptyLivePayload({
      timezone,
      error: detail,
      cache: { hit: false, ttlSeconds: ttl, ageSeconds: 0 },
      followerHistory: history,
      notice: detail.message,
    });
  }
}

function connectState(request: Request | undefined, connected: boolean, source: "session" | "env" | null): DashboardPayload["connect"] {
  const origin = request ? requestOrigin(request) : "http://localhost:3000";
  return {
    oauthReady: Boolean(oauthApp(origin + "/api/auth/x/callback")),
    connected,
    source,
  };
}

export async function loadDashboard(options?: { refresh?: boolean; forceDemo?: boolean; request?: Request }): Promise<DashboardPayload> {
  const base = readConfig();
  const session = options?.request ? await readLiveSession(options.request) : null;
  const config = session ? configFromSession(session, base) : base;
  const source = session ? "session" : resolveMode(base) === "live" ? "env" : null;
  const mode = options?.forceDemo || base.demoForced ? "demo" : session ? "live" : resolveMode(base);
  const connect = connectState(options?.request, Boolean(session) || source === "env", source);
  if (mode === "demo") {
    return { ...buildDemoDashboard(config.timezone, config.cacheTtlSeconds), connect };
  }
  const cacheKey = session ? "dashboard-" + session.id : "dashboard";
  const payload = await buildLiveDashboard(Boolean(options?.refresh), config, cacheKey);
  return { ...payload, connect };
}

export function postsHaveImpressions(posts: RawPost[]): boolean {
  return posts.some((post) => typeof post.public_metrics?.impression_count === "number");
}
