import { createFileRoute } from "@tanstack/react-router";
import { imageStorage } from "server-storage";

export const Route = createFileRoute("/img/$filename")({
  server: {
    handlers: {
      GET: async (ctx) => {
        const stored = await imageStorage.open(ctx.params.filename);
        if (!stored) {
          return new Response(null, { status: 404 });
        }

        const response = new Response(stored.file, {
          headers: {
            "Content-Type": "application/octet-stream",
          },
        });

        return response;
      },
    },
  },
});
