"use client";

import Image from "next/image";

interface LogoMarkProps {
  size?: number;
  className?: string;
  theme?: "light" | "dark";
}

export function LogoMark({ size = 36, className = "" }: LogoMarkProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/logo-mark.png"
        alt="Help Zone Logo Mark"
        width={size * 2}
        height={size * 2}
        className="h-full w-full object-contain theme-blue-only"
        priority
      />
      <Image
        src="/logo-mark-maroon.png"
        alt="Help Zone Logo Mark"
        width={size * 2}
        height={size * 2}
        className="h-full w-full object-contain theme-maroon-only"
        priority
      />
    </span>
  );
}

interface LogoProps {
  size?: number;
  wordmarkClassName?: string;
  className?: string;
  theme?: "light" | "dark";
  variant?: "horizontal" | "stacked" | "auto";
}

export function Logo({
  size = 36,
  wordmarkClassName = "",
  className = "",
  theme = "light",
  variant = "horizontal",
}: LogoProps) {
  // If wordmarkClassName indicates dark background (e.g. text-white in footer)
  const isDark = theme === "dark" || wordmarkClassName.includes("text-white");

  if (variant === "stacked") {
    return (
      <div className={`inline-flex flex-col items-center text-center ${className}`}>
        <Image
          src={isDark ? "/logo-white.png" : "/logo-full.png"}
          alt="Help Zone - Clean Homes, Happy Lives"
          width={size * 4}
          height={size * 3}
          className="h-auto object-contain theme-blue-only"
          style={{ maxHeight: size * 2.5 }}
          priority
        />
        <Image
          src={isDark ? "/logo-white-maroon.png" : "/logo-full-maroon.png"}
          alt="Help Zone - Clean Homes, Happy Lives"
          width={size * 4}
          height={size * 3}
          className="h-auto object-contain theme-maroon-only"
          style={{ maxHeight: size * 2.5 }}
          priority
        />
      </div>
    );
  }

  // Horizontal wordmark (helpZone), light variant for light backgrounds,
  // dark variant (white "help") for dark backgrounds like the footer.
  const height = size;
  const width = Math.round(height * (1969 / 491)); // native aspect ratio of logo-light.png / logo-dark.png

  if (isDark) {
    return (
      <span className={`inline-flex items-center gap-2.5 ${className}`}>
        <Image
          src="/logo-dark.png"
          alt="Help Zone"
          width={width * 2}
          height={height * 2}
          className="h-auto object-contain"
          style={{ height: size, width: "auto", maxHeight: 48 }}
          priority
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Image
        src="/logo-light.png"
        alt="Help Zone"
        width={width * 2}
        height={height * 2}
        className="h-auto object-contain theme-blue-only"
        style={{ height: size, width: "auto", maxHeight: 48 }}
        priority
      />
      <Image
        src="/logo-light-maroon.png"
        alt="Help Zone"
        width={width * 2}
        height={height * 2}
        className="h-auto object-contain theme-maroon-only"
        style={{ height: size, width: "auto", maxHeight: 48 }}
        priority
      />
    </span>
  );
}
