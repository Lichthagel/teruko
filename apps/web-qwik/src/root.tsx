import { component$ } from "@qwik.dev/core";
import { DocumentHeadTags, Link, RouterOutlet, useQwikRouter } from "@qwik.dev/router";
import styles from "client-css/m/nav.module.css";
import "client-css/global.css";

export default component$(() => {
  useQwikRouter();
  return (
    <>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="data:," />
        <DocumentHeadTags />
      </head>
      <body>
        <nav class={styles.bar}>
          <div class={`container ${styles.content}`}>
            <Link class={styles.button} href="/">てる子</Link>
            <Link class={`${styles.button} ${styles.square}`} href="/new" aria-label="New image">+</Link>
          </div>
        </nav>
        <RouterOutlet />
      </body>
    </>
  );
});
