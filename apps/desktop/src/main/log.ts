import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";

import { app } from "electron";

// One older file is kept, so the logs never grow past about 2 MB.
const MAX_BYTES = 1_000_000;

let file: string | undefined;

/** Appends a line to `logs/main.log` in the app's data folder, where staff can find it after a failure. */
export function log(message: string) {
  console.log(message);
  try {
    if (!file) {
      mkdirSync(app.getPath("logs"), { recursive: true });
      file = join(app.getPath("logs"), "main.log");
    }
    if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES) {
      renameSync(file, `${file}.1`);
    }
    appendFileSync(file, `${new Date().toISOString()} ${message}\n`);
  } catch {
    // A full or read-only disk must not stop the app.
  }
}
