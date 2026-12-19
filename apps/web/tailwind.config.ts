import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#eff4ff",
          100: "#dbe6fe",
          200: "#bfd3fe",
          500: "#3b66f5",
          700: "#1d3b9e",
          800: "#172d78",
          900: "#0f1e4d",
          950: "#091233",
        },
      },
    },
  },
  plugins: [],
};

export default config;
