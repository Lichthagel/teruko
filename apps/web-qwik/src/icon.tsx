import { component$ } from "@qwik.dev/core";

const paths = {
  approved: "M12 2l2.9 2.9H19V9l3 3-3 3v4h-4.1L12 22l-2.9-3H5v-4l-3-3 3-3V4.9h4.1L12 2z M9 12l2 2 4-4",
  close: "m18 6-12 12M6 6l12 12",
  down: "m6 9 6 6 6-6",
  edit: "m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z",
  left: "m15 18-6-6 6-6",
  loading: "M21 12a9 9 0 1 1-9-9",
  reset: "M3 6h18M3 12h12M3 18h8m5-3 5 5m0-5-5 5",
  right: "m9 18 6-6-6-6",
  up: "m6 15 6-6 6 6",
};

export const Icon = component$<{ name: keyof typeof paths; size?: number; class?: string }>(props => (
  <svg class={props.class} width={props.size ?? 24} height={props.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={paths[props.name]} />
  </svg>
));
