import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // G / A / I slot accents — keep in sync with src/lib/slots.ts
        growth: "#3b82f6",
        authority: "#a855f7",
        income: "#ec4899",
        seasonal: "#f59e0b",
      },
    },
  },
  plugins: [],
};

export default config;
