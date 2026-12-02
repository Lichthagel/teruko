import type { Component } from "solid-js";
import styles from "client-css/m/status.module.scss";

export const StatusBar: Component<{
  error?: boolean;
  fetching?: boolean;
}> = (props) => {
  return (
    <div
      class={[styles.bar, props.fetching && styles.busy, props.error && styles.error]}
    />
  );
};
