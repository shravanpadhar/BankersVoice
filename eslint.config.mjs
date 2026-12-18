import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", "node_modules/**", "drizzle/**", "notebooks/**", "next-env.d.ts", "relay-fallback/node_modules/**"],
  },
];
export default config;
