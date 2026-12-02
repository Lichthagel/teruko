import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import styles from "client-css/m/dialog.module.scss";
import { createEffect, createSignal, omit, Show } from "solid-js";

const Dialog: Component<{
  children?: JSX.Element;
  open?: boolean;
  setOpen?: (value: boolean) => void;
} & JSX.DialogHtmlAttributes<HTMLDialogElement>> = (props) => {
  const restProps = omit(props, "children", "open", "setOpen", "class");
  const [dialogRef, setDialogRef] = createSignal<HTMLDialogElement>();
  createEffect(() => props.open && dialogRef(), (dialog) => {
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  });

  return (
    <Show when={props.open}>
      <dialog class={`${props.class} ${styles.dialog}`} ref={element => setDialogRef(element)} closedby="any" onClose={() => props.setOpen?.(false)} {...restProps}>
        {props.children}
      </dialog>
    </Show>
  );
};

export default Dialog;
