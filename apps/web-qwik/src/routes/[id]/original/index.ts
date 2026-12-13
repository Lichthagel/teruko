import { download } from "../../../server/download";

export const onGet = download();
export const onHead = onGet;
