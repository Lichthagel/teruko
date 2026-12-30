import { getThumbnail } from "server-storage/thumbnail";
import * as v from "valibot";

export default defineEventHandler((event) => {
  const { filename } = v.parse(v.object({
    filename: v.string(),
  }), event.context.params);
  return getThumbnail(decodeURIComponent(filename), toWebRequest(event));
});
