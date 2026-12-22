import { decodeBase64, encodeBase64 } from "@pothos/core";
import { GraphQLError } from "graphql";
import { listUnusedTags } from "../../lib/maintenance/unusedTags.js";
import { builder } from "../builder.js";
import { PothosTag } from "../Tag.js";
import { maintenanceQuery } from "./query.js";

const unusedTagConnection = builder.connectionObject({
  name: "UnusedTagConnection",
  type: PothosTag,
});

const parseCursor = (cursor: string) => {
  const match = /^unused-tag:(\d+)$/.exec(decodeBase64(cursor));
  const id = Number(match?.[1]);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new GraphQLError("Invalid unused tag cursor");
  }
  return id;
};

builder.objectField(maintenanceQuery, "unusedTags", t => t.field({
  type: unusedTagConnection,
  description: "Lists tags that are not referenced by any image, including approved tags.",
  args: {
    first: t.arg.int({ defaultValue: 50 }),
    after: t.arg.string(),
  },
  resolve: async (parent, { first, after }) => {
    const pageSize = first ?? 50;
    if (pageSize < 1 || pageSize > 500) {
      throw new GraphQLError("first must be between 1 and 500");
    }

    const afterId = after == null
      ? undefined
      : parseCursor(after);
    const tags = await listUnusedTags(afterId, pageSize + 1);
    const edges = tags.slice(0, pageSize).map(node => ({
      node,
      cursor: encodeBase64(`unused-tag:${node.id}`),
    }));
    return {
      edges,
      pageInfo: {
        hasNextPage: tags.length > pageSize,
        hasPreviousPage: false,
        startCursor: edges[0]?.cursor ?? null,
        endCursor: edges.at(-1)?.cursor ?? null,
      },
    };
  },
}));

export const deleteUnusedTagsInput = builder.inputType("DeleteUnusedTagsInput", {
  fields: t => ({
    dryRun: t.boolean({ required: true, defaultValue: true }),
    includeApproved: t.boolean({ required: true, defaultValue: false }),
    limit: t.int({ required: true, defaultValue: 1000 }),
  }),
});
