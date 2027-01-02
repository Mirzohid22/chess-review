import type { Config } from "tailwindcss";

const config: Config = {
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
        canvas: "#1b1f23",
        surface: "#262b31",
        raised: "#343b43",
        line: "#3a424b",
        muted: "#a7b0ba",
        // Anything that makes the engine look further.
        deep: { DEFAULT: "#6a55c9", hover: "#7a66d8", soft: "#b9adf7" },
        accent: { DEFAULT: "#24845a", hover: "#2b9667", soft: "#5fc795" },
      },
    },
  },
};

export default config;
