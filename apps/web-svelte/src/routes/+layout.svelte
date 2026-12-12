<script lang="ts">
  import { setContextClient } from "@urql/svelte";
  import { urqlClient } from "client-graphql";
  import Nav from "#lib/components/Nav.svelte";
  import "client-css/global.css";

  type Props = {
    children?: import("svelte").Snippet;
  };

  const { children }: Props = $props();

  setContextClient(urqlClient);
</script>

<Nav />

{@render children?.()}
