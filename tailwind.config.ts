import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cad: {
          bg: "#0d1117",
          panel: "#131922",
          panelAlt: "#18202c",
          border: "#253041",
          borderBright: "#34445b",
          canvas: "#0a0e14",
          accent: "#38bdf8",
          accentDim: "#0284c7",
          snap: "#f59e0b",
          success: "#22c55e",
          danger: "#ef4444",
          text: "#e6edf3",
          muted: "#8b98ab",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "Monaco", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
