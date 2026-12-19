import { formatReleaseNotes, readReleaseEntries } from "./check-changesets.mjs";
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
    return (body ?? "")
      .split(/\r?\n/)
      .find((line) => line.trim())
      ?.trim()
      .replace(/\s*\(#\d+\)$/, "");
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
  const label = Object.hasOwn(LABELS, key.toLowerCase())
    ? LABELS[key.toLowerCase()]
    : { en: escape(fallback), vi: escape(fallback) };
  const description = sentence(parsed ? parsed.description : title);

  return { en: `**${label.en}:** ${description}`, vi: `**${label.vi}:** ${description}` };
}

/** Uses each new changeset's final wording, falling back to its first-parent commit title. */
export async function canaryNotes(base, git, root = ".") {
  const pending = await readReleaseEntries(root);
  const range = base ? `${base}..HEAD` : "HEAD";
  const log = git("log", "--first-parent", "--format=%H%x1f%P%x1f%s%x1f%b%x1e", range);

  const entries = log
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .flatMap((record) => {
      const [sha, parents, subject, body = ""] = record.split("\x1f");
      const parent = parents.split(" ")[0] || EMPTY_TREE;
      const files = pending.size
        ? git("diff", "--name-only", "--diff-filter=A", parent, sha, "--", ".changeset")
        : "";
      const fromChangesets = files.split("\n").flatMap((file) => {
        const entry = pending.get(file);
        if (!entry) return [];
        pending.delete(file);
        return [entry];
      });
      if (fromChangesets.length) return fromChangesets;

      return subjectEntry({ subject, body }) ?? [];
    });

  return formatReleaseNotes(entries.length ? entries : [MAINTENANCE]);
}
