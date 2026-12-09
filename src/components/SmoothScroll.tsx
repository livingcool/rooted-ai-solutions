"use client";

import { ReactNode, useEffect } from "react";

interface SmoothScrollProps {
  children: ReactNode;
}

const SmoothScroll = ({ children }: SmoothScrollProps) => {
  useEffect(() => {
    // Only load Lenis on desktop viewports; mobile uses native scrolling
    if (window.innerWidth < 768) return;

    let destroyed = false;
    let rafId = 0;
    let lenisInstance: { raf: (t: number) => void; destroy: () => void; scrollTo: (el: HTMLElement, opts?: { offset?: number }) => void } | null = null;

    const handleAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const anchor = target.closest("a");
      if (!anchor || !lenisInstance) return;

      const href = anchor.getAttribute("href");
      if (href && href.startsWith("/#")) {
        const id = href.split("#")[1];
        const element = document.getElementById(id);
        if (element) {
          e.preventDefault();
          lenisInstance.scrollTo(element, { offset: -80 });
        }
      }
    };

    import("lenis").then(({ default: Lenis }) => {
      if (destroyed) return;
      const lenis = new Lenis({
        lerp: 0.05,
        wheelMultiplier: 1.0,
        touchMultiplier: 1.5,
        smoothWheel: true,
        syncTouch: true,
      });
      lenisInstance = lenis;
      window.addEventListener("click", handleAnchorClick);

      const raf = (time: number) => {
        if (destroyed) return;
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    }).catch((err) => {
      console.error("Failed to load smooth scroll:", err);
    });

    return () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("click", handleAnchorClick);
      lenisInstance?.destroy();
    };
  }, []);

  return <>{children}</>;
};

export default SmoothScroll;
