---
"faceid": patch
---

Stop a slow Google Sheets write from adding the same date column twice. When Google Sheets does not answer within 10 seconds, the app now gives up on that request and retries the write. Hover a check-in's pending badge to see "Google Sheets did not answer in time.", and if every retry fails the check-in shows that error. Before, a request that hung for over a minute let a second write start alongside it.
