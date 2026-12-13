import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import process from "node:process";
import { TLSSocket } from "node:tls";
import { pathToFileURL } from "node:url";
import { qwikVite } from "@qwik.dev/core/optimizer";
import { bunServerAdapter } from "@qwik.dev/router/adapters/bun-server/vite";
import { qwikRouter } from "@qwik.dev/router/vite";
import { transform } from "@svgr/core";
import Icons from "unplugin-icons/vite";
import { defineConfig } from "vite";
import { needsGraphqlOrigin } from "./src/server/graphql-origin";

const require = createRequire(import.meta.url);
const lucideIcons = new URL("./icons/", pathToFileURL(require.resolve("lucide-static/package.json")));

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    {
      name: "teruko-graphql-origin",
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          const { headers, method, url } = request;
          if (needsGraphqlOrigin(method, url?.split("?", 1)[0], headers.origin, headers["content-type"], headers["sec-fetch-site"])) {
            // Match the origin Qwik's Node middleware uses for its check.
            const protocol = headers[process.env.PROTOCOL_HEADER ?? ""] || (request.socket instanceof TLSSocket
              ? "https"
              : "http");
            const host = headers[process.env.HOST_HEADER ?? "host"];
            const origin = URL.parse(process.env.ORIGIN ?? `${protocol}://${host}`);
            if (origin)
              headers.origin = origin.origin;
          }
          next();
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
    isSsrBuild && bunServerAdapter(),
  ],
  build: isSsrBuild
    ? { outDir: "build/server" }
    : {},
}));
