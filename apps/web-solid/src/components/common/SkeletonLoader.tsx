import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import styles from "client-css/m/loader.module.scss";
import { omit } from "solid-js";

const SkeletonLoader: Component<JSX.HTMLAttributes<HTMLDivElement>> = (props) => {
  const restProps = omit(props, "class");

  return <div class={`${styles.skeleton} ${props.class}`} {...restProps} />;
};

export default SkeletonLoader;
