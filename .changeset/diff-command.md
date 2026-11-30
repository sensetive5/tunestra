---
"tunestra": minor
---

New command `tunestra diff [sources...]` shows what `tunestra update` would change in the agents: every added, changed and removed artifact with its level. It writes nothing; `--exit-code` exits with 1 when there are changes, for CI.
