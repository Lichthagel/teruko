import type { NoSerialize } from "@qwik.dev/core";
import { component$, noSerialize, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import { routeLoader$, useLocation, useNavigate } from "@qwik.dev/router";
import styles from "client-css/m/imagepage.module.css";
import status from "client-css/m/status.module.css";
import { createUrqlClient, urqlClient } from "client-graphql";
import { Image, loadNextImages } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import { Icon } from "../../icon";

export const useImage = routeLoader$(async ({ params, url, status }) => {
  const id = Number(params.id);
  if (Number.isSafeInteger(id) && id > 0 && id <= 2147483647) {
    const result = await createUrqlClient(new URL("/graphql", url).href).query(Image, { id }).toPromise();
    if (result.error)
      throw result.error;
    if (result.data?.image)
      return result.data.image;
  }
  status(404);
  return null;
});

export const head = ({ resolveValue }: import("@qwik.dev/router").DocumentHeadProps) => {
  const image = resolveValue(useImage);
  return {
    title: image?.title
      ? `${image.title} - てる子`
      : "てる子",
  };
};

export default component$(() => {
  const image = useImage();
  const location = useLocation();
  const navigate = useNavigate();
  const controller = useSignal<NoSerialize<ReturnType<typeof createImageNavigation>>>();
  const progress = useSignal<ReturnType<ReturnType<typeof createImageNavigation>["getState"]>>();
  const picture = useSignal<HTMLImageElement>();

  useVisibleTask$(({ cleanup }) => {
    const navigation = createImageNavigation(
      () => Number(location.params.id),
      (id) => {
        const path = `/${id}`;
        // Keep the gallery snapshot on this entry while the router loads the next image.
        window.history.replaceState(window.history.state, "", path);
        return navigate(path, { type: "popstate", scroll: false });
      },
      loadNextImages(urqlClient),
    );
    controller.value = noSerialize(navigation);
    const update = () => {
      progress.value = navigation.getState();
    };
    const unsubscribe = navigation.subscribe(update);
    update();
    window.addEventListener("keydown", navigation.keydown);
    cleanup(() => {
      window.removeEventListener("keydown", navigation.keydown);
      unsubscribe();
      navigation.dispose();
    });
  }, { strategy: "document-ready" });

  useVisibleTask$(({ track }) => {
    const id = track(image)?.id;
    const element = track(picture);
    const navigation = track(controller);
    if (id && element?.complete)
      navigation?.imageLoaded(id, element);
  });

  const current = image.value;
  if (!current)
    return <main class="container"><h1>Not Found</h1></main>;
  const extension = current.filename.split(".").pop();
  const downloads = [
    { format: "original", label: extension ?? "Original" },
    ...(extension === "avif"
      ? []
      : [
          { format: "avif", label: "avif" },
        ]),
    { format: "webp", label: "webp" },
  ];
  return (
    <main>
      <div class={styles.viewer} data-image-id={current.id} aria-busy={progress.value ? progress.value.loading : undefined}>
        <div class={styles["image-action"]}>
          <img
            ref={picture}
            alt={current.title ?? current.filename}
            class={styles.image}
            height={current.height}
            width={current.width}
            src={`/img/${encodeURIComponent(current.filename)}`}
            onLoad$={(_, element) => controller.value?.imageLoaded(current.id, element)}
            onError$={() => controller.value?.imageSettled(current.id)}
          />
          {progress.value?.canNext && <button class={styles["image-next"]} type="button" aria-label="Next image" data-direction="next" onClick$={() => controller.value?.next()} />}
        </div>
        {progress.value?.canPrevious && <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick$={() => controller.value?.previous()}><Icon name="left" /></button>}
        {progress.value?.canNext && <button type="button" aria-label="Next image" data-direction="next" data-side-control="next" onClick$={() => controller.value?.next()}><Icon name="right" /></button>}
        <span role="status">{progress.value?.error}</span>
      </div>
      <div class="container">
        <div class={styles["meta-container"]}>
          <div class={styles["meta-title"]}>
            <h1>{current.title || "No title"}</h1>
            <span>
              {"Source: "}
              <a href={current.source ?? undefined} target="_blank" rel="noopener noreferrer">{current.source}</a>
            </span>
          </div>
          <div class={styles["meta-rest"]}>
            <div class={styles["meta-dates"]}>
              <div>
                <span>Created At: </span>
                {new Date(current.createdAt).toLocaleString()}
              </div>
              <div>
                <span>Updated At: </span>
                {new Date(current.updatedAt).toLocaleString()}
              </div>
            </div>
            {downloads.map(({ format, label }) => (
              <a key={format} class={styles["meta-dlicon"]} href={`/${current.id}/${format}`} target="_blank">
                <svg class={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
                </svg>
                <span>{label}</span>
              </a>
            ))}
          </div>
        </div>
        <div class={styles.tags}>
          {current.tags?.map(tag => (
            <button key={tag.slug} class={styles["tag-chip"]} style={{ backgroundColor: tag.category?.color ?? undefined }} type="button" onClick$={() => navigate(`/?tag=${encodeURIComponent(tag.slug)}`)}>
              <span>{tag.slug}</span>
              {tag.approved && <Icon name="approved" size={16} />}
            </button>
          ))}
        </div>
      </div>
      <div class={[status.bar, (progress.value?.loading || progress.value?.pendingImageId === Number(current.id)) && status.busy]} />
    </main>
  );
});
