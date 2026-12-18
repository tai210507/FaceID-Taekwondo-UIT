# Changesets

Only the desktop app `faceid` is versioned. Run `bunx changeset`, choose a version bump, then edit the generated Markdown file. Write one user-facing change per file.

```md
---
"faceid": patch
---

EN: **Attendance export:** Download the selected class as a spreadsheet.

VI: **Xuất danh sách điểm danh:** Tải danh sách của lớp đã chọn dưới dạng bảng tính.
```

Write the English entry first, leave a blank line, then write the Vietnamese entry. Keep each entry on one line. Put the colon inside the bold title. Follow it with a short description of what staff can do or what changed. Keep the meaning the same in both languages. Omit bullets, PR numbers, and author credits.

Run `bun run check:changesets` to check the format. The update popover shows the first three changes in the app language. Staff can expand the rest without opening GitHub.

The release workflow applies pending changesets when it picks a canary version. Promoting a canary to stable commits the version bump and `apps/desktop/CHANGELOG.md` to `canary`.
