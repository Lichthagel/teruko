import type { APIEvent } from "filesystem-routing/api";
import path from "node:path";
import env from "server-env";
import * as v from "valibot";

export const GET = async ({ params }: APIEvent): Promise<Response> => {
  const { filename } = v.parse(v.object({
    filename: v.string(),
  }), params);
  const filePath = path.join(env.IMG_FOLDER, filename);

  const response = new Response(Bun.file(filePath), {
    headers: {
      "Content-Type": "application/octet-stream",
    },
  });

  return response;
};
