import type { QwikManifest } from "@qwik.dev/core/optimizer";
import type { RenderToStream, RenderToStreamOptions } from "@qwik.dev/core/server";
import process from "node:process";
import { createQwikRouter } from "@qwik.dev/router/middleware/bun";
import { ensureDatabaseReady } from "server-db";
import { getYoga, MAX_REQUEST_BODY_SIZE } from "server-graphql";
import render from "./entry.ssr";

const yoga = getYoga({ Response });
const clientRoot = `${import.meta.dir}/../../dist`;

const start = async () => {
  const manifest: QwikManifest = await Bun.file(`${clientRoot}/q-manifest.json`).json();
  const { router, staticFile } = createQwikRouter({
    render: (options: RenderToStreamOptions) => (render as RenderToStream)({ ...options, manifest }),
    manifest,
    requestBodyLimit: MAX_REQUEST_BODY_SIZE,
    static: { root: clientRoot },
  });
  await ensureDatabaseReady();
  Bun.serve({
    hostname: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? 3000),
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    async fetch(request) {
      if (new URL(request.url).pathname === "/graphql")
        return yoga.fetch(request);
      return await staticFile(request) ?? await router(request) ?? new Response("Not Found", { status: 404 });
    },
  });
};

start().catch((error) => {
  console.error("Failed to start the Qwik server", error);
  process.exitCode = 1;
});
