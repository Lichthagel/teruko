import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { apps } from "./apps";

const workspacePath = fileURLToPath(new URL("../..", import.meta.url));

const run = (args: string[]) => {
  execFileSync("bun", args, {
    cwd: workspacePath,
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
  if (process.env.SKIP_E2E_DB_SETUP !== "1") {
    run([
      "run",
      "--bun",
      "--cwd",
      "packages/server-db",
      "drizzle-kit",
      "migrate",
    ]);
    run([
      "run",
      "--cwd",
      "packages/server-db",
      "seed",
    ]);
  }

  const servers = apps.map(({ args, name, port }) => {
    const server = spawn("bun", args, {
      cwd: path.join(workspacePath, "apps", name),
      detached: true,
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        IMG_FOLDER: process.env.IMG_FOLDER ?? path.join(workspacePath, "data"),
        NITRO_HOST: "127.0.0.1",
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    server.stdout?.on("data", chunk => process.stdout.write(`[e2e:${port}] ${chunk}`));
    server.stderr?.on("data", chunk => process.stderr.write(`[e2e:${port}] ${chunk}`));
    return server;
  });

  try {
    await Promise.all(apps.map(({ port }, index) => waitForServer(port, servers[index]!)));
  } catch (error) {
    for (const server of servers) {
      server.kill();
    }
    throw error;
  }

  return async () => {
    for (const server of servers) {
      if (server.pid) {
        try {
          process.kill(-server.pid, "SIGTERM");
        } catch {
          server.kill();
        }
      }
    }
  };
};

export default globalSetup;
