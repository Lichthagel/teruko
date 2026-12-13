import type { QRL } from "@qwik.dev/core";
import type { TagEditResult, TagResult } from "client-graphql/snippets";
import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import button from "client-css/m/button.module.css";
import dialogStyles from "client-css/m/dialog.module.css";
import filters from "client-css/m/filters.module.css";
import input from "client-css/m/input.module.css";
import select from "client-css/m/select.module.css";
import tagStyles from "client-css/m/tag.module.css";
import { urqlClient } from "client-graphql";
import { Tag, TagEdit, UpdateTag } from "client-graphql/snippets";
import BadgeCheck from "~icons/lucide/badge-check";
import Pencil from "~icons/lucide/pencil";
import X from "~icons/lucide/x";

export const TagFilter = component$<{
  slug: string;
  onRemove$: QRL<() => void>;
  onRename$: QRL<(newSlug: string) => void>;
}>(({ slug, onRemove$, onRename$ }) => {
  const dialog = useSignal<HTMLDialogElement>();
  const data = useSignal<TagEditResult>();
  const error = useSignal("");
  const busy = useSignal(false);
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
          onClick$={async () => {
            data.value = undefined;
            error.value = "";
            dialog.value?.showModal();
            const result = await urqlClient.query(TagEdit, { slug }, { requestPolicy: "network-only" }).toPromise();
            data.value = result.data;
            error.value = result.error?.message ?? "";
          }}
        >
          <Pencil aria-hidden="true" width="24" height="24" />
        </button>
        <button type="button" aria-label={`Remove ${slug}`} onClick$={onRemove$}><X aria-hidden="true" width="24" height="24" /></button>
      </div>
      <dialog class={[dialogStyles.dialog, tagStyles["tag-dialog"]]} ref={dialog} aria-label={`Edit ${slug}`}>
        <form
          class={tagStyles.content}
          preventdefault:submit
          onSubmit$={async (_, form) => {
            if (busy.value)
              return;
            busy.value = true;
            const fields = new FormData(form);
            const result = await urqlClient.mutation(UpdateTag, {
              slug,
              newSlug: String(fields.get("slug")),
              category: String(fields.get("category")) || undefined,
              approved: fields.has("approved"),
            }).toPromise();
            busy.value = false;
            error.value = result.error?.message ?? "";
            if (result.data?.updateTag) {
              dialog.value?.close();
              if (result.data.updateTag.slug !== slug)
                await onRename$(result.data.updateTag.slug);
            }
          }}
        >
          {data.value && (
            <>
              <label>
                Tag
                <div class={input.container}><input name="slug" value={slug} required /></div>
              </label>
              <label>
                Category
                <div class={select.select}>
                  <select name="category">
                    {!data.value.tag?.category && <option value="" disabled selected>Select category</option>}
                    {data.value.tagCategories.map(category => <option key={category.slug} value={category.slug} selected={category.slug === data.value?.tag?.category?.slug}>{category.slug}</option>)}
                  </select>
                </div>
              </label>
              <label>
                <input name="approved" type="checkbox" checked={data.value.tag?.approved} />
                {" "}
                Approved
              </label>
              <button class={button.button} type="submit" disabled={busy.value}>Save</button>
            </>
          )}
          {error.value && <p role="alert">{error.value}</p>}
          <button class={button.button} type="button" onClick$={() => dialog.value?.close()}>Close</button>
        </form>
      </dialog>
    </>
  );
});
