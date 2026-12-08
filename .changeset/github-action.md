---
"tunestra": minor
---

Add a GitHub Action that runs `tunestra validate`: `uses: sensetive5/tunestra@v<version>`. An empty `TUNESTRA_GIT_TOKEN`, which CI sets when a secret is missing, now counts as no token, so public presets still download.
