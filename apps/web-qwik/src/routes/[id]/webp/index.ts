import { download } from "../../../server/download";

export const onGet = download("webp");
export const onHead = onGet;
