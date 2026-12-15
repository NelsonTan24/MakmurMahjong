import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
      },
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        muted: "var(--bg-muted)",
        sidebar: {
          DEFAULT: "var(--bg-sidebar)",
          card: "var(--bg-sidebar-card)",
          border: "var(--border-sidebar-card)",
        },
        brand: {
          DEFAULT: "var(--brand-primary)",
          hover: "var(--brand-primary-hover)",
          lip: "var(--brand-primary-lip)",
        },
        cream: {
          DEFAULT: "var(--accent-cream)",
          border: "var(--accent-cream-border)",
          gold: "var(--accent-gold)",
        },
        ink: {
          DEFAULT: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        line: {
          subtle: "var(--border-subtle)",
          input: "var(--border-input)",
        },
        avail: {
          bg: "var(--status-available-bg)",
          badge: "var(--status-available-badge)",
          border: "var(--status-available-border)",
          lip: "var(--status-available-lip)",
        },
        rented: {
          bg: "var(--status-rented-bg)",
          badge: "var(--status-rented-badge)",
          border: "var(--status-rented-border)",
          text: "var(--status-rented-text)",
          lip: "var(--status-rented-lip)",
        },
        maint: {
          bg: "var(--status-maintenance-bg)",
          badge: "var(--status-maintenance-badge)",
          border: "var(--status-maintenance-border)",
          text: "var(--status-maintenance-text)",
          lip: "var(--status-maintenance-lip)",
        },
        danger: {
          DEFAULT: "var(--danger)",
          dark: "var(--danger-dark)",
          lip: "var(--danger-lip)",
        },
        info: {
          bg: "var(--info-bg)",
          border: "var(--info-border)",
          heading: "var(--info-heading)",
          text: "var(--info-text)",
        },
      },
    },
  },
  plugins: [],
};

export default config;
