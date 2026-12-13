import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import styles from "client-css/m/scrollbuttons.module.css";
import { Icon } from "./icon";

export const ScrollButtons = component$(() => {
  const top = useSignal(false);
  const bottom = useSignal(false);

  useVisibleTask$(({ cleanup }) => {
    const update = () => {
      top.value = window.scrollY > 50;
      bottom.value = window.scrollY + window.innerHeight < document.body.scrollHeight - 50;
    };
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    cleanup(() => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    });
  }, { strategy: "document-ready" });

  return (
    <div class={styles.buttons}>
      <button class={!top.value && styles.hidden} type="button" aria-label="Scroll to top" onClick$={() => window.scrollTo({ behavior: "smooth", top: 0 })}><Icon name="up" /></button>
      <button class={!bottom.value && styles.hidden} type="button" aria-label="Scroll to bottom" onClick$={() => window.scrollTo({ behavior: "smooth", top: document.body.scrollHeight })}><Icon name="down" /></button>
    </div>
  );
});
