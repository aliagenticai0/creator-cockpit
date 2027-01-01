import { readConfig, type AppConfig } from "./config";
import { oauth1Header } from "./oauth1";
import type { DashboardError, RawPost } from "./types";

const API_BASE = "https://api.x.com/2";

export type XUser = {
  id: string;
  name: string;
  username: string;
  public_metrics?: {
    followers_count?: number;
    following_count?: number;
    tweet_count?: number;
  };
};

export type RateLimitInfo = {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
};

export class XApiError extends Error {
  readonly detail: DashboardError;
  readonly status: number;
  readonly rateLimit: RateLimitInfo;

  constructor(status: number, detail: DashboardError, rateLimit: RateLimitInfo) {
    super(detail.message);
    this.status = status;
    this.detail = detail;
    this.rateLimit = rateLimit;
  }
}

function parseRateLimit(headers: Headers): RateLimitInfo {
  const limit = headers.get("x-rate-limit-limit");
  const remaining = headers.get("x-rate-limit-remaining");
  const reset = headers.get("x-rate-limit-reset");
  return {
    limit: limit ? Number(limit) : null,
    remaining: remaining ? Number(remaining) : null,
    resetAt: reset ? new Date(Number(reset) * 1000).toISOString() : null,
  };
}

function errorFromStatus(status: number, body: string, rateLimit: RateLimitInfo): DashboardError {
  if (status === 401) {
    return { code: "unauthorized", message: "X rejected the credentials. Check the token, keys, and handle in your environment variables." };
  }
  if (status === 403) {
    return { code: "forbidden", message: "X refused this request. The app may lack access to this endpoint or the account may be protected." };
  }
  if (status === 404) {
    return { code: "not_found", message: "X could not find that user. Check X_USERNAME." };
  }
  if (status === 429) {
    const when = rateLimit.resetAt ? " Try again after " + rateLimit.resetAt + "." : "";
    return {
      code: "rate_limited",
      message: "X API rate limit reached." + when,
      retryAt: rateLimit.resetAt ?? undefined,
    };
  }
  if (status >= 500) {
    return { code: "upstream", message: "X API returned a server error (" + status + "). Try again later." };
  }
  return {
    code: "invalid_response",
    message: "X API request failed (" + status + ")." + (body ? " " + body.slice(0, 180) : ""),
  };
}

function authHeaders(config: AppConfig, method: string, url: string): HeadersInit {
  if (config.authMode === "oauth1") {
    return {
      Authorization: oauth1Header({
        method,
        url,
        apiKey: config.apiKey,
        apiSecret: config.apiSecret,
        accessToken: config.accessToken,
        accessTokenSecret: config.accessTokenSecret,
      }),
    };
  }
  const token = config.authMode === "oauth2_user" ? config.accessToken : config.bearerToken;
  return { Authorization: "Bearer " + token };
}

export async function xGet<T>(path: string, config: AppConfig = readConfig()): Promise<{ data: T; rateLimit: RateLimitInfo }> {
  const url = path.startsWith("http") ? path : API_BASE + path;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        ...authHeaders(config, "GET", url),
        "User-Agent": "CreatorCockpit/0.1",
      },
      cache: "no-store",
    });
  } catch {
    throw new XApiError(0, { code: "network", message: "Could not reach the X API. Check network access from this host." }, {
      limit: null,
      remaining: null,
      resetAt: null,
    });
  }

  const rateLimit = parseRateLimit(response.headers);
  const text = await response.text();
  if (!response.ok) {
    throw new XApiError(response.status, errorFromStatus(response.status, text, rateLimit), rateLimit);
  }

  try {
    return { data: JSON.parse(text) as T, rateLimit };
  } catch {
    throw new XApiError(response.status, { code: "invalid_response", message: "X API returned a response that was not JSON." }, rateLimit);
  }
}

export async function fetchAuthenticatedUser(config: AppConfig = readConfig()): Promise<XUser> {
  if (config.authMode === "bearer") {
    if (!config.username) {
      throw new XApiError(400, { code: "missing_credentials", message: "X_USERNAME is required when using an app-only bearer token." }, {
        limit: null,
        remaining: null,
        resetAt: null,
      });
    }
    const result = await xGet<{ data?: XUser }>(
      "/users/by/username/" + encodeURIComponent(config.username) + "?user.fields=public_metrics,name,username",
      config,
    );
    if (!result.data.data) {
      throw new XApiError(404, { code: "not_found", message: "X could not find @" + config.username + "." }, result.rateLimit);
    }
    return result.data.data;
  }

  const result = await xGet<{ data?: XUser }>("/users/me?user.fields=public_metrics,name,username", config);
  if (!result.data.data) {
    throw new XApiError(404, { code: "not_found", message: "X did not return the authenticated user." }, result.rateLimit);
  }
  return result.data.data;
}

export async function fetchUserPosts(userId: string, config: AppConfig = readConfig()): Promise<RawPost[]> {
  const posts: RawPost[] = [];
  let token: string | undefined;
  const fields = "created_at,public_metrics,note_tweet,referenced_tweets,conversation_id";

  for (let page = 0; page < 5; page += 1) {
    const params = new URLSearchParams({
      max_results: "100",
      exclude: "retweets",
      "tweet.fields": fields,
    });
    if (token) params.set("pagination_token", token);
    const result = await xGet<{ data?: RawPost[]; meta?: { next_token?: string } }>(
      "/users/" + encodeURIComponent(userId) + "/tweets?" + params.toString(),
      config,
    );
    posts.push(...(result.data.data ?? []));
    token = result.data.meta?.next_token;
    if (!token) break;
    const oldest = posts[posts.length - 1]?.created_at;
    if (oldest && Date.now() - Date.parse(oldest) > 32 * 864e5) break;
  }

  return posts;
}

export type AnalyticsMetrics = {
  impressions?: number | null;
  engagements?: number | null;
  follows?: number | null;
  unfollows?: number | null;
  likes?: number | null;
  replies?: number | null;
  retweets?: number | null;
  quote_tweets?: number | null;
  bookmarks?: number | null;
  user_profile_clicks?: number | null;
  url_clicks?: number | null;
  detail_expands?: number | null;
  media_views?: number | null;
  shares?: number | null;
};

export type AnalyticsRow = {
  id: string;
  timestamped_metrics?: { timestamp?: string; metrics?: AnalyticsMetrics }[];
};

export async function fetchPostAnalytics(
  ids: string[],
  startTime: string,
  endTime: string,
  config: AppConfig = readConfig(),
): Promise<AnalyticsRow[]> {
  if (ids.length === 0) return [];
  const rows: AnalyticsRow[] = [];
  const fields = "impressions,engagements,follows,unfollows,likes,replies,retweets,quote_tweets,bookmarks,user_profile_clicks,url_clicks,detail_expands,media_views,shares,timestamped_metrics";
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const params = new URLSearchParams({
      ids: chunk.join(","),
      start_time: startTime,
      end_time: endTime,
      granularity: "daily",
      "analytics.fields": fields,
    });
    const result = await xGet<{ data?: AnalyticsRow[] }>("/tweets/analytics?" + params.toString(), config);
    rows.push(...(result.data.data ?? []));
  }
  return rows;
}
