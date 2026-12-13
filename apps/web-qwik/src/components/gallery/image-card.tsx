import type { QRL } from "@qwik.dev/core";
import type { ImageExt } from "models";
import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import styles from "client-css/m/gallery.module.css";

export const ImageCard = component$<{
  image: ImageExt;
  onOpen$: QRL<(event: MouseEvent) => void>;
  onSelectTag$: QRL<(slug: string) => void>;
}>(({ image, onOpen$, onSelectTag$ }) => (
  <div class={styles.card}>
    <Link
      href={`/${image.id}`}
      onClick$={onOpen$}
    >
      <div class={styles["image-container"]}>
        <img alt={image.title ?? image.filename} height={image.height} width={image.width} src={`/img/${encodeURIComponent(image.filename)}`} />
        {image.title && <div>{image.title}</div>}
      </div>
    </Link>
    <div class={styles["tag-list"]}>
      {image.tags?.filter(tag => !tag.slug.startsWith("artist_")).map(tag => <button key={tag.slug} type="button" style={{ backgroundColor: tag.category?.color ?? "gray" }} onClick$={() => onSelectTag$(tag.slug)}>{tag.slug}</button>)}
    </div>
  </div>
));
