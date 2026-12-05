import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact } from "@tanstack/redact/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const config = defineConfig({
  ssr: {
    noExternal: true,
    external: [
      "server-db",
      "server-env",
      "server-graphql",
      "sharp",
    ],
    resolve: {
      // Allow SSR dependencies to select their ESM exports.
      conditions: [
        "module",
        "node",
        "development|production",
      ],
    },
  },
  plugins: [
    devtools(),
    tanstackStart(),
    nitro({
      plugins: ["server/plugins/database.ts"],
      inlineDynamicImports: true,
      rolldownConfig: {
        treeshake: {
          moduleSideEffects: true,
        },
      },
    }),
    viteReact({
      compiler: true,
    }),
    redact(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    host: "0.0.0.0",
  },
});

export default config;
