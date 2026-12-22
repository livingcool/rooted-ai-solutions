"use client";

import React, { useId } from "react";
import { motion } from "framer-motion";

interface LillyLogoProps {
  size?: number;
  animated?: boolean;
  variant?: "badge" | "bare";
  className?: string;
}

/**
 * Bespoke geometric 5-petal botanical lily & faceted neural-prism mark for Lilly AI.
 * Avoids generic robot/chat-bubble/sparkle silhouettes with continuous golden-ratio petal orbits
 * surrounding a faceted light-core prism.
 */
export function LillyLogo({
  size = 32,
  animated = true,
  variant = "badge",
  className = "",
}: LillyLogoProps) {
  const uid = useId().replace(/:/g, "");
  const petalGradId = `lilly-petal-${uid}`;
  const coreGradId = `lilly-core-${uid}`;
  const ringGradId = `lilly-ring-${uid}`;

  const svgSize = variant === "badge" ? Math.round(size * 0.72) : size;
  const petals = [0, 72, 144, 216, 288];

  const mark = (
    <svg
      width={svgSize}
      height={svgSize}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 overflow-visible"
      aria-label="Lilly AI Logo"
    >
      <defs>
        <linearGradient id={petalGradId} x1="12" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF5E6" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#FFB347" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#F6851B" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={coreGradId} x1="22" y1="22" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#FFE1B2" />
          <stop offset="100%" stopColor="#F6851B" />
        </linearGradient>
        <linearGradient id={ringGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#FFB347" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F6851B" stopOpacity="0.15" />
        </linearGradient>
      </defs>

      {/* Outer orbital halo arc */}
      <motion.circle
        cx="32"
        cy="32"
        r="27"
        stroke={`url(#${ringGradId})`}
        strokeWidth="1.25"
        strokeDasharray="18 10 6 10"
        strokeLinecap="round"
        animate={animated ? { rotate: 360 } : undefined}
        transition={
          animated
            ? { duration: 24, repeat: Infinity, ease: "linear" }
            : undefined
        }
        style={{ transformOrigin: "32px 32px" }}
      />

      {/* Five continuous botanical lily petals arranged at 72° intervals */}
      <motion.g
        animate={animated ? { rotate: [0, 360] } : undefined}
        transition={
          animated
            ? { duration: 36, repeat: Infinity, ease: "linear" }
            : undefined
        }
        style={{ transformOrigin: "32px 32px" }}
      >
        {petals.map((deg, idx) => (
          <g key={deg} transform={`rotate(${deg} 32 32)`}>
            <path
              d="M32 30 C24.5 23.5 23.5 12.5 32 7 C40.5 12.5 39.5 23.5 32 30 Z"
              fill={`url(#${petalGradId})`}
              fillOpacity={idx % 2 === 0 ? 0.34 : 0.22}
              stroke={`url(#${petalGradId})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Delicate inner botanical vein */}
            <path
              d="M32 27.5 C30.8 21.5 31.2 15.5 32 10.5"
              stroke="#FFFFFF"
              strokeOpacity="0.6"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
          </g>
        ))}
      </motion.g>

      {/* Secondary counter-drifting kinetic filigree arcs */}
      <motion.g
        animate={animated ? { rotate: [0, -360] } : undefined}
        transition={
          animated
            ? { duration: 28, repeat: Infinity, ease: "linear" }
            : undefined
        }
        style={{ transformOrigin: "32px 32px" }}
      >
        {petals.map((deg) => (
          <g key={`arc-${deg}`} transform={`rotate(${deg + 36} 32 32)`}>
            <path
              d="M32 24 C29 19.5 29.5 15.5 32 13.5 C34.5 15.5 35 19.5 32 24 Z"
              fill="#FFFFFF"
              fillOpacity="0.16"
              stroke="#FFE4C4"
              strokeOpacity="0.7"
              strokeWidth="0.85"
            />
          </g>
        ))}
      </motion.g>

      {/* Faceted pentagonal neural-prism core */}
      <motion.g
        animate={
          animated
            ? { scale: [1, 1.07, 1], opacity: [0.92, 1, 0.92] }
            : undefined
        }
        transition={
          animated
            ? { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
        style={{ transformOrigin: "32px 32px" }}
      >
        <polygon
          points="32,23.5 40,29.3 37,38.7 27,38.7 24,29.3"
          fill={`url(#${coreGradId})`}
          stroke="#FFFFFF"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <polygon
          points="32,27.2 35.8,31.2 32,36.2 28.2,31.2"
          fill="#240747"
          fillOpacity="0.88"
        />
        <circle cx="32" cy="31.5" r="1.45" fill="#FFF7EB" />
      </motion.g>
    </svg>
  );

  if (variant === "bare") {
    return (
      <span className={`inline-flex items-center justify-center ${className}`}>
        {mark}
      </span>
    );
  }

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-gradient-to-br from-[#351162]/90 via-[#240747]/95 to-[#F6851B]/40 shadow-[0_6px_20px_-4px_rgba(246,133,27,0.45)] backdrop-blur-md ${className}`}
    >
      <span className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.32),transparent_62%)]" />
      {mark}
    </span>
  );
}
