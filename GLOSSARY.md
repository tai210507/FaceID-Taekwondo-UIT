# Glossary

The club's words, as the code uses them.

- **Staff.** A signed-in account with a club role. A `manager` registers members, picks the Sheet and retries failed writes. An `attendance` account runs the camera. An account without an active staff row can do nothing. Accounts are created from the CLI, because public sign-up is closed.
- **Member.** A club member the camera can recognize. Identified by their **Student ID**.
- **Student ID (MSSV).** The university's student number, 1 to 32 letters, digits, `_` or `-`. It joins a member to their row in the Sheet.
- **Enrollment.** The 5 to 20 face samples (128-number embeddings) saved when a manager registers a member. The camera matches faces against them on the device.
- **Mark.** Recording that a member was present on a club day. A member is marked at most once per club day, however often the camera sees them.
- **Club day.** The calendar day in Asia/Ho_Chi_Minh, as `YYYY-MM-DD`. The Sheet writes it as a `DD/MM/YYYY` column header.
- **Sheet.** The club's Google Sheet, the attendance record people read. Names and student IDs run down the rows, club days across the columns, and a `1` marks presence.
- **Sheet tab.** The one tab of the Sheet that attendance writes to. The Sheet and tab together are the **Sheet target**, chosen by a manager in Settings.
- **Sheet sync.** Copying each mark into the Sheet, in the background, with retries. It owns the mark's **Sheet status**: `pending`, then `written` or `already`, or `failed` when the Sheet breaks a rule or Google stays down.
- **Lease.** The lock that lets only one device change the Sheet at a time, so two marks never both insert today's column.
