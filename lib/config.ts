export type AuthMode = "none" | "bearer" | "oauth2_user" | "oauth1";

export type AppConfig = {
  demoForced: boolean;
  timezone: string;
  cacheTtlSeconds: number;
  dataDir: string;
  authMode: AuthMode;
  bearerToken: string;
  accessToken: string;
  username: string;
  apiKey: string;
  apiSecret: string;
  accessTokenSecret: string;
};

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

function truthy(value: string): boolean {
  return value === "1" || value.toLowerCase() === "true" || value.toLowerCase() === "yes";
}

export function readConfig(): AppConfig {
  const apiKey = env("X_API_KEY");
  const apiSecret = env("X_API_SECRET");
  const accessToken = env("X_ACCESS_TOKEN");
  const accessTokenSecret = env("X_ACCESS_TOKEN_SECRET");
  const bearerToken = env("X_BEARER_TOKEN");
  const username = env("X_USERNAME").replace(/^@/, "");

  let authMode: AuthMode = "none";
  if (apiKey && apiSecret && accessToken && accessTokenSecret) authMode = "oauth1";
  else if (accessToken && !accessTokenSecret) authMode = "oauth2_user";
  else if (bearerToken) authMode = "bearer";

  const ttl = Number(env("CREATOR_COCKPIT_CACHE_TTL_SECONDS") || "600");

  return {
    demoForced: truthy(env("CREATOR_COCKPIT_DEMO")),
    timezone: env("CREATOR_COCKPIT_TZ") || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    cacheTtlSeconds: Number.isFinite(ttl) && ttl > 0 ? ttl : 600,
    dataDir: env("CREATOR_COCKPIT_DATA_DIR") || "data",
    authMode,
    bearerToken,
    accessToken,
    username,
    apiKey,
    apiSecret,
    accessTokenSecret,
  };
}

export function hasLiveCredentials(config: AppConfig = readConfig()): boolean {
  if (config.authMode === "oauth1" || config.authMode === "oauth2_user") return true;
  if (config.authMode === "bearer" && config.username) return true;
  return false;
}

export function resolveMode(config: AppConfig = readConfig()): "demo" | "live" {
  if (config.demoForced) return "demo";
  return hasLiveCredentials(config) ? "live" : "demo";
}
