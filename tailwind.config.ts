import type { Config } from "tailwindcss";

/** A color set per theme in globals.css. */
const themed = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  // Phones would leave a button looking hovered after a tap.
  future: { hoverOnlyWhenSupported: true },
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Phones where the board and its controls would not otherwise fit.
      screens: {
        short: { raw: "(max-height: 719px) and (max-width: 1023px)" },
        // Phones with room to spare for the players' names around the board.
        tall: { raw: "(min-height: 790px) and (max-aspect-ratio: 47/100)" },
      },
      colors: {
        canvas: themed("canvas"),
        surface: themed("surface"),
        raised: themed("raised"),
        line: themed("line"),
        muted: themed("muted"),
        ink: themed("ink"),
        // Black's side of things, which is dark in either theme.
        black: { DEFAULT: "#000", side: "#343b43" },
        // Anything that makes the engine look further.
        deep: { DEFAULT: "#6a55c9", hover: "#7a66d8", soft: themed("deep-soft") },
        accent: { DEFAULT: "#24845a", hover: "#2b9667", soft: themed("accent-soft") },
      },
    },
  },
};

export default config;
