import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const workspacePath = fileURLToPath(new URL("../..", import.meta.url));

const apps = [
  {
    args: [".output/server/index.mjs"],
    cwd: "apps/web-nuxt",
    port: 3100,
  },
  {
    args: ["server.ts"],
    cwd: "apps/web-solid",
    port: 3101,
  },
  {
    args: ["build/index.js"],
    cwd: "apps/web-svelte",
    port: 3102,
  },
  {
    args: [".output/server/index.mjs"],
    cwd: "apps/web-tanstack-react",
    port: 3103,
  },
] as const;

const run = (args: string[], imageFolder: string) => {
  execFileSync("bun", args, {
    cwd: workspacePath,
    env: { ...process.env, IMG_FOLDER: imageFolder },
    stdio: "inherit",
  });
};

const waitForServer = async (port: number, server: ReturnType<typeof spawn>) => {
  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 180_000;

  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Server on port ${port} exited with code ${server.exitCode}`);
    }

    try {
      await fetch(url);
      return;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  throw new Error(`Timed out waiting for ${url}`);
};

const globalSetup = async () => {
  const imageFolder = await mkdtemp(path.join(tmpdir(), "teruko-e2e-"));
  const servers: ReturnType<typeof spawn>[] = [];
  const stop = async () => {
    try {
      await Promise.all(servers.map(async (server) => {
        if (!server.pid || server.exitCode !== null || server.signalCode !== null) {
          return;
        }
        const exited = once(server, "exit");
        try {
          process.kill(-server.pid, "SIGTERM");
        } catch {
          server.kill();
        }
        await exited;
      }));
    } finally {
      await rm(imageFolder, { recursive: true, force: true });
    }
  };

  try {
    if (process.env.SKIP_E2E_DB_SETUP !== "1") {
      run([
        "run",
        "--bun",
        "--cwd",
        "packages/server-db",
        "drizzle-kit",
        "migrate",
      ], imageFolder);
      run([
        "run",
        "--cwd",
        "packages/server-db",
        "seed",
      ], imageFolder);
    }
    run([
      "run",
      "--cwd",
      "packages/server-db",
      "create-sample-images",
    ], imageFolder);

    await Promise.all(apps.map(({ args, cwd, port }) => {
      const server = spawn("bun", args, {
        cwd: path.join(workspacePath, cwd),
        detached: true,
        env: {
          ...process.env,
          HOST: "127.0.0.1",
          IMG_FOLDER: imageFolder,
          NITRO_HOST: "127.0.0.1",
          PORT: String(port),
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      servers.push(server);
      server.stdout?.on("data", chunk => process.stdout.write(`[e2e:${port}] ${chunk}`));
      server.stderr?.on("data", chunk => process.stderr.write(`[e2e:${port}] ${chunk}`));
      return Promise.race([
        waitForServer(port, server),
        once(server, "error"),
      ]);
    }));
  } catch (error) {
    await stop();
    throw error;
  }

  return stop;
};

export default globalSetup;
