import { qwikVite } from "@qwik.dev/core/optimizer";
import { bunServerAdapter } from "@qwik.dev/router/adapters/bun-server/vite";
import { qwikRouter } from "@qwik.dev/router/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [
    qwikRouter({ trailingSlash: false }),
    qwikVite({
      ssr: { manifestInputPath: "dist/q-manifest.json" },
    }),
    mode === "ssr" && bunServerAdapter(),
  ],
  build: mode === "ssr"
    ? { ssr: "src/entry.bun.tsx", outDir: "build/server" }
    : {},
}));
