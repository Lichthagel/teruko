import adapter from "@sveltejs/adapter-bun";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    sveltekit({
      // Consult https://kit.svelte.dev/docs/integrations#preprocessors
      // for more information about preprocessors
      preprocess: vitePreprocess(),
      compilerOptions: { runes: true },
      adapter: adapter(),
      csrf: {
        trustedOrigins: ["*"],
      },
    }),
  ],
  optimizeDeps: {
    exclude: ["@urql/svelte"],
  },
  css: { postcss: "client-css/postcss" },
  server: { host: "0.0.0.0" },
});
