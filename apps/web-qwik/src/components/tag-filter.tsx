import type { QRL } from "@qwik.dev/core";
import type { TagResult, UpdateTagResult } from "client-graphql/snippets";
import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import filters from "client-css/m/filters.module.css";
import { urqlClient } from "client-graphql";
import { Tag } from "client-graphql/snippets";
import BadgeCheck from "~icons/lucide/badge-check";
import Pencil from "~icons/lucide/pencil";
import X from "~icons/lucide/x";
import { TagDialog } from "./tag-dialog";

export const TagFilter = component$<{
  slug: string;
  onRemove$: QRL<() => void>;
  onUpdate$: QRL<(tag: UpdateTagResult["updateTag"]) => void>;
}>(({ slug, onRemove$, onUpdate$ }) => {
  const editing = useSignal(false);
  const tag = useSignal<TagResult["tag"]>();

  useVisibleTask$(({ cleanup }) => {
    const subscription = urqlClient.query(Tag, { slug }).subscribe((result) => {
      tag.value = result.data?.tag;
    });
    cleanup(() => subscription.unsubscribe());
  });

  return (
    <>
      <div class={filters["tag-query"]} style={{ backgroundColor: tag.value?.category?.color ?? undefined }}>
        <span>{slug}</span>
        {tag.value?.approved && <BadgeCheck aria-hidden="true" width="16" height="16" />}
        <button
          type="button"
          aria-label={`Edit ${slug}`}
          onClick$={() => { editing.value = true; }}
        >
          <Pencil aria-hidden="true" width="24" height="24" />
        </button>
        <button type="button" aria-label={`Remove ${slug}`} onClick$={onRemove$}><X aria-hidden="true" width="24" height="24" /></button>
      </div>
      <TagDialog slug={slug} open={editing} onUpdate$={onUpdate$} />
    </>
  );
});
