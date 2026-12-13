import { component$ } from "@qwik.dev/core";
import { Link } from "@qwik.dev/router";
import styles from "client-css/m/nav.module.css";
import Plus from "~icons/lucide/plus";

export const Nav = component$(() => (
  <nav class={styles.bar}>
    <div class={`container ${styles.content}`}>
      <div class={styles.left}>
        <Link class={styles.button} href="/">てる子</Link>
      </div>
      <Link class={`${styles.button} ${styles.square}`} href="/new" aria-label="New image">
        <Plus width="24" height="24" aria-hidden="true" />
      </Link>
    </div>
  </nav>
));
