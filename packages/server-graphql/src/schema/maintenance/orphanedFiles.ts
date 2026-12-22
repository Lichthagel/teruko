import { listOrphanedFiles } from "../../lib/maintenance/orphanedFiles.js";
import { builder } from "../builder.js";
import { maintenanceQuery } from "./query.js";

builder.objectField(maintenanceQuery, "orphanedFiles", t => t.stringList({
  description: "Lists supported image filenames in storage that are not referenced by any image.",
  resolve: () => listOrphanedFiles(),
}));

export const quarantineOrphanedFilesInput = builder.inputType("QuarantineOrphanedFilesInput", {
  description: "Moves unreferenced image files into .teruko-quarantine. Run with uploads and imports idle.",
  fields: t => ({
    dryRun: t.boolean({ required: true, defaultValue: true }),
  }),
});
