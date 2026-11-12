# Changesets

Only the desktop app `faceid` is versioned. Run `bunx changeset` in your PR, pick a bump, and describe the change for users.

The release workflow applies pending changesets when it picks a nightly version. Promoting a nightly to stable commits the version bump and `apps/desktop/CHANGELOG.md` to `canary`.
