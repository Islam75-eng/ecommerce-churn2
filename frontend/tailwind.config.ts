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
        canvas: "#F4F3EF",
        surface: "#FFFFFF",
        obsidian: "#121212",
        ink: "#141414",
        muted: "#787774",
        "stone-border": "#ECEAE4",
        mint: "#4ADE80",
        coral: "#F87171",
      },
      borderRadius: {
        card: "24px",
      },
      boxShadow: {
        card: "0 2px 12px rgba(0,0,0,0.03)",
        "card-hover": "0 6px 20px rgba(0,0,0,0.06)",
        obsidian: "0 8px 28px rgba(0,0,0,0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
