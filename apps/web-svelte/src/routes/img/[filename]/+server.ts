import type { RequestHandler } from "@sveltejs/kit";

import { imageStorage } from "server-storage";

export const GET = (async ({ params }): Promise<Response> => {
  const stored = await imageStorage.open(params.filename);
  if (!stored) {
    return new Response(null, { status: 404 });
  }

  const response = new Response(stored.file, {
    headers: {
      "Content-Type": "application/octet-stream",
    },
  });

  return response;
}) satisfies RequestHandler<{
  filename: string;
}>;
