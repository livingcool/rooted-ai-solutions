"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export type MaterialPreset = "aluminum" | "gasket" | "pcb";

export interface RootedInspectShowcaseProps {
  /** Auto-play the 15s animated inspection showcase on mount */
  autoPlay?: boolean;
  /** Loop continuously */
  loop?: boolean;
  /** Start at a specific scene (0: Distance Solve, 1: Golden Scan, 2: Live Pass/Fail) */
  initialScene?: 0 | 1 | 2;
  /** Default hardware material preset */
  initialMaterial?: MaterialPreset;
  /** Show bottom playback & chapter scrubber */
  showControls?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

interface SceneDef {
  id: 0 | 1 | 2;
  title: string;
  tag: string;
  startSec: number;
  endSec: number;
  caption: string;
}

interface MaterialMeta {
  id: MaterialPreset;
  label: string;
  sku: string;
  partName: string;
  boreLabel: string;
  defectLabel: string;
  defectMetric: string;
  thicknessMm: number;
}

const TOTAL_DURATION_SEC = 15.0;

const SCENES: SceneDef[] = [
  {
    id: 0,
    title: "Distance Solve",
    tag: "01 · Z-INVARIANCE & RAY-CAST",
    startSec: 0.0,
    endSec: 5.0,
    caption:
      "4-corner ArUco solvePnP + Thickness Ray-Cast locks L: 150.00 mm × W: 80.00 mm across any camera height Z (180–400 mm).",
  },
  {
    id: 1,
    title: "Golden Scan",
    tag: "02 · OPTICAL SCAN-TO-RECIPE",
    startSec: 5.0,
    endSec: 10.0,
    caption:
      "Optical sweep extracts the machined contour, 4× counterbored holes, CIE LAB finish & surface texture vectors into a portable recipe.",
  },
  {
    id: 2,
    title: "Live Pass / Fail",
    tag: "03 · EXPLAINABLE DEFECT QC",
    startSec: 10.0,
    endSec: 15.0,
    caption:
      "Auto-aligns rotated parts in 4.1 ms—passing clean tolerances before flagging visible surface scratches, edge burrs & pad defects.",
  },
];

const MATERIALS: Record<MaterialPreset, MaterialMeta> = {
  aluminum: {
    id: "aluminum",
    label: "CNC Aluminum EV",
    sku: "SKU_EV_BRACKET_04",
    partName: "CNC Machined Aluminum EV Bracket",
    boreLabel: "4× Counterbored M12 Holes (Ø12.00 mm)",
    defectLabel: "SURFACE SCRATCH + 2.3 mm BURR",
    defectMetric: "W: 82.30 mm · SCRATCH",
    thicknessMm: 3.0,
  },
  gasket: {
    id: "gasket",
    label: "Backlit Gasket",
    sku: "SKU_ANODIZED_GSK_09",
    partName: "Molded Precision Flange Gasket (Backlit)",
    boreLabel: "4× Bolt Bosses + Center Port",
    defectLabel: "FLANGE TEAR -2.4 mm · FAIL",
    defectMetric: "W: 77.60 mm (-2.40)",
    thicknessMm: 2.0,
  },
  pcb: {
    id: "pcb",
    label: "Copper Busbar PCB",
    sku: "SKU_BMS_BUSBAR_12",
    partName: "Copper-Trace Battery Busbar PCB",
    boreLabel: "4× Gold Terminal Pads (Ø12.00 mm)",
    defectLabel: "PAD CRACK & SCORCH (0.88)",
    defectMetric: "ANOMALY 0.88 > 0.72",
    thicknessMm: 1.6,
  },
};

// Realistic machined bracket silhouette with corner mounting ears & waisted center beam
const BRACKET_OUTER_PATH =
  "M -114 -44 C -114 -56 -104 -64 -92 -64 L -56 -64 C -46 -64 -42 -54 -32 -54 L 32 -54 C 42 -54 46 -64 56 -64 L 92 -64 C 104 -64 114 -56 114 -44 L 114 44 C 114 56 104 64 92 64 L 56 64 C 46 64 42 54 32 54 L -32 54 C -42 54 -46 64 -56 64 L -92 64 C -104 64 -114 56 -114 44 Z";

const BRACKET_BEVEL_INNER =
  "M -109 -42 C -109 -52 -101 -59 -90 -59 L -57 -59 C -48 -59 -44 -49 -32 -49 L 32 -49 C 44 -49 48 -59 57 -59 L 90 -59 C 101 -59 109 -52 109 -42 L 109 42 C 109 52 101 59 90 59 L 57 59 C 48 59 44 49 32 49 L -32 49 C -44 49 -48 59 -57 59 L -90 59 C -101 59 -109 52 -109 42 Z";

const PCB_OUTER_PATH =
  "M -118 -34 L -104 -34 L -104 -56 L 98 -56 L 114 -40 L 114 40 L 98 56 L -104 56 L -104 34 L -118 34 Z";

const ARUCO_PATTERNS: Record<number, number[]> = {
  0: [1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 0],
  1: [0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  2: [1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1],
  3: [0, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0],
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function easeInOut(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const ArucoMarkerSvg: React.FC<{
  x: number;
  y: number;
  size: number;
  id: number;
  locked: boolean;
}> = ({ x, y, size, id, locked }) => {
  const bits = ARUCO_PATTERNS[id] || ARUCO_PATTERNS[0];
  const cell = (size * 0.68) / 4;
  const pad = size * 0.16;

  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect width={size} height={size} rx={2} fill="#ffffff" stroke="#cbd5e1" strokeWidth={0.8} />
      <rect x={size * 0.08} y={size * 0.08} width={size * 0.84} height={size * 0.84} fill="#0f172a" />
      {bits.map((bit, idx) => {
        if (!bit) return null;
        const r = Math.floor(idx / 4);
        const c = idx % 4;
        return (
          <rect
            key={idx}
            x={pad + c * cell}
            y={pad + r * cell}
            width={cell + 0.3}
            height={cell + 0.3}
            fill="#ffffff"
          />
        );
      })}
      {locked && (
        <path
          d={`M -4 6 L -4 -4 L 6 -4 M ${size - 6} -4 L ${size + 4} -4 L ${size + 4} 6 M ${size + 4} ${size - 6} L ${size + 4} ${size + 4} L ${size - 6} ${size + 4} M 6 ${size + 4} L -4 ${size + 4} L -4 ${size - 6}`}
          fill="none"
          stroke="#0284c7"
          strokeWidth={1.7}
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

export const RootedInspectShowcase: React.FC<RootedInspectShowcaseProps> = ({
  autoPlay = true,
  loop = true,
  initialScene = 0,
  initialMaterial = "aluminum",
  showControls = true,
  className = "",
  style,
}) => {
  const safeInitialScene = SCENES[initialScene] ?? SCENES[0];
  const [timeSec, setTimeSec] = useState<number>(safeInitialScene.startSec);
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [material, setMaterial] = useState<MaterialPreset>(initialMaterial);
  const [manualZOverride, setManualZOverride] = useState<number | null>(null);
  const [showJsonDrawer, setShowJsonDrawer] = useState<boolean>(false);

  // Interactive Recipe Toggles
  const [checkOuter, setCheckOuter] = useState<boolean>(true);
  const [checkBores, setCheckBores] = useState<boolean>(true);
  const [checkSurfaceAi, setCheckSurfaceAi] = useState<boolean>(true);

  const lastFrameRef = useRef<number | null>(null);
  const matMeta = MATERIALS[material];

  useEffect(() => {
    if (!loop && playing && timeSec >= TOTAL_DURATION_SEC - 0.01) {
      setPlaying(false);
    }
  }, [loop, playing, timeSec]);

  useEffect(() => {
    if (!playing) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
        setTimeSec((prev) => {
          const next = prev + dt;
          if (next >= TOTAL_DURATION_SEC) {
            return loop ? next % TOTAL_DURATION_SEC : TOTAL_DURATION_SEC - 0.01;
          }
          return next;
        });
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, loop]);

  const activeSceneIndex = useMemo(() => {
    const idx = SCENES.findIndex((s) => timeSec >= s.startSec && timeSec < s.endSec);
    return idx === -1 ? SCENES.length - 1 : idx;
  }, [timeSec]);

  const activeScene = SCENES[activeSceneIndex];

  const anim = useMemo(() => {
    let zMm = 290;
    let tiltDeg = 0.8;
    if (activeSceneIndex === 0) {
      const p = clamp01((timeSec - SCENES[0].startSec) / (SCENES[0].endSec - SCENES[0].startSec));
      if (p < 0.5) {
        zMm = lerp(195, 390, easeInOut(p * 2));
        tiltDeg = lerp(0.4, 5.4, easeInOut(p * 2));
      } else {
        zMm = lerp(390, 290, easeInOut((p - 0.5) * 2));
        tiltDeg = lerp(5.4, 0.8, easeInOut((p - 0.5) * 2));
      }
    }
    if (manualZOverride !== null && activeSceneIndex === 0) {
      zMm = manualZOverride;
      tiltDeg = ((zMm - 180) / 220) * 4.8;
    }

    const matScale = Math.min(1.06, 268 / zMm);
    const pxPerMm = (4.32 * (290 / zMm)).toFixed(2);

    const goldenProgress =
      activeSceneIndex === 1
        ? clamp01((timeSec - SCENES[1].startSec) / (SCENES[1].endSec - SCENES[1].startSec))
        : activeSceneIndex > 1
        ? 1
        : 0;
    const scanSweepY = activeSceneIndex === 1 ? lerp(46, 366, easeInOut(goldenProgress)) : -60;
    const shotCount = activeSceneIndex === 1 ? Math.min(3, Math.floor(goldenProgress * 3.2) + 1) : 3;

    const isFailBeat = activeSceneIndex === 2 && timeSec >= 12.2;
    const partAngleDeg = activeSceneIndex === 2 ? (isFailBeat ? -9 : 14) : 0;

    const widthDelta = isFailBeat ? (material === "aluminum" ? 2.3 : material === "gasket" ? -2.4 : 0.25) : 0.04;
    const balancePct = clamp01(0.5 + widthDelta / 3.0) * 100;

    return {
      zMm,
      tiltDeg,
      matScale,
      pxPerMm,
      goldenProgress,
      scanSweepY,
      shotCount,
      isFailBeat,
      partAngleDeg,
      balancePct,
    };
  }, [activeSceneIndex, timeSec, manualZOverride, material]);

  const measuredL = "150.00";
  const measuredW = anim.isFailBeat
    ? material === "aluminum"
      ? "82.30"
      : material === "gasket"
      ? "77.60"
      : "80.14"
    : "80.00";
  const anomalyScore = anim.isFailBeat ? "0.88" : "0.09";
  const latencyMs = activeSceneIndex === 2 ? (anim.isFailBeat ? "14.2" : "4.1") : "4.1";

  // Disciplined semantic colors on light studio background
  const statusColor = anim.isFailBeat ? "#DC2626" : "#059669";
  const statusBg = anim.isFailBeat ? "#FEF2F2" : "#ECFDF5";
  const statusBorder = anim.isFailBeat ? "#FECACA" : "#A7F3D0";
  const activeOverlayColor = activeSceneIndex === 1 ? "#0284C7" : statusColor;

  const jumpToScene = (idx: 0 | 1 | 2) => {
    setManualZOverride(null);
    setTimeSec(SCENES[idx].startSec + 0.05);
  };

  const topTicks = useMemo(() => Array.from({ length: 41 }, (_, i) => i), []);
  const leftTicks = useMemo(() => Array.from({ length: 29 }, (_, i) => i), []);

  return (
    <section
      className={`ri-studio ${className}`}
      style={style}
      aria-label="Rooted Inspect Precision Metrology Showcase"
    >
      <style>{`
        .ri-studio {
          --ri-surface: #ffffff;
          --ri-canvas: #f8fafc;
          --ri-stage-bg: #edf1f6;
          --ri-border: #e2e8f0;
          --ri-border-strong: #cbd5e1;
          --ri-ink: #0f172a;
          --ri-muted: #64748b;
          --ri-blue: #0284c7;
          --ri-emerald: #059669;
          --ri-crimson: #dc2626;
          font-family: var(--font-sans, 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif);
          background: var(--ri-surface);
          color: var(--ri-ink);
          border: 2px solid #240747;
          border-radius: 28px;
          padding: 22px;
          box-shadow: 8px 8px 0 #240747;
          width: 100%;
          margin: 0 auto;
          box-sizing: border-box;
        }
        .ri-studio * { box-sizing: border-box; }
        .ri-mono {
          font-family: var(--font-mono, 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace);
          font-variant-numeric: tabular-nums;
        }
        .ri-topbar {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
        }
        .ri-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          background: #f1f5f9;
          padding: 4px;
          border-radius: 999px;
          border: 1px solid var(--ri-border);
        }
        .ri-tab {
          background: transparent;
          color: var(--ri-muted);
          border: none;
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 12.5px;
          font-weight: 600;
          letter-spacing: -0.01em;
          cursor: pointer;
          font-family: inherit;
          transition: all 0.2s ease;
        }
        .ri-tab:hover { color: var(--ri-ink); }
        .ri-tab.active {
          background: #ffffff;
          color: var(--ri-blue);
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
        }
        .ri-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr);
          gap: 18px;
          align-items: stretch;
        }
        @media (max-width: 920px) {
          .ri-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 600px) {
          .ri-studio {
            padding: 14px;
            border-radius: 22px;
            box-shadow: 5px 5px 0 #240747;
          }
        }
        .ri-stage-panel {
          background: var(--ri-canvas);
          border: 1px solid var(--ri-border);
          border-radius: 18px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          position: relative;
        }
        .ri-telemetry-strip {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          background: #ffffff;
          border: 1px solid var(--ri-border);
          border-radius: 12px;
          padding: 8px 12px;
          font-size: 11px;
        }
        .ri-live-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: var(--ri-emerald);
          box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.16);
        }
        .ri-mat-switcher {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .ri-mat-btn {
          background: #f8fafc;
          color: var(--ri-muted);
          border: 1px solid var(--ri-border);
          border-radius: 8px;
          padding: 5px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          font-family: inherit;
          transition: all 0.18s ease;
        }
        .ri-mat-btn:hover { color: var(--ri-ink); border-color: var(--ri-border-strong); }
        .ri-mat-btn.active {
          background: #0f172a;
          color: #ffffff;
          border-color: #0f172a;
        }
        .ri-viewport {
          position: relative;
          width: 100%;
          aspect-ratio: 4 / 3;
          background: radial-gradient(circle at 50% 48%, #f8fafc 0%, #e5ebf2 100%);
          border-radius: 14px;
          border: 1px solid var(--ri-border-strong);
          overflow: hidden;
          box-shadow: inset 0 2px 10px rgba(15, 23, 42, 0.04);
        }
        .ri-hud-pill {
          position: absolute;
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 6px 10px;
          box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
          pointer-events: none;
        }
        .ri-hud-top-pill {
          top: 14px;
          left: 22%;
        }
        .ri-hud-right-pill {
          top: 34%;
          right: 12px;
        }
        .ri-tol-bar {
          position: relative;
          height: 4px;
          width: 86px;
          background: #e2e8f0;
          border-radius: 99px;
          margin-top: 5px;
        }
        @media (max-width: 600px) {
          .ri-hud-pill {
            padding: 4px 7px;
            border-radius: 8px;
          }
          .ri-hud-top-pill {
            top: 8px;
            left: 21%;
          }
          .ri-hud-right-pill {
            top: 30%;
            right: 8px;
          }
          .ri-tol-bar {
            width: 62px;
          }
        }
        .ri-tol-dot {
          position: absolute;
          top: 50%;
          width: 8px;
          height: 8px;
          border-radius: 999px;
          border: 1.5px solid #ffffff;
          transform: translate(-50%, -50%);
        }
        .ri-right-rail {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .ri-card {
          background: var(--ri-canvas);
          border: 1px solid var(--ri-border);
          border-radius: 16px;
          padding: 15px;
        }
        .ri-kpi-row {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .ri-kpi {
          background: #ffffff;
          border: 1px solid var(--ri-border);
          border-radius: 10px;
          padding: 10px;
        }
        .ri-recipe-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 11px;
          border-radius: 10px;
          background: #ffffff;
          border: 1px solid var(--ri-border);
          transition: border-color 0.25s ease, background 0.25s ease;
        }
        .ri-recipe-row.lit {
          border-color: #7dd3fc;
          background: #f0f9ff;
        }
        .ri-switch {
          width: 34px;
          height: 20px;
          border-radius: 999px;
          border: none;
          position: relative;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.2s ease;
          padding: 0;
        }
        .ri-switch-knob {
          width: 14px;
          height: 14px;
          border-radius: 999px;
          background: #ffffff;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25);
          position: absolute;
          top: 3px;
          transition: left 0.2s ease;
        }
        .ri-code-btn {
          background: #ffffff;
          color: var(--ri-muted);
          border: 1px solid var(--ri-border);
          border-radius: 8px;
          padding: 4px 9px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .ri-code-btn:hover, .ri-code-btn.open {
          color: var(--ri-blue);
          border-color: #7dd3fc;
          background: #f0f9ff;
        }
        .ri-scrubber-bar {
          margin-top: 14px;
          background: var(--ri-canvas);
          border: 1px solid var(--ri-border);
          border-radius: 14px;
          padding: 10px 14px;
          display: flex;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
        }
        .ri-play-btn {
          background: #0f172a;
          color: #ffffff;
          border: none;
          border-radius: 10px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          font-family: inherit;
        }
        .ri-play-btn:hover { background: #1e293b; }
      `}</style>

      {/* Top Bar */}
      <div className="ri-topbar">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span className="ri-live-dot" />
            <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em", color: "#0f172a" }}>
              Rooted Inspect
            </span>
            <span style={{ color: "#64748b", fontSize: 13 }}>· Optical Metrology Engine</span>
          </div>
          <div className="ri-mono" style={{ fontSize: 11, color: "#0284c7", fontWeight: 600, marginTop: 2 }}>
            {activeScene.tag}
          </div>
        </div>

        <div className="ri-tabs" role="tablist" aria-label="Inspection Workflow Steps">
          {SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={activeSceneIndex === s.id}
              className={`ri-tab ${activeSceneIndex === s.id ? "active" : ""}`}
              onClick={() => jumpToScene(s.id)}
            >
              {s.id + 1}. {s.title}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Layout: Left 65% Stage | Right 35% Executive Cards */}
      <div className="ri-grid">
        {/* LEFT 65%: Light Laboratory Optical Stage */}
        <div className="ri-stage-panel">
          <div className="ri-telemetry-strip">
            <div className="ri-mono" style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#0f172a", fontWeight: 700 }}>
                <span className="ri-live-dot" />
                {matMeta.sku}
              </span>
              <span style={{ color: "#cbd5e1" }}>|</span>
              <span style={{ color: "#0284c7", fontWeight: 600 }}>
                MAT LOCKED · Z={anim.zMm.toFixed(0)} mm · {anim.tiltDeg.toFixed(1)}°
              </span>
              <span style={{ color: "#cbd5e1" }}>|</span>
              <span style={{ color: "#64748b" }}>1x · AF:LOCK · AE:LOCK · 4:3</span>
            </div>

            <div className="ri-mat-switcher" role="group" aria-label="Material Preset Switcher">
              {(Object.keys(MATERIALS) as MaterialPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`ri-mat-btn ${material === key ? "active" : ""}`}
                  onClick={() => setMaterial(key)}
                >
                  {MATERIALS[key].label}
                </button>
              ))}
            </div>
          </div>

          <div className="ri-viewport">
            <svg
              viewBox="0 0 560 420"
              width="100%"
              height="100%"
              style={{ display: "block" }}
              role="img"
              aria-label={`${matMeta.partName} optical metrology inspection view`}
            >
              <defs>
                {/* Brushed Machined Aluminum Gradients */}
                <linearGradient id="ri-alu-outer" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="45%" stopColor="#cbd5e1" />
                  <stop offset="100%" stopColor="#64748b" />
                </linearGradient>
                <linearGradient id="ri-alu-face" x1="0" y1="0" x2="1" y2="0.85">
                  <stop offset="0%" stopColor="#e2e8f0" />
                  <stop offset="32%" stopColor="#cbd5e1" />
                  <stop offset="68%" stopColor="#e2e8f0" />
                  <stop offset="100%" stopColor="#94a3b8" />
                </linearGradient>
                <linearGradient id="ri-alu-pocket" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#64748b" />
                  <stop offset="35%" stopColor="#94a3b8" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
                {/* Subtle Brushed Horizontal Grain */}
                <pattern id="ri-brush-lines" width="60" height="6" patternUnits="userSpaceOnUse">
                  <line x1="0" y1="1.5" x2="60" y2="1.5" stroke="rgba(255,255,255,0.45)" strokeWidth="0.7" />
                  <line x1="0" y1="4.5" x2="60" y2="4.5" stroke="rgba(71,85,105,0.16)" strokeWidth="0.7" />
                </pattern>

                {/* Backlight Pad for Gasket */}
                <radialGradient id="ri-led-pad" cx="50%" cy="50%" r="54%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="65%" stopColor="#e0f2fe" />
                  <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
                </radialGradient>

                {/* PCB Solder Mask & Immersion Gold */}
                <linearGradient id="ri-pcb-green" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="55%" stopColor="#047857" />
                  <stop offset="100%" stopColor="#064e3b" />
                </linearGradient>
                <linearGradient id="ri-gold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>

                {/* Studio Ring-Light Specular Sheen */}
                <radialGradient id="ri-studio-ring" cx="48%" cy="44%" r="50%">
                  <stop offset="52%" stopColor="rgba(255,255,255,0)" />
                  <stop offset="72%" stopColor="rgba(255,255,255,0.42)" />
                  <stop offset="88%" stopColor="rgba(255,255,255,0)" />
                </radialGradient>

                {/* Volumetric Optical Cyan Scan Curtain */}
                <linearGradient id="ri-scan-curtain" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
                  <stop offset="75%" stopColor="#0284c7" stopOpacity="0.18" />
                  <stop offset="96%" stopColor="#0284c7" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.95" />
                </linearGradient>

                <filter id="ri-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#0f172a" floodOpacity="0.24" />
                </filter>

                <pattern id="ri-mat-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#e2e8f0" strokeWidth="0.75" />
                </pattern>
              </defs>

              {/* Perimeter Vernier Ruler Ticks */}
              <g opacity="0.75">
                {topTicks.map((i) => {
                  const x = 40 + i * 12;
                  const major = i % 5 === 0;
                  return (
                    <line
                      key={`t-${i}`}
                      x1={x}
                      y1={4}
                      x2={x}
                      y2={major ? 12 : 7}
                      stroke={major ? "#64748b" : "#94a3b8"}
                      strokeWidth={1}
                    />
                  );
                })}
                {leftTicks.map((i) => {
                  const y = 38 + i * 12;
                  const major = i % 5 === 0;
                  return (
                    <line
                      key={`l-${i}`}
                      x1={4}
                      y1={y}
                      x2={major ? 12 : 7}
                      y2={y}
                      stroke={major ? "#64748b" : "#94a3b8"}
                      strokeWidth={1}
                    />
                  );
                })}
              </g>

              {/* Z-Scaled Calibrated Mat & Realistic Machined Part */}
              <g
                transform={`translate(280, 210) scale(${anim.matScale}) skewX(${anim.tiltDeg * 0.4}) translate(-280, -210)`}
              >
                {/* Crisp Matte White Calibration Mat */}
                <rect
                  x="58"
                  y="42"
                  width="444"
                  height="332"
                  rx="10"
                  fill="#ffffff"
                  stroke="#cbd5e1"
                  strokeWidth={1.2}
                />
                <rect x="58" y="42" width="444" height="332" rx="10" fill="url(#ri-mat-grid)" />

                {/* Luminous LED Backlight Pad (for Backlit Gasket) */}
                {material === "gasket" && (
                  <rect
                    x="130"
                    y="102"
                    width="300"
                    height="216"
                    rx="14"
                    fill="url(#ri-led-pad)"
                    stroke="#bae6fd"
                    strokeWidth={1}
                  />
                )}

                {/* 4 Corner ArUco Markers */}
                <ArucoMarkerSvg x={70} y={54} size={35} id={0} locked />
                <ArucoMarkerSvg x={455} y={54} size={35} id={1} locked />
                <ArucoMarkerSvg x={455} y={327} size={35} id={2} locked />
                <ArucoMarkerSvg x={70} y={327} size={35} id={3} locked />

                {/* Realistic Machined Hardware Part */}
                <g transform={`translate(280, 212) rotate(${anim.partAngleDeg})`} filter="url(#ri-soft-shadow)">
                  {material === "aluminum" && (
                    <g>
                      {/* Outer 45° Machined Chamfer Bevel */}
                      <path d={BRACKET_OUTER_PATH} fill="url(#ri-alu-outer)" stroke="#64748b" strokeWidth={1} />
                      {/* Brushed Aluminum Top Deck */}
                      <path d={BRACKET_BEVEL_INNER} fill="url(#ri-alu-face)" />
                      <path d={BRACKET_BEVEL_INNER} fill="url(#ri-brush-lines)" />

                      {/* Subtle Circular CNC Face-Mill Toolpaths */}
                      <circle cx={-35} cy={0} r={44} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={0.8} />
                      <circle cx={35} cy={0} r={44} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.8} />

                      {/* Central Stepped Machined Weight-Reduction Pocket */}
                      <rect
                        x={-48}
                        y={-26}
                        width={96}
                        height={52}
                        rx={14}
                        fill="url(#ri-alu-pocket)"
                        stroke="#475569"
                        strokeWidth={1.1}
                      />
                      <rect
                        x={-43}
                        y={-21}
                        width={86}
                        height={42}
                        rx={10}
                        fill="#94a3b8"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth={0.9}
                      />

                      {/* 2 Precision Dowel Alignment Holes */}
                      <circle cx={-52} cy={0} r={3.5} fill="#1e293b" stroke="#f8fafc" strokeWidth={0.9} />
                      <circle cx={52} cy={0} r={3.5} fill="#1e293b" stroke="#f8fafc" strokeWidth={0.9} />

                      {/* 4 Counterbored M12 Mounting Holes (chamfer rim + bore step + dark thread core) */}
                      {[
                        [-82, -38, 11.5],
                        [82, -38, 11.5],
                        [82, 38, 10],
                        [-82, 38, 10],
                      ].map(([cx, cy, r], i) => (
                        <g key={i}>
                          <circle cx={cx} cy={cy} r={r + 4} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.8} />
                          <circle cx={cx} cy={cy} r={r + 1.5} fill="#64748b" />
                          <circle cx={cx} cy={cy} r={r - 1.5} fill="#0f172a" />
                        </g>
                      ))}

                      {/* VISIBLE PHYSICAL DEFECTS: Deep Metallic Gouge Scratch + Specular Ridge + Edge Burr */}
                      {anim.isFailBeat && (
                        <g>
                          {/* Deep incised scratch shadow groove across top face & pocket edge */}
                          <path
                            d="M -68 -24 L -26 -8 L 12 10 L 46 26"
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth={2.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {/* Bright displaced aluminum metal glint right beside the groove */}
                          <path
                            d="M -67 -22.5 L -25 -6.5 L 13 11.5 L 47 27.5"
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth={1.3}
                            strokeLinecap="round"
                          />
                          {/* Secondary fine scuff marks */}
                          <path
                            d="M -42 -26 L -14 -14 M -4 14 L 24 28"
                            fill="none"
                            stroke="#334155"
                            strokeWidth={1.2}
                            strokeLinecap="round"
                          />
                          {/* Physical jagged 2.3 mm stamped edge burr on right flange */}
                          <path
                            d="M 114 -14 L 126 -9 L 119 -3 L 128 3 L 118 9 L 123 16 L 114 21 Z"
                            fill="#cbd5e1"
                            stroke={checkSurfaceAi ? "#dc2626" : "#64748b"}
                            strokeWidth={1.3}
                          />
                          {/* Translucent crimson AI detection box over scratch */}
                          {checkSurfaceAi && (
                            <rect
                              x={-72}
                              y={-30}
                              width={124}
                              height={62}
                              rx={6}
                              fill="rgba(220, 38, 38, 0.1)"
                              stroke="#dc2626"
                              strokeWidth={1.5}
                              strokeDasharray="4 3"
                            />
                          )}
                        </g>
                      )}
                    </g>
                  )}

                  {material === "gasket" && (
                    <g>
                      <path d={BRACKET_OUTER_PATH} fill="#111827" stroke="#334155" strokeWidth={1.5} />
                      {/* Molded Inner Sealing Bead */}
                      <path d={BRACKET_BEVEL_INNER} fill="none" stroke="#374151" strokeWidth={2} />
                      {/* Central Oval Fluid Port revealing white backlight */}
                      <rect
                        x={-48}
                        y={-26}
                        width={96}
                        height={52}
                        rx={24}
                        fill="#f0f9ff"
                        stroke="#4b5563"
                        strokeWidth={2}
                      />
                      {[
                        [-82, -38, 11],
                        [82, -38, 11],
                        [82, 38, 9.5],
                        [-82, 38, 9.5],
                      ].map(([cx, cy, r], i) => (
                        <circle key={i} cx={cx} cy={cy} r={r} fill="#f0f9ff" stroke="#374151" strokeWidth={1.8} />
                      ))}

                      {/* Visible Edge Tear / Notch allowing backlight bleed */}
                      {anim.isFailBeat && (
                        <path
                          d="M 114 -16 L 101 -8 L 106 2 L 99 11 L 114 18 Z"
                          fill="#e0f2fe"
                          stroke={checkSurfaceAi ? "#dc2626" : "#4b5563"}
                          strokeWidth={1.8}
                        />
                      )}
                    </g>
                  )}

                  {material === "pcb" && (
                    <g>
                      <path d={PCB_OUTER_PATH} fill="url(#ri-pcb-green)" stroke="#065f46" strokeWidth={1.5} />
                      {/* Copper Bus Traces */}
                      <path
                        d="M -82 -38 L -34 -38 L -18 -14 L 36 -14 M -82 38 L -30 38 L -10 14 L 82 14 M 82 -38 L 36 -38"
                        fill="none"
                        stroke="#f59e0b"
                        strokeOpacity={0.78}
                        strokeWidth={2.6}
                        strokeLinecap="round"
                      />
                      {/* Central SMD Controller IC */}
                      <rect
                        x={-18}
                        y={-14}
                        width={36}
                        height={28}
                        rx={3}
                        fill="#0f172a"
                        stroke="#94a3b8"
                        strokeWidth={0.8}
                      />
                      {/* Gold Immersion Terminal Pads */}
                      {[
                        [-82, -38, 10.5],
                        [82, -38, 10.5],
                        [82, 38, 9.5],
                        [-82, 38, 9.5],
                      ].map(([cx, cy, r], i) => (
                        <g key={i}>
                          <circle cx={cx} cy={cy} r={r + 4} fill="url(#ri-gold)" />
                          <circle cx={cx} cy={cy} r={r - 2} fill="#f8fafc" />
                        </g>
                      ))}
                      {/* DataMatrix Laser Mark */}
                      <g transform="translate(36, -12)">
                        <rect width={24} height={24} rx={2} fill="#022c22" stroke="#a7f3d0" strokeWidth={0.7} />
                        <path
                          d="M 3 3 H 8 V 8 H 3 Z M 12 3 H 18 V 7 H 12 Z M 3 12 H 7 V 20 H 3 Z M 11 11 H 20 V 15 H 11 Z M 15 17 H 21 V 21 H 15 Z"
                          fill="#ecfdf5"
                        />
                      </g>
                      {/* Visible Pad Crack & Scorch Defect */}
                      {anim.isFailBeat && (
                        <g>
                          {checkSurfaceAi && (
                            <circle
                              cx={82}
                              cy={-38}
                              r={22}
                              fill="rgba(220, 38, 38, 0.28)"
                              stroke="#dc2626"
                              strokeWidth={1.8}
                            />
                          )}
                          <path
                            d="M 70 -48 L 84 -36 L 94 -28"
                            fill="none"
                            stroke="#0f172a"
                            strokeWidth={2.5}
                            strokeLinecap="round"
                          />
                        </g>
                      )}
                    </g>
                  )}

                  {/* Subtle Studio Ring-Light Sheen */}
                  <ellipse cx={0} cy={0} rx={96} ry={50} fill="url(#ri-studio-ring)" pointerEvents="none" />

                  {/* Metrology Vector Overlay */}
                  {checkOuter && (
                    <path
                      d={material === "pcb" ? PCB_OUTER_PATH : BRACKET_OUTER_PATH}
                      fill="none"
                      stroke={activeOverlayColor}
                      strokeOpacity={activeSceneIndex === 0 ? 0.5 : 0.92}
                      strokeWidth={1.9}
                      strokeDasharray={activeSceneIndex === 1 ? "7 4" : undefined}
                    />
                  )}
                  {checkBores && (
                    <g>
                      {[
                        [-82, -38, 16],
                        [82, -38, 16],
                        [82, 38, 14.5],
                        [-82, 38, 14.5],
                      ].map(([cx, cy, r], i) => (
                        <circle
                          key={i}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill="none"
                          stroke={activeSceneIndex === 1 ? "#0284c7" : "#059669"}
                          strokeWidth={1.6}
                          opacity={activeSceneIndex === 1 ? clamp01(anim.goldenProgress * 1.4 - i * 0.15) : 0.9}
                        />
                      ))}
                    </g>
                  )}
                </g>

                {/* Crisp Architectural 45° Leader Lines */}
                <g transform="translate(280, 212)">
                  <polyline points="-58,-64 -82,-102 -118,-102" fill="none" stroke="#0284c7" strokeWidth={1.2} />
                  <circle cx={-58} cy={-64} r={2.6} fill="#0284c7" />

                  <polyline
                    points={anim.isFailBeat ? "118,2 138,-22 158,-22" : "114,8 138,-14 158,-14"}
                    fill="none"
                    stroke={statusColor}
                    strokeWidth={1.2}
                  />
                  <circle cx={anim.isFailBeat ? 118 : 114} cy={anim.isFailBeat ? 2 : 8} r={2.6} fill={statusColor} />
                </g>

                {/* Volumetric Optical Cyan Scan Curtain (Scene 1) */}
                {activeSceneIndex === 1 && (
                  <g>
                    <rect
                      x={58}
                      y={Math.max(42, anim.scanSweepY - 48)}
                      width={444}
                      height={48}
                      fill="url(#ri-scan-curtain)"
                    />
                    <line x1={58} y1={anim.scanSweepY} x2={502} y2={anim.scanSweepY} stroke="#0284c7" strokeWidth={2} />
                  </g>
                )}
              </g>
            </svg>

            {/* Frosted White Glass HUD Pill 1: Length (Clear of Top ArUco Markers) */}
            <div className="ri-hud-pill ri-hud-top-pill">
              <div className="ri-mono" style={{ fontSize: 9.5, fontWeight: 700, color: "#0284c7" }}>
                OUTER LENGTH
              </div>
              <div className="ri-mono" style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                L: {measuredL} mm
              </div>
              <div className="ri-tol-bar">
                <div className="ri-tol-dot" style={{ left: "51%", background: "#059669" }} />
              </div>
            </div>

            {/* Frosted White Glass HUD Pill 2: Width / Defect (Clear of Right ArUco Markers) */}
            <div
              className="ri-hud-pill ri-hud-right-pill"
              style={{
                borderColor: anim.isFailBeat ? "#fca5a5" : "#cbd5e1",
                background: anim.isFailBeat ? "rgba(254, 242, 242, 0.94)" : "rgba(255, 255, 255, 0.9)",
              }}
            >
              <div className="ri-mono" style={{ fontSize: 9.5, fontWeight: 700, color: statusColor }}>
                {anim.isFailBeat ? matMeta.defectLabel : "WIDTH LOCKED"}
              </div>
              <div className="ri-mono" style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
                {anim.isFailBeat ? matMeta.defectMetric : `W: ${measuredW} mm`}
              </div>
              <div className="ri-tol-bar">
                <div className="ri-tol-dot" style={{ left: `${anim.balancePct}%`, background: statusColor }} />
              </div>
            </div>

            {/* Bottom Verdict Strip */}
            <div
              className="ri-hud-pill ri-mono"
              style={{
                bottom: 12,
                left: 14,
                right: 14,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                background: activeSceneIndex === 2 ? statusBg : "rgba(255,255,255,0.92)",
                borderColor: activeSceneIndex === 2 ? statusBorder : "#cbd5e1",
              }}
            >
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: activeSceneIndex === 1 ? "#0284c7" : activeSceneIndex === 0 ? "#0f172a" : statusColor,
                }}
              >
                {activeSceneIndex === 0 &&
                  `RAY-CAST Z=-${matMeta.thicknessMm.toFixed(1)}mm · ${anim.pxPerMm} px/mm · INVARIANT LOCKED`}
                {activeSceneIndex === 1 &&
                  `GOLDEN SCAN ${anim.shotCount}/3 · EXTRACTING GEOMETRY & SURFACE VECTORS (${Math.round(anim.goldenProgress * 100)}%)`}
                {activeSceneIndex === 2 &&
                  (anim.isFailBeat
                    ? `FAIL · ${matMeta.defectLabel} · PART REJECTED`
                    : `PASS · ${latencyMs} ms · ALL TOLERANCES VERIFIED`)}
              </span>
              <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600, flexShrink: 0 }}>{latencyMs} ms</span>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "#475569" }}>{activeScene.caption}</p>
        </div>

        {/* RIGHT 35%: Executive Output & Visual Inspection Recipe */}
        <div className="ri-right-rail">
          <div className="ri-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>{matMeta.partName}</div>
                <div className="ri-mono" style={{ fontSize: 11, color: "#64748b" }}>
                  Thickness offset: {matMeta.thicknessMm.toFixed(1)} mm
                </div>
              </div>
              <span
                className="ri-mono"
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "4px 10px",
                  borderRadius: 999,
                  color: statusColor,
                  background: statusBg,
                  border: `1px solid ${statusBorder}`,
                }}
              >
                {anim.isFailBeat ? "FAIL" : "PASS"}
              </span>
            </div>

            <div className="ri-kpi-row ri-mono">
              <div className="ri-kpi">
                <div style={{ fontSize: 10, color: "#64748b", fontWeight: 600 }}>LENGTH (EXP 150.00)</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#059669", marginTop: 2 }}>{measuredL} mm</div>
              </div>
              <div className="ri-kpi">
                <div style={{ fontSize: 10, color: "#64748b", fontWeight: 600 }}>WIDTH (EXP 80.00)</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: statusColor, marginTop: 2 }}>{measuredW} mm</div>
              </div>
            </div>

            {/* Visual Z-Height Parallax Frustum Control */}
            <div
              style={{
                marginTop: 12,
                padding: 10,
                borderRadius: 10,
                background: "#ffffff",
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5 }}>
                <span style={{ color: "#334155", fontWeight: 600 }}>Camera Distance Z (Parallax Proof)</span>
                <span className="ri-mono" style={{ color: "#0284c7", fontWeight: 700 }}>
                  {anim.zMm.toFixed(0)} mm
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                <svg width="56" height="36" viewBox="0 0 56 36" style={{ flexShrink: 0 }} aria-hidden="true">
                  <rect x="22" y="2" width="12" height="5" rx="1.5" fill="#0f172a" />
                  <polygon
                    points={`28,7 ${28 - 10 * (anim.zMm / 260)},32 ${28 + 10 * (anim.zMm / 260)},32`}
                    fill="rgba(2, 132, 199, 0.14)"
                    stroke="#0284c7"
                    strokeWidth={1.1}
                  />
                  <line x1="6" y1="32" x2="50" y2="32" stroke="#059669" strokeWidth={1.8} />
                </svg>

                <input
                  type="range"
                  aria-label="Camera Distance Z Slider"
                  min={180}
                  max={400}
                  value={Math.round(anim.zMm)}
                  onChange={(e) => {
                    setTimeSec(SCENES[0].startSec + 0.05);
                    setPlaying(false);
                    setManualZOverride(Number(e.target.value));
                  }}
                  style={{ width: "100%", accentColor: "#0284c7", cursor: "pointer" }}
                />
              </div>
            </div>
          </div>

          {/* Visual Inspection Recipe Card + Collapsible </> JSON Drawer */}
          <div className="ri-card" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>Visual Inspection Recipe</div>
                <div className="ri-mono" style={{ fontSize: 11, color: "#64748b" }}>
                  No code · Toggleable QC gates
                </div>
              </div>
              <button
                type="button"
                className={`ri-code-btn ri-mono ${showJsonDrawer ? "open" : ""}`}
                onClick={() => setShowJsonDrawer((v) => !v)}
                aria-expanded={showJsonDrawer}
              >
                &lt;/&gt; JSON
              </button>
            </div>

            {!showJsonDrawer ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className={`ri-recipe-row ${activeSceneIndex === 1 && anim.goldenProgress > 0.2 ? "lit" : ""}`}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a" }}>
                      Outer Profile (150.00 × 80.00 mm)
                    </div>
                    <div className="ri-mono" style={{ fontSize: 11, color: "#64748b" }}>
                      Tolerance ±1.50 mm · Edge Dev 1.5 mm
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle Outer Profile Check"
                    aria-pressed={checkOuter}
                    className="ri-switch"
                    style={{ background: checkOuter ? "#059669" : "#cbd5e1" }}
                    onClick={() => setCheckOuter((v) => !v)}
                  >
                    <span className="ri-switch-knob" style={{ left: checkOuter ? 17 : 3 }} />
                  </button>
                </div>

                <div className={`ri-recipe-row ${activeSceneIndex === 1 && anim.goldenProgress > 0.55 ? "lit" : ""}`}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a" }}>{matMeta.boreLabel}</div>
                    <div className="ri-mono" style={{ fontSize: 11, color: "#64748b" }}>
                      Diameter ±1.00 mm · Offset ±1.50 mm
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle Bore Feature Checks"
                    aria-pressed={checkBores}
                    className="ri-switch"
                    style={{ background: checkBores ? "#059669" : "#cbd5e1" }}
                    onClick={() => setCheckBores((v) => !v)}
                  >
                    <span className="ri-switch-knob" style={{ left: checkBores ? 17 : 3 }} />
                  </button>
                </div>

                <div className={`ri-recipe-row ${activeSceneIndex === 1 && anim.goldenProgress > 0.8 ? "lit" : ""}`}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a" }}>
                      Surface Scratch &amp; Burr AI
                    </div>
                    <div
                      className="ri-mono"
                      style={{
                        fontSize: 11,
                        color: !checkSurfaceAi ? "#94a3b8" : anim.isFailBeat ? "#dc2626" : "#64748b",
                        fontWeight: anim.isFailBeat && checkSurfaceAi ? 700 : 400,
                      }}
                    >
                      {checkSurfaceAi ? `Sensitivity 72% · Live Score ${anomalyScore}` : "AI Overlay Paused"}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle Surface Anomaly AI"
                    aria-pressed={checkSurfaceAi}
                    className="ri-switch"
                    style={{ background: checkSurfaceAi ? "#059669" : "#cbd5e1" }}
                    onClick={() => setCheckSurfaceAi((v) => !v)}
                  >
                    <span className="ri-switch-knob" style={{ left: checkSurfaceAi ? 17 : 3 }} />
                  </button>
                </div>
              </div>
            ) : (
              <pre
                className="ri-mono"
                style={{
                  margin: 0,
                  fontSize: 10.8,
                  lineHeight: 1.5,
                  color: "#1e293b",
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  padding: 10,
                  borderRadius: 10,
                  overflowX: "auto",
                  flex: 1,
                }}
              >{`{
  "recipe_id": "${matMeta.sku}",
  "part_thickness_mm": ${matMeta.thicknessMm.toFixed(1)},
  "active_checks": {
    "outer_dimensions": {
      "enabled": ${checkOuter},
      "ref_length_mm": 150.0,
      "ref_width_mm": 80.0,
      "tolerance_mm": 1.5
    },
    "internal_features": {
      "enabled": ${checkBores},
      "count": 4,
      "ref_diameter_mm": 12.0
    },
    "surface_anomaly_ai": {
      "enabled": ${checkSurfaceAi},
      "model": "mobilenetv3_patch_int8.onnx",
      "sensitivity": 0.72
    }
  }
}`}</pre>
            )}
          </div>
        </div>
      </div>

      {/* Clean Light Media Scrubber with 3 Chapter Markers */}
      {showControls && (
        <div className="ri-scrubber-bar">
          <button
            type="button"
            className="ri-play-btn"
            onClick={() => {
              setManualZOverride(null);
              setPlaying((p) => !p);
            }}
          >
            {playing ? "❚❚ Pause" : "▶ Play"}
          </button>

          <div style={{ flex: 1, minWidth: 180, position: "relative", display: "flex", alignItems: "center" }}>
            {[0, 33.33, 66.66].map((pct, idx) => (
              <span
                key={idx}
                title={SCENES[idx].title}
                style={{
                  position: "absolute",
                  left: `${pct}%`,
                  width: 2,
                  height: 12,
                  background: "#94a3b8",
                  borderRadius: 1,
                  pointerEvents: "none",
                  zIndex: 1,
                }}
              />
            ))}
            <input
              type="range"
              aria-label="Timeline Scrubber"
              min={0}
              max={TOTAL_DURATION_SEC - 0.05}
              step={0.05}
              value={timeSec}
              onChange={(e) => {
                setManualZOverride(null);
                setPlaying(false);
                setTimeSec(Number(e.target.value));
              }}
              style={{ width: "100%", accentColor: "#0284c7", cursor: "pointer", position: "relative", zIndex: 2 }}
            />
          </div>

          <div className="ri-mono" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 11.5 }}>
            <span style={{ color: loop ? "#059669" : "#64748b", fontWeight: 600 }}>● LOOP</span>
            <span style={{ color: "#475569" }}>
              {timeSec.toFixed(1)}s / {TOTAL_DURATION_SEC.toFixed(1)}s
            </span>
          </div>
        </div>
      )}
    </section>
  );
};

export default RootedInspectShowcase;
