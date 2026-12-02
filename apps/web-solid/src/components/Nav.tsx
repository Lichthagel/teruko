import { Plus, User } from "@lucide/solid";
import styles from "client-css/m/nav.module.scss";

const Nav = () => {
  return (
    <div class={styles.bar}>
      <div class={`container ${styles.content}`}>
        <div class={styles.left}>
          <a class={styles.button} href="/">てる子</a>
        </div>
        <div>
          <a class={`${styles.button} ${styles.square}`} href="/account" aria-label="Account" title="Account">
            <User size={20} />
          </a>
          <a class={`${styles.button} ${styles.square}`} href="/new">
            <Plus />
          </a>
        </div>
      </div>
    </div>
  );
};

export default Nav;
