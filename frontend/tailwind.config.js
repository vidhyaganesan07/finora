/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#08080a",
        paper: "#f3f1ea",
        muted: "#807f78",
        card: "#111114",
        surface: "#17171b",
        accent: "#ff3b1d",
        accent2: "#ff6a3d",
        line: "rgba(243,241,234,0.1)",
        lineStrong: "rgba(243,241,234,0.18)",
      },
      fontFamily: {
        display: ["Anton", "Impact", "sans-serif"],
        sans: ["Onest", "system-ui", "sans-serif"],
      },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        pulseDot: { "0%,80%,100%": { opacity: "0.25" }, "40%": { opacity: "1" } },
        shimmer: { from: { backgroundPosition: "-200% 0" }, to: { backgroundPosition: "200% 0" } },
      },
      animation: {
        rise: "rise 260ms cubic-bezier(.2,.7,.2,1) both",
        dot: "pulseDot 1.2s ease-in-out infinite",
        shimmer: "shimmer 1.6s linear infinite",
      },
    },
  },
  plugins: [],
};
