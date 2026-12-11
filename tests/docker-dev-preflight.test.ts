import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// #12: a fresh clone running `docker compose up` without .env.local must
// get one clear instruction (copy .env.example) instead of a stack of
// Compose errors. The preflight lives in scripts/docker-dev.sh, which
// compose runs as the container command; env_file is optional so compose
// itself does not fail first.
const SCRIPT = join(process.cwd(), "scripts", "docker-dev.sh");

function runIn(dir: string): { status: number; output: string } {
  try {
    const output = execFileSync("sh", [SCRIPT], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, output };
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, output: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

describe("docker dev preflight (#12)", () => {
  it("missing .env.local prints the copy instruction and exits 1", () => {
    const dir = mkdtempSync(join(tmpdir(), "opendm-preflight-"));
    try {
      const { status, output } = runIn(dir);
      expect(status).toBe(1);
      expect(output).toContain("cp .env.example .env.local");
      expect(output).toContain("SUPABASE_SERVICE_ROLE_KEY");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.skipIf(process.platform === "win32")(
    "with .env.local present the script proceeds past the preflight",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "opendm-preflight-"));
      try {
        // A stub npm on PATH proves the preflight passed without
        // installing anything.
        const bin = join(dir, "bin");
        const { mkdirSync, writeFileSync, chmodSync } = require("node:fs") as typeof import("node:fs");
        mkdirSync(bin);
        writeFileSync(join(bin, "npm"), "#!/bin/sh\necho stub-npm \"$@\"\n");
        chmodSync(join(bin, "npm"), 0o755);
        // The script resolves .env.local relative to the working dir.
        writeFileSync(join(dir, ".env.local"), "NEXT_PUBLIC_SUPABASE_URL=x\n");
        const output = execFileSync("sh", [SCRIPT], {
          cwd: dir,
          encoding: "utf8",
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        });
        // Both steps must run, install first: a leading `exec` on the install
        // line would replace the shell and the dev server would never start
        // (maintainer review on the PR).
        const installAt = output.indexOf("stub-npm install");
        const devAt = output.indexOf("stub-npm run dev");
        expect(installAt).toBeGreaterThanOrEqual(0);
        expect(devAt).toBeGreaterThan(installAt);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("compose env_file is optional and the entrypoint is the preflight script", () => {
    const compose = readFileSync(join(process.cwd(), "docker-compose.yml"), "utf8");
    expect(compose).toContain("required: false");
    expect(compose).toContain("sh scripts/docker-dev.sh");
    expect(existsSync(SCRIPT)).toBe(true);
  });
});
