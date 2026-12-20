import type { DocumentHeadProps } from "@qwik.dev/router";
import type { ImageResult } from "client-graphql/snippets";
import { component$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { Image } from "client-graphql/snippets";
import { execute } from "graphql";
import { schema } from "server-graphql";
import { ImageMetadata } from "../../components/image-detail/image-metadata";
import { ImageViewer } from "../../components/image-detail/image-viewer";
import { parseImageId } from "../../server/image-id";

export const useImage = routeLoader$(async ({ params, status }) => {
  const id = parseImageId(params.id);
  if (id !== undefined) {
    const result = await execute({
      schema,
      document: Image,
      variableValues: { id },
    });
    if (result.errors?.length)
      throw result.errors[0];
    const data = result.data as ImageResult | undefined;
    if (data?.image)
      return data.image;
  }
  status(404);
  return null;
});

export const head = ({ resolveValue }: DocumentHeadProps) => {
  const image = resolveValue(useImage);
  return {
    title: image?.title
      ? `${image.title} - てる子`
      : "てる子",
  };
};

export default component$(() => {
  const image = useImage();
  if (!image.value)
    return <main class="container"><h1>Not Found</h1></main>;

  return (
    <main>
      <ImageViewer image={image} />
      <ImageMetadata image={image.value} />
    </main>
  );
});
