"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Printer, X } from "lucide-react";
import { RESUME_DATA } from "@/data/portfolioData";

interface ResumeDossierModalProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
}

export default function ResumeDossierModal({
  open,
  onClose,
  darkMode,
}: ResumeDossierModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            role="dialog"
            aria-modal="true"
            aria-label="Resume Preview"
            className={`relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
              darkMode
                ? "border-[#24272F] bg-[#0E0F12] text-[#F3F4F2]"
                : "border-[#E4E4E0] bg-white text-[#111214]"
            }`}
          >
            {/* Modal Header */}
            <div
              className={`flex items-center justify-between border-b px-6 py-4 ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C]"
                  : "border-[#E4E4E0] bg-[#F9F9F7]"
              }`}
            >
              <span className="font-mono text-xs uppercase tracking-[0.14em]">
                RESUME · {RESUME_DATA.name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    darkMode
                      ? "bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                      : "bg-[#111214] text-white hover:bg-[#1D4ED8]"
                  }`}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Resume Preview"
                  className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                    darkMode
                      ? "border-[#24272F] text-[#9CA0A8] hover:text-[#F3F4F2]"
                      : "border-[#E4E4E0] text-[#52555A] hover:text-[#111214]"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Resume Content (Matches Attached Resume, No Monetary Amounts) */}
            <div className="space-y-6 overflow-y-auto p-6 text-sm sm:p-8">
              {/* Name & Contact Header */}
              <div
                className={`border-b pb-4 text-center ${
                  darkMode ? "border-[#24272F]" : "border-[#111214]/80"
                }`}
              >
                <h2
                  className={`font-display text-2xl font-bold tracking-tight ${
                    darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                  }`}
                >
                  {RESUME_DATA.name}
                </h2>
                <p
                  className={`mt-1.5 font-mono text-[11px] ${
                    darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                  }`}
                >
                  {RESUME_DATA.contactLine}
                </p>
              </div>

              {/* EDUCATION */}
              <div>
                <h3
                  className={`border-b pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${
                    darkMode
                      ? "border-[#24272F] text-[#60A5FA]"
                      : "border-[#E4E4E0] text-[#1D4ED8]"
                  }`}
                >
                  EDUCATION
                </h3>
                <div className="mt-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong
                      className={darkMode ? "text-[#F3F4F2]" : "text-[#111214]"}
                    >
                      {RESUME_DATA.education.school}
                    </strong>
                    <span
                      className={`font-mono text-[11px] ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      {RESUME_DATA.education.period} ·{" "}
                      {RESUME_DATA.education.location}
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 text-xs font-medium italic ${
                      darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                    }`}
                  >
                    {RESUME_DATA.education.degree}
                  </div>
                  <ul
                    className={`mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed ${
                      darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                    }`}
                  >
                    {RESUME_DATA.education.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* EXPERIENCE */}
              <div>
                <h3
                  className={`border-b pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${
                    darkMode
                      ? "border-[#24272F] text-[#60A5FA]"
                      : "border-[#E4E4E0] text-[#1D4ED8]"
                  }`}
                >
                  EXPERIENCE
                </h3>
                <div className="mt-3 space-y-5">
                  {RESUME_DATA.experience.map((exp) => (
                    <div key={exp.company}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <strong
                          className={
                            darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                          }
                        >
                          {exp.company}
                        </strong>
                        <span
                          className={`font-mono text-[11px] ${
                            darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                          }`}
                        >
                          {exp.period} · {exp.location}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 text-xs ${
                          darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                        }`}
                      >
                        {exp.description}
                      </p>
                      <div
                        className={`mt-1 text-xs font-semibold ${
                          darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                        }`}
                      >
                        {exp.role}
                      </div>
                      <ul
                        className={`mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed ${
                          darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                        }`}
                      >
                        {exp.bullets.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* ACHIEVEMENTS */}
              <div>
                <h3
                  className={`border-b pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${
                    darkMode
                      ? "border-[#24272F] text-[#60A5FA]"
                      : "border-[#E4E4E0] text-[#1D4ED8]"
                  }`}
                >
                  ACHIEVEMENTS
                </h3>
                <ul
                  className={`mt-2.5 list-disc space-y-1 pl-5 text-xs leading-relaxed ${
                    darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                  }`}
                >
                  {RESUME_DATA.achievements.map((ach) => (
                    <li key={ach}>{ach}</li>
                  ))}
                </ul>
              </div>

              {/* SKILLS & DEVELOPMENT */}
              <div>
                <h3
                  className={`border-b pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] ${
                    darkMode
                      ? "border-[#24272F] text-[#60A5FA]"
                      : "border-[#E4E4E0] text-[#1D4ED8]"
                  }`}
                >
                  SKILLS &amp; DEVELOPMENT
                </h3>
                <div
                  className={`mt-2.5 space-y-1.5 text-xs leading-relaxed ${
                    darkMode ? "text-[#D1D5DB]" : "text-[#374151]"
                  }`}
                >
                  <p>
                    <strong
                      className={darkMode ? "text-[#F3F4F2]" : "text-[#111214]"}
                    >
                      Business:
                    </strong>{" "}
                    {RESUME_DATA.skills.business}
                  </p>
                  <p>
                    <strong
                      className={darkMode ? "text-[#F3F4F2]" : "text-[#111214]"}
                    >
                      Technical:
                    </strong>{" "}
                    {RESUME_DATA.skills.technical}
                  </p>
                  <p>
                    <strong
                      className={darkMode ? "text-[#F3F4F2]" : "text-[#111214]"}
                    >
                      Learning:
                    </strong>{" "}
                    {RESUME_DATA.skills.learning}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
