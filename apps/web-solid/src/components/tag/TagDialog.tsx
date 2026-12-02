import type { Component } from "solid-js";
import styles from "client-css/m/tag.module.scss";
import { setTags } from "../../utils/filters";
import Dialog from "../common/Dialog";
import TagEditSection from "./TagEditSection";

const TagDialog: Component<{
  open?: boolean;
  setOpen?: (value: boolean) => void;
  slug: string;
}> = (props) => {
  const afterUpdate = (newSlug?: string) => {
    props.setOpen?.(false);
    if (newSlug) {
      const slug = props.slug;
      setTags((prev) => {
        const idx = prev.findIndex(el => el === slug);
        if (idx >= 0) {
          return prev.toSpliced(idx, 1, newSlug);
        }
        return prev;
      });
    }
  };

  return (
    <Dialog open={props.open} setOpen={props.setOpen} class={styles["tag-dialog"]}>
      <TagEditSection slug={props.slug} afterUpdate={afterUpdate} />
    </Dialog>
  );
};

export default TagDialog;
