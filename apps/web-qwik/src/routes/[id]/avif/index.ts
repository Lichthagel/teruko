import { download } from "../../../server/download";

export const onGet = download("avif");
export const onHead = onGet;
