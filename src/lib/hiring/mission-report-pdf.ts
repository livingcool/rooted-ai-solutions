import type { MissionReportData } from "@/lib/hiring/mission-report";

// A4 portrait dimensions in PDF points (72 dpi)
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

const PLUM = "0.141 0.027 0.278"; // #240747
const ORANGE = "0.965 0.522 0.106"; // #F6851B
const CREAM = "0.980 0.969 0.957"; // #FAF7F4
const WHITE = "1 1 1";
const DARK = "0.118 0.098 0.149"; // #1E1926
const MUTED = "0.361 0.322 0.400"; // #5C5266
const BORDER = "0.860 0.820 0.800";
const ROW_ALT = "0.976 0.961 0.949";

function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, "*")
    .replace(/\u20B9/g, "Rs.")
    .replace(/\u2265/g, ">=")
    .replace(/\u2264/g, "<=")
    .replace(/\u00B7/g, "|")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfLiteral(str: string): string {
  return sanitizePdfText(str)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

class PdfCanvasBuilder {
  private pages: string[][] = [[]];
  private y = PAGE_H - MARGIN;

  private get cmds(): string[] {
    return this.pages[this.pages.length - 1];
  }

  get currentY(): number {
    return this.y;
  }

  setY(nextY: number) {
    this.y = nextY;
  }

  newPage() {
    this.pages.push([]);
    this.y = PAGE_H - MARGIN;
  }

  ensureSpace(heightNeeded: number, onNewPage?: () => void) {
    if (this.y - heightNeeded < MARGIN + 26) {
      this.newPage();
      if (onNewPage) onNewPage();
    }
  }

  fillRect(x: number, bottomY: number, w: number, h: number, rgb: string) {
    this.cmds.push(`${rgb} rg ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  strokeRect(x: number, bottomY: number, w: number, h: number, rgb: string, lineWidth = 0.75) {
    this.cmds.push(
      `${lineWidth} w ${rgb} RG ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  }

  drawText(
    text: string,
    x: number,
    y: number,
    opts?: { font?: "F1" | "F2"; size?: number; rgb?: string }
  ) {
    const font = opts?.font ?? "F1";
    const size = opts?.size ?? 9.5;
    const rgb = opts?.rgb ?? DARK;
    this.cmds.push(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfLiteral(
        text
      )}) Tj ET`
    );
  }

  buildBytes(): Uint8Array {
    const totalPages = this.pages.length;
    const generatedLabel = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    for (let i = 0; i < totalPages; i++) {
      const pageCmds = this.pages[i];
      pageCmds.push(
        `0.5 w ${BORDER} RG ${MARGIN} ${(MARGIN + 12).toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(
          2
        )} ${(MARGIN + 12).toFixed(2)} l S`
      );
      pageCmds.push(
        `BT /F1 8 Tf ${MUTED} rg 1 0 0 1 ${MARGIN} ${MARGIN.toFixed(
          2
        )} Tm (RootedAI Solutions - AI Mission Intelligence | Generated ${escapePdfLiteral(
          generatedLabel
        )}) Tj ET`
      );
      pageCmds.push(
        `BT /F2 8 Tf ${PLUM} rg 1 0 0 1 ${(PAGE_W - MARGIN - 54).toFixed(2)} ${MARGIN.toFixed(
          2
        )} Tm (Page ${i + 1} of ${totalPages}) Tj ET`
      );
    }

    const objects: string[] = [];
    // 1: Catalog, 2: Pages, 3: Helvetica (F1), 4: Helvetica-Bold (F2)
    const pageObjNums: number[] = [];
    const contentObjNums: number[] = [];

    let nextObj = 5;
    for (let i = 0; i < totalPages; i++) {
      pageObjNums.push(nextObj++);
      contentObjNums.push(nextObj++);
    }

    objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums
        .map((n) => `${n} 0 R`)
        .join(" ")}] /Count ${totalPages} >>\nendobj\n`
    );
    objects.push(
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n"
    );
    objects.push(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n"
    );

    for (let i = 0; i < totalPages; i++) {
      const pNum = pageObjNums[i];
      const cNum = contentObjNums[i];
      const stream = this.pages[i].join("\n");
      objects.push(
        `${pNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(
          2
        )} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cNum} 0 R >>\nendobj\n`
      );
      objects.push(
        `${cNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
      );
    }

    const encoder = new TextEncoder();
    const header = "%PDF-1.4\n";
    let body = header;
    const offsets: number[] = [0];
    for (const obj of objects) {
      offsets.push(encoder.encode(body).length);
      body += obj;
    }

    const xrefOffset = encoder.encode(body).length;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    return encoder.encode(body + xref + trailer);
  }
}

export function buildMissionReportPdfBytes(report: MissionReportData): Uint8Array {
  const pdf = new PdfCanvasBuilder();

  // Header Banner
  const bannerH = 66;
  const bannerBottom = pdf.currentY - bannerH;
  pdf.fillRect(MARGIN, bannerBottom, CONTENT_W, bannerH, PLUM);
  pdf.fillRect(MARGIN, bannerBottom, CONTENT_W, 4, ORANGE);
  pdf.drawText("ROOTEDAI  |  AI MISSION INTELLIGENCE", MARGIN + 16, bannerBottom + 42, {
    font: "F2",
    size: 15,
    rgb: WHITE,
  });
  const dateDisplay = new Date(report.generatedAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  pdf.drawText(
    `Scope: ${report.roleFilter.title}   |   Generated: ${dateDisplay} IST`,
    MARGIN + 16,
    bannerBottom + 20,
    { font: "F1", size: 9, rgb: "0.95 0.88 0.85" }
  );
  pdf.setY(bannerBottom - 16);

  // KPI Strip
  const kpiW = (CONTENT_W - 24) / 4;
  const kpiH = 48;
  const kpiItems = [
    { label: "TOTAL CANDIDATES", value: String(report.kpis.totalCandidates) },
    { label: "ACTIVE ROLES", value: String(report.kpis.activeRoles) },
    {
      label: "AVG MATCH SCORE",
      value: report.kpis.avgScore !== null ? `${report.kpis.avgScore}/100` : "N/A",
    },
    { label: "READY (>= 70)", value: String(report.kpis.readyCount) },
  ];
  const kpiBottom = pdf.currentY - kpiH;
  kpiItems.forEach((item, idx) => {
    const x = MARGIN + idx * (kpiW + 8);
    pdf.fillRect(x, kpiBottom, kpiW, kpiH, CREAM);
    pdf.strokeRect(x, kpiBottom, kpiW, kpiH, BORDER, 0.8);
    pdf.drawText(item.label, x + 10, kpiBottom + 32, {
      font: "F2",
      size: 7.2,
      rgb: MUTED,
    });
    pdf.drawText(item.value, x + 10, kpiBottom + 12, {
      font: "F2",
      size: 15,
      rgb: idx === 3 ? ORANGE : PLUM,
    });
  });
  pdf.setY(kpiBottom - 16);

  // Executive Summary
  const execLines = wrapText(report.executiveSummary, 92);
  const execH = 26 + execLines.length * 13;
  pdf.ensureSpace(execH);
  const execBottom = pdf.currentY - execH;
  pdf.fillRect(MARGIN, execBottom, CONTENT_W, execH, CREAM);
  pdf.fillRect(MARGIN, execBottom, 4, execH, ORANGE);
  pdf.strokeRect(MARGIN, execBottom, CONTENT_W, execH, BORDER, 0.7);
  pdf.drawText("EXECUTIVE SUMMARY", MARGIN + 12, execBottom + execH - 16, {
    font: "F2",
    size: 9,
    rgb: PLUM,
  });
  execLines.forEach((line, idx) => {
    pdf.drawText(line, MARGIN + 12, execBottom + execH - 31 - idx * 13, {
      font: "F1",
      size: 9.2,
      rgb: DARK,
    });
  });
  pdf.setY(execBottom - 18);

  // Top 3 Recommendations
  if (report.topRecommendations.length > 0) {
    pdf.ensureSpace(34);
    pdf.drawText("TOP CANDIDATE SPOTLIGHT", MARGIN, pdf.currentY - 10, {
      font: "F2",
      size: 10.5,
      rgb: PLUM,
    });
    pdf.setY(pdf.currentY - 22);

    for (const cand of report.topRecommendations) {
      const hlLines = wrapText(cand.highlight, 88);
      const strengthText = `Strengths: ${cand.strengths.join(" | ")}`;
      const strLines = wrapText(strengthText, 88);
      const cardH = 34 + hlLines.length * 12 + strLines.length * 11;
      pdf.ensureSpace(cardH + 8);
      const cardBottom = pdf.currentY - cardH;
      pdf.fillRect(MARGIN, cardBottom, CONTENT_W, cardH, WHITE);
      pdf.strokeRect(MARGIN, cardBottom, CONTENT_W, cardH, BORDER, 0.8);
      pdf.fillRect(MARGIN, cardBottom, 4, cardH, PLUM);

      const scoreBadge =
        cand.resumeScore !== null ? `${cand.resumeScore}/100` : "Unscored";
      const headerLine = `#${cand.rank}  ${cand.fullName}  -  ${cand.roleTitle}${
        cand.location ? ` (${cand.location})` : ""
      }`;
      pdf.drawText(headerLine, MARGIN + 12, cardBottom + cardH - 15, {
        font: "F2",
        size: 9.8,
        rgb: PLUM,
      });
      pdf.drawText(`${cand.status}  |  ${scoreBadge}`, MARGIN + CONTENT_W - 140, cardBottom + cardH - 15, {
        font: "F2",
        size: 8.5,
        rgb: ORANGE,
      });

      let cursorY = cardBottom + cardH - 30;
      for (const l of hlLines) {
        pdf.drawText(l, MARGIN + 12, cursorY, { font: "F1", size: 8.7, rgb: DARK });
        cursorY -= 12;
      }
      for (const l of strLines) {
        pdf.drawText(l, MARGIN + 12, cursorY, { font: "F1", size: 8.2, rgb: MUTED });
        cursorY -= 11;
      }

      pdf.setY(cardBottom - 8);
    }
    pdf.setY(pdf.currentY - 10);
  }

  // Ranked Candidate Matrix Table
  const drawTableHeader = () => {
    const h = 22;
    const bottom = pdf.currentY - h;
    pdf.fillRect(MARGIN, bottom, CONTENT_W, h, PLUM);
    pdf.drawText("#", MARGIN + 8, bottom + 7, { font: "F2", size: 8, rgb: WHITE });
    pdf.drawText("CANDIDATE & ROLE", MARGIN + 30, bottom + 7, {
      font: "F2",
      size: 8,
      rgb: WHITE,
    });
    pdf.drawText("SCORE", MARGIN + 225, bottom + 7, { font: "F2", size: 8, rgb: WHITE });
    pdf.drawText("STATUS", MARGIN + 275, bottom + 7, { font: "F2", size: 8, rgb: WHITE });
    pdf.drawText("ASSESSMENT NOTES", MARGIN + 365, bottom + 7, {
      font: "F2",
      size: 8,
      rgb: WHITE,
    });
    pdf.setY(bottom);
  };

  pdf.ensureSpace(46);
  pdf.drawText(
    `CANDIDATE RANKING MATRIX (${report.rankedCandidates.length})`,
    MARGIN,
    pdf.currentY - 10,
    { font: "F2", size: 10.5, rgb: PLUM }
  );
  pdf.setY(pdf.currentY - 20);
  drawTableHeader();

  report.rankedCandidates.forEach((row, idx) => {
    const nameLines = wrapText(
      `${row.fullName} (${row.roleTitle})`,
      34
    ).slice(0, 2);
    const noteLines = wrapText(row.comment, 26).slice(0, 2);
    const lineCount = Math.max(nameLines.length, noteLines.length, 1);
    const rowH = 12 + lineCount * 11;

    pdf.ensureSpace(rowH + 4, () => {
      pdf.drawText("CANDIDATE RANKING MATRIX (CONTINUED)", MARGIN, pdf.currentY - 10, {
        font: "F2",
        size: 9.5,
        rgb: PLUM,
      });
      pdf.setY(pdf.currentY - 18);
      drawTableHeader();
    });

    const bottom = pdf.currentY - rowH;
    pdf.fillRect(MARGIN, bottom, CONTENT_W, rowH, idx % 2 === 0 ? WHITE : ROW_ALT);
    pdf.strokeRect(MARGIN, bottom, CONTENT_W, rowH, BORDER, 0.4);

    const topTextY = bottom + rowH - 13;
    pdf.drawText(String(row.rank), MARGIN + 8, topTextY, {
      font: "F2",
      size: 8.5,
      rgb: PLUM,
    });
    nameLines.forEach((nl, i) => {
      pdf.drawText(nl, MARGIN + 30, topTextY - i * 11, {
        font: i === 0 ? "F2" : "F1",
        size: 8.3,
        rgb: DARK,
      });
    });
    pdf.drawText(
      row.resumeScore !== null ? `${row.resumeScore}/100` : "N/A",
      MARGIN + 225,
      topTextY,
      { font: "F2", size: 8.5, rgb: PLUM }
    );
    pdf.drawText(row.status.slice(0, 16), MARGIN + 275, topTextY, {
      font: "F1",
      size: 8,
      rgb: row.status === "Rejected" ? MUTED : DARK,
    });
    noteLines.forEach((cl, i) => {
      pdf.drawText(cl, MARGIN + 365, topTextY - i * 11, {
        font: "F1",
        size: 8,
        rgb: MUTED,
      });
    });

    pdf.setY(bottom);
  });

  pdf.setY(pdf.currentY - 18);

  // Concerns & Next Actions
  const bullets: Array<{ section: string; items: string[] }> = [
    { section: "PIPELINE CONCERNS & RISKS", items: report.concernsAndRisks },
    { section: "RECOMMENDED NEXT ACTIONS", items: report.recommendedActions },
  ];

  for (const block of bullets) {
    const wrappedBullets = block.items.map((it) => wrapText(`* ${it}`, 92));
    const totalLines = wrappedBullets.reduce((acc, l) => acc + l.length, 0);
    const blockH = 26 + totalLines * 12;
    pdf.ensureSpace(blockH + 8);
    const bottom = pdf.currentY - blockH;
    pdf.fillRect(MARGIN, bottom, CONTENT_W, blockH, CREAM);
    pdf.strokeRect(MARGIN, bottom, CONTENT_W, blockH, BORDER, 0.7);
    pdf.drawText(block.section, MARGIN + 12, bottom + blockH - 16, {
      font: "F2",
      size: 9,
      rgb: PLUM,
    });
    let cy = bottom + blockH - 30;
    for (const lines of wrappedBullets) {
      for (const l of lines) {
        pdf.drawText(l, MARGIN + 12, cy, { font: "F1", size: 8.6, rgb: DARK });
        cy -= 12;
      }
    }
    pdf.setY(bottom - 12);
  }

  return pdf.buildBytes();
}

export function downloadMissionReportPdf(report: MissionReportData): void {
  const bytes = buildMissionReportPdfBytes(report);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `RootedAI-Mission-Intelligence-${dateStamp}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
