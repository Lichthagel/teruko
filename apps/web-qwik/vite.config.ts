import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { qwikVite } from "@qwik.dev/core/optimizer";
import { bunServerAdapter } from "@qwik.dev/router/adapters/bun-server/vite";
import { qwikRouter } from "@qwik.dev/router/vite";
import Icons from "unplugin-icons/vite";
import { defineConfig } from "vite";

const require = createRequire(import.meta.url);
const lucideIcons = new URL("./icons/", pathToFileURL(require.resolve("lucide-static/package.json")));

export default defineConfig(({ mode }) => ({
  plugins: [
    qwikRouter({ trailingSlash: false }),
    Icons({
      compiler: "jsx",
      jsx: "qwik",
      scale: 1,
      customCollections: {
        lucide: name => readFile(new URL(`${name}.svg`, lucideIcons), "utf8"),
      },
    }),
    qwikVite({
      ssr: { manifestInputPath: "dist/q-manifest.json" },
    }),
    mode === "ssr" && bunServerAdapter(),
  ],
  build: mode === "ssr"
    ? { ssr: "src/entry.bun.tsx", outDir: "build/server" }
    : {},
}));
