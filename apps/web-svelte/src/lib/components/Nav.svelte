<script lang="ts">
  import { resolve } from "$app/paths";
  import { Plus } from "@lucide/svelte";
  import styles from "client-css/m/nav.module.css";
</script>

<div class={styles.bar}>
  <div class="container {styles.content}">
    <div class={styles.left}>
      <a class={styles.button} href={resolve("/")}>てる子</a>
    </div>
    <div>
      <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- /new has no dedicated SvelteKit route yet. -->
      <a class="{styles.button} {styles.square}" href={`${resolve("/")}new`}>
        <Plus />
      </a>
    </div>
  </div>
</div>
