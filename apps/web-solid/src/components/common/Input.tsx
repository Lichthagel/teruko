import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import styles from "client-css/m/input.module.scss";
import { omit } from "solid-js";

export type InputProps = {
  value: string;
  setValue: (value: string) => void;
} & JSX.InputHTMLAttributes<HTMLInputElement>;

const Input: Component<InputProps> = (props) => {
  const restProps = omit(props, "value", "setValue");

  return (
    <div class={styles.container}>
      <input
        type="text"
        value={props.value}
        onInput={event => props.setValue(event.currentTarget.value)}
        {...restProps}
      />
    </div>
  );
};

export default Input;
