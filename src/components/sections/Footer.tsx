"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Github, Linkedin, Mail, MapPin, Phone, Twitter } from "lucide-react";
import { useModal } from "@/context/ModalContext";
import RootedLogo from "../ui/RootedLogo";

const SOLUTIONS_LINKS = [
  { name: "Solutions Hub", href: "/solutions" },
  { name: "Applied ML & Software", href: "/services" },
  { name: "AI Agents & CRM/ERP", href: "/services/ai-agents" },
  { name: "Custom Software & MVPs", href: "/services/web-solutions" },
  { name: "Predictive Analytics & ML", href: "/services/predictive-analytics" },
  { name: "Rooted Inspect", href: "/rooted-inspect" },
  { name: "AI Visual Inspection", href: "/ai-quality-inspection" },
  { name: "Custom Computer Vision", href: "/computer-vision-development" },
  { name: "Machine Learning Solutions", href: "/machine-learning-solutions" },
  { name: "Inspection Integration", href: "/ai-integration-deployment" },
];

const INDUSTRIES_LINKS = [
  { name: "Automotive Components", href: "/industries/manufacturing#automotive" },
  { name: "CNC Machining", href: "/industries/manufacturing#cnc" },
  { name: "Plastic Manufacturing", href: "/industries/manufacturing#plastic" },
  { name: "Metal Fabrication", href: "/industries/manufacturing#metal" },
  { name: "Industrial Components", href: "/industries/manufacturing#electronics" },
  { name: "Service Locations", href: "/locations" },
];

const COMPANY_LINKS = [
  { name: "About Us", href: "/about" },
  { name: "How We Work", href: "/how-we-work" },
  { name: "Technical Blog", href: "/blog" },
  { name: "Inspection Demos", href: "/demonstrations" },
  { name: "Careers", href: "/careers" },
  { name: "DM Lab", href: "/decision-making" },
  { name: "Contact", href: "/contact" },
];

export default function Footer() {
  const pathname = usePathname();
  const { openLeadModal } = useModal();

  if (pathname?.startsWith("/decision-making") || pathname?.startsWith("/ganesh-k")) {
    return null;
  }

  return (
    <footer className="border-t-2 border-[#240747] bg-[#F0DCC8] text-[#240747]">
      <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-5 lg:col-span-4">
            <RootedLogo size={36} variant="light" />
            <p className="max-w-sm text-sm leading-relaxed text-[#240747]/80">
              RootedAI builds AI-powered visual inspection solutions for
              manufacturing companies. We help factories use cameras and smart
              software to spot defects earlier and inspect products consistently.
            </p>

            <div className="space-y-2 text-sm text-[#240747]">
              <a
                href="mailto:info@rootedai.co.in"
                className="flex items-center gap-2.5 font-medium hover:text-[#F6851B]"
              >
                <Mail className="h-4 w-4 text-[#F6851B]" />
                info@rootedai.co.in
              </a>
              <a
                href="tel:+917904168521"
                className="flex items-center gap-2.5 font-medium hover:text-[#F6851B]"
              >
                <Phone className="h-4 w-4 text-[#F6851B]" />
                +91 79041 68521
              </a>
              <div className="flex items-start gap-2.5 text-[#240747]/75">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F6851B]" />
                <span>
                  Operating in Hosur, Tamil Nadu &amp; Remote across India.
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              {[
                {
                  icon: Linkedin,
                  href: "https://www.linkedin.com/company/rootdai",
                  label: "LinkedIn",
                },
                {
                  icon: Github,
                  href: "https://github.com/rootedai",
                  label: "GitHub",
                },
                {
                  icon: Twitter,
                  href: "https://x.com/rootedai2025",
                  label: "X (Twitter)",
                },
              ].map(({ icon: Icon, href, label }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#240747] bg-[#F9EFE9] text-[#240747] shadow-[2px_2px_0_#240747] transition hover:-translate-y-0.5 hover:bg-[#F6851B]"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Solutions */}
          <div className="lg:col-span-3">
            <h3 className="mb-4 font-mono text-xs font-bold uppercase tracking-[0.15em] text-[#9E4000]">
              Solutions
            </h3>
            <ul className="space-y-2.5">
              {SOLUTIONS_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm font-medium text-[#240747] transition hover:text-[#F6851B]"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Industries */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 font-mono text-xs font-bold uppercase tracking-[0.15em] text-[#9E4000]">
              Industries
            </h3>
            <ul className="space-y-2.5">
              {INDUSTRIES_LINKS.map((item) => (
                <li key={item.name}>
                  <Link
                    href={item.href}
                    className="text-sm font-medium text-[#240747] transition hover:text-[#F6851B]"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* About Us + DM Lab + CTA */}
          <div className="space-y-5 lg:col-span-3">
            <div>
              <h3 className="mb-4 font-mono text-xs font-bold uppercase tracking-[0.15em] text-[#9E4000]">
                Company &amp; Tools
              </h3>
              <ul className="space-y-2.5">
                {COMPANY_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`text-sm font-medium transition hover:text-[#F6851B] ${
                        item.href === "/decision-making"
                          ? "inline-flex items-center gap-2 font-bold text-[#240747]"
                          : "text-[#240747]"
                      }`}
                    >
                      {item.name}
                      {item.href === "/decision-making" && (
                        <span className="rounded-full border border-[#240747] bg-[#F6851B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#240747]">
                          Lab
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border-2 border-[#240747] bg-[#F9EFE9] p-4 shadow-[4px_4px_0_#240747]">
              <p className="mb-3 text-xs font-medium leading-relaxed text-[#240747]/80">
                Building applied ML software, AI agents, or automated visual inspection?
              </p>
              <button
                type="button"
                onClick={openLeadModal}
                className="rooted-btn rooted-btn-primary w-full text-xs py-3"
              >
                Discuss Your Inspection Challenge
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t-2 border-[#240747]/15 pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-xs text-[#240747]/70">
            © {new Date().getFullYear()} RootedAI · www.rootedai.co.in
          </p>
          <div className="flex flex-wrap items-center gap-6 font-mono text-xs">
            <Link
              href="/locations/hosur"
              className="text-[#240747]/75 transition hover:text-[#240747]"
            >
              Hosur
            </Link>
            <Link
              href="/decision-making"
              className="font-bold text-[#240747] transition hover:text-[#F6851B]"
            >
              DM Lab
            </Link>
            <Link
              href="/privacy"
              className="text-[#240747]/75 transition hover:text-[#240747]"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="text-[#240747]/75 transition hover:text-[#240747]"
            >
              Terms
            </Link>
            <Link
              href="/faq"
              className="text-[#240747]/75 transition hover:text-[#240747]"
            >
              FAQ
            </Link>
            <Link
              href="/careers"
              className="text-[#240747]/75 transition hover:text-[#240747]"
            >
              Careers
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
