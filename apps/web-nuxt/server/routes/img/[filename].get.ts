import { imageStorage } from "server-storage";
import * as v from "valibot";

export default defineEventHandler(async (event) => {
  const { filename } = v.parse(
    v
      .object({
        filename: v.string(),
      }),
    event.context.params,
  );

  const stored = await imageStorage.open(filename);
  return stored
    ? stored.file.stream()
    : new Response(null, { status: 404 });
});
