import type { ImageExt } from "models";
import type { Component } from "solid-js";
import styles from "client-css/m/gallery.module.css";
import { For, Show } from "solid-js";
import { setTags } from "../../utils/filters";

export const ImageCard: Component<{ image: ImageExt; onOpen: (event: MouseEvent) => void }> = (props) => {
  const onTagClick = (slug: string) => {
    setTags([slug]);
  };

  return (
    <div class={styles.card}>
      <a href={`/${props.image.id}`} onClick={event => props.onOpen(event)}>
        <div class={styles["image-container"]}>
          <img
            alt={props.image.title ?? props.image.filename}
            height={props.image.height}
            loading="lazy"
            src={`/thumb/${encodeURIComponent(props.image.filename)}`}
            width={props.image.width}
          />

          <Show when={!!props.image.title}>
            <div>{props.image.title}</div>
          </Show>
        </div>
      </a>
      <div class={styles["tag-list"]}>
        <For each={(props.image.tags ?? []).filter(tag => !tag.slug.startsWith("artist_"))}>
          {tag => (
            <button
              onClick={() => onTagClick(tag.slug)}
              style={{ "background-color": tag.category?.color ?? "gray" }}
              type="button"
            >
              {tag.slug}
            </button>
          )}
        </For>
      </div>
    </div>

  );
};
