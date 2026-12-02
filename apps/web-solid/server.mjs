/* eslint-disable antfu/no-import-dist */
import process from "node:process";
import { ensureDatabaseReady } from "server-db";
import { serve } from "./dist/server/node.js";

ensureDatabaseReady().then(() => {
  serve({
    host: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? 3000),
  });
}).catch((error) => {
  console.error("Failed to start the Solid server", error);
  process.exit(1);
});
