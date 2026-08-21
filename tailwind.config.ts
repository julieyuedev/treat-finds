import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Julie's brand tokens, carried over from julieyue.dev so Treat Radar
        // reads as hers rather than as generic dashboard grey.
        indigo: { brand: "#453396" },
        orchid: { DEFAULT: "#ca47cb", dark: "#90319d", light: "#d350dd" },
        custard: "#ffc93c",
        mint: "#3fbf9a",
        berry: "#e34a6f",
        ink: { DEFAULT: "#2a1b3d", soft: "#6b5b82", faint: "#9a8cb0" },
        sugar: "#f9dfe7",

        // Counter-ticket palette, lifted from the kawaii admission-ticket
        // reference Julie picked: peach paper, pink line-work, deep rose text.
        tkt: {
          paper: "#fff7ef",
          line: "#d67d8e",
          deep: "#4a1230",
          faint: "#c98b9b",
        },

        // Content pillars — keep in sync with src/lib/slots.ts
        skill: "#0ea5e9",
        mindset: "#a855f7",
        lifestyle: "#10b981",
        passions: "#f43f5e",
        seasonal: "#f59e0b",
      },
      fontFamily: {
        // Arbutus Slab is the display face, self-hosted via next/font in
        // layout.tsx and exposed as --font-slab. The rest of the stack is only
        // a fallback for the swap window; it is no longer what visitors see.
        slab: ["var(--font-slab)", "Rockwell", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
