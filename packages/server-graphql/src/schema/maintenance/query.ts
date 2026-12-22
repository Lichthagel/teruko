import { builder } from "../builder.js";

export const maintenanceQuery = builder.objectRef<object>("MaintenanceQuery").implement({
  fields: () => ({}),
});

builder.queryField("maintenance", t => t.field({
  type: maintenanceQuery,
  resolve: () => ({}),
}));
