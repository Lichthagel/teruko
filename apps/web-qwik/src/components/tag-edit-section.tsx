import type { QRL } from "@qwik.dev/core";
import type { TagEditResult, UpdateTagResult } from "client-graphql/snippets";
import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import button from "client-css/m/button.module.css";
import checkbox from "client-css/m/checkbox.module.css";
import input from "client-css/m/input.module.css";
import loader from "client-css/m/loader.module.css";
import select from "client-css/m/select.module.css";
import styles from "client-css/m/tag.module.css";
import { urqlClient } from "client-graphql";
import { TagEdit, UpdateTag } from "client-graphql/snippets";
import Save from "~icons/lucide/save";

export const TagEditSection = component$<{
  slug: string;
  onUpdate$: QRL<(tag: UpdateTagResult["updateTag"]) => void>;
}>(({ slug, onUpdate$ }) => {
  const data = useSignal<TagEditResult>();
  const loading = useSignal(true);
  const error = useSignal("");
  const saving = useSignal(false);

  useVisibleTask$(({ cleanup }) => {
    const subscription = urqlClient.query(TagEdit, { slug }, { requestPolicy: "network-only" }).subscribe((result) => {
      data.value = result.data;
      error.value = result.error?.message ?? "";
      loading.value = false;
    });
    cleanup(() => subscription.unsubscribe());
  }, { strategy: "document-ready" });

  return (
    <>
      <h1>Meta</h1>
      {loading.value && <div class={loader.skeleton} role="status" aria-label="Loading tag details" />}
      {data.value && (
        <form
          class={styles.content}
          preventdefault:submit
          onSubmit$={async (_, form) => {
            if (saving.value)
              return;
            saving.value = true;
            error.value = "";
            try {
              const fields = new FormData(form);
              const result = await urqlClient.mutation(UpdateTag, {
                slug,
                newSlug: String(fields.get("slug")),
                category: String(fields.get("category") ?? "") || undefined,
                approved: fields.has("approved"),
              }).toPromise();
              error.value = result.error?.message ?? "";
              if (result.data?.updateTag)
                await onUpdate$(result.data.updateTag);
            } finally {
              saving.value = false;
            }
          }}
        >
          <div class={styles.row}>
            <div class={input.container}><input name="slug" aria-label="Tag" value={slug} required /></div>
            <div class={select.select}>
              <select name="category" aria-label="Category">
                {!data.value.tag?.category && <option value="" disabled selected>Select category</option>}
                {data.value.tagCategories.map(category => <option key={category.slug} value={category.slug} selected={category.slug === data.value?.tag?.category?.slug}>{category.slug}</option>)}
              </select>
            </div>
          </div>
          <div class={styles.row}>
            <label class={checkbox.checkbox}>
              <input name="approved" type="checkbox" checked={data.value.tag?.approved} />
              <span class={checkbox.checkmark} />
              <span>approved</span>
            </label>
            <button class={button.button} style={{ flexGrow: 0 }} type="submit" aria-label="Save" disabled={saving.value}>
              <Save width="24" height="24" aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
      {error.value && <p role="alert">{error.value}</p>}
    </>
  );
});
