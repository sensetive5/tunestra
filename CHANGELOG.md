# tunestra

## 0.14.0

### Minor Changes

- 32d7e1f: Add a GitHub Action that runs `tunestra validate`: `uses: sensetive5/tunestra@v<version>`. An empty `TUNESTRA_GIT_TOKEN`, which CI sets when a secret is missing, now counts as no token, so public presets still download.

## 0.13.0

### Minor Changes

- 8c11257: Add `tunestra validate` for CI. It checks policies, the lock file and the committed files like `AGENTS.md` without writing anything, and exits with 1 when something is wrong.

## 0.12.0

### Minor Changes

- 1db90e9: A policy can now have a `reason`, which `tunestra setup` shows when a level breaks the policy. `AGENTS.md` lists rules with a policy first, under "Mandatory rules", with their reason.

## 0.11.0

### Minor Changes

- aa69a69: Add `policies` to protect artifacts from more specific levels. A `required` artifact cannot be excluded, and a `locked` one cannot be excluded, replaced or patched. `setup --verbose` and `AGENTS.md` show who set the policy.

## 0.10.0

### Minor Changes

- 575edca: New command `tunestra diff [sources...]` shows what `tunestra update` would change in the agents: every added, changed and removed artifact with its level. It writes nothing; `--exit-code` exits with 1 when there are changes, for CI.

## 0.9.1

### Patch Changes

- d35a41e: `tunestra setup --verbose` lists the inherited artifacts that a level excluded, with the level they come from and the level that excluded them.

## 0.9.0

### Minor Changes

- dd07078: `tunestra update --summary` prints only a markdown table of the added, moved and removed sources with links to their changes, ready for the pull request of the update.

## 0.8.1

### Patch Changes

- 66dd336: `tunestra update` prints a link to the changes between the old and the new commit of every moved git source, so that reviewers of the update do not compare the commits by hand.

## 0.8.0

### Minor Changes

- 4173da7: Add `tunestra.lock.yaml`: setup locks every git preset at its exact commit, so the whole team gets the same presets until `tunestra update` moves them.

## 0.7.0

### Minor Changes

- ceff078: Add Cursor: add `cursor` to `agents` to get rules in `.cursor/rules/`, commands as skills, subagents, MCP servers and permissions for the Cursor CLI.

## 0.6.0

### Minor Changes

- 8fca31b: Add a personal level. A developer can tune the setup for themselves with `tunestra.local.yaml`
  and `.tunestra.local/`, which are never committed; `tunestra init --local` creates both. The committed files stay the same for the
  whole team; Claude Code gets `CLAUDE.local.md` and personal settings in
  `.claude/settings.local.json`, and Codex gets `AGENTS.override.md`.

## 0.5.0

### Minor Changes

- f64c772: Add subagents. A preset or a project can put subagents in `agents/<name>.md`: a description,
  the instructions, an optional model for each agent, the reasoning effort and a `readOnly` flag.
  Claude Code gets them in `.claude/agents/`, and Codex gets them in `.codex/agents/`.

## 0.4.0

### Minor Changes

- 59bfe37: Add `permissions`: `allow`, `ask` and `deny` rules in the syntax of Claude Code, like `Bash(npm test *)` or `Read(./.env)`. The lists of every level are joined; `exclude.permissions` removes inherited `allow` and `ask` rules, but a `deny` rule cannot be removed. Claude Code gets the rules in `.claude/settings.json`. Codex gets `deny` and `ask` rules for shell commands in `.codex/rules/tunestra.rules`; setup notes the rules that Codex cannot enforce.

## 0.3.0

### Minor Changes

- 2a95e84: Add `env`: environment variables for the agents, in `tunestra.yaml` and in preset manifests. A more specific level overrides a variable by name, and `exclude.env` removes an inherited one. Claude Code gets them in `.claude/settings.json`, which you commit; Codex gets them as `[shell_environment_policy] set` in `.codex/config.toml`. setup stops on values like `${TOKEN}`, which agents do not expand, and on variables that Claude Code ignores in a project, like the ones that turn telemetry on.

## 0.2.0

### Minor Changes

- c1fcd7f: Add Codex. With `agents: [claude, codex]` in `tunestra.yaml`, `tunestra setup` also writes `.codex/config.toml`: the rules go to `developer_instructions` and the MCP servers go to `[mcp_servers]`. Commands become Codex skills that run only when you call them, like `$release-notes`. Codex reads this config only in a trusted project, and setup reminds you about it.

## 0.1.1

### Patch Changes

- `uninstall` no longer leaves an empty `.tunestra` folder.

## 0.1.0

### Minor Changes

- First release, for Claude Code. Presets inherit from each other on four levels: base,
  domain, team and project. `setup` generates `AGENTS.md` as an index of the setup,
  `CLAUDE.md`, rules, skills, commands and `.mcp.json`, and keeps a registry so that it
  can run again safely. Presets come from local folders, GitHub or GitLab. `init` and
  `uninstall` start and remove the setup.
