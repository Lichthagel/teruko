import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import { BadgeCheck, Pencil, X } from "@lucide/solid";
import styles from "client-css/m/filters.module.scss";
import { Tag } from "client-graphql/snippets";
import { createSignal, Show } from "solid-js";
import { useQuery } from "../../hooks/useQuery";
import { setTags } from "../../utils/filters";
import { StatusBar } from "../status/StatusBar";
import TagDialog from "../tag/TagDialog";

export const TagQuery: Component<{ tag: string }> = (props) => {
  const [dialogOpen, setDialogOpen] = createSignal(false);

  const result = useQuery(Tag, () => ({ slug: props.tag }));

  const removeTag: JSX.EventHandlerUnion<HTMLButtonElement, Event> = (event) => {
    event.preventDefault();
    const tag = props.tag;
    setTags(prev => prev.filter(t => t !== tag));
  };

  return (
    <>
      <div
        class={styles["tag-query"]}
        style={{ "background-color": result().data?.tag.category?.color ?? undefined }}
      >
        <span>{props.tag}</span>
        <Show when={result().data?.tag.approved}>
          <BadgeCheck size={16} />
        </Show>
        <button
          onClick={(e) => {
            e.preventDefault();
            setDialogOpen(true);
          }}
          type="button"
        >
          <Pencil />
        </button>
        <button
          onClick={removeTag}
          type="button"
        >
          <X />
        </button>
      </div>

      <TagDialog open={dialogOpen()} setOpen={setDialogOpen} slug={props.tag} />

      <StatusBar error={!!result().error} fetching={result().fetching} />
    </>
  );
};
