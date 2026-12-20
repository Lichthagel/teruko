import urql from "@urql/vue";

import { createUrqlOptions } from "client-graphql";
import { defineNuxtPlugin } from "nuxt/app";

export default defineNuxtPlugin((nuxtApp): void => {
  nuxtApp.vueApp.use(urql, createUrqlOptions("/graphql"));
});
