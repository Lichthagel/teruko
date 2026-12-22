import { GraphQLError } from "graphql";
import { reconcileMissingFiles } from "../../lib/maintenance/missingFiles.js";
import { pruneUnusedTags } from "../../lib/maintenance/unusedTags.js";
import { builder } from "../builder.js";
import { parseImageId, reconcileMissingFilesInput } from "./missingFiles.js";
import { deleteUnusedTagsInput } from "./unusedTags.js";

const maintenanceInput = builder.inputType("MaintenanceInput", {
  isOneOf: true,
  fields: t => ({
    deleteUnusedTags: t.field({ type: deleteUnusedTagsInput }),
    reconcileMissingFiles: t.field({
      type: reconcileMissingFilesInput,
    }),
  }),
});

const maintenanceResult = builder.objectRef<{ dryRun: boolean; affected: number }>("MaintenanceResult").implement({
  fields: t => ({
    dryRun: t.exposeBoolean("dryRun"),
    affected: t.exposeInt("affected", { description: "Number of eligible items in a dry run, or items actually changed." }),
  }),
});

builder.mutationField("maintenance", t => t.field({
  type: maintenanceResult,
  description: "Runs one maintenance operation. Changes default to a dry run.",
  args: {
    input: t.arg({ type: maintenanceInput, required: true }),
  },
  resolve: async (parent, { input }) => {
    if (input.reconcileMissingFiles != null) {
      if (input.deleteUnusedTags != null) {
        throw new GraphQLError("Exactly one maintenance operation is required");
      }
      const { action, imageIds } = input.reconcileMissingFiles;
      const dryRun = input.reconcileMissingFiles.dryRun !== false;
      if (imageIds.length < 1 || imageIds.length > 100) {
        throw new GraphQLError("Provide between 1 and 100 image IDs");
      }
      const ids = [
        ...new Set(imageIds.map(parseImageId)),
      ];
      return { dryRun, affected: await reconcileMissingFiles(ids, action, dryRun) };
    }
    const options = input.deleteUnusedTags;
    // The JIT executor can pass invalid one-of variables to the resolver.
    if (options == null) {
      throw new GraphQLError("Exactly one non-null maintenance operation is required");
    }
    if (options.limit < 1 || options.limit > 1000) {
      throw new GraphQLError("limit must be between 1 and 1000");
    }
    return { dryRun: options.dryRun, affected: await pruneUnusedTags(options) };
  },
}));
