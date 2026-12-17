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
        canvas: "#090A0D",
        surface: "#12141A",
        recessed: "#0D0F14",
        rail: "#0E1015",
        obsidian: "#090A0D",
        ink: "#F5F7FA",
        silver: "#9BA3B4",
        muted: "#687082",
        hairline: "#222530",
        "hairline-subtle": "#1E212B",
        "emerald-signal": "#10B981",
        "slate-signal": "#94A3B8",
        champagne: "#E5B567",
        crimson: "#F45B69",
      },
      borderRadius: {
        card: "16px",
      },
      boxShadow: {
        "card-inset": "inset 0 1px 0 rgba(255,255,255,0.04)",
        floating: "0 16px 40px rgba(0,0,0,0.55)",
      },
    },
  },
  plugins: [],
};

export default config;
