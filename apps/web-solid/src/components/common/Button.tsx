import type { LucideIcon } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import { Dynamic } from "@solidjs/web";
import styles from "client-css/m/button.module.scss";
import { omit } from "solid-js";

export type ButtonProps = {
  children?: JSX.Element;
  icon?: LucideIcon;
} & JSX.ButtonHTMLAttributes<HTMLButtonElement>;

const Button: Component<ButtonProps> = (props) => {
  const restProps = omit(props, "class", "icon", "children");

  return (
    <button class={`${styles.button} ${props.class}`} type="button" {...restProps}>
      {props.icon && <Dynamic component={props.icon} />}
      {props.children}
    </button>
  );
};

export default Button;
