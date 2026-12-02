import type { ParentProps } from "solid-js";
import { HydrationScript } from "@solidjs/web";

const Document = (props: ParentProps) => {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="data:," />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
};

export default Document;
