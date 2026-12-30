<script lang="ts">
  import type { LucideIcon } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import styles from "client-css/m/button.module.css";

  const { children, icon, class: className, ...restProps }: { children?: Snippet; icon?: LucideIcon } & HTMLButtonAttributes = $props();
</script>

<button class={[styles.button, className]} type="button" {...restProps}>
  {#if icon}
    {const Icon = $derived(icon);}
    <Icon />
  {/if}

  {@render children?.()}
</button>
