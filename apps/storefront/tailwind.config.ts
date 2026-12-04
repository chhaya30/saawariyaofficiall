import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}", "./features/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: {
    colors: {
      rani: "rgb(var(--color-rani-rgb) / <alpha-value>)",
      blush: "rgb(var(--color-blush-rgb) / <alpha-value>)",
      rose: "rgb(var(--color-pale-rose-rgb) / <alpha-value>)",
      wine: {
        950: "rgb(var(--color-burgundy-rgb) / <alpha-value>)",
        900: "rgb(var(--color-wine-900-rgb) / <alpha-value>)",
        800: "rgb(var(--color-wine-800-rgb) / <alpha-value>)",
        700: "rgb(var(--color-wine-700-rgb) / <alpha-value>)",
      },
      ivory: {
        50: "var(--color-background)",
        100: "var(--color-beige)",
        200: "rgb(var(--color-ivory-200-rgb) / <alpha-value>)",
      },
      gold: {
        300: "rgb(var(--color-gold-300-rgb) / <alpha-value>)",
        400: "var(--color-gold)",
        500: "rgb(var(--color-gold-500-rgb) / <alpha-value>)",
      },
      ink: "rgb(var(--color-charcoal-rgb) / <alpha-value>)",
      muted: "rgb(var(--color-muted-rgb) / <alpha-value>)",
      border: "rgb(var(--color-border-rgb) / <alpha-value>)",
    },
    fontFamily: {
      display: ["var(--font-playfair)", "Georgia", "serif"],
      sans: ["var(--font-lato)", "Arial", "sans-serif"],
    },
    borderRadius: {
      control: "var(--radius-control)",
      card: "var(--radius-card)",
      panel: "var(--radius-panel)",
    },
    spacing: {
      page: "var(--space-page)",
      section: "var(--space-section)",
      grid: "var(--space-grid)",
    },
    boxShadow: { soft: "0 12px 40px rgba(41,37,34,.08)" },
    letterSpacing: { editorial: ".16em" },
  } }, plugins: []
};
export default config;
