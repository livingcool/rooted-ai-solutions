"use client";

import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#FAF7F4] px-4 py-20 text-[#1E1926]">
      <div className="max-w-lg space-y-6 rounded-[24px] border-2 border-[#240747] bg-white p-8 text-center shadow-[6px_6px_0_#240747] sm:p-12">
        <span className="rooted-eyebrow">Error 404</span>
        <h1 className="font-display text-5xl font-extrabold tracking-tight text-[#240747]">
          Page Not Found
        </h1>
        <p className="text-sm leading-relaxed text-[#5C5266]">
          The page you looked for could not be found. Let&apos;s take you back
          to our main solutions.
        </p>

        <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
          <Link href="/" className="rooted-btn rooted-btn-primary">
            <Home className="h-4 w-4" />
            Return Home
          </Link>
          <Link href="/contact" className="rooted-btn rooted-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Contact RootedAI
          </Link>
        </div>
      </div>
    </div>
  );
}
