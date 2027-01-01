"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { BigChart } from "@/components/charts";
import { CockpitLogo, NavIcon, XLogo } from "@/components/icons";
import { ago, compact, fmt, greetingFor, initials, pctChange, zonedParts } from "@/lib/format";
import { demoBotEvents } from "@/lib/demo-data";
import { tickDemoDashboard, tickDemoWorkspace } from "@/lib/simulate";
import {
  PIPELINE_COLUMNS,
  type BotEvent,
  type DashboardPayload,
  type DayBucket,
  type PipelineCard,
  type PipelineColumn,
  type TeamMember,
  type WorkspaceState,
} from "@/lib/types";

function useCountUp(value: number): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const t0 = performance.now();
    const dur = 700;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(start + (value - start) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

function Counter({ value, compactView }: { value: number; compactView?: boolean }) {
  const v = useCountUp(value);
  const r = Math.round(v);
  return <>{compactView ? compact(r) : fmt(r)}</>;
}

function Panel({
  id,
  title,
  sub,
  right,
  children,
}: {
  id?: string;
  title: string;
  sub?: string;
  right?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section id={id} className="card" style={{ cursor: "default" }}>
      <div className="panelhead">
        <h2>
          {title} {sub ? <span className="sub">{sub}</span> : null}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function sum(days: DayBucket[], key: keyof DayBucket): number {
  return days.reduce((total, day) => total + (typeof day[key] === "number" ? (day[key] as number) : 0), 0);
}

function emptyWorkspace(): WorkspaceState {
  return { pipeline: [], team: [], goals: { followerGoal: null, notes: "" }, calendar: [], ideas: [] };
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

let clockMs = 0;
function subscribeClock(onStoreChange: () => void) {
  clockMs = Date.now();
  const id = window.setInterval(() => {
    clockMs = Date.now();
    onStoreChange();
  }, 30000);
  return () => window.clearInterval(id);
}
function getClockSnapshot() {
  if (clockMs === 0) clockMs = Date.now();
  return clockMs;
}
function getServerClockSnapshot() {
  return 0;
}

function authMessageFor(auth: string | null): string | null {
  if (auth === "missing") return "Connect X needs an X app Client ID on the server. People then authorize with X instead of pasting API keys.";
  if (auth === "denied") return "X authorization was cancelled. The dashboard is still showing sample data.";
  if (auth === "invalid" || auth === "failed") return "X authorization did not finish. Try Connect X again.";
  if (auth === "connected") return "X is connected. The dashboard is reading the authorized account.";
  return null;
}

function subscribeAuthMessage() {
  return () => {};
}

function getAuthMessage() {
  return authMessageFor(new URLSearchParams(window.location.search).get("auth"));
}

function getServerAuthMessage() {
  return null;
}

export function Dashboard() {
  const nowMs = useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
  const now = nowMs ? new Date(nowMs) : null;
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState>(emptyWorkspace());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [feedFilter, setFeedFilter] = useState<"all" | "posts" | "replies">("all");
  const [range, setRange] = useState<"7" | "14" | "30">("30");
  const [metric, setMetric] = useState<"impressions" | "engagements" | "follows" | "unfollows">("impressions");
  const [draft, setDraft] = useState("");
  const [draftCol, setDraftCol] = useState<PipelineColumn>("Queue");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<PipelineColumn | null>(null);
  const [goalInput, setGoalInput] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamRole, setTeamRole] = useState("");
  const [ideaDraft, setIdeaDraft] = useState("");
  const [paused, setPaused] = useState(false);
  const [botEvents, setBotEvents] = useState<BotEvent[]>([]);
  const saveTimer = useRef<number | null>(null);
  const workspaceRef = useRef(workspace);
  const payloadRef = useRef(payload);
  const simStepRef = useRef(0);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  const persist = useCallback((next: WorkspaceState) => {
    setWorkspace(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
    }, 250);
  }, []);

  const applyLoaded = useCallback((dash: DashboardPayload, work: WorkspaceState) => {
      setPayload(dash);
      setWorkspace({ ...emptyWorkspace(), ...work, calendar: work.calendar ?? [], ideas: work.ideas ?? [] });
      setGoalInput(work.goals.followerGoal ? String(work.goals.followerGoal) : "");
      setBotEvents(
        dash.sample
          ? demoBotEvents()
          : dash.activity.slice(0, 8).map((row) => ({
              id: "live-" + row.id,
              at: row.createdAt,
              actor: dash.account?.name ?? "Account",
              text: row.kind + ": " + row.text,
            })),
      );
      setLoadError(null);
  }, []);

  const load = useCallback(async (refresh = false) => {
    setRefreshing(true);
    try {
      const [dashRes, workRes] = await Promise.all([
        fetch("/api/dashboard" + (refresh ? "?refresh=1" : "")),
        fetch("/api/workspace"),
      ]);
      if (!dashRes.ok) throw new Error("Dashboard request failed");
      const dash = (await dashRes.json()) as DashboardPayload;
      const work = workRes.ok ? ((await workRes.json()) as WorkspaceState) : emptyWorkspace();
      applyLoaded(dash, work);
    } catch {
      setLoadError("Could not load the dashboard. Check that the app server is running.");
    } finally {
      setRefreshing(false);
    }
  }, [applyLoaded]);

  const disconnectX = useCallback(async () => {
    await fetch("/api/auth/x/logout", { method: "POST" });
    await load(true);
  }, [load]);

  const authMessage = useSyncExternalStore(subscribeAuthMessage, getAuthMessage, getServerAuthMessage);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [dashRes, workRes] = await Promise.all([fetch("/api/dashboard"), fetch("/api/workspace")]);
        if (!dashRes.ok) throw new Error("Dashboard request failed");
        const dash = (await dashRes.json()) as DashboardPayload;
        const work = workRes.ok ? ((await workRes.json()) as WorkspaceState) : emptyWorkspace();
        if (!cancelled) applyLoaded(dash, work);
      } catch {
        if (!cancelled) setLoadError("Could not load the dashboard. Check that the app server is running.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyLoaded]);

  useEffect(() => {
    if (!payload || payload.sample || paused) return;
    const id = window.setInterval(() => {
      void (async () => {
        try {
          const dashRes = await fetch("/api/dashboard");
          if (!dashRes.ok) return;
          const dash = (await dashRes.json()) as DashboardPayload;
          setPayload(dash);
        } catch {
          // Keep the last successful dashboard if a background poll fails.
        }
      })();
    }, 60000);
    return () => window.clearInterval(id);
  }, [payload, paused, load]);

  useEffect(() => {
    if (!payload?.sample || paused) return;
    const id = window.setInterval(() => {
      simStepRef.current += 1;
      const next = simStepRef.current;
      const currentPayload = payloadRef.current;
      const currentWorkspace = workspaceRef.current;
      if (currentPayload?.sample) setPayload(tickDemoDashboard(currentPayload, next));
      const moved = tickDemoWorkspace(currentWorkspace, next);
      setWorkspace(moved.workspace);
      setBotEvents((events) => [moved.event, ...events].slice(0, 12));
    }, 2800);
    return () => window.clearInterval(id);
  }, [payload?.sample, paused]);

  const timezone = payload?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const clock = now ? zonedParts(now, timezone) : null;
  const hello = clock ? greetingFor(clock.hour) : "Hello";
  const account = payload?.account ?? null;
  const daily = payload?.daily ?? [];
  const last7 = daily.slice(-7);
  const prev7 = daily.slice(-14, -7);
  const span = range === "7" ? 7 : range === "14" ? 14 : 30;
  const view = daily.slice(Math.max(0, daily.length - span));
  const sample = Boolean(payload?.sample);
  const liveOk = payload?.mode === "live" && !payload.error && Boolean(account);
  const updatedAt = payload ? Date.parse(payload.fetchedAt) : 0;
  const updatedText =
    updatedAt > 0 && now ? "Updated " + ago(Math.max(0, now.getTime() - updatedAt)) : payload ? "Updated just now" : "Loading";

  const postedFromLive = useMemo(() => payload?.livePosted ?? [], [payload]);
  const userCards = useMemo(() => workspace.pipeline.filter((card) => card.source !== "live"), [workspace.pipeline]);
  const shownCards = useMemo(() => {
    const postedIds = new Set(userCards.filter((card) => card.column === "Scheduled").map((card) => card.id));
    const extras = postedFromLive.filter((card) => !postedIds.has(card.id) && !userCards.some((user) => user.id === card.id));
    return [...userCards, ...extras];
  }, [userCards, postedFromLive]);

  const q = query.trim().toLowerCase();
  const activity = (payload?.activity ?? [])
    .filter((item) => feedFilter === "all" || (feedFilter === "replies" ? item.kind === "Reply" : item.kind !== "Reply"))
    .filter((item) => q === "" || item.text.toLowerCase().includes(q));

  const scheduledCards = shownCards.filter((card) => card.column === "Scheduled").length;

  const followerHistory = payload?.followerHistory ?? [];
  const followerNow = account?.followers ?? 0;
  const followerPrev = followerHistory.length >= 8 ? followerHistory[followerHistory.length - 8]?.followers : followerHistory[0]?.followers;
  const followerDelta = followerPrev !== undefined && account ? followerNow - followerPrev : null;
  const impDelta = pctChange(sum(last7, "impressions"), sum(prev7, "impressions"));
  const impressionsAvailable = Boolean(payload?.impressionsAvailable);
  const goalNum = workspace.goals.followerGoal ?? 0;
  const goalOk = goalNum > 0 && Boolean(account);

  function addCard() {
    const title = draft.trim();
    if (!title) return;
    persist({
      ...workspace,
      pipeline: [
        { id: "card-" + Date.now(), column: draftCol, title, meta: "Saved on this machine", source: "user" },
        ...workspace.pipeline,
      ],
    });
    setDraft("");
  }

  function moveCard(id: string, column: PipelineColumn) {
    const existing = shownCards.find((card) => card.id === id);
    if (!existing) return;
    const without = workspace.pipeline.filter((card) => card.id !== id);
    persist({
      ...workspace,
      pipeline: [{ ...existing, column, source: existing.source === "live" ? "user" : existing.source, meta: existing.source === "live" ? existing.meta + " · moved locally" : existing.meta }, ...without],
    });
  }

  function dropOn(e: PointerEvent<HTMLDivElement>) {
    if (!dragId) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const col = el ? (el.closest("[data-col]") as HTMLElement | null) : null;
    const target = col?.getAttribute("data-col") as PipelineColumn | null;
    if (target && (PIPELINE_COLUMNS as readonly string[]).includes(target)) moveCard(dragId, target);
    setDragId(null);
    setOverCol(null);
  }

  function dragOver(e: PointerEvent<HTMLDivElement>) {
    if (!dragId) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const col = el ? (el.closest("[data-col]") as HTMLElement | null) : null;
    setOverCol((col?.getAttribute("data-col") as PipelineColumn | null) ?? null);
  }

  function saveGoal(value: string) {
    setGoalInput(value);
    const n = Number(value.replace(/,/g, ""));
    persist({
      ...workspace,
      goals: {
        ...workspace.goals,
        followerGoal: value.trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n) : null,
      },
    });
  }

  function removeCard(id: string) {
    persist({
      ...workspace,
      pipeline: workspace.pipeline.filter((card) => card.id !== id),
    });
  }

  function addTeamMember() {
    const name = teamName.trim();
    if (!name) return;
    const member: TeamMember = { id: "team-" + Date.now(), name, role: teamRole.trim() };
    persist({ ...workspace, team: [...workspace.team, member] });
    setTeamName("");
    setTeamRole("");
  }

  function removeTeamMember(id: string) {
    persist({ ...workspace, team: workspace.team.filter((member) => member.id !== id) });
  }

  const nav: [string, string, string, string][] = [
    ["#overview", "Overview", "", "ov"],
    ["#pipeline", "Pipeline", String(shownCards.length), "pi"],
    ["#analytics", "Analytics", "", "an"],
    ["#calendar", "Calendar", String(workspace.calendar.length), "ca"],
    ["#inbox", "Inbox", String(workspace.ideas.length), "in"],
    ["#team", "Team", String(workspace.team.length), "te"],
    ["#top", "Top posts", "", "to"],
    ["#goals", "Goals", "", "go"],
  ];

  const statusLabel = paused ? "Paused" : sample ? "Sample data" : liveOk ? "Live from X" : payload?.error ? "X unavailable" : "Loading";
  const newFollowers = followerDelta ?? 0;
  const scheduledCount = workspace.calendar.length;
  const ideaCount = workspace.ideas.length;
  const displayName = account?.name ?? (sample ? "Sample Creator" : "Creator");
  const handle = account?.username ? "@" + account.username : sample ? "@sample_creator" : "No account loaded";

  return (
    <div className="cockpit">
      <aside className="side">
        <div className="brand">
          <CockpitLogo />
          <div>
            <b>Creator Cockpit</b>
            <span className="brand-sub"><XLogo /> Self-hosted X dashboard</span>
          </div>
        </div>
        <nav className="nav">
          <div className="navlabel">Workspace</div>
          {nav.map(([href, label, count, icon], i) => (
            <a key={href} href={href} className={i === 0 ? "on" : ""}>
              <span className={"navicon " + icon} aria-hidden="true"><NavIcon name={icon} /></span>
              <span>{label}</span>
              {count ? <em>{count}</em> : null}
            </a>
          ))}
        </nav>
        <div className="sidefoot">
          <div className="navlabel" style={{ padding: 0 }}>Account</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
            <div className="avatar xavatar" style={{ width: 26, height: 26 }}>
              <XLogo className="xlogo account-x" />
            </div>
            <div>
              <div>{displayName}</div>
              <small style={{ color: "var(--dim)" }}>{handle}</small>
            </div>
          </div>
          <p className="note">{sample ? "Demo mode uses invented sample data." : "Live mode reads the official X API v2."}</p>
        </div>
      </aside>

      <div className="main">
        <header className="top">
          <div className="crumb">
            Creator Cockpit <span style={{ color: "var(--dim)" }}>/</span> <b>Overview</b>
          </div>
          <label className="search">
            <span style={{ color: "var(--dim)" }}>Search</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter the activity feed" />
          </label>
          <div className="live">
            <span className={"dot" + (sample ? " sample" : liveOk ? "" : " off")} />
            {statusLabel}
          </div>
          <div className="live" style={{ color: "var(--dim)" }}>
            {updatedText}
          </div>
          {clock ? (
            <div className="live" style={{ color: "var(--dim)" }}>
              {clock.short}
            </div>
          ) : null}
          <button className="btn" onClick={() => setPaused((value) => !value)}>
            {paused ? "Resume" : "Pause"}
          </button>
          <button className="btn" onClick={() => void load(true)} disabled={refreshing}>
            {refreshing ? "Refreshing" : "Refresh"}
          </button>
          {payload?.connect.connected && payload.connect.source === "session" ? (
            <button className="btn" onClick={() => void disconnectX()}>
              Disconnect X
            </button>
          ) : (
            <a className="btn primary" href="/api/auth/x/login">
              Connect X
            </a>
          )}
          <div className="userchip">
            <XLogo />
            {handle}
            {now ? " · " + new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: timezone }).format(now) : ""}
          </div>
        </header>

        <div className="content" id="overview">
          {authMessage ? <div className={"banner" + (authMessage.startsWith("X is connected") ? "" : " warn")}>{authMessage}</div> : null}
          {sample ? <div className="banner">Sample data — invented numbers and posts for trying the dashboard. Demo mode keeps changing on its own so you can see the live layout. Use Connect X to authorize an account. No API keys are pasted in the browser.</div> : null}
          {payload?.error ? <div className="banner warn">{payload.notice || payload.error.message}</div> : null}
          {loadError ? <div className="banner warn">{loadError}</div> : null}
          {!sample && payload?.notice && !payload.error ? <div className="banner">{payload.notice}</div> : null}

          <div className="hello">
            <h1>
              {hello}, {account ? account.name : sample ? "there" : "creator"}
            </h1>
            <p>
              {sample
                ? "Sample workspace for trying Creator Cockpit"
                : liveOk
                  ? "Live X numbers for @" + account?.username
                  : payload?.error
                    ? "Live X data is unavailable"
                    : "Loading dashboard"}
              {account ? " · " + fmt(account.following) + " following" : ""}
              {" · pipeline, calendar, inbox, goals, and team stay on this machine"}
            </p>
          </div>

          <div className="kpis kpis-4">
            <div className="card">
              <div className="khead"><span>Impressions today</span><span>{sample ? "sample" : liveOk ? "live" : "empty"}</span></div>
              <div className="kval">{impressionsAvailable && daily.length ? <Counter value={daily[daily.length - 1]?.impressions ?? 0} compactView /> : "—"}</div>
              <div className="kdelta">{impressionsAvailable && impDelta ? <b className={impDelta.startsWith("-") ? "down" : ""}>{impDelta}</b> : null} vs previous 7 days</div>
            </div>
            <div className="card">
              <div className="khead"><span>New followers</span><span>{sample ? "sample" : "snapshot"}</span></div>
              <div className="kval">{account ? <Counter value={Math.max(0, newFollowers)} /> : "—"}</div>
              <div className="kdelta">{account ? fmt(account.followers) + " followers now" : "Follower history starts after the first live reads"}</div>
            </div>
            <div className="card">
              <div className="khead"><span>Ideas generated</span><span>inbox</span></div>
              <div className="kval"><Counter value={ideaCount} /></div>
              <div className="kdelta">from the local idea inbox</div>
            </div>
            <div className="card">
              <div className="khead"><span>Posts scheduled</span><span>this week</span></div>
              <div className="kval"><Counter value={Math.max(scheduledCount, scheduledCards)} /></div>
              <div className="kdelta">calendar slots and scheduled cards</div>
            </div>
          </div>


          <div className="graph-row">
            <Panel
              id="analytics"
              title={metric === "impressions" ? "Impressions" : metric === "engagements" ? "Engagement" : metric === "follows" ? "Follows" : "Unfollows"}
              sub={"last " + span + " days"}
              right={
                <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                  <div className="seg">
                    {(["impressions", "engagements", "follows", "unfollows"] as const).map((item) => (
                      <button key={item} className={metric === item ? "on" : ""} onClick={() => setMetric(item)}>
                        {item === "impressions" ? "Impressions" : item === "engagements" ? "Engagement" : item === "follows" ? "Follows" : "Unfollows"}
                      </button>
                    ))}
                  </div>
                  <div className="seg" style={{ marginLeft: 0 }}>
                    {(["7", "14", "30"] as const).map((item) => (
                      <button key={item} className={range === item ? "on" : ""} onClick={() => setRange(item)}>
                        {item}d
                      </button>
                    ))}
                  </div>
                </div>
              }
            >
              {metric === "impressions" && !impressionsAvailable ? (
                <div className="empty">Impression counts are unavailable for this account or API response.</div>
              ) : (metric === "follows" || metric === "unfollows") && !payload?.followsAvailable ? (
                <div className="empty">Follows and unfollows need X post analytics. They stay empty instead of showing guessed numbers.</div>
              ) : (
                <BigChart days={view} metric={metric} />
              )}
              <p className="note">
                {sample ? "Sample data. " : ""}
                Each point is the lifetime total of posts published that day ({timezone}). Today is partial.
              </p>
            </Panel>
            <Panel id="bots" title="Bot team" sub={paused ? "paused" : sample ? "working now" : "this session"} right={<span className="live" style={{ marginLeft: "auto" }}><span className={"dot" + (paused ? " off" : sample ? " sample" : liveOk ? "" : " off")} />{paused ? "Paused" : "Live"}</span>}>
              <div className="team-live">
                {workspace.team.length === 0 ? <div className="empty">Add team members to see who is working.</div> : null}
                {workspace.team.map((member) => {
                  const latest = botEvents.find((event) => event.actor === member.name);
                  return (
                    <div key={member.id} className="team-live-row">
                      <span className="avatar">{initials(member.name)}</span>
                      <span>
                        <b>{member.name}</b>
                        <small>{latest ? latest.text : member.role || "Waiting for the next task"}</small>
                      </span>
                      <span className={"workdot" + (latest && !paused ? " on" : "")} />
                    </div>
                  );
                })}
              </div>
              <div className="feed botfeed">
                {botEvents.length === 0 ? <div className="empty">No bot activity yet.</div> : null}
                {botEvents.slice(0, 6).map((event) => (
                  <div key={event.id} className="fitem">
                    <span className="badge mint">{initials(event.actor)}</span>
                    <span className="ftext">
                      <div>{event.actor}</div>
                      <small>{event.text}</small>
                    </span>
                    <span className="ftime">{formatClock(event.at)}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <Panel
            id="pipeline"
            title="Content pipeline"
            sub={shownCards.length + " cards"}
            right={<span className="note" style={{ marginLeft: "auto", marginTop: 0 }}>Drag cards between columns. Edits are saved on this machine.</span>}
          >
            <div className="addrow">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") addCard();
                }}
                placeholder="New idea or draft"
              />
              <select value={draftCol} onChange={(e) => setDraftCol(e.target.value as PipelineColumn)}>
                {PIPELINE_COLUMNS.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </select>
              <button className="btn primary" onClick={addCard}>
                Add card
              </button>
            </div>
            <div className="board" onPointerMove={dragOver} onPointerUp={dropOn}>
              {PIPELINE_COLUMNS.map((column) => {
                const items = shownCards.filter((card) => card.column === column);
                const color = column === "Scheduled" ? "#8fbfae" : column === "Ready" ? "#c3c8cd" : column === "Approve" ? "#d9b36a" : column === "Working" ? "#7aa2c8" : "#6f787f";
                return (
                  <div key={column} className={"col" + (overCol === column && dragId ? " over" : "")} data-col={column}>
                    <div className="colhead">
                      <i style={{ background: color }} />
                      {column}
                      <em>{items.length}</em>
                    </div>
                    {items.length === 0 ? <div className="empty">No cards here</div> : null}
                    {items.map((card: PipelineCard) => (
                      <div
                        key={card.id}
                        className={"kcard" + (dragId === card.id ? " drag" : "")}
                        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
                          if ((e.target as HTMLElement).closest("select, a")) return;
                          setDragId(card.id);
                        }}
                      >
                        <p>
                          {card.href ? (
                            <a href={card.href} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                              {card.title}
                            </a>
                          ) : (
                            card.title
                          )}
                        </p>
                        <small>{card.meta}{card.owner ? " · " + card.owner : ""}{card.tag ? " · " + card.tag : ""}</small>
                        {typeof card.progress === "number" ? (
                          <div className="goalbar" style={{ marginTop: 6 }}>
                            <i style={{ width: card.progress + "%" }} />
                          </div>
                        ) : null}
                        {card.nextStep ? <small>{card.nextStep}</small> : null}
                        <div className="kactions">
                          <select value={card.column} onChange={(e) => moveCard(card.id, e.target.value as PipelineColumn)} aria-label="Move card">
                            {PIPELINE_COLUMNS.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                          {workspace.pipeline.some((item) => item.id === card.id) ? (
                            <button className="iconbtn" onClick={() => removeCard(card.id)} aria-label={"Remove " + card.title}>
                              Remove
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </Panel>



          <Panel
              title="Activity"
              sub={sample ? "sample posts" : liveOk ? "your latest posts" : "empty"}
              right={
                <div className="seg">
                  {(["all", "posts", "replies"] as const).map((item) => (
                    <button key={item} className={feedFilter === item ? "on" : ""} onClick={() => setFeedFilter(item)}>
                      {item === "all" ? "All" : item === "posts" ? "Posts" : "Replies"}
                    </button>
                  ))}
                </div>
              }
            >
              <div className="feed">
                {activity.length === 0 ? <div className="empty">{payload?.error ? "No activity to show until X data loads." : "Nothing matches this filter."}</div> : null}
                {activity.map((item) => {
                  const inner = (
                    <>
                      <span className={"badge" + (item.kind !== "Reply" ? " mint" : "")}>{item.kind === "Reply" ? "RE" : item.kind === "Quote" ? "QU" : "PO"}</span>
                      <span className="ftext">
                        <div>{item.text}</div>
                        <small>
                          {item.kind}
                          {item.impressions !== null ? " · " + fmt(item.impressions) + " impressions" : ""}
                          {sample ? " · sample" : ""}
                        </small>
                      </span>
                      <span className="ftime">{item.when}</span>
                    </>
                  );
                  return item.href ? (
                    <a key={item.id} className="fitem" href={item.href} target="_blank" rel="noreferrer">
                      {inner}
                    </a>
                  ) : (
                    <div key={item.id} className="fitem">
                      {inner}
                    </div>
                  );
                })}
              </div>
              <p className="note">Search in the top bar filters this feed. Mentions from other people are not loaded.</p>
          </Panel>

          <div className="plan">
            <Panel id="calendar" title="Content calendar" sub="week view" right={<span className="note" style={{ marginLeft: "auto", marginTop: 0 }}>scheduled at your best times</span>}>
              <div className="week">
                <div className="week-head" />
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => (
                  <div key={label} className="week-head">{label}</div>
                ))}
                {[9, 12, 15, 19].map((hour) => (
                  <div key={hour} className="week-row">
                    <div className="week-time">{hour > 12 ? hour - 12 : hour} {hour >= 12 ? "PM" : "AM"}</div>
                    {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
                      const slots = workspace.calendar.filter((slot) => slot.weekday === weekday && slot.hour === hour);
                      return (
                        <div key={weekday + "-" + hour} className="week-cell">
                          {slots.map((slot) => (
                            <div key={slot.id} className={"calevent " + slot.kind.toLowerCase()}>
                              <small>{slot.kind}</small>
                              <div>{slot.title}</div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Panel>
            <Panel id="inbox" title="Idea inbox + swipe file" sub={workspace.ideas.length + " saved"} right={<span className="note" style={{ marginLeft: "auto", marginTop: 0 }}>{workspace.ideas.length} now</span>}>
              <div className="addrow">
                <input value={ideaDraft} onChange={(e) => setIdeaDraft(e.target.value)} placeholder="New idea or swipe note" onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                  if (e.key !== "Enter") return;
                  const text = ideaDraft.trim();
                  if (!text) return;
                  persist({ ...workspace, ideas: [{ id: "idea-" + Date.now(), text, tag: "Idea", meta: "Saved on this machine" }, ...workspace.ideas] });
                  setIdeaDraft("");
                }} />
                <button className="btn primary" onClick={() => {
                  const text = ideaDraft.trim();
                  if (!text) return;
                  persist({ ...workspace, ideas: [{ id: "idea-" + Date.now(), text, tag: "Idea", meta: "Saved on this machine" }, ...workspace.ideas] });
                  setIdeaDraft("");
                }}>Add idea</button>
              </div>
              <div className="inbox">
                {workspace.ideas.length === 0 ? <div className="empty">No ideas saved yet.</div> : null}
                {workspace.ideas.map((idea) => (
                  <div key={idea.id} className="inbox-item">
                    <span className={"inbox-icon " + idea.tag.toLowerCase()}>{idea.tag.slice(0, 1)}</span>
                    <span className="ftext">
                      <div>{idea.text}</div>
                      <small>{idea.meta || idea.tag}</small>
                    </span>
                    <span className={"pill " + idea.tag.toLowerCase()}>{idea.tag}</span>
                    <button className="iconbtn" onClick={() => persist({ ...workspace, ideas: workspace.ideas.filter((item) => item.id !== idea.id) })}>Remove</button>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="two">
            <Panel id="team" title="Team" sub="names and roles you configure">
              <div className="teamform">
                <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Name" />
                <input value={teamRole} onChange={(e) => setTeamRole(e.target.value)} placeholder="Role" />
                <button className="btn primary" onClick={addTeamMember}>
                  Add member
                </button>
              </div>
              <div className="bots">
                {workspace.team.length === 0 ? <div className="empty">No team members yet. Add the people or bots that help with this account.</div> : null}
                {workspace.team.map((member) => (
                  <div key={member.id} className="bot">
                    <div className="avatar">{initials(member.name)}</div>
                    <div>
                      <div>{member.name}</div>
                      <small>{member.role || "No role set"}</small>
                    </div>
                    <button className="iconbtn" onClick={() => removeTeamMember(member.id)} aria-label={"Remove " + member.name}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <p className="note">{sample ? "Sample team members are placeholders. " : ""}This list is stored locally and is not read from X.</p>
            </Panel>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <Panel id="goals" title="Goals" sub="follower target">
                <div className="goal" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ color: "var(--muted)" }}>Follower goal</span>
                  <input type="number" value={goalInput} onChange={(e) => saveGoal(e.target.value)} placeholder="Set a target" style={{ width: 120 }} />
                </div>
                {goalOk ? (
                  <>
                    <div className="goalbar">
                      <i style={{ width: Math.min(100, (followerNow / goalNum) * 100) + "%" }} />
                    </div>
                    <p className="note">
                      {fmt(followerNow)} of {fmt(goalNum)} followers. The target is saved locally.
                    </p>
                  </>
                ) : (
                  <p className="note">No follower target set. Enter a number to track progress.</p>
                )}
              </Panel>
              <Panel id="top" title="Top posts" sub={sample ? "sample" : liveOk ? "live" : "empty"}>
                <div className="toplist">
                  {(payload?.topPosts ?? []).length === 0 ? <div className="empty">No posts to rank yet.</div> : null}
                  {(payload?.topPosts ?? []).map((post, index) => {
                    const row = (
                      <>
                        <span className="n">{index + 1}</span>
                        <span className="t">{post.text}</span>
                        <span className="v">{post.impressions !== null ? fmt(post.impressions) : fmt(post.likes)}</span>
                      </>
                    );
                    return post.href ? (
                      <a key={post.id} className="trow" href={post.href} target="_blank" rel="noreferrer">
                        {row}
                      </a>
                    ) : (
                      <div key={post.id} className="trow">
                        {row}
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </div>
          </div>

          <p className="foot">
            Impressions, likes, replies, and reposts are lifetime totals grouped by the day each post was published ({timezone}). Reposts of other accounts are left out.
            {sample ? " All figures on this screen are sample data." : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
