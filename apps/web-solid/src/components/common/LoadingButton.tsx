import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import styles from "client-css/m/form.module.scss";
import { omit } from "solid-js";

type LoadingButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  loadingLabel?: string;
  children: JSX.Element;
};

const LoadingButton: Component<LoadingButtonProps> = (props) => {
  const rest = omit(props, "class", "loading", "loadingLabel", "children", "type", "disabled", "aria-label");
  return (
    <button
      {...rest}
      class={`${styles.buttonPrimary} ${props.class ?? ""}`}
      type={props.type ?? "button"}
      disabled={props.disabled || props.loading}
      aria-busy={props.loading ? "true" : "false"}
      aria-label={props.loading
        ? props.loadingLabel ?? "Loading"
        : props["aria-label"]}
    >
      {props.children}
    </button>
  );
};

export default LoadingButton;
