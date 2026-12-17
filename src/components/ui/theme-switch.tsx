"use client";

import { useTheme, type BrandTheme } from "@/context/ThemeContext";

const SWATCHES: Array<{
  id: BrandTheme;
  label: string;
  core: string;
  ring: string;
}> = [
  {
    id: "maroon",
    label: "Switch to Maid Finder Maroon theme",
    core: "#641e2b",
    ring: "#b2878f",
  },
  {
    id: "blue",
    label: "Switch to Help Zone Blue theme",
    core: "#132e53",
    ring: "#7f92a9",
  },
];

/** Two-tone colour theme pill (Maid Finder Maroon / Help Zone Blue). */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Website colour theme"
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e3ddd0] bg-[#f1ede4] p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
    >
      {SWATCHES.map((swatch) => {
        const active = theme === swatch.id;
        return (
          <button
            key={swatch.id}
            type="button"
            onClick={() => setTheme(swatch.id)}
            aria-label={swatch.label}
            aria-pressed={active}
            title={swatch.id === "maroon" ? "Maroon theme" : "Blue theme"}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-all duration-200 ${
              active
                ? "bg-white shadow-[0_1px_3px_rgba(15,23,42,0.14)] scale-100"
                : "bg-transparent hover:bg-white/50 opacity-85 hover:opacity-100"
            }`}
          >
            <span
              className="flex h-[18px] w-[18px] items-center justify-center rounded-full"
              style={{
                backgroundColor: swatch.core,
                boxShadow: `inset 0 0 0 2.5px ${swatch.ring}`,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
