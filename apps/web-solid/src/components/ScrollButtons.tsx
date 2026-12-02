import { ChevronDown, ChevronUp } from "@lucide/solid";
import styles from "client-css/m/scrollbuttons.module.scss";
import { createEffect, createSignal } from "solid-js";

const ScrollButtons = () => {
  const [showToTop, setShowToTop] = createSignal(false);
  const [showToBottom, setShowToBottom] = createSignal(false);

  createEffect(() => undefined, () => {
    const onScroll = () => {
      setShowToTop(window.scrollY > 50);
      setShowToBottom(window.scrollY + window.innerHeight < globalThis.document.body.scrollHeight - 50);
    };

    window.addEventListener("scroll", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  });

  return (
    <div class={styles.buttons}>
      <button
        class={showToTop()
          ? undefined
          : styles.hidden}
        onClick={() => window.scrollTo({ behavior: "smooth", top: 0 })}
      >
        <ChevronUp />
      </button>
      <button
        class={showToBottom()
          ? undefined
          : styles.hidden}
        onClick={() => {
          window.scrollTo({
            behavior: "smooth",
            top: globalThis.document.body.scrollHeight,
          });
        }}
      >
        <ChevronDown />
      </button>
    </div>
  );
};

export default ScrollButtons;
