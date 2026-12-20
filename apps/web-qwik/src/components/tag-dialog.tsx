import type { QRL, Signal } from "@qwik.dev/core";
import type { UpdateTagResult } from "client-graphql/snippets";
import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import dialogStyles from "client-css/m/dialog.module.css";
import tagStyles from "client-css/m/tag.module.css";
import { TagEditSection } from "./tag-edit-section";

export const TagDialog = component$<{
  slug: string;
  open: Signal<boolean>;
  onUpdate$: QRL<(tag: UpdateTagResult["updateTag"]) => void>;
}>(({ slug, open, onUpdate$ }) => {
  const dialog = useSignal<HTMLDialogElement>();

  useVisibleTask$(({ track }) => {
    const visible = track(open);
    const element = track(dialog);
    if (visible && element && !element.open)
      element.showModal();
  }, { strategy: "document-ready" });

  return (
    <dialog class={[dialogStyles.dialog, tagStyles["tag-dialog"]]} ref={dialog} aria-label={`Edit ${slug}`} closedBy="any" onClose$={() => { open.value = false; }}>
      {open.value && (
        <TagEditSection
          slug={slug}
          onUpdate$={async (tag) => {
            dialog.value?.close();
            await onUpdate$(tag);
          }}
        />
      )}
    </dialog>
  );
});
