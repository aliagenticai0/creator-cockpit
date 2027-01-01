export function CockpitLogo() {
  return (
    <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#111827" />
      <path d="M7 20.5c2.2-6.4 5.2-9.6 9-9.6s6.8 3.2 9 9.6" fill="none" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16 11.2v8.2" stroke="#5eead4" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="16" cy="20.2" r="2.1" fill="#5eead4" />
      <path d="M10.2 22.4h11.6" stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const paths: Record<string, string> = {
  ov: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z",
  pi: "M5 5h4v14H5V5Zm5 4h4v10h-4V9Zm5-3h4v13h-4V6Z",
  an: "M4 18V9m5 9V5m5 13v-6m5 6V8",
  ca: "M6 5h12a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm0 4h12M9 3v4m6-4v4",
  in: "M7 4h10v16l-5-3-5 3V4Z",
  te: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM4 19c.6-2.6 2.5-4 5-4s4.4 1.4 5 4m1.2-3.2c1.8.3 3.2 1.5 3.8 3.2",
  to: "M6 6h12M6 12h12M6 18h8",
  go: "M12 4v3m0 10v3M4 12h3m10 0h3M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
};

export function NavIcon({ name }: { name: string }) {
  const d = paths[name] ?? paths.ov;
  return (
    <svg className="navsvg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
