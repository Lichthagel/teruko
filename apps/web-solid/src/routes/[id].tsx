import type { JSX } from "@solidjs/web";
import { Download } from "@lucide/solid";
import { Title } from "@solidjs/meta";
import { useParams } from "@solidjs/router";
import styles from "client-css/m/imagepage.module.scss";
import { Image } from "client-graphql/snippets";
import { createMemo, For, Match, Show, Switch } from "solid-js";
import TagChip from "../components/TagChip";
import { useQuery } from "../hooks/useQuery";

export default () => {
  const params = useParams();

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

      <Switch>
        <Match when={image()}>
          {image => (
            <div>
              <div class={styles.viewer}>
                <img
                  alt={image().title ?? image().filename}
                  class={styles.image}
                  height={image().height}
                  onLoad={scroll}
                  src={`/img/${image().filename}`}
                  style={{ "max-width": `min(100%, ${100 * image().width / image().height}dvh)` }}
                  width={image().width}
                />
              </div>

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
