import type { RequestHandler } from "@qwik.dev/router";
import path from "node:path";
import env from "server-env";

export const onGet: RequestHandler = async ({ params, send }) => {
  const { filename } = params;
  if (!filename || filename !== path.basename(filename) || filename === "." || filename === "..") {
    send(404, "Not Found");
    return;
  }
  const file = Bun.file(path.join(env.IMG_FOLDER, filename));
  send(await file.exists()
    ? new Response(file, {
        headers: { "Content-Type": "application/octet-stream" },
      })
    : new Response(null, { status: 404 }));
};
