import type { ResolveCursorConnectionArgs } from "@pothos/plugin-relay";
import type { SQL, SQLWrapper } from "drizzle-orm";
import type { GraphQLResolveInfo } from "graphql";
import type { ImageExt } from "models";
import { randomUUID } from "node:crypto";
import { decodeBase64, encodeBase64 } from "@pothos/core";
import {
  resolveCursorConnection,
} from "@pothos/plugin-relay";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { GraphQLError, Kind } from "graphql";
import {
  d_ImageToTag,
  db,
  dImage,
  dTag,
  dTagCategory,
} from "server-db";
import { builder } from "../builder.js";
import { PothosImage } from "../Image.js";

const shouldIncludeTags = (info: GraphQLResolveInfo) =>
  info.fieldNodes[0]?.selectionSet?.selections.some(
    selection =>
      selection.kind === Kind.FIELD
      && selection.name.value === "edges"
      && selection.selectionSet?.selections.some(
        selection =>
          selection.kind === Kind.FIELD
          && selection.name.value === "node"
          && selection.selectionSet?.selections.some(
            selection =>
              selection.kind === Kind.FIELD && selection.name.value === "tags",
          ),
      ),
  );

const cursorRegex = /^(?<date>[^;]+);(?<id>[^;]+)$/;

const parseCursor = (
  cursor: string,
): {
  date: Date;
  id: string;
} => {
  const match = cursorRegex.exec(decodeBase64(cursor));

  if (!match || !match.groups) {
    throw new GraphQLError("Invalid cursor");
  }

  const { date, id } = match.groups;

  if (!date || !id) {
    throw new GraphQLError("Invalid cursor");
  }

  const dateParsed = new Date(date);

  if (Number.isNaN(dateParsed.valueOf())) {
    throw new GraphQLError("Invalid cursor");
  }

  return {
    date: dateParsed,
    id,
  };
};

const randomCursorRegex = /^random;(?<seed>[\da-f-]{36});(?<id>\d+)$/;

const parseRandomCursor = (cursor: string) => {
  const { seed, id } = randomCursorRegex.exec(decodeBase64(cursor))?.groups ?? {};
  if (seed && id) {
    return { seed, id };
  }

  // Old Random cursors had no seed, so start a fresh ordering for them.
  parseCursor(cursor);
};

builder.queryField("images", t =>
  t.connection({
    type: PothosImage,
    args: {
      tags: t.arg.stringList({
        required: false,
      }),
      random: t.arg.boolean({
        required: false,
      }),
    },
    resolve: async (parent, args, context, info) => {
      const random = args.random ?? false;
      const randomBefore = random && args.before
        ? parseRandomCursor(args.before)
        : undefined;
      const randomAfter = random && args.after
        ? parseRandomCursor(args.after)
        : undefined;
      if (randomBefore && randomAfter && randomBefore.seed !== randomAfter.seed) {
        throw new GraphQLError("Random cursors must use the same seed");
      }
      const seed = random
        ? randomBefore?.seed ?? randomAfter?.seed ?? randomUUID()
        : undefined;
      const randomRank = (id: SQLWrapper) => sql`md5(${seed}::text || ':' || ${id}::text)`;

      return resolveCursorConnection(
        {
          args,
          toCursor: image => encodeBase64(random
            ? `random;${seed};${image.id}`
            : `${image.createdAt.toISOString()};${image.id}`),
        },
        async ({
          before,
          after,
          limit,
          inverted,
        }: ResolveCursorConnectionArgs) => {
          const conditions: (SQL | undefined)[] = [];

          const direction = inverted ? desc : asc;
          const randomOrder = (id: SQLWrapper) => [
            direction(randomRank(id)),
            direction(id),
          ];

          if (randomBefore) {
            const id = sql`${randomBefore.id}::bigint`;
            conditions.push(sql`(${randomRank(dImage.id)}, ${dImage.id}) < (${randomRank(id)}, ${id})`);
          }

          if (randomAfter) {
            const id = sql`${randomAfter.id}::bigint`;
            conditions.push(sql`(${randomRank(dImage.id)}, ${dImage.id}) > (${randomRank(id)}, ${id})`);
          }

          if (before && !random) {
            const { date, id } = parseCursor(before);

            conditions.push(
              or(
                gt(dImage.createdAt, date),
                and(eq(dImage.createdAt, date), gt(dImage.id, Number.parseInt(id))),
              ),
            );
          }

          if (after && !random) {
            const { date, id } = parseCursor(after);

            conditions.push(
              or(
                lt(dImage.createdAt, date),
                and(eq(dImage.createdAt, date), lt(dImage.id, Number.parseInt(id))),
              ),
            );
          }

          if (args.tags && args.tags.length > 0) {
            conditions.push(
              ...args.tags.map((tag) => {
                const sq = db
                  .select({ id: d_ImageToTag.imageId })
                  .from(d_ImageToTag)
                  .leftJoin(dTag, eq(d_ImageToTag.tagId, dTag.id))
                  .where(eq(dTag.slug, tag));

                return inArray(dImage.id, sq);
              }),
            );
          }

          const query = db
            .select()
            .from(dImage)
            .orderBy(
              ...(random
                ? randomOrder(dImage.id)
                : [
                    inverted
                      ? asc(dImage.createdAt)
                      : desc(dImage.createdAt),
                    asc(dImage.id),
                  ]),
            )
            .where(and(...conditions))
            .limit(limit)
            .as("Image");

          if (!shouldIncludeTags(info)) {
            const selected = db.select().from(query);
            const res = await (random
              ? selected.orderBy(...randomOrder(query.id))
              : selected);

            return res.map(image => ({
              ...image,
            }));
          }

          const res = await db
            .select()
            .from(query)
            .leftJoin(d_ImageToTag, eq(query.id, d_ImageToTag.imageId))
            .leftJoin(dTag, eq(d_ImageToTag.tagId, dTag.id))
            .leftJoin(dTagCategory, eq(dTag.categorySlug, dTagCategory.slug))
            .orderBy(
              ...(random
                ? randomOrder(query.id)
                : [
                    desc(query.createdAt),
                    inverted
                      ? asc(query.id)
                      : desc(query.id),
                  ]),
              asc(dTag.categorySlug).append(sql` NULLS LAST`),
              asc(dTag.slug),
            );

          // Build object from the returned rows
          const reduced: ImageExt[] = [];

          for (const cur of res) {
            const last = reduced.at(-1);

            if (last === undefined || last.id !== cur.Image.id) {
              if (cur.Tag) {
                reduced.push({
                  ...cur.Image,
                  tags: [
                    {
                      ...cur.Tag,
                      category: cur.TagCategory,
                    },
                  ],
                });
              } else {
                reduced.push({
                  ...cur.Image,
                  tags: [],
                });
              }
            } else {
              const tags = last.tags ?? [];

              if (cur.Tag) {
                tags.push({
                  ...cur.Tag,
                  category: cur.TagCategory,
                });
              }
            }
          }

          return reduced;
        },
      );
    },
  }));
