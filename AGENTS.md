# tku-face-id

Face ID attendance for a taekwondo club. `apps/web` is the React app, `apps/desktop` wraps it in Electron, `packages/backend` is Convex, and `packages/ui` holds shadcn components. `GLOSSARY.md` defines the club's terms. Name code after them.

## Before you write code

- Adding or moving a file in `apps/web/src`: read `.agents/skills/tku-structure`.
- Adding, splitting or reshaping a React component: read `.agents/skills/tku-components`.
- Adding or moving a Convex function, table, domain rule or env var: read `.agents/skills/tku-backend`.
- Proving a change works in the running app: read `.agents/skills/verify-tku-face-id`.

Skills live in `.agents/skills`. `.claude/skills` is a symlink to it, so add and edit skills only under `.agents`. On Windows the link needs Developer Mode and `git config core.symlinks true` before checkout.

## Readable code

Lint enforces braces on multi-line bodies, no nested ternaries, no `any`, no parameter reassignment, a nesting depth of 3 and a 300-line file limit. Every lint rule lives in the root `vite.config.ts`. The rules below are the ones lint cannot check.

- **Paragraphs.** Put one blank line between the steps of a function: the guards, the lookup, the write, the return.
- **Guard clauses.** Handle the rejecting cases first with an early `return` or `throw`, so the main path reads unindented.
- **One reader's hop.** Inline a helper that has one caller and no name worth reading. Keep a structure only when it removes a branch or a repeated rule.
- **Why comments.** A comment says what the code cannot show: a constraint, a units choice, a reason. One line. Exported functions get a one-line `/** */` naming what they guarantee.
- **Fix the shape.** When lint flags a nested ternary or a deep branch, rewrite it as guard clauses or a lookup table. A disable comment needs a `shortcut:` reason and the condition for removing it.

## Releases

- Use Conventional Commits for commit subjects and PR titles. CI requires at least one new `faceid` Changeset for `feat`, `fix` and `perf` PRs. For internal-only work, the `no-release-note` label waives that requirement.
- Run `bunx changeset` once per user-facing change. A PR can include several files. Choose the bump for each change. Changesets applies the highest bump once.
- Follow the [Changeset guide](.changeset/README.md). Write `EN: **Short title:** Description.`, a blank line, then `VI: **Tiêu đề ngắn:** Mô tả.` Keep each translation on one line and describe what changes for staff. Run `bun run check:changesets`.
- Canary lists new notes since the previous canary. Stable includes all pending notes at the promoted commit. Let the release workflow update the desktop version and changelog.

## Done

Run `bun run check`, `bun run check-types` and the tests of each package you touched (`vp test run` in that package). The backend tests can time out on the first cold run; rerun once before you debug.

`bun run check` formats too. On Windows it can rewrite line endings in files you never edited. Restore every file whose `git diff` is empty before you commit.
