# Changesets

Only the desktop app `faceid` is versioned. Run `bunx changeset` in your PR, pick a bump, and describe the change for users.

Merging to `canary` opens a "chore(release): version packages" PR. Merging that PR tags `faceid@<version>` and creates the GitHub release from `apps/desktop/CHANGELOG.md`.
