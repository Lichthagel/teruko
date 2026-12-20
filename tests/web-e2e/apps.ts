export const apps = [
  {
    args: [".output/server/index.mjs"],
    name: "web-nuxt",
    port: 3100,
  },
  {
    args: ["server.ts"],
    name: "web-solid",
    port: 3101,
  },
  {
    args: ["build/index.js"],
    name: "web-svelte",
    port: 3102,
  },
  {
    args: [".output/server/index.mjs"],
    name: "web-tanstack-react",
    port: 3103,
  },
  {
    args: ["build/server/entry.bun.js"],
    name: "web-qwik",
    port: 3104,
  },
] as const;
