import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDemoDashboard, demoWorkspace } from "../lib/demo-data.ts";
import { tickDemoDashboard, tickDemoWorkspace } from "../lib/simulate.ts";

test("demo simulation changes sample metrics without leaving sample mode", () => {
  const start = buildDemoDashboard("UTC", 600);
  const next = tickDemoDashboard(start, 2);
  assert.equal(next.sample, true);
  assert.ok((next.account?.followers ?? 0) >= (start.account?.followers ?? 0));
  assert.ok(next.daily.at(-1)!.impressions >= start.daily.at(-1)!.impressions);
});

test("demo simulation moves a pipeline card and adds a bot event", () => {
  const start = demoWorkspace();
  const result = tickDemoWorkspace(start, 1);
  assert.notEqual(
    result.workspace.pipeline.map((card) => card.column).join(","),
    start.pipeline.map((card) => card.column).join(","),
  );
  assert.ok(result.event.text.toLowerCase().includes("sample"));
});

test("demo simulation recycles posted sample cards so the board keeps moving", () => {
  let workspace = demoWorkspace();
  for (let step = 1; step <= 30; step += 1) {
    workspace = tickDemoWorkspace(workspace, step).workspace;
  }
  const open = workspace.pipeline.filter((card) => card.column !== "Scheduled");
  assert.ok(open.length > 0);
  assert.ok(workspace.ideas.length <= 8);
});
