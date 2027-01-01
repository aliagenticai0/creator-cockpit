import { readCache, readStaleCache, writeCache } from "./cache";
import { readConfig, resolveMode } from "./config";
import { buildDemoDashboard } from "./demo-data";
import { zonedParts } from "./format";
import { aggregateDays, kindOf, lastNDays, toRow } from "./posts";
import { recordFollowerSnapshot, readFollowerHistory } from "./store";
import type { DashboardPayload, PipelineCard, RawPost } from "./types";
import { fetchAuthenticatedUser, fetchUserPosts, XApiError } from "./x-api";

const CACHE_KEY = "dashboard";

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
    notice: null,
    ...partial,
  };
}

async function buildLiveDashboard(refresh: boolean): Promise<DashboardPayload> {
  const config = readConfig();
  const timezone = config.timezone;
  const ttl = config.cacheTtlSeconds;

  if (!refresh) {
    const cached = await readCache<DashboardPayload>(CACHE_KEY, ttl);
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
      column: "Posted",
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
      cache: { hit: false, ttlSeconds: ttl, ageSeconds: 0 },
      error: null,
      notice: impressionsAvailable
        ? null
        : "X did not return impression counts for these posts. Impression cards and the chart stay empty instead of showing guessed numbers.",
    };
    await writeCache(CACHE_KEY, payload);
    return payload;
  } catch (error) {
    const stale = await readStaleCache<DashboardPayload>(CACHE_KEY);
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

export async function loadDashboard(options?: { refresh?: boolean; forceDemo?: boolean }): Promise<DashboardPayload> {
  const config = readConfig();
  const mode = options?.forceDemo ? "demo" : resolveMode(config);
  if (mode === "demo") {
    return buildDemoDashboard(config.timezone, config.cacheTtlSeconds);
  }
  return buildLiveDashboard(Boolean(options?.refresh));
}

export function postsHaveImpressions(posts: RawPost[]): boolean {
  return posts.some((post) => typeof post.public_metrics?.impression_count === "number");
}
