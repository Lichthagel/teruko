import { component$ } from "@qwik.dev/core";
import styles from "client-css/m/status.module.css";

export const StatusBar = component$<{ loading?: boolean; error?: boolean }>(({ loading, error }) => (
  <div class={[styles.bar, loading && styles.busy, error && styles.error]} />
));
