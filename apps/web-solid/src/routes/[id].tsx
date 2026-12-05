import type { JSX } from "@solidjs/web";
import { Download } from "@lucide/solid";
import { Title } from "@solidjs/meta";
import { useNavigate, useParams } from "@solidjs/router";
import styles from "client-css/m/imagepage.module.scss";
import { urqlClient } from "client-graphql";
import { createImageNavigation } from "client-graphql/gallery-navigation";
import { Image } from "client-graphql/snippets";
import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js";
import TagChip from "../components/TagChip";
import { useQuery } from "../hooks/useQuery";

export default () => {
  const params = useParams();
  const navigate = useNavigate();
  const navigation = createImageNavigation(urqlClient, () => Number(params.id), id => navigate(`/${id}`, { scroll: false }));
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
        <button type="button" aria-label="Previous image" data-direction="previous" disabled={!navigationState().canPrevious} onClick={() => void navigation.previous()}>&lt;</button>
        <button type="button" aria-label="Next image" data-direction="next" disabled={!navigationState().canNext} onClick={() => void navigation.next()}>
          <Show when={image()}>
            {current => (
              <img alt={current().title ?? current().filename} class={styles.image} height={current().height} onLoad={scroll} src={`/img/${current().filename}`} width={current().width} />
            )}
          </Show>
        </button>
        <button type="button" aria-label="Next image" data-direction="next" disabled={!navigationState().canNext} onClick={() => void navigation.next()}>&gt;</button>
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
