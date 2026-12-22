import type { MissingFileAction } from "../../lib/maintenance/missingFiles.js";
import { decodeBase64, encodeBase64 } from "@pothos/core";
import { GraphQLError } from "graphql";
import { listMissingFileChanges } from "../../lib/maintenance/missingFiles.js";
import { builder } from "../builder.js";
import { maintenanceQuery } from "./query.js";

const missingFileAction = builder.enumType("MissingFileAction", {
  values: ["MARK_MISSING", "CLEAR_RESTORED"] as const,
});

const missingFileChange = builder.objectRef<{ id: number; filename: string; action: MissingFileAction }>("MissingFileChange").implement({
  fields: t => ({
    imageId: t.exposeID("id"),
    filename: t.exposeString("filename"),
    action: t.expose("action", { type: missingFileAction }),
  }),
});

const missingFileConnection = builder.connectionObject({
  name: "MissingFileChangeConnection",
  type: missingFileChange,
});

const parseImageId = (value: string) => {
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
    throw new GraphQLError("Invalid image ID");
  }
  return id;
};

builder.objectField(maintenanceQuery, "missingFileChanges", t => t.field({
  type: missingFileConnection,
  description: "Scans storage and previews missing-file tags to add or clear. Each page enumerates storage once.",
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
      ? 0
      : parseImageId(decodeBase64(after));
    const changes = await listMissingFileChanges(afterId, pageSize + 1);
    const edges = changes.slice(0, pageSize).map(node => ({
      node,
      cursor: encodeBase64(String(node.id)),
    }));
    return {
      edges,
      pageInfo: {
        hasNextPage: changes.length > pageSize,
        hasPreviousPage: false,
        startCursor: edges[0]?.cursor ?? null,
        endCursor: edges.at(-1)?.cursor ?? null,
      },
    };
  },
}));

export const reconcileMissingFilesInput = builder.inputType("ReconcileMissingFilesInput", {
  fields: t => ({
    limit: t.int({ required: true, defaultValue: 100, description: "Maximum number of matching images to reconcile (1-100)." }),
    action: t.field({ type: missingFileAction, required: true }),
    dryRun: t.boolean({ required: true, defaultValue: true }),
  }),
});
