import { ChevronLeft, ChevronRight, Download } from "@lucide/solid";
import { Title } from "@solidjs/meta";
import { useNavigate, useParams } from "@solidjs/router";
import styles from "client-css/m/imagepage.module.css";
import { urqlClient } from "client-graphql";
import { Image, loadNextImages } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js";
import { StatusBar } from "../components/status/StatusBar";
import TagChip from "../components/TagChip";
import { useQuery } from "../hooks/useQuery";

export default () => {
  const params = useParams();
  const navigate = useNavigate();
  const navigation = createImageNavigation(
    () => Number(params.id),
    id => navigate(`/${id}`, { replace: true, scroll: false }),
    loadNextImages(urqlClient),
  );
  const [progress, setProgress] = createSignal(navigation.getSnapshot());
  const navigationState = createMemo(() => navigation.getState(progress()));
  if (typeof window !== "undefined") {
    // Solid pushes the detail history entry at the end of the render flush.
    let unsubscribe: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      unsubscribe = navigation.subscribe(() => setProgress(navigation.getSnapshot()));
      setProgress(navigation.getSnapshot());
    });
    window.addEventListener("keydown", navigation.keydown);
    onCleanup(() => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", navigation.keydown);
      unsubscribe?.();
      navigation.dispose();
    });
  }

  const result = useQuery(Image, () => {
    const id = Number(params.id);
    return Number.isInteger(id) && id > 0
      ? { id }
      : undefined;
  });

  const image = createMemo(() => result().data?.image);
  const fileExt = createMemo(() => image()?.filename.split(".").pop());
  const loadingImageId = () => result().fetching
    ? params.id
    : image()?.id;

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
        <div class={styles["image-action"]}>
          <Show when={image()}>
            {current => (
              <img
                alt={current().title ?? current().filename}
                class={styles.image}
                height={current().height}
                onLoad={event => navigation.imageLoaded(current().id, event.currentTarget)}
                onError={() => navigation.imageSettled(current().id)}
                src={`/img/${current().filename}`}
                width={current().width}
              />
            )}
          </Show>
          <Show when={navigationState().canNext}>
            <button class={styles["image-next"]} type="button" aria-label="Next image" data-direction="next" onClick={() => void navigation.next()} />
          </Show>
        </div>
        <Show when={navigationState().canPrevious}>
          <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick={() => void navigation.previous()}><ChevronLeft /></button>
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
      <StatusBar fetching={navigationState().loading || navigation.isImageLoading(loadingImageId(), progress())} />
    </>
  );
};
