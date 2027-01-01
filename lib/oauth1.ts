import { createHmac, randomBytes } from "node:crypto";

function encode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    "%" + char.charCodeAt(0).toString(16).toUpperCase(),
  );
}

export function oauth1Header(options: {
  method: string;
  url: string;
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}): string {
  const parsed = new URL(options.url);
  const oauth: Record<string, string> = {
    oauth_consumer_key: options.apiKey,
    oauth_nonce: randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: options.accessToken,
    oauth_version: "1.0",
  };

  const params: [string, string][] = [];
  parsed.searchParams.forEach((value, key) => {
    params.push([key, value]);
  });
  for (const [key, value] of Object.entries(oauth)) params.push([key, value]);
  params.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

  const paramString = params.map(([key, value]) => encode(key) + "=" + encode(value)).join("&");
  const baseUrl = parsed.origin + parsed.pathname;
  const base = options.method.toUpperCase() + "&" + encode(baseUrl) + "&" + encode(paramString);
  const signingKey = encode(options.apiSecret) + "&" + encode(options.accessTokenSecret);
  const signature = createHmac("sha1", signingKey).update(base).digest("base64");
  oauth.oauth_signature = signature;

  const header =
    "OAuth " +
    Object.keys(oauth)
      .sort()
      .map((key) => encode(key) + '="' + encode(oauth[key]) + '"')
      .join(", ");
  return header;
}
