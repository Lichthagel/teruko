import type { Server } from "node:http";

export const serve: (options?: { host?: string; port?: number }) => Server;
