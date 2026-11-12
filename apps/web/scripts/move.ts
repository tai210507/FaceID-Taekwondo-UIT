import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { MOVES } from "./moves";

/** Paths are relative to `web` (apps/web) and use forward slashes. A row moves a file or a whole folder. */
export type Move = readonly [from: string, to: string];

const CODE = /\.(ts|tsx)$/;
const RESOLVE = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];
const SPECIFIER = /((?:from|import)\s*\(?\s*|vi\.mock\(\s*)(["'])([^"']+)\2/g;

const toPosix = (path: string) => path.split("\\").join("/");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function walk(dir: string, keep: (path: string) => boolean, out: string[] = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, keep, out);
    else if (keep(path)) out.push(path);
  }
  return out;
}

/** Old file path to new file path, both relative to `web`, for every file under the rows that still need to move. */
function plan(web: string, moves: readonly Move[]) {
  const files = new Map<string, string>();
  const rows: Move[] = [];
  for (const [from, to] of moves) {
    const source = join(web, from);
    if (!existsSync(source) || existsSync(join(web, to))) continue;
    rows.push([from, to]);
    if (!statSync(source).isDirectory()) {
      files.set(from, to);
      continue;
    }
    for (const file of walk(source, () => true)) {
      const rel = toPosix(relative(web, file));
      files.set(rel, to + rel.slice(from.length));
    }
  }
  return { rows, files };
}

/** The file a specifier points at, relative to `web`, or null when it is a package or does not resolve. */
function target(importer: string, specifier: string, exists: (rel: string) => boolean) {
  let base: string;
  if (specifier.startsWith("@/")) base = posix.join("src", specifier.slice(2));
  else if (specifier.startsWith(".")) base = posix.join(posix.dirname(importer), specifier);
  else return null;
  for (const suffix of RESOLVE) if (exists(base + suffix)) return { base, file: base + suffix };
  return null;
}

function rewriteCode(
  text: string,
  importer: string,
  movedTo: string,
  files: Map<string, string>,
  exists: (rel: string) => boolean
) {
  return text.replace(SPECIFIER, (whole, lead: string, quote: string, specifier: string) => {
    const hit = target(importer, specifier, exists);
    if (!hit) return whole;
    const next = files.get(hit.file);
    if (!next && movedTo === importer) return whole;
    const file = next ?? hit.file;
    // Keep the specifier's own style: an extension or an index folder stays as the author wrote it.
    const dropped = hit.file.slice(hit.base.length);
    const stem = dropped && file.endsWith(dropped) ? file.slice(0, -dropped.length) : file;
    let out: string;
    if (specifier.startsWith("@/")) out = "@/" + posix.relative("src", stem);
    else {
      out = posix.relative(posix.dirname(movedTo), stem);
      if (!out.startsWith(".")) out = "./" + out;
    }
    return out === specifier ? whole : `${lead}${quote}${out}${quote}`;
  });
}

/** Moves every pending row with `git mv`, then rewrites imports in code and path mentions in Markdown. Returns the files it wrote. */
export function applyMoves(repo: string, moves: readonly Move[], log = console.log) {
  const web = join(repo, "apps/web");
  const { rows, files } = plan(web, moves);
  if (!rows.length) {
    log("nothing to move");
    return [];
  }

  const before = new Set(
    walk(join(web, "src"), () => true)
      .concat(walk(join(web, "scripts"), () => true))
      .map((f) => toPosix(relative(web, f)))
  );
  const oldExists = (rel: string) => before.has(rel);
  const back = new Map([...files].map(([from, to]) => [to, from]));

  // File by file: Windows refuses to rename a folder that a dev server is watching.
  for (const [from, to] of files) {
    mkdirSync(dirname(join(web, to)), { recursive: true });
    execFileSync("git", ["-C", repo, "mv", `apps/web/${from}`, `apps/web/${to}`]);
  }
  for (const [from, to] of rows) {
    if (existsSync(join(web, from)) && statSync(join(web, from)).isDirectory())
      rmSync(join(web, from), { recursive: true });
    log(`moved ${from} -> ${to}`);
  }

  const written: string[] = [];
  const code = walk(join(web, "src"), (f) => CODE.test(f)).concat(
    walk(join(web, "scripts"), (f) => CODE.test(f))
  );
  for (const path of code) {
    const now = toPosix(relative(web, path));
    const was = back.get(now) ?? now;
    const text = readFileSync(path, "utf8");
    const next = rewriteCode(text, was, now, files, oldExists);
    if (next !== text) {
      writeFileSync(path, next);
      written.push(path);
    }
  }

  const prefixes = rows
    .map(([from, to]) => [`apps/web/${from}`, `apps/web/${to}`] as const)
    .sort((a, b) => b[0].length - a[0].length);
  const prose = [
    ...["README.md", "DEVELOPMENT.md"].map((f) => join(repo, f)).filter(existsSync),
    ...walk(join(repo, "docs"), (f) => extname(f) === ".md"),
    ...walk(join(repo, ".claude/skills"), (f) => extname(f) === ".md"),
    ...walk(join(web, "src"), (f) => extname(f) === ".py"),
  ];
  for (const path of prose) {
    const text = readFileSync(path, "utf8");
    let next = text;
    for (const [from, to] of prefixes)
      next = next.replace(new RegExp(`${escape(from)}(?=[/\`'"\\s:)]|$)`, "gm"), to);
    if (next !== text) {
      writeFileSync(path, next);
      written.push(path);
    }
  }
  return written;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const written = applyMoves(repo, MOVES);
  const formattable = written.filter((f) => CODE.test(f) || f.endsWith(".md"));
  if (formattable.length)
    execFileSync(
      process.execPath,
      [join(repo, "node_modules/vite-plus/bin/vp"), "fmt", ...formattable],
      {
        cwd: repo,
        stdio: "inherit",
      }
    );
}
