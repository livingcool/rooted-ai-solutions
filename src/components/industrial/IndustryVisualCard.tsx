"use client";

import React from "react";

export function IndustryVisualIllustration({
  kind,
}: {
  kind: "automotive" | "cnc" | "plastic" | "metal" | "industrial";
}) {
  if (kind === "automotive") {
    return (
      <svg viewBox="0 0 240 120" className="h-28 w-full" aria-hidden="true">
        <g transform="translate(80, 60)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <rect
              key={a}
              x="-6"
              y="-42"
              width="12"
              height="10"
              rx="2"
              fill="#D5DCE4"
              stroke="#240747"
              strokeWidth="2"
              transform={`rotate(${a})`}
            />
          ))}
          <circle r="35" fill="#D5DCE4" stroke="#240747" strokeWidth="2.5" />
          <circle r="14" fill="#F9EFE9" stroke="#240747" strokeWidth="2" />
        </g>
        <circle cx="176" cy="44" r="14" fill="#F5E6C8" stroke="#240747" strokeWidth="2" />
        <circle cx="176" cy="82" r="10" fill="#F6851B" stroke="#240747" strokeWidth="2" />
      </svg>
    );
  }

  if (kind === "cnc") {
    return (
      <svg viewBox="0 0 240 120" className="h-28 w-full" aria-hidden="true">
        <rect x="44" y="28" width="152" height="66" rx="10" fill="#D5DCE4" stroke="#240747" strokeWidth="2.5" />
        <rect x="74" y="44" width="92" height="34" rx="6" fill="#FFFFFF" stroke="#240747" strokeWidth="2" />
        <circle cx="60" cy="61" r="6" fill="#F6851B" stroke="#240747" strokeWidth="1.5" />
        <circle cx="180" cy="61" r="6" fill="#F6851B" stroke="#240747" strokeWidth="1.5" />
      </svg>
    );
  }

  if (kind === "plastic") {
    return (
      <svg viewBox="0 0 240 120" className="h-28 w-full" aria-hidden="true">
        <rect x="52" y="22" width="136" height="76" rx="22" fill="#F5E6C8" stroke="#240747" strokeWidth="2.5" />
        <rect x="76" y="40" width="88" height="40" rx="12" fill="#FFFFFF" stroke="#240747" strokeWidth="2" />
        <circle cx="120" cy="60" r="11" fill="#F6851B" stroke="#240747" strokeWidth="2" />
      </svg>
    );
  }

  if (kind === "metal") {
    return (
      <svg viewBox="0 0 240 120" className="h-28 w-full" aria-hidden="true">
        <path d="M40 90 L70 30 H190 L160 90 Z" fill="#D5DCE4" stroke="#240747" strokeWidth="2.5" />
        <path d="M88 52 L144 68" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="82" y="44" width="68" height="32" rx="6" fill="rgba(246,133,27,0.16)" stroke="#F6851B" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 240 120" className="h-28 w-full" aria-hidden="true">
      <rect x="44" y="26" width="152" height="68" rx="12" fill="#E8ECE9" stroke="#240747" strokeWidth="2.5" />
      <rect x="66" y="42" width="38" height="36" rx="6" fill="#240747" />
      <rect x="122" y="42" width="52" height="14" rx="4" fill="#F6851B" stroke="#240747" strokeWidth="1.5" />
      <rect x="122" y="64" width="52" height="14" rx="4" fill="#FFFFFF" stroke="#240747" strokeWidth="1.5" />
    </svg>
  );
}
