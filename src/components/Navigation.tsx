"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { useModal } from "@/context/ModalContext";
import RootedLogo from "./ui/RootedLogo";

interface NavDropdownItem {
  name: string;
  href: string;
  desc?: string;
}

interface NavItem {
  name: string;
  href?: string;
  items?: NavDropdownItem[];
}

const NAV_ITEMS: NavItem[] = [
  { name: "Home", href: "/" },
  { name: "Rooted Inspect", href: "/rooted-inspect" },
  {
    name: "Solutions",
    items: [
      {
        name: "Solutions Hub (All Problems)",
        href: "/solutions",
        desc: "Browse Software, ML & Vision problem blueprints",
      },
      {
        name: "Applied ML & Software Services",
        href: "/services",
        desc: "Custom ML models, AI agents & scalable software",
      },
      {
        name: "AI Agents & CRM/ERP",
        href: "/services/ai-agents",
        desc: "Autonomous workflows, support & RAG pipelines",
      },
      {
        name: "Custom Software & MVPs",
        href: "/services/web-solutions",
        desc: "Full-stack AI-native SaaS, portals & platforms",
      },
      {
        name: "AI Visual Inspection",
        href: "/ai-quality-inspection",
        desc: "Camera-based quality checks for factory lines",
      },
      {
        name: "Custom Computer Vision",
        href: "/computer-vision-development",
        desc: "Solutions built around your parts and defects",
      },
      {
        name: "Machine Learning Solutions",
        href: "/machine-learning-solutions",
        desc: "Custom defect models, labeling and validation",
      },
      {
        name: "Inspection Automation & Integration",
        href: "/ai-integration-deployment",
        desc: "Connect inspection results to your factory workflow",
      },
    ],
  },
  {
    name: "Industries",
    href: "/industries/manufacturing",
  },
  { name: "How We Work", href: "/how-we-work" },
  { name: "About RootedAI", href: "/about" },
  { name: "Contact", href: "/contact" },
];

export default function Navigation() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const pathname = usePathname();
  const { openLeadModal } = useModal();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  if (pathname?.startsWith("/ganesh-k")) {
    return null;
  }

  return (
    <>
      <header
        className={`fixed left-0 right-0 top-0 z-50 transition-all duration-200 ${
          scrolled
            ? "border-b-2 border-[#240747] bg-[#F9EFE9]/95 shadow-[0_4px_0_#240747] backdrop-blur-md"
            : "border-b border-[#240747]/15 bg-[#F9EFE9]/95 backdrop-blur-sm"
        }`}
      >
        <div className="mx-auto flex h-[74px] max-w-[1320px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center no-underline">
            <RootedLogo size={34} variant="light" />
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              if (!item.items && item.href) {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-2 font-display text-[13px] font-bold tracking-tight transition-colors xl:px-3.5 xl:text-sm ${
                      isActive
                        ? "bg-[#240747] text-[#F9EFE9]"
                        : "text-[#240747] hover:bg-[#F0DCC8]"
                    }`}
                  >
                    {item.name}
                  </Link>
                );
              }

              const isGroupActive = item.items?.some((sub) =>
                pathname?.startsWith(sub.href)
              );

              return (
                <div
                  key={item.name}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(item.name)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    aria-expanded={openDropdown === item.name}
                    onClick={() =>
                      setOpenDropdown((prev) =>
                        prev === item.name ? null : item.name
                      )
                    }
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2 font-display text-[13px] font-bold tracking-tight transition-colors xl:px-3.5 xl:text-sm ${
                      isGroupActive
                        ? "text-[#F6851B]"
                        : "text-[#240747] hover:bg-[#F0DCC8]"
                    }`}
                  >
                    {item.name}
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        openDropdown === item.name ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {item.items && (
                    <div
                      aria-hidden={openDropdown !== item.name}
                      className={`absolute left-0 top-full w-80 pt-2 transition-all duration-150 ${
                        openDropdown === item.name
                          ? "visible pointer-events-auto translate-y-0 opacity-100"
                          : "invisible pointer-events-none translate-y-1.5 opacity-0"
                      }`}
                    >
                      <div className="rounded-2xl border-2 border-[#240747] bg-white p-2 shadow-[6px_6px_0_#240747]">
                        {item.items.map((sub) => (
                          <Link
                            key={sub.name}
                            href={sub.href}
                            tabIndex={openDropdown === item.name ? 0 : -1}
                            onClick={() => setOpenDropdown(null)}
                            className="block rounded-xl px-3.5 py-2.5 transition-colors hover:bg-[#F9EFE9]"
                          >
                            <span className="block font-display text-sm font-bold text-[#240747]">
                              {sub.name}
                            </span>
                            {sub.desc && (
                              <span className="mt-0.5 block text-xs text-[#5C5266]">
                                {sub.desc}
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Primary CTA + Mobile Toggle */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openLeadModal}
              className="hidden lg:inline-flex rooted-btn rooted-btn-primary text-xs px-5 py-3"
            >
              Discuss Your Inspection Needs
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-white text-[#240747] shadow-[3px_3px_0_#240747] lg:hidden"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fullscreen Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-[#F9EFE9] pt-[74px] lg:hidden"
          >
            <div className="flex-1 divide-y divide-[#240747]/15 px-5 py-4">
              {NAV_ITEMS.map((item) => {
                if (!item.items && item.href) {
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className="block py-4 font-display text-xl font-bold text-[#240747]"
                    >
                      {item.name}
                    </Link>
                  );
                }

                return (
                  <div key={item.name} className="py-4">
                    <span className="block font-display text-xl font-bold text-[#240747]">
                      {item.name}
                    </span>
                    <div className="mt-2.5 space-y-1.5 pl-3">
                      {item.items?.map((sub) => (
                        <Link
                          key={sub.name}
                          href={sub.href}
                          className="block rounded-lg px-3 py-2 text-sm font-medium text-[#240747] hover:bg-[#F0DCC8]"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t-2 border-[#240747] bg-[#F0DCC8] p-5">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openLeadModal();
                }}
                className="rooted-btn rooted-btn-primary w-full"
              >
                Discuss Your Inspection Needs
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spacer for fixed header */}
      <div className="h-[74px]" />
    </>
  );
}
