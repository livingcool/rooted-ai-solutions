"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight, FileText, Menu, Moon, Sun, X } from "lucide-react";
import { NAV_LINKS, PORTFOLIO_PROFILE } from "@/data/portfolioData";

interface PortfolioNavProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenResume: () => void;
  activeSection: string;
}

export default function PortfolioNav({
  darkMode,
  onToggleDarkMode,
  onOpenResume,
  activeSection,
}: PortfolioNavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToSection = (href: string) => {
    setMobileOpen(false);
    const id = href.replace("#", "");
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full transition-all duration-300 ${
          scrolled
            ? darkMode
              ? "border-b border-[#24272F] bg-[#0E0F12]/90 backdrop-blur-md"
              : "border-b border-[#E4E4E0] bg-[#F9F9F7]/90 backdrop-blur-md"
            : darkMode
            ? "border-b border-[#24272F]/70 bg-[#0E0F12]/80 backdrop-blur-sm"
            : "border-b border-[#E4E4E0]/80 bg-[#F9F9F7]/80 backdrop-blur-sm"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Left: Monospace Logo Mark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="group flex items-center gap-2.5 text-left focus:outline-none"
          >
            <span
              className={`inline-block h-2.5 w-2.5 transition-transform duration-300 group-hover:rotate-45 ${
                darkMode ? "bg-[#3B82F6]" : "bg-[#1D4ED8]"
              }`}
            />
            <span
              className={`font-mono text-sm font-semibold tracking-[0.14em] ${
                darkMode ? "text-[#F3F4F2]" : "text-[#111214]"
              }`}
            >
              {PORTFOLIO_PROFILE.monogram}
            </span>
          </button>

          {/* Center Links */}
          <nav
            aria-label="Portfolio navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((link) => {
              const sectionId = link.href.replace("#", "");
              const isActive = activeSection === sectionId;
              return (
                <button
                  key={link.href}
                  type="button"
                  onClick={() => scrollToSection(link.href)}
                  className={`relative px-3.5 py-1.5 text-[13px] font-medium tracking-tight transition-colors ${
                    isActive
                      ? darkMode
                        ? "text-[#F3F4F2]"
                        : "text-[#111214]"
                      : darkMode
                      ? "text-[#9CA0A8] hover:text-[#F3F4F2]"
                      : "text-[#52555A] hover:text-[#111214]"
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-underline"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className={`absolute inset-x-3.5 -bottom-[1px] h-[2px] ${
                        darkMode ? "bg-[#3B82F6]" : "bg-[#1D4ED8]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right CTA + Resume + Theme */}
          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] text-[#9CA0A8] hover:border-[#3B82F6]/60 hover:text-[#F3F4F2]"
                  : "border-[#E4E4E0] bg-white text-[#52555A] hover:border-[#111214] hover:text-[#111214]"
              }`}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenResume}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                darkMode
                  ? "text-[#9CA0A8] hover:text-[#F3F4F2]"
                  : "text-[#52555A] hover:text-[#111214]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Download Resume
            </button>

            <button
              type="button"
              onClick={() => scrollToSection("#contact")}
              className={`group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold tracking-tight transition-all duration-200 ${
                darkMode
                  ? "bg-[#F3F4F2] text-[#111214] hover:bg-[#3B82F6] hover:text-white"
                  : "bg-[#111214] text-[#F9F9F7] hover:bg-[#1D4ED8]"
              }`}
            >
              Book a Call / Hire Me
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className={`flex h-9 w-9 items-center justify-center rounded-full border ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] text-[#F3F4F2]"
                  : "border-[#E4E4E0] bg-white text-[#111214]"
              }`}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle Menu"
              className={`flex h-9 w-9 items-center justify-center rounded-full border ${
                darkMode
                  ? "border-[#24272F] bg-[#15171C] text-[#F3F4F2]"
                  : "border-[#E4E4E0] bg-white text-[#111214]"
              }`}
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Dropdown Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className={`fixed inset-x-0 top-16 z-30 border-b p-5 md:hidden ${
              darkMode
                ? "border-[#24272F] bg-[#0E0F12]/98 backdrop-blur-xl"
                : "border-[#E4E4E0] bg-[#F9F9F7]/98 backdrop-blur-xl"
            }`}
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <button
                  key={link.href}
                  type="button"
                  onClick={() => scrollToSection(link.href)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    darkMode
                      ? "text-[#F3F4F2] hover:bg-[#15171C]"
                      : "text-[#111214] hover:bg-white"
                  }`}
                >
                  <span>{link.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-50" />
                </button>
              ))}
            </div>
            <div
              className={`mt-4 flex flex-col gap-2.5 border-t pt-4 ${
                darkMode ? "border-[#24272F]" : "border-[#E4E4E0]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenResume();
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 font-mono text-xs uppercase tracking-wider ${
                  darkMode
                    ? "border-[#24272F] bg-[#15171C] text-[#F3F4F2]"
                    : "border-[#E4E4E0] bg-white text-[#111214]"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Download Resume
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("#contact")}
                className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold ${
                  darkMode
                    ? "bg-[#F3F4F2] text-[#111214]"
                    : "bg-[#111214] text-[#F9F9F7]"
                }`}
              >
                Book a Call / Hire Me
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
