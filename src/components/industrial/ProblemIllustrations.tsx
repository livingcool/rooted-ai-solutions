"use client";

import React from "react";

export function ScratchDamageIllustration() {
  return (
    <svg viewBox="0 0 220 130" className="h-32 w-full" aria-hidden="true">
      <rect x="20" y="20" width="180" height="90" rx="14" fill="#E4E7EC" stroke="#240747" strokeWidth="2.5" />
      <path d="M40 42 H180" stroke="#CBD2DC" strokeWidth="2" />
      <path d="M40 88 H180" stroke="#CBD2DC" strokeWidth="2" />
      {/* Scratch mark */}
      <path d="M72 54 L132 76" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
      {/* Dent */}
      <ellipse cx="152" cy="52" rx="11" ry="7" fill="#C4CCD8" stroke="#F6851B" strokeWidth="2" />
      {/* Focus reticle */}
      <circle cx="102" cy="65" r="30" fill="rgba(246,133,27,0.12)" stroke="#F6851B" strokeWidth="2.2" strokeDasharray="5 4" />
    </svg>
  );
}

export function MissingComponentIllustration() {
  return (
    <svg viewBox="0 0 220 130" className="h-32 w-full" aria-hidden="true">
      <rect x="30" y="18" width="160" height="94" rx="14" fill="#F0DCC8" stroke="#240747" strokeWidth="2.5" />
      <rect x="65" y="42" width="90" height="46" rx="8" fill="#FFFFFF" stroke="#240747" strokeWidth="2" />
      {/* 3 present pins */}
      {[
        { x: 48, y: 36 },
        { x: 48, y: 94 },
        { x: 172, y: 94 },
      ].map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r="8" fill="#9AA3B2" stroke="#240747" strokeWidth="2" />
      ))}
      {/* 1 missing pin */}
      <circle cx="172" cy="36" r="8" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2.5" strokeDasharray="3 3" />
      <rect x="157" y="21" width="30" height="30" rx="6" fill="rgba(220,38,38,0.1)" stroke="#DC2626" strokeWidth="2" />
    </svg>
  );
}

export function AssemblyErrorIllustration() {
  return (
    <svg viewBox="0 0 220 130" className="h-32 w-full" aria-hidden="true">
      {/* Base block */}
      <rect x="28" y="66" width="164" height="42" rx="10" fill="#DDE2E8" stroke="#240747" strokeWidth="2.5" />
      {/* Misaligned top bracket */}
      <g transform="rotate(-10 110 56)">
        <rect x="52" y="34" width="116" height="30" rx="8" fill="#F5E6C8" stroke="#240747" strokeWidth="2.5" />
      </g>
      {/* Alert ring */}
      <circle cx="164" cy="48" r="14" fill="#F6851B" stroke="#240747" strokeWidth="2" />
      <path d="M164 42 V50" stroke="#240747" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="164" cy="54" r="1.5" fill="#240747" />
    </svg>
  );
}

export function ManualInspectionIllustration() {
  return (
    <svg viewBox="0 0 220 130" className="h-32 w-full" aria-hidden="true">
      {/* Conveyor strip */}
      <rect x="18" y="88" width="184" height="22" rx="11" fill="#F0DCC8" stroke="#240747" strokeWidth="2.5" />
      {/* Parts */}
      <rect x="40" y="64" width="34" height="24" rx="5" fill="#DDE2E8" stroke="#240747" strokeWidth="2" />
      <rect x="93" y="64" width="34" height="24" rx="5" fill="#F6851B" stroke="#240747" strokeWidth="2" />
      <rect x="146" y="64" width="34" height="24" rx="5" fill="#DDE2E8" stroke="#240747" strokeWidth="2" />
      {/* Overhead Camera */}
      <rect x="92" y="16" width="36" height="22" rx="6" fill="#240747" />
      <circle cx="110" cy="36" r="5" fill="#F6851B" stroke="#240747" strokeWidth="1.5" />
      <path d="M100 42 L86 64 M120 42 L134 64" stroke="#F6851B" strokeWidth="2" strokeDasharray="3 3" />
    </svg>
  );
}
