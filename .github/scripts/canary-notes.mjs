import { formatReleaseNotes, parseSummary } from "./check-changesets.mjs";
import { parseSubject } from "./conventional.mjs";

// Keyed by commit scope or type. An unknown key shows capitalized in both languages.
const LABELS = {
  feat: { en: "New", vi: "Mới" },
  fix: { en: "Fix", vi: "Sửa lỗi" },
  perf: { en: "Performance", vi: "Hiệu năng" },
  refactor: { en: "Refactor", vi: "Tái cấu trúc" },
  docs: { en: "Docs", vi: "Tài liệu" },
  test: { en: "Tests", vi: "Kiểm thử" },
  chore: { en: "Maintenance", vi: "Bảo trì" },
  build: { en: "Build", vi: "Bản dựng" },
  ci: { en: "CI", vi: "CI" },
  style: { en: "Style", vi: "Định dạng" },
  revert: { en: "Revert", vi: "Hoàn tác" },
  web: { en: "Web app", vi: "Ứng dụng web" },
  desktop: { en: "Desktop app", vi: "Ứng dụng máy tính" },
  backend: { en: "Backend", vi: "Máy chủ" },
  ui: { en: "UI", vi: "Giao diện" },
  release: { en: "Releases", vi: "Phát hành" },
  sidebar: { en: "Sidebar", vi: "Thanh bên" },
  readme: { en: "README", vi: "README" },
  other: { en: "Other", vi: "Khác" },
};

const MAINTENANCE = {
  en: "**Maintenance:** Internal updates with no visible changes.",
  vi: "**Bảo trì:** Cập nhật nội bộ, không có thay đổi hiển thị.",
};

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const CHANGESET = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Commit text is untrusted Markdown, so its control characters render literally.
const escape = (text) => text.replace(/[\\`*_[\]<>#|~]/g, "\\$&");

const sentence = (text) => {
  const escaped = escape(capitalize(text.trim()));
  return /[.!?]$/.test(escaped) ? escaped : `${escaped}.`;
};

/** The PR title for a merged PR, the subject without its squash "(#N)" otherwise, or undefined for boilerplate. */
export function commitTitle({ subject, body }) {
  if (/^Merged? pull request #\d+/.test(subject)) {
    return body
      .split(/\r?\n/)
      .find((line) => line.trim())
      ?.trim();
  }
  if (subject.startsWith("Merge ")) return undefined;

  return subject.replace(/\s*\(#\d+\)$/, "").trim();
}

/** One EN and VI entry for a commit without a changeset, or undefined for release automation and merge boilerplate. */
export function subjectEntry(commit) {
  const title = commitTitle(commit);
  if (!title || /^Version Packages\b/.test(title)) return undefined;

  const parsed = parseSubject(title);
  if (parsed?.type === "chore" && parsed.scope === "release") return undefined;

  const key = parsed ? (parsed.scope ?? parsed.type) : "other";
  const fallback = capitalize(key.replace(/[-_]/g, " "));
  const label = LABELS[key.toLowerCase()] ?? { en: fallback, vi: fallback };
  const description = sentence(parsed ? parsed.description : title);

  return { en: `**${label.en}:** ${description}`, vi: `**${label.vi}:** ${description}` };
}

function changesetEntries(git, sha, parent) {
  const files = git("diff", "--name-only", "--diff-filter=A", parent, sha, "--", ".changeset")
    .split("\n")
    .filter((file) => file.endsWith(".md") && !file.endsWith("README.md"));

  return files.flatMap((file) => {
    const match = CHANGESET.exec(git("show", `${sha}:${file}`));
    if (!match || !/^\s*["']?faceid["']?\s*:/m.test(match[1])) return [];

    // Changesets from before the EN and VI format fall back to the commit subject.
    try {
      return [parseSummary(match[2].trim(), file)];
    } catch {
      return [];
    }
  });
}

/**
 * Bilingual canary notes with one item per first-parent commit after `base`, newest first.
 * A commit's own changesets win over its subject. Never empty.
 * @param {string | undefined} base the previous release's commit, or undefined for the whole history
 * @param {(...args: string[]) => string} git runs git and returns its stdout
 */
export function canaryNotes(base, git) {
  const range = base ? `${base}..HEAD` : "HEAD";
  const log = git("log", "--first-parent", "--format=%H%x1f%P%x1f%s%x1f%b%x1e", range);

  const entries = log
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .flatMap((record) => {
      const [sha, parents, subject, body = ""] = record.split("\x1f");
      const fromChangesets = changesetEntries(git, sha, parents.split(" ")[0] || EMPTY_TREE);
      if (fromChangesets.length) return fromChangesets;

      return subjectEntry({ subject, body }) ?? [];
    });

  return formatReleaseNotes(entries.length ? entries : [MAINTENANCE]);
}
