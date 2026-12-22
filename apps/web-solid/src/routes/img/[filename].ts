import type { APIEvent } from "filesystem-routing/api";
import { imageStorage } from "server-storage";
import * as v from "valibot";

export const GET = async ({ params }: APIEvent): Promise<Response> => {
  const { filename } = v.parse(v.object({
    filename: v.string(),
  }), params);
  const stored = await imageStorage.open(filename);
  if (!stored) {
    return new Response(null, { status: 404 });
  }

  const response = new Response(stored.file, {
    headers: {
      "Content-Type": "application/octet-stream",
    },
  });

  return response;
};
