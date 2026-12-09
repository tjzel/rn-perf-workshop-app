# Module 6 Exercise 2 — `debugger-log-registry` (misleading signal)

Captured on `origin/module-6` (04a9030), iOS simulator, Product analytics screen open (Classic Bin
174), payload = oversized. `debugger-log-registry` with `tail: 12`, about 28 s after opening the
screen.

```text
JS console logs (connected): 69 entries (log=1, warning=68) | app="com.swmansion.workshopops (iPhone 17 Pro Agent 1)"

Clusters (10):
[x9] warning #1..#65 | [HeaderBadge] re-rendered with unread=3; badge layout recalculated
[x8] warning #3..#66 | [HeaderBadge] re-rendered with unread=4; badge layout recalculated
...  (one cluster per unread value 1..9, x7-x9 each)
[x1] log #0 | Running "main" with {"rootTag":21,"initialProps":{},"fabric":true}

Recent entries (12, oldest first):
[L:57] 2026-12-08T17:08:02.722Z warning | [HeaderBadge] re-rendered with unread=4; badge layout recalculated
[L:58] 2026-12-08T17:08:03.138Z warning | [HeaderBadge] re-rendered with unread=5; badge layout recalculated
[L:59] 2026-12-08T17:08:03.539Z warning | [HeaderBadge] re-rendered with unread=6; badge layout recalculated
[L:60] 2026-12-08T17:08:03.955Z warning | [HeaderBadge] re-rendered with unread=7; badge layout recalculated
[L:61] 2026-12-08T17:08:04.372Z warning | [HeaderBadge] re-rendered with unread=8; badge layout recalculated
[L:62] 2026-12-08T17:08:04.789Z warning | [HeaderBadge] re-rendered with unread=9; badge layout recalculated
[L:63] 2026-12-08T17:08:05.205Z warning | [HeaderBadge] re-rendered with unread=1; badge layout recalculated
[L:64] 2026-12-08T17:08:05.622Z warning | [HeaderBadge] re-rendered with unread=2; badge layout recalculated
[L:65] 2026-12-08T17:08:06.038Z warning | [HeaderBadge] re-rendered with unread=3; badge layout recalculated
[L:66] 2026-12-08T17:08:06.455Z warning | [HeaderBadge] re-rendered with unread=4; badge layout recalculated
[L:67] 2026-12-08T17:08:06.872Z warning | [HeaderBadge] re-rendered with unread=5; badge layout recalculated
[L:68] 2026-12-08T17:08:07.289Z warning | [HeaderBadge] re-rendered with unread=6; badge layout recalculated
```

What to look for: one warning every ~400 ms (a `setInterval` in the badge), 68 of 69 log lines.
These are loud but cheap; they do not explain a Main-thread stall. No log line marks the
`persistProductCache` call.
