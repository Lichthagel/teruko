import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { qwikVite } from "@qwik.dev/core/optimizer";
import { bunServerAdapter } from "@qwik.dev/router/adapters/bun-server/vite";
import { qwikRouter } from "@qwik.dev/router/vite";
import { transform } from "@svgr/core";
import Icons from "unplugin-icons/vite";
import { defineConfig } from "vite";

const require = createRequire(import.meta.url);
const lucideIcons = new URL("./icons/", pathToFileURL(require.resolve("lucide-static/package.json")));

export default defineConfig(({ mode }) => ({
  plugins: [
    {
      name: "teruko-graphql",
      async configureServer(server) {
        const { yoga } = await import("./src/graphql");
        server.middlewares.use((request, response, next) => {
          if (request.url?.split("?", 1)[0] !== "/graphql") {
            next();
            return;
          }
          void yoga.handle(request, response).catch(next);
        });
      },
    },
    qwikRouter({ trailingSlash: false }),
    Icons({
      compiler: {
        extension: "jsx",
        async compiler(svg) {
          const jsx = await transform(svg, {
            plugins: ["@svgr/plugin-jsx"],
            jsxRuntime: "automatic",
          });
          // Qwik writes these attributes literally; browsers expect the hyphenated SVG names.
          return jsx.replace(/\bstroke(Width|Linecap|Linejoin)=/g, (_, attribute: string) => `stroke-${attribute.toLowerCase()}=`);
        },
      },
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
