import { getPixivMetadata } from "services/pixiv";
import { CREATE_IMAGE, IMAGE_BY_FILENAME, TERUKO_BASE_URL, TERUKO_BASIC_AUTH } from "./constants";
import { GMfetch } from "./utils";

const headers = {
  "Apollo-Require-Preflight": "true",
  ...(TERUKO_BASIC_AUTH
    ? { Authorization: `Basic ${TERUKO_BASIC_AUTH}` }
    : {}),
};

const request = async <T>(data: string | FormData): Promise<T | undefined> => {
  const res = await GMfetch(`${TERUKO_BASE_URL}/graphql`, {
    method: "POST",
    data,
    headers: typeof data === "string"
      ? { ...headers, "Content-Type": "application/json" }
      : headers,
  });
  const result = JSON.parse(res.responseText) as { data?: T; errors?: { message: string }[] };
  const error = result.errors?.[0];
  if (error) {
    throw new Error(error.message);
  }
  return result.data;
};

export const findImage = async (filename: string) => {
  const data = await request<{ imageByFilename: { id: string } | null }>(JSON.stringify({
    query: IMAGE_BY_FILENAME,
    variables: { filename },
  }));
  if (!data) {
    throw new Error("Teruko returned no lookup result.");
  }
  return data.imageByFilename?.id;
};

export const uploadImage = async (url: string, filename: string, setProgress: (progress: string) => void) => {
  const beforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = true;
  };
  window.addEventListener("beforeunload", beforeUnload);

  try {
    const pixivId = filename.split("_p")[0];
    const meta = pixivId
      ? await getPixivMetadata(pixivId)
      : null;

    setProgress("Downloading image...");
    const res = await fetch(url, {
      headers: { Referer: location.origin },
    });
    if (!res.ok) {
      throw new Error(`Image download failed (HTTP ${res.status}).`);
    }
    const blob = await res.blob();
    const file = new File([blob], filename, { type: blob.type });

    setProgress("Uploading to Teruko...");
    const formData = new FormData();
    formData.append("operations", JSON.stringify({
      query: CREATE_IMAGE,
      variables: {
        files: [null],
        title: meta?.title,
        source: meta?.source,
        tags: meta?.tags?.map(tag => tag.slug),
      },
    }));
    formData.append("map", JSON.stringify({
      0: ["variables.files.0"],
    }));
    formData.append("0", file);

    const data = await request<{ createImage: { id: string }[] }>(formData);
    const id = data?.createImage[0]?.id;
    if (!id) {
      throw new Error("Teruko returned no image ID.");
    }
    return id;
  } finally {
    window.removeEventListener("beforeunload", beforeUnload);
  }
};
