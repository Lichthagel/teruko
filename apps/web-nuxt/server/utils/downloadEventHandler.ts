import { eq } from "drizzle-orm";
import { db, dImage } from "server-db";
import { imageStorage } from "server-storage";
import * as v from "valibot";

const fileExtensionRegex = /[^./\\]+$/;

export const defineDownloadEventHandler = (getData?: (filepath: string) => BodyInit | PromiseLike<BodyInit>, fileType?: "avif" | "webp") => (
  defineEventHandler(async (event) => {
    const { id } = v.parse(
      v.object({
        id: v.pipe(v.string(), v.toNumber(), v.integer(), v.minValue(0)),
      }),
      event.context.params,
    );

    const res = await db
      .select()
      .from(dImage)
      .where(eq(dImage.id, id))
      .limit(1);

    const image = res[0];

    if (!image || !image.filename) {
      throw createError({
        statusCode: 404,
        statusMessage: "Not Found",
      });
    }

    const stored = await imageStorage.open(image.filename);
    if (!stored) {
      return new Response(null, { status: 404 });
    }

    const respFilename = fileType
      ? image.filename.replace(fileExtensionRegex, fileType)
      : image.filename;

    return new Response(getData
      ? await getData(stored.path)
      : stored.file.stream(), {
      headers: {
        "Content-Disposition": `attachment; filename=${respFilename}`,
      },
    });
  })
);
