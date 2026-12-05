import type { JSX } from "@solidjs/web";
import type { ImagesResult } from "client-graphql/snippets";
import { ChevronLeft, ChevronRight, Download } from "@lucide/solid";
import { Title } from "@solidjs/meta";
import { useNavigate, useParams } from "@solidjs/router";
import { createRequest } from "@urql/core";
import styles from "client-css/m/imagepage.module.scss";
import { urqlClient } from "client-graphql";
import { Image, Images } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js";
import TagChip from "../components/TagChip";
import { useQuery } from "../hooks/useQuery";

export default () => {
  const params = useParams();
  const navigate = useNavigate();
  type Edge = ImagesResult["images"]["edges"][number];
  const navigation = createImageNavigation<Edge>(
    () => Number(params.id),
    id => navigate(`/${id}`, { replace: true, scroll: false }),
    async ({ tags, sort, page }) => {
      const cursor = page.edges.at(-1)?.cursor;
      if (!cursor) {
        throw new Error("Unable to load the next image.");
      }
      const oldest = sort === "OLDEST";
      const result = await urqlClient.executeQuery(createRequest(Images, {
        tags,
        after: oldest ? null : cursor,
        before: oldest ? cursor : null,
        first: oldest ? null : 20,
        last: oldest ? 20 : null,
        random: sort === "RANDOM",
      }), {
        requestPolicy: sort === "RANDOM"
          ? "network-only"
          : "cache-first",
      }).toPromise();
      if (result.error) {
        throw result.error;
      }
      if (!result.data) {
        throw new Error("Unable to load the next image.");
      }
      return {
        edges: result.data.images.edges,
        hasNextPage: oldest ? result.data.images.pageInfo.hasPreviousPage : result.data.images.pageInfo.hasNextPage,
      };
    },
  );
  const [progress, setProgress] = createSignal(navigation.getSnapshot());
  const navigationState = createMemo(() => navigation.getState(progress()));
  const unsubscribe = typeof window !== "undefined"
    ? navigation.subscribe(() => setProgress(navigation.getSnapshot()))
    : undefined;
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", navigation.keydown);
  }
  onCleanup(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", navigation.keydown);
    }
    unsubscribe?.();
    navigation.dispose();
  });

  const result = useQuery(Image, () => {
    const id = Number(params.id);
    return Number.isInteger(id) && id > 0
      ? { id }
      : undefined;
  });

  const image = createMemo(() => result().data?.image);
  const fileExt = createMemo(() => image()?.filename.split(".").pop());

  const scroll: JSX.EventHandler<HTMLImageElement, Event> = (e) => {
    (e.target as HTMLElement).scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  return (
    <>
      <Show when={image()?.title}>
        <Title>
          {`${image()?.title} - `}
          てる子
        </Title>
      </Show>

      <div
        class={styles.viewer}
        data-image-id={image()?.id}
        aria-busy={navigationState().loading
          ? "true"
          : "false"}
      >
        <Show when={navigationState().canPrevious}>
          <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick={() => void navigation.previous()}><ChevronLeft /></button>
        </Show>
        <Show
          when={navigationState().canNext}
          fallback={(
            <Show when={image()}>
              {current => (
                <img alt={current().title ?? current().filename} class={styles.image} height={current().height} onLoad={scroll} src={`/img/${current().filename}`} width={current().width} />
              )}
            </Show>
          )}
        >
          <button type="button" aria-label="Next image" data-direction="next" onClick={() => void navigation.next()}>
            <Show when={image()}>
              {current => (
                <img alt={current().title ?? current().filename} class={styles.image} height={current().height} onLoad={scroll} src={`/img/${current().filename}`} width={current().width} />
              )}
            </Show>
          </button>
        </Show>
        <Show when={navigationState().canNext}>
          <button type="button" aria-label="Next image" data-direction="next" data-side-control="next" onClick={() => void navigation.next()}><ChevronRight /></button>
        </Show>
        <span role="status">{navigationState().error}</span>
      </div>

      <Switch>
        <Match when={image()}>
          {image => (
            <div>
              <div class="container">
                <div class={styles["meta-container"]}>
                  <div class={styles["meta-title"]}>
                    <h1>
                      {image()?.title || "No title"}
                    </h1>

                    <span>
                      Source:
                      <a
                        href={image().source ?? undefined}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {image().source}
                      </a>
                    </span>
                  </div>

                  <div class={styles["meta-rest"]}>
                    <div class={styles["meta-dates"]}>
                      <div>
                        <span>Created At: </span>
                        {image().createdAt.toLocaleString()}
                      </div>
                      <div>
                        <span>Updated At: </span>
                        {image().updatedAt.toLocaleString()}
                      </div>
                    </div>

                    <a class={styles["meta-dlicon"]} href={`/${image().id}/original`} target="_blank">
                      <Download class={styles.icon} />
                      <span>
                        {fileExt()}
                      </span>
                    </a>

                    <Show when={!!fileExt() && fileExt() !== "avif"}>
                      <a class={styles["meta-dlicon"]} href={`/${image().id}/avif`} target="_blank">
                        <Download class={styles.icon} />
                        <span>
                          avif
                        </span>
                      </a>
                    </Show>

                    <a class={styles["meta-dlicon"]} href={`/${image().id}/webp`} target="_blank">
                      <Download class={styles.icon} />
                      <span>
                        webp
                      </span>
                    </a>
                  </div>
                </div>

                <div class={styles.tags}>
                  <For each={image().tags}>
                    {tag => (
                      <TagChip tag={tag} />
                    )}
                  </For>
                </div>
              </div>
            </div>
          )}
        </Match>
      </Switch>
    </>
  );
};
