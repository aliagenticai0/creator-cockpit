import { formatWhen, zonedDay } from "./format";
import type { DayBucket, PostKind, PostRow, RawPost } from "./types";

export function kindOf(post: RawPost): PostKind {
  const refs = post.referenced_tweets ?? [];
  if (refs.some((item) => item.type === "retweeted")) return "Repost";
  if (refs.some((item) => item.type === "replied_to")) return "Reply";
  if (refs.some((item) => item.type === "quoted")) return "Quote";
  if (refs.length === 0 && (post.text ?? "").startsWith("@")) return "Reply";
  return "Post";
}

export function cleanText(post: RawPost): string {
  const text = (post.note_tweet?.text ?? post.text ?? "")
    .replace(/\s+/g, " ")
    .replace(/https:\/\/t\.co\/\S+/g, "")
    .trim();
  return text.length > 220 ? text.slice(0, 217) + "..." : text;
}

export function toRow(post: RawPost, timeZone: string, username?: string): PostRow {
  const metrics = post.public_metrics ?? {};
  const impressions = typeof metrics.impression_count === "number" ? metrics.impression_count : null;
  return {
    id: post.id,
    createdAt: post.created_at ?? "",
    when: post.created_at ? formatWhen(post.created_at, timeZone) : "",
    kind: kindOf(post),
    text: cleanText(post),
    impressions,
    likes: metrics.like_count ?? 0,
    replies: metrics.reply_count ?? 0,
    reposts: metrics.retweet_count ?? 0,
    quotes: metrics.quote_count ?? 0,
    bookmarks: metrics.bookmark_count ?? 0,
    href: username ? "https://x.com/" + username + "/status/" + post.id : "https://x.com/i/status/" + post.id,
  };
}

export function emptyDay(day: string): DayBucket {
  return {
    day,
    posts: 0,
    originals: 0,
    repliesMade: 0,
    impressions: 0,
    likes: 0,
    replies: 0,
    reposts: 0,
    quotes: 0,
    bookmarks: 0,
    engagements: 0,
    follows: 0,
    unfollows: 0,
    profileClicks: 0,
    linkClicks: 0,
    detailExpands: 0,
    mediaViews: 0,
  };
}

export function aggregateDays(posts: RawPost[], days: string[], timeZone: string): DayBucket[] {
  const map = new Map(days.map((day) => [day, emptyDay(day)]));
  for (const post of posts) {
    if (!post.created_at) continue;
    const kind = kindOf(post);
    if (kind === "Repost") continue;
    const day = zonedDay(post.created_at, timeZone);
    const bucket = map.get(day);
    if (!bucket) continue;
    const metrics = post.public_metrics ?? {};
    bucket.posts += 1;
    if (kind === "Reply") bucket.repliesMade += 1;
    else bucket.originals += 1;
    bucket.impressions += metrics.impression_count ?? 0;
    bucket.likes += metrics.like_count ?? 0;
    bucket.replies += metrics.reply_count ?? 0;
    bucket.reposts += metrics.retweet_count ?? 0;
    bucket.quotes += metrics.quote_count ?? 0;
    bucket.bookmarks += metrics.bookmark_count ?? 0;
    bucket.engagements +=
      (metrics.like_count ?? 0) +
      (metrics.reply_count ?? 0) +
      (metrics.retweet_count ?? 0) +
      (metrics.quote_count ?? 0) +
      (metrics.bookmark_count ?? 0);
  }
  return days.map((day) => map.get(day) ?? emptyDay(day));
}

export function lastNDays(today: string, n: number): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const date = new Date(Date.parse(today + "T00:00:00Z") - i * 864e5);
    days.push(date.toISOString().slice(0, 10));
  }
  return days;
}
