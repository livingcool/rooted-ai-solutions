"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Award,
  BadgeCheck,
  Check,
  Copy,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
  Phone,
  Sparkles,
} from "lucide-react";
import { CREDENTIALS, PORTFOLIO_PROFILE } from "@/data/portfolioData";

interface CredentialsAndContactProps {
  darkMode: boolean;
  onOpenResume: () => void;
}

export default function CredentialsAndContact({
  darkMode,
  onOpenResume,
}: CredentialsAndContactProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PORTFOLIO_PROFILE.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch (err) {
      console.error("Failed to copy email:", err);
    }
  };

  return (
    <>
      {/* Credentials & Recognition */}
      <section
        className={`border-t py-14 sm:py-16 ${
          darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
        }`}
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
              }`}
            >
              05 / EDUCATION, AWARDS &amp; LEARNING
            </div>
            <button
              type="button"
              onClick={onOpenResume}
              className={`font-mono text-[11px] uppercase tracking-[0.14em] underline underline-offset-4 transition-colors ${
                darkMode
                  ? "text-[#9CA0A8] hover:text-[#F3F4F2]"
                  : "text-[#52555A] hover:text-[#111214]"
              }`}
            >
              VIEW FULL RESUME →
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CREDENTIALS.map((cred, idx) => {
              const Icon =
                cred.category === "EDUCATION"
                  ? GraduationCap
                  : cred.category === "AWARD"
                  ? Award
                  : cred.category === "RECOGNITION"
                  ? Sparkles
                  : BadgeCheck;
              return (
                <motion.div
                  key={cred.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                    darkMode
                      ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/40"
                      : "border-[#E4E4E0] bg-white hover:border-[#111214]/30"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
                          cred.category === "AWARD"
                            ? "text-emerald-600"
                            : darkMode
                            ? "text-[#60A5FA]"
                            : "text-[#1D4ED8]"
                        }`}
                      >
                        {cred.category}
                      </span>
                      <Icon
                        className={`h-4 w-4 ${
                          darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                        }`}
                      />
                    </div>
                    <h3
                      className={`mt-2.5 font-display text-sm font-bold leading-snug ${
                        darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                      }`}
                    >
                      {cred.title}
                    </h3>
                    <p
                      className={`mt-1 text-xs ${
                        darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                      }`}
                    >
                      {cred.issuer}
                    </p>
                  </div>
                  <div
                    className={`mt-3 border-t pt-2.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                      darkMode
                        ? "border-[#24272F] text-[#9CA0A8]"
                        : "border-[#E4E4E0] text-[#52555A]"
                    }`}
                  >
                    {cred.meta}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Executive Contact & Footer (Direct Action Cards Only) */}
      <section
        id="contact"
        className={`border-t py-16 sm:py-24 ${
          darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
        }`}
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                darkMode ? "text-[#60A5FA]" : "text-[#1D4ED8]"
              }`}
            >
              06 / CONTACT
            </div>
            <h2
              className={`mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.03em] sm:text-4xl ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              Looking for a builder who speaks both{" "}
              <span className="font-serif font-normal italic">
                engineering and business strategy?
              </span>
            </h2>
            <p
              className={`mt-4 text-sm leading-relaxed sm:text-base ${
                darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
              }`}
            >
              Reach out directly for corporate Applied AI / Edge Systems roles,
              strategic consulting, or product partnerships.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Email with One-Click Copy */}
            <div
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/50"
                  : "border-[#E4E4E0] bg-white hover:border-[#1D4ED8]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  EMAIL
                </span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    copiedEmail
                      ? "border-emerald-600/40 bg-emerald-600/10 text-emerald-600"
                      : darkMode
                      ? "border-[#24272F] bg-[#0E0F12] text-[#D1D5DB] hover:border-[#3B82F6]"
                      : "border-[#E4E4E0] bg-[#F9F9F7] text-[#111214] hover:border-[#111214]"
                  }`}
                >
                  {copiedEmail ? (
                    <>
                      <Check className="h-3 w-3" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <a
                href={`mailto:${PORTFOLIO_PROFILE.email}`}
                className={`mt-4 break-all font-mono text-xs font-semibold hover:underline sm:text-sm ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                {PORTFOLIO_PROFILE.email}
              </a>
            </div>

            {/* Phone */}
            <a
              href={PORTFOLIO_PROFILE.phoneHref}
              className={`group flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/50"
                  : "border-[#E4E4E0] bg-white hover:border-[#1D4ED8]/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                  }`}
                >
                  <Phone className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  PHONE
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <div
                className={`mt-4 font-mono text-sm font-semibold ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                {PORTFOLIO_PROFILE.phone}
              </div>
            </a>

            {/* LinkedIn */}
            <a
              href={PORTFOLIO_PROFILE.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] hover:border-[#3B82F6]/50"
                  : "border-[#E4E4E0] bg-white hover:border-[#1D4ED8]/50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                  }`}
                >
                  <Linkedin className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  LINKEDIN
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <div
                className={`mt-4 truncate font-mono text-sm font-semibold ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                {PORTFOLIO_PROFILE.linkedinDisplay}
              </div>
            </a>

            {/* Location */}
            <div
              className={`flex flex-col justify-between rounded-2xl border p-5 ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C]"
                  : "border-[#E4E4E0] bg-white"
              }`}
            >
              <div
                className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                  darkMode ? "text-[#9CA0A8]" : "text-[#52555A]"
                }`}
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                LOCATION
              </div>
              <div
                className={`mt-4 text-sm font-medium leading-snug ${
                  darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
                }`}
              >
                {PORTFOLIO_PROFILE.location}
              </div>
            </div>
          </div>

          {/* Minimal Editorial Footer */}
          <footer
            className={`mt-16 flex flex-col items-start justify-between gap-4 border-t pt-8 font-mono text-[11px] uppercase tracking-[0.12em] sm:flex-row sm:items-center ${
              darkMode
                ? "border-[#24272F] text-[#9CA0A8]"
                : "border-[#E4E4E0] text-[#52555A]"
            }`}
          >
            <div>
              © {new Date().getFullYear()} {PORTFOLIO_PROFILE.fullName.toUpperCase()} ·
              APPLIED AI &amp; BUSINESS STRATEGY
            </div>
            <div className="flex items-center gap-3">
              <span>PRIVATE PORTFOLIO</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            </div>
          </footer>
        </div>
      </section>
    </>
  );
}
