import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDemoDashboard, demoWorkspace } from "../lib/demo-data.ts";

test("demo dashboard is labeled as sample data and contains no live account ids", () => {
  const payload = buildDemoDashboard("UTC", 600);
  assert.equal(payload.mode, "demo");
  assert.equal(payload.sample, true);
  assert.equal(payload.account?.username, "sample_creator");
  assert.ok(payload.notice?.toLowerCase().includes("sample"));
  assert.equal(payload.daily.length, 30);
  assert.ok(payload.activity.length > 0);
  assert.ok(payload.activity.every((row) => row.text.toLowerCase().includes("sample")));
  assert.ok(payload.topPosts.length > 0);
});

test("demo workspace uses placeholder team members and pipeline cards", () => {
  const workspace = demoWorkspace();
  assert.ok(workspace.pipeline.length > 0);
  assert.ok(workspace.team.length > 0);
  assert.ok(workspace.goals.followerGoal && workspace.goals.followerGoal > 0);
  assert.ok(workspace.pipeline.every((card) => card.source === "sample"));
  assert.ok(workspace.calendar.length > 0);
  assert.ok(workspace.ideas.length > 0);
});
