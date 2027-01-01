import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateDays, kindOf, lastNDays, toRow } from "../lib/posts.ts";
import type { RawPost } from "../lib/types.ts";

test("classifies posts, replies, quotes, and reposts", () => {
  assert.equal(kindOf({ id: "1", text: "hello" }), "Post");
  assert.equal(kindOf({ id: "2", text: "@someone hi", referenced_tweets: [{ type: "replied_to" }] }), "Reply");
  assert.equal(kindOf({ id: "3", text: "quote", referenced_tweets: [{ type: "quoted" }] }), "Quote");
  assert.equal(kindOf({ id: "4", text: "RT", referenced_tweets: [{ type: "retweeted" }] }), "Repost");
});

test("aggregates daily metrics and skips reposts", () => {
  const posts: RawPost[] = [
    {
      id: "1",
      text: "original",
      created_at: "2027-01-01T12:00:00.000Z",
      public_metrics: { impression_count: 10, like_count: 2, reply_count: 1, retweet_count: 1, quote_count: 0, bookmark_count: 1 },
    },
    {
      id: "2",
      text: "reply",
      created_at: "2027-01-01T13:00:00.000Z",
      referenced_tweets: [{ type: "replied_to" }],
      public_metrics: { impression_count: 4, like_count: 1, reply_count: 0, retweet_count: 0, quote_count: 0, bookmark_count: 0 },
    },
    {
      id: "3",
      text: "repost",
      created_at: "2027-01-01T14:00:00.000Z",
      referenced_tweets: [{ type: "retweeted" }],
      public_metrics: { impression_count: 99, like_count: 9, reply_count: 9, retweet_count: 9 },
    },
  ];
  const days = aggregateDays(posts, ["2027-01-01"], "UTC");
  assert.equal(days[0].posts, 2);
  assert.equal(days[0].originals, 1);
  assert.equal(days[0].repliesMade, 1);
  assert.equal(days[0].impressions, 14);
  assert.equal(days[0].engagements, 6);
  assert.equal(days[0].quotes, 0);
  assert.equal(days[0].bookmarks, 1);
});

test("builds a row without inventing impressions", () => {
  const row = toRow({ id: "9", text: "no metrics", created_at: "2027-01-01T00:00:00.000Z" }, "UTC", "sample_creator");
  assert.equal(row.impressions, null);
  assert.equal(row.href, "https://x.com/sample_creator/status/9");
});

test("lastNDays returns a contiguous range", () => {
  assert.deepEqual(lastNDays("2027-01-03", 3), ["2027-01-01", "2027-01-02", "2027-01-03"]);
});
