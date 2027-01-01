export function CockpitLogo() {
  return (
    <svg className="logo-mark" viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <linearGradient id="cockpitLogo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#134e4a" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="11" fill="url(#cockpitLogo)" />
      <path d="M9 23.5c1.8-5.8 4.6-8.8 9-8.8s7.2 3 9 8.8" fill="none" stroke="#ecfdf5" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 23.5h12" stroke="#99f6e4" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="18" cy="18.2" r="2.2" fill="#f0fdfa" />
      <path d="M18 18.2 22.4 14" stroke="#f0fdfa" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="navsvg" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

export function NavIcon({ name }: { name: string }) {
  if (name === "pi") {
    return (
      <Icon>
        <rect x="3.5" y="4" width="5" height="16" rx="1.4" fill="currentColor" opacity="0.9" />
        <rect x="9.5" y="8" width="5" height="12" rx="1.4" fill="currentColor" opacity="0.7" />
        <rect x="15.5" y="6" width="5" height="14" rx="1.4" fill="currentColor" opacity="0.5" />
      </Icon>
    );
  }
  if (name === "an") {
    return (
      <Icon>
        <path d="M4 16.5 9 11l3.2 3.2L20 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 19.5h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </Icon>
    );
  }
  if (name === "ca") {
    return (
      <Icon>
        <rect x="4" y="5.5" width="16" height="14" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M4 10h16M8 3.8v3.2M16 3.8v3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="7.2" y="12.4" width="3" height="3" rx="0.6" fill="currentColor" />
      </Icon>
    );
  }
  if (name === "in") {
    return (
      <Icon>
        <path d="M8 4.5h8.2A1.8 1.8 0 0 1 18 6.3v13.2l-6-2.6-6 2.6V6.3A1.8 1.8 0 0 1 7.8 4.5H8Z" fill="currentColor" opacity="0.9" />
      </Icon>
    );
  }
  if (name === "te") {
    return (
      <Icon>
        <circle cx="9" cy="9" r="2.6" fill="currentColor" />
        <circle cx="16" cy="10" r="2.1" fill="currentColor" opacity="0.7" />
        <path d="M4.5 18.2c.7-2.5 2.6-3.8 4.6-3.8s3.9 1.3 4.6 3.8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </Icon>
    );
  }
  if (name === "to") {
    return (
      <Icon>
        <path d="M12 4.2 13.7 9l5 .4-3.8 3.2 1.2 4.8L12 14.8 7.9 17.4l1.2-4.8L5.3 9.4l5-.4L12 4.2Z" fill="currentColor" />
      </Icon>
    );
  }
  if (name === "go") {
    return (
      <Icon>
        <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="12" cy="12" r="3.2" fill="currentColor" />
      </Icon>
    );
  }
  return (
    <Icon>
      <path d="M4.5 11.2 12 5l7.5 6.2V19a1.2 1.2 0 0 1-1.2 1.2h-4.1v-5.2H9.8v5.2H5.7A1.2 1.2 0 0 1 4.5 19v-7.8Z" fill="currentColor" />
    </Icon>
  );
}
