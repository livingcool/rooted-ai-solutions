import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface RootedLogoProps {
  className?: string;
  size?: number;
  showText?: boolean;
  variant?: "light" | "dark";
}

const RootedLogo: React.FC<RootedLogoProps> = ({
  className,
  size = 36,
  showText = true,
  variant = "light",
}) => {
  const isDark = variant === "dark";

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        style={{ width: size, height: size }}
        className="relative flex items-center justify-center shrink-0"
      >
        <Image
          src={isDark ? "/logo-white.png" : "/logo-symbol.png"}
          alt="RootedAI Logo"
          width={size}
          height={size}
          className="w-full h-full object-contain"
          priority
        />
      </div>
      {showText && (
        <span
          className={cn(
            "font-display font-extrabold text-xl sm:text-2xl tracking-tight",
            isDark ? "text-[#F9EFE9]" : "text-[#240747]"
          )}
        >
          Rooted<span className={isDark ? "text-[#F6851B]" : "text-[#9E4000]"}>AI</span>
        </span>
      )}
    </div>
  );
};

export default RootedLogo;
