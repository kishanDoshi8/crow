#!/usr/bin/env node
// PostToolUse (Edit|Write): runs `eslint --fix` on an edited apps/web/src
// TS/TSX file and reports what it couldn't fix back to Claude.
// Skips silently when dependencies aren't installed (no `npx` download).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

let input = "";
for await (const chunk of process.stdin) input += chunk;

let event;
try {
	event = JSON.parse(input);
} catch {
	process.exit(0);
}

const filePath = event?.tool_input?.file_path;
if (typeof filePath !== "string" || !filePath) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
const abs = path.resolve(root, filePath);
const webDir = path.join(root, "apps/web");
const rel = path.relative(webDir, abs).split(path.sep).join("/");

if (!/^src\/.+\.tsx?$/.test(rel) || !existsSync(abs)) process.exit(0);

const bin = [path.join(webDir, "node_modules/.bin/eslint"), path.join(root, "node_modules/.bin/eslint")].find(
	existsSync,
);
if (!bin) process.exit(0);

const res = spawnSync(bin, ["--fix", rel], { cwd: webDir, encoding: "utf8" });
if (res.status === 1) {
	process.stderr.write(`ESLint left problems in apps/web/${rel} (CI runs lint):\n${res.stdout.trim()}\n`);
	process.exit(2);
}
process.exit(0);
