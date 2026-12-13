import { Plus } from "@lucide/solid";
import { useIsRouting } from "@solidjs/router";
import styles from "client-css/m/nav.module.css";
import { StatusBar } from "./status/StatusBar";

const Nav = () => {
  const isRouting = useIsRouting();

  return (
    <div class={styles.bar}>
      <div class={`container ${styles.content}`}>
        <div class={styles.left}>
          <a class={styles.button} href="/">てる子</a>
        </div>
        <div>
          <a class={`${styles.button} ${styles.square}`} href="/new">
            <Plus />
          </a>
        </div>
      </div>
      <StatusBar fetching={isRouting()} />
    </div>
  );
};

export default Nav;
