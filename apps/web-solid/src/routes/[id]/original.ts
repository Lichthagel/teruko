import { defineDownloadRequestHandler } from "../../utils/downloadRequestHandler";

export const GET = defineDownloadRequestHandler(
  filepath => Bun.file(filepath),
);
