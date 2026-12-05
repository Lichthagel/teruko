import solid from "@solidjs/vite-plugin";
import { fileRoutes } from "filesystem-routing/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    solid({
      ssr: true,
      serverFunctions: true,
      start: {
        middleware: "./src/middleware.ts",
        nodeServer: true,
      },
    }),
    fileRoutes({ httpMethods: true }),
  ],
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
});
