import type { ImageExt } from "models";
import { component$ } from "@qwik.dev/core";
import { useNavigate } from "@qwik.dev/router";
import styles from "client-css/m/imagepage.module.css";
import BadgeCheck from "~icons/lucide/badge-check";
import Download from "~icons/lucide/download";

export const ImageMetadata = component$<{ image: ImageExt }>(({ image: current }) => {
  const navigate = useNavigate();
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
              <Download class={styles.icon} width="24" height="24" aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
        </div>
      </div>
      <div class={styles.tags}>
        {current.tags?.map(tag => (
          <button key={tag.slug} class={styles["tag-chip"]} style={{ backgroundColor: tag.category?.color ?? undefined }} type="button" onClick$={() => navigate(`/?tag=${encodeURIComponent(tag.slug)}`)}>
            <span>{tag.slug}</span>
            {tag.approved && <BadgeCheck aria-hidden="true" width="16" height="16" />}
          </button>
        ))}
      </div>
    </div>
  );
});
