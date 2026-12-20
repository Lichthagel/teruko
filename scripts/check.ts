import { realpathSync } from "node:fs";
import { delimiter, join } from "node:path";
import process from "node:process";

const bunPath = realpathSync(process.execPath);
// Bun's root config adds a Node shim; the content mappers need real Node.
const path = (process.env.PATH ?? "").split(delimiter).filter((directory) => {
  try {
    return realpathSync(join(directory, "node")) !== bunPath;
  } catch {
    return true;
  }
}).join(delimiter);

const args = [
  "turbo",
  "run",
  "check",
  "check:native",
  "--continue=dependencies-successful",
  ...process.argv.slice(2),
];

const check = Bun.spawn(args, {
  env: { ...process.env, PATH: path },
  stdin: "inherit",
  stdout: "inherit",
  stderr: "inherit",
});

process.exit(await check.exited);
