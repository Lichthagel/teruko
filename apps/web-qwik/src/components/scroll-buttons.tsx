import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import styles from "client-css/m/scrollbuttons.module.css";
import ChevronDown from "~icons/lucide/chevron-down";
import ChevronUp from "~icons/lucide/chevron-up";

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
      <button class={!top.value && styles.hidden} type="button" aria-label="Scroll to top" onClick$={() => window.scrollTo({ behavior: "smooth", top: 0 })}><ChevronUp aria-hidden="true" width="24" height="24" /></button>
      <button class={!bottom.value && styles.hidden} type="button" aria-label="Scroll to bottom" onClick$={() => window.scrollTo({ behavior: "smooth", top: document.body.scrollHeight })}><ChevronDown aria-hidden="true" width="24" height="24" /></button>
    </div>
  );
});
