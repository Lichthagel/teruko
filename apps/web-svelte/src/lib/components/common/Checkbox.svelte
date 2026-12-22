<script lang="ts">
  import styles from "client-css/m/checkbox.module.css";

  let {
    checked = $bindable(),
    label,
  }: {
    checked: boolean | undefined;
    label: string;
  } = $props();
</script>

<label class={styles.checkbox}>
  <input type="checkbox" bind:checked={checked} />
  <span class={styles.checkmark}></span>
  <span>{label}</span>
</label>
