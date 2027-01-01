"use client";

import { useState, type PointerEvent } from "react";
import { compact, dayLabel, fmt } from "@/lib/format";
import type { DayBucket } from "@/lib/types";

export function Spark({ values, color }: { values: number[]; color: string }) {
  const w = 160;
  const h = 34;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => {
    const x = values.length < 2 ? 0 : (i / (values.length - 1)) * w;
    const y = h - 3 - (v / max) * (h - 6);
    return [x, y] as [number, number];
  });
  const line = pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const area = "0," + h + " " + line + " " + w + "," + h;
  return (
    <svg className="spark" viewBox={"0 0 " + w + " " + h} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={area} fill={color} opacity={0.14} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function BigChart({
  days,
  metric,
}: {
  days: DayBucket[];
  metric: "impressions" | "engagements" | "follows" | "unfollows";
}) {
  const [hover, setHover] = useState<number | null>(null);
  const w = 760;
  const h = 176;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const vals = days.map((d) => (metric === "impressions" ? d.impressions : metric === "engagements" ? d.engagements : metric === "follows" ? d.follows : d.unfollows));
  const metricLabel = metric === "impressions" ? "impressions" : metric === "engagements" ? "engagements" : metric === "follows" ? "follows" : "unfollows";
  const rawMax = Math.max(1, ...vals);
  const step = rawMax > 2000 ? 1000 : rawMax > 1000 ? 500 : rawMax > 200 ? 100 : rawMax > 50 ? 25 : 10;
  const max = Math.ceil(rawMax / step) * step;
  const x = (i: number) => padL + (days.length < 2 ? 0 : (i / (days.length - 1)) * (w - padL - padR));
  const y = (v: number) => padT + (1 - v / max) * (h - padT - padB);
  const pts = vals.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" ");
  const area = padL + "," + y(0) + " " + pts + " " + x(Math.max(0, days.length - 1)).toFixed(1) + "," + y(0);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(max * k));
  const labelEvery = Math.max(1, Math.ceil(days.length / 6));

  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (days.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const i = Math.round(((px - padL) / (w - padL - padR)) * (days.length - 1));
    setHover(Math.max(0, Math.min(days.length - 1, i)));
  }

  if (days.length === 0) {
    return <div className="empty">No daily metrics to chart yet.</div>;
  }

  const hv = hover;
  return (
    <svg className="chart" viewBox={"0 0 " + w + " " + h} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="cockpitArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#111827" stopOpacity={0.16} />
          <stop offset="100%" stopColor="#111827" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke="#e6e8eb" strokeDasharray="3 4" />
          <text x={padL - 8} y={y(t) + 4} textAnchor="end" fill="#6b7280" fontSize={11}>
            {compact(t)}
          </text>
        </g>
      ))}
      <polygon points={area} fill="url(#cockpitArea)" />
      <polyline points={pts} fill="none" stroke="#111827" strokeWidth={2} strokeLinejoin="round" />
      {days.map((d, i) =>
        i % labelEvery === 0 || i === days.length - 1 ? (
          <text
            key={"l" + d.day}
            x={x(i)}
            y={h - 8}
            textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}
            fill="#6b7280"
            fontSize={11}
          >
            {dayLabel(d.day)}
          </text>
        ) : null,
      )}
      {hv !== null ? (
        <g>
          <line x1={x(hv)} x2={x(hv)} y1={padT} y2={y(0)} stroke="#9ca3af" strokeDasharray="3 3" />
          <circle cx={x(hv)} cy={y(vals[hv])} r={4.5} fill="#111827" />
          <g transform={"translate(" + Math.min(w - 210, Math.max(padL, x(hv) + 10)) + "," + Math.max(4, y(vals[hv]) - 86) + ")"}>
            <rect width={196} height={78} rx={8} fill="#ffffff" stroke="#e5e7eb" />
            <text x={10} y={18} fill="#6b7280" fontSize={11}>
              {dayLabel(days[hv].day)}
            </text>
            <text x={10} y={37} fill="#111827" fontSize={13} fontWeight={600}>
              {fmt(vals[hv])} {metricLabel}
            </text>
            <text x={10} y={54} fill="#6b7280" fontSize={10}>
              {fmt(days[hv].likes)} likes · {fmt(days[hv].replies)} replies · {fmt(days[hv].reposts)} reposts
            </text>
            <text x={10} y={68} fill="#6b7280" fontSize={10}>
              {fmt(days[hv].bookmarks)} bookmarks · {fmt(days[hv].quotes)} quotes
            </text>
          </g>
        </g>
      ) : null}
    </svg>
  );
}
