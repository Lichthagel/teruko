import type { TagEditResult } from "client-graphql/snippets";
import { component$, useSignal } from "@qwik.dev/core";
import { urqlClient } from "client-graphql";
import { TagEdit, UpdateTag } from "client-graphql/snippets";

export const TagEditor = component$<{ slug: string }>(({ slug }) => {
  const dialog = useSignal<HTMLDialogElement>();
  const data = useSignal<TagEditResult>();
  const error = useSignal("");
  const busy = useSignal(false);

  return (
    <>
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
        Edit
      </button>
      <dialog ref={dialog} aria-label={`Edit ${slug}`}>
        <form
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
            if (!result.error)
              dialog.value?.close();
          }}
        >
          {data.value && (
            <>
              <label>
                Tag
                <input name="slug" value={slug} required />
              </label>
              <label>
                Category
                <select name="category">
                  <option value="">None</option>
                  {data.value.tagCategories.map(category => <option key={category.slug} value={category.slug} selected={category.slug === data.value?.tag?.category?.slug}>{category.slug}</option>)}
                </select>
              </label>
              <label>
                <input name="approved" type="checkbox" checked={data.value.tag?.approved} />
                {" "}
                Approved
              </label>
              <button type="submit" disabled={busy.value}>Save</button>
            </>
          )}
          {error.value && <p role="alert">{error.value}</p>}
          <button type="button" onClick$={() => dialog.value?.close()}>Close</button>
        </form>
      </dialog>
    </>
  );
});
