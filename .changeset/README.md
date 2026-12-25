# Changesets

Only the desktop app `faceid` is versioned. Run `bunx changeset`, choose a version bump, then edit the generated Markdown file. Write one user-facing change per file.

```md
---
"faceid": minor
---

EN: **Attendance export:** Download the selected class as a spreadsheet.

VI: **Xuất danh sách điểm danh:** Tải danh sách của lớp đã chọn dưới dạng bảng tính.
```

Write the English entry first, leave a blank line, then write the Vietnamese entry. Keep each entry on one line. Put the colon inside the bold title. Follow it with a short description of what staff can do or what changed. Keep the meaning the same in both languages. Omit bullets, PR numbers, and author credits.

For a PR with several user-facing changes, run `bunx changeset` once per change. For example, put the export feature in a `minor` file and the following fix in a separate `patch` file. Changesets applies the highest bump once. The popover counts each file as one change.

```md
---
"faceid": patch
---

EN: **Camera reconnect:** Scanning resumes when you reconnect the camera.

VI: **Kết nối lại camera:** Ứng dụng tiếp tục quét khi bạn kết nối lại camera.
```

PR titles starting with `feat`, `fix` or `perf` require at least one new `faceid` Changeset. For internal work, the `no-release-note` label waives that requirement. Other PRs can include notes voluntarily. CI checks the format of every pending entry even when the label is present.

Run `bun run check:changesets` to check the format. The update popover lists every version since the installed one and shows the first three changes in the app language. Staff can expand the rest without opening GitHub.

The release workflow applies pending changesets when it picks a canary version. Promoting a canary to stable commits the version bump and `apps/desktop/CHANGELOG.md` to `canary`.
