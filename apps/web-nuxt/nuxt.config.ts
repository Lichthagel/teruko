import type { NuxtConfig } from "nuxt/schema";

import postcssConfig from "client-css/postcss";

// https://nuxt.com/docs/api/configuration/nuxt-config
const config: NuxtConfig = defineNuxtConfig({
  compatibilityDate: "2024-09-17",
  css: ["client-css/global.scss"],
  devtools: { enabled: true },
  devServer: {
    host: "0.0.0.0",
  },
  nitro: {
    preset: "bun",
    esbuild: {
      options: {
        target: "es2022",
      },
    },
  },
  modules: [],
  plugins: ["~/plugins/urql/index.client.ts"],
  postcss: {
    plugins: postcssConfig.plugins,
  },
  components: [
    "~/components",
    { path: "~/components/Filters", prefix: "Filters" },
  ],
  ssr: false,
  telemetry: false,
});

export default config;
