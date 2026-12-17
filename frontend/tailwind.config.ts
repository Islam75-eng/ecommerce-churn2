import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        canvas: "#F7F8FA",
        surface: "#FFFFFF",
        recessed: "#F8F9FB",
        rail: "#000000",
        obsidian: "#111827",
        ink: "#111827",
        silver: "#4B5563",
        muted: "#6B7280",
        hairline: "#E5E7EB",
        "hairline-subtle": "#EAECF0",
        "emerald-signal": "#10B981",
        "slate-signal": "#64748B",
        champagne: "#D97706",
        crimson: "#F45B69",
      },
      borderRadius: {
        card: "16px",
      },
      boxShadow: {
        card: "0 1px 3px rgba(16,24,40,0.04), 0 4px 12px rgba(16,24,40,0.02)",
        floating: "0 12px 32px rgba(15,23,42,0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
