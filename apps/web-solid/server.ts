import process from "node:process";
import { ensureDatabaseReady } from "server-db";
import { MAX_REQUEST_BODY_SIZE } from "server-graphql";
import { handleRequest } from "#server";

const clientDir = `${import.meta.dir}/dist/client`;
const assets = new Map(Array.from(new Bun.Glob("**/*").scanSync({ cwd: clientDir }), (path) => {
  const pathname = `/${path.split("/").map(encodeURIComponent).join("/")}`;
  const file = Bun.file(`${clientDir}/${path}`);
  const headers = new Headers({
    "Content-Length": String(file.size),
    "Content-Type": file.type,
  });
  if (path.startsWith("assets/")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else {
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    headers.set("Last-Modified", new Date(file.lastModified).toUTCString());
  }

  return [
    pathname,
    { file, headers },
  ] as const;
}));

ensureDatabaseReady().then(() => {
  const server = Bun.serve({
    hostname: process.env.HOST ?? "0.0.0.0",
    port: Number(process.env.PORT ?? 3000),
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    fetch(request) {
      if (request.method === "GET" || request.method === "HEAD") {
        const asset = assets.get(new URL(request.url).pathname);
        if (asset) {
          return new Response(request.method === "HEAD"
            ? null
            : asset.file, { headers: asset.headers });
        }
      }

      return handleRequest(request);
    },
  });
  process.stdout.write(`Listening on ${server.port}\n`);
}).catch((error) => {
  console.error("Failed to start the Solid server", error);
  process.exit(1);
});
