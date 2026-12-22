import { GraphQLError } from "graphql";
import { reconcileMissingFiles } from "../../lib/maintenance/missingFiles.js";
import { quarantineOrphanedFiles } from "../../lib/maintenance/orphanedFiles.js";
import { pruneUnusedTags } from "../../lib/maintenance/unusedTags.js";
import { builder } from "../builder.js";
import { reconcileMissingFilesInput } from "./missingFiles.js";
import { quarantineOrphanedFilesInput } from "./orphanedFiles.js";
import { deleteUnusedTagsInput } from "./unusedTags.js";

const maintenanceInput = builder.inputType("MaintenanceInput", {
  isOneOf: true,
  fields: t => ({
    deleteUnusedTags: t.field({ type: deleteUnusedTagsInput }),
    reconcileMissingFiles: t.field({
      type: reconcileMissingFilesInput,
    }),
    quarantineOrphanedFiles: t.field({ type: quarantineOrphanedFilesInput }),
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
    if (input.quarantineOrphanedFiles != null) {
      if (input.deleteUnusedTags != null || input.reconcileMissingFiles != null) {
        throw new GraphQLError("Exactly one maintenance operation is required");
      }
      const dryRun = input.quarantineOrphanedFiles.dryRun !== false;
      return { dryRun, affected: await quarantineOrphanedFiles(dryRun) };
    }
    if (input.reconcileMissingFiles != null) {
      if (input.deleteUnusedTags != null) {
        throw new GraphQLError("Exactly one maintenance operation is required");
      }
      const dryRun = input.reconcileMissingFiles.dryRun !== false;
      return { dryRun, affected: await reconcileMissingFiles(dryRun) };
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
