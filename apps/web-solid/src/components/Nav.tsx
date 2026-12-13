import { Plus } from "@lucide/solid";
import { useIsRouting } from "@solidjs/router";
import styles from "client-css/m/nav.module.css";

const Nav = () => {
  const isRouting = useIsRouting();

  return (
    <div class={styles.bar}>
      <div class={`container ${styles.content}`}>
        <div class={styles.left}>
          <a class={styles.button} href="/">てる子</a>
          <span role="status">
            {isRouting()
              ? "Loading…"
              : ""}
          </span>
        </div>
        <div>
          <a class={`${styles.button} ${styles.square}`} href="/new">
            <Plus />
          </a>
        </div>
      </div>
    </div>
  );
};

export default Nav;
