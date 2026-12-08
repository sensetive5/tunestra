# tunestra

[![CI](https://github.com/sensetive5/tunestra/actions/workflows/ci.yml/badge.svg)](https://github.com/sensetive5/tunestra/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/sensetive5/tunestra/graph/badge.svg)](https://codecov.io/gh/sensetive5/tunestra)
[![npm](https://img.shields.io/npm/v/tunestra)](https://www.npmjs.com/package/tunestra)
[![Node](https://img.shields.io/node/v/tunestra)](package.json)
[![License: MIT](https://img.shields.io/github/license/sensetive5/tunestra)](LICENSE)

> Tune your AI agents to play as one orchestra.

> [!WARNING]
> **Early version.** tunestra supports Claude Code, Codex and Cursor. The formats may still change
> before v1.0.

tunestra gives Claude Code, Codex, Cursor and other AI coding agents **one shared source** of rules,
skills, commands, MCP servers, environment variables and permissions, and generates each
agent's native configuration from it.

The source is a chain of **presets**, from general to specific:

```
base      — your organization: security, general principles, shared tools
  ↓ extends
team      — your team: conventions, stack, team skills
  ↓ extends
project   — this repository: architecture, domain model, project skills
```

More specific levels **override** general ones by artifact key or **exclude** them, unless a
general level protects an artifact with a [policy](#policies).
Agents receive the result from specific to general: when two instructions conflict, the more
specific one wins.

## Quick start

```sh
npx tunestra init --extends github:<organisation_name>/<presets_repo>/team#v1
npx tunestra setup    # generates AGENTS.md and the configuration of every agent
```

`init` creates `tunestra.yaml`:

```yaml
extends:
  - github:<organisation_name>/<presets_repo>/team#v1
agents: [claude]            # add more: [claude, codex, cursor]
```

Commit `tunestra.yaml`, `.tunestra/`, `AGENTS.md`, `CLAUDE.md`, `tunestra.lock.yaml` with the
commits of git presets and, when presets set `env` or `permissions`, `.claude/settings.json`.
Everything else that tunestra generates is listed in `.gitignore`
automatically.

## Principles

1. **Sources are the only truth.** Presets and `.tunestra/` are edited by people.
   Everything tunestra writes for agents is generated.
2. **Generated files are never edited by hand.** Every `tunestra setup` rebuilds them from
   scratch. A manual edit is overwritten with a warning that tells you which source to change.
3. **Open standards first.** Rules follow [`AGENTS.md`](https://agents.md), skills follow
   [Agent Skills](https://agentskills.io) (`SKILL.md`), MCP servers use the `.mcp.json` shape.

## Presets

A preset is a directory with a fixed layout. Artifacts are collected from the folders;
the manifest only holds metadata and overrides.

```
<preset>/
  tunestra.preset.yaml      # manifest
  AGENTS.md                 # optional: main instructions of this level
  rules/<key>.md            # rules, one topic per file
  skills/<key>/SKILL.md     # skills (Agent Skills format)
  commands/<key>.md         # slash commands
  agents/<key>.md           # subagents
  mcp/<key>.yaml            # MCP servers
```

A subagent is a markdown file with frontmatter; the text after it is the instructions:

```md
---
description: Reviews a diff for bugs and missing tests   # required: when to use it
model:                      # optional: the model for each agent
  claude: sonnet            #   otherwise the agent uses the model of the main session
  codex: gpt-5.5
effort: medium              # optional: low | medium | high | xhigh
readOnly: true              # optional: the subagent must not change files
---
Review the diff. Report each finding with a file and a line.
```

The file name is the name of the subagent: lowercase letters, digits and single hyphens.

### Manifest: `tunestra.preset.yaml`

```yaml
name: team                  # required, unique in the chain
level: team                 # required: base | domain | team | local
description: Frontend team conventions
extends:                    # optional, from general to specific
  - ../base
exclude:                    # optional: drop inherited artifacts by key
  skills: [code-review]
overrides:                  # optional: patch inherited MCP servers
  mcp:
    tracker:
      env:
        QUEUE: TEAM
policies:                   # optional: protect artifacts from more specific levels
  rules:
    security:
      mode: locked
      reason: Checked by the security team
  mcp:
    tracker: required
env:                        # optional: environment variables of the agents
  MCP_TIMEOUT: 120000
permissions:                # optional: rules in the syntax of Claude Code
  allow: [Bash(npm test *)]
  ask: [Bash(git push *)]
  deny: [Read(./.env), Bash(rm -rf *)]
```

### Project: `tunestra.yaml`

The project is the most specific level. Its artifacts live in `.tunestra/` with the same layout
as a preset.

```yaml
name: my-service            # optional, defaults to the directory name
extends:
  - ../presets/team
agents: [claude, codex]     # claude, codex, cursor; defaults to [claude]
exclude: {}
overrides: {}
```

### Personal level: `tunestra.local.yaml`

A developer can tune the setup for themselves with `tunestra.local.yaml` and `.tunestra.local/`
in the project; `tunestra init --local` creates both. tunestra always puts both in
`.gitignore`. The personal level comes after the project, so it can add artifacts, override
them by key and exclude them, like any other level.

```yaml
name: local                 # optional, defaults to local
extends:                    # optional: personal presets with level: local
  - ~/presets/me
exclude:
  skills: [storybook]
env:
  HTTPS_PROXY: http://localhost:3128
permissions:
  allow: [Bash(make *)]
```

A personal preset has `level: local` in its manifest and can be shared between your projects.
The personal level can extend only such presets, and no shared level can extend them.

The committed files stay the same for the whole team: AGENTS.md, CLAUDE.md and
`.claude/settings.json` are built without the personal level. Every other generated file
follows the chain with it. A personal level cannot exclude `env` or permissions, because
Claude Code joins the personal settings with the committed ones and cannot remove a
committed entry.

| Agent | What it gets |
|---|---|
| Claude Code | `CLAUDE.local.md`, which it reads after CLAUDE.md: what the personal level adds, overrides and turns off. Personal `env` and permissions are added to `.claude/settings.local.json` |
| Codex | `AGENTS.override.md`, which it reads instead of AGENTS.md: the whole index with the personal level |
| Cursor | Personal rules in `.cursor/rules/tunestra/`, and `00-personal-setup.mdc` with the same text as `CLAUDE.local.md` |

Claude Code writes `.claude/settings.local.json` too, for example when you allow a command for
good. tunestra remembers which entries it added and changes only those: your settings and
the rules of Claude Code stay. A variable that you changed by hand is yours and stays too.

### Sources

| Reference | Example |
|---|---|
| Relative path | `../presets/team` (relative to the file that references it) |
| Home directory | `~/presets/me`, for personal presets |
| GitHub | `github:<owner>/<repo>/<path>#<ref>` |
| GitLab | `gitlab:<owner>/<repo>/<path>#<ref>` |

Pin git sources to a tag or commit. tunestra downloads the whole repository
into `.tunestra/state/sources/` on every setup, so a preset can extend other presets of its
repository with a relative path, like `../base`. A relative path cannot leave the repository.
Git is not needed: repositories are downloaded as archives over HTTPS.

For a private repository, set the `TUNESTRA_GIT_TOKEN` environment variable to a token with
read access. npm sources are planned for v0.4.

### Lock file: `tunestra.lock.yaml`

A tag can move, and a branch moves with every commit. So the first setup writes the exact
commit of every git source to `tunestra.lock.yaml`, and the next runs download that commit:
the whole team gets the same presets until somebody moves them on purpose. Commit the file.

```yaml
version: 1
sources:
  github:<organisation_name>/<presets_repo>#v1:
    commit: c9f077f0be2838d45cf7592f1f57615810b3973c
    integrity: sha256-SWhwFkGCFIRmmUgo8lLptZ35uRtzpGY0Et1qSlzaJeo=
```

- `integrity` is a hash of every file in the repository at that commit. When the files differ,
  setup stops.
- A new source in `extends` is added to the file, and a source that no preset extends is
  removed from it. setup says so in a note.
- `tunestra update` moves every source to the latest commit of its ref, and
  `tunestra update github:<organisation_name>/<presets_repo>#v1` moves only one. For every
  moved source it prints a link to the changes on GitHub or GitLab: put it in the pull request
  of the update. `--summary` prints only a markdown table of the changes with these links, so
  it can go straight into the pull request: `tunestra update --summary | gh pr create --body-file -`.
- `tunestra diff` shows what an update would change in the configuration of the agents,
  before anything is written. A new commit can touch files that no preset of the project
  uses; then `diff` says that nothing changes. The personal level is not compared.
- Git sources of the personal level are not locked: the file is shared, and the personal
  level is not.

To find the commit, tunestra asks the API of GitHub or GitLab with the same token.

## Inheritance

The chain is linearized from general to specific: every preset comes after the presets it
extends. Each level is applied on top of the accumulated result.

A level can extend a more general level or a level of the same kind: a `team` preset can
build on another `team` preset. When two presets extend the same preset, it joins the
chain once, before both of them.

### Artifact keys

| Artifact | Key | Same key on a more specific level | Remove |
|---|---|---|---|
| Rule | file name without `.md` | replaces it | `exclude.rules` |
| Level instructions (`AGENTS.md`) | `instructions@<preset name>` | never collides: every level keeps its own | `exclude.rules` |
| Skill | `name` from `SKILL.md`, otherwise the folder name | replaces it | `exclude.skills` |
| Command | file name without `.md` | replaces it | `exclude.commands` |
| Subagent | file name without `.md` | replaces it | `exclude.subagents` |
| MCP server | file name without `.yaml` | replaces it | `exclude.mcp` |
| Environment variable | name in `env` | replaces it | `exclude.env` |
| Permission rule | the rule, like `Bash(npm test *)` | lists are joined: every level adds its rules | `exclude.permissions`, only for `allow` and `ask` |

A `deny` rule cannot be removed: the organization keeps a floor of what agents may never do.
Agents check `deny` first, so a `deny` rule on any level wins over an `allow` rule.

`overrides.mcp.<key>` patches an inherited server instead of replacing it: `env` and `headers`
are merged by key (the specific value wins); `command`, `args` and `url` are replaced.

### Policies

By default, a more specific level can exclude, replace or patch any inherited artifact. A level
can protect its own or inherited artifacts in `policies`, by kind and key:

| Mode | Exclude | Replace or patch |
|---|---|---|
| `required` | no | yes: a team can set its own tracker queue |
| `locked` | no | no |

Policies work for `rules`, `skills`, `commands`, `mcp`, `subagents` and `env`, and apply to every
more specific level, the personal one included. A more specific level can make a policy
stricter (`required` → `locked`), but not weaker. `tunestra setup --verbose` and `AGENTS.md`
show a protected artifact as `base, locked by base`.

`security: locked` is short for `security: { mode: locked }`. The full form can add a `reason`:
`tunestra setup` names it when a level breaks the policy. `AGENTS.md` lists rules with a policy
first, under "Mandatory rules", with their reason, so that agents see what they cannot skip.

For example, the organization locks its security rule in `base/tunestra.preset.yaml`:

```yaml
name: base
level: base
policies:
  rules:
    security:
      mode: locked
      reason: Checked by the security team
```

A project that tries to drop it with `exclude: { rules: [security] }` gets an error, and
`tunestra setup` writes nothing:

```
project: exclude.rules lists "security", but base made it locked (Checked by the security team), so a more specific level cannot remove it
```

Without the `exclude`, `AGENTS.md` starts the rules with this one:

```markdown
## Mandatory rules

| Rule | Level | Description | Why | File |
|---|---|---|---|---|
| security | base, locked by base | Secrets and tokens | Checked by the security team | .agents/rules/40-base-security.md |
```

Quote a `reason` that contains ` #`: YAML reads the rest of the line as a comment.

### Validation

`tunestra setup` stops with an error when:

- a preset extends a more specific level (for example, `base` extends `team`);
- `extends` contains a cycle;
- two levels have the same name;
- a manifest has an unknown field or a missing required field;
- `exclude` or `overrides` refers to a key that is not inherited;
- after a patch, an MCP server has both `command` and `url`, or neither;
- an `env` value refers to another variable, like `${TOKEN}`: agents do not expand it in
  their settings, so write the value itself and keep secrets out of presets;
- `env` sets a variable that Claude Code ignores in project settings (see below);
- `exclude.permissions` tries to remove a `deny` rule;
- a level excludes a `required` or `locked` artifact, replaces or patches a `locked` one,
  weakens a policy, or sets a policy for a key that it does not have or inherit;
- a subagent has no `description` or no instructions, an unknown field, or a file name that
  cannot be a subagent name.

All problems are reported at once, in the order of the files, so you can fix them in one pass.

### Checking in CI

A policy only protects what goes through review. `tunestra validate` checks a pull request
without writing anything and exits with 1 when:

- the chain has any of the problems above, a broken policy included;
- `tunestra.lock.yaml` misses a git source, keeps one that no preset uses, or a source at
  its locked commit has other files than the lock file says;
- a committed file (`AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`) differs from what
  `tunestra setup` writes: someone edited it by hand or did not run setup after a change.

The personal level is not checked: it is not committed. On GitHub, use the action of this
repository, from `v0.14.0` on; its tag is also the version of tunestra that it runs:

```yaml
validate-agents:
  runs-on: ubuntu-latest
  permissions:
    contents: read
  steps:
    - uses: actions/checkout@v7
    - uses: sensetive5/tunestra@v0.14.0
      with:
        token: ${{ secrets.TUNESTRA_GIT_TOKEN }}   # only for private presets
```

| Input | Default | What it does |
|---|---|---|
| `working-directory` | `.` | The directory with `tunestra.yaml` |
| `token` | none | A token for private presets, read as `TUNESTRA_GIT_TOKEN` |
| `version` | the tag of the action | The version of tunestra to run |
| `node-version` | `22` | The Node.js version to install; empty to use the one of the runner |

In other CI systems, run `npx --yes tunestra@<version> validate` with Node.js 22.18 or newer.

For private presets, use a token that can only read the presets repository.

`validate` checks the chain that the project declares. A project that removes the preset of
the organization from `extends` removes its policies too, so protect `tunestra.yaml` with
review, for example with a `CODEOWNERS` rule.

## What gets generated

For every agent:

| Path | Content | Committed |
|---|---|---|
| `AGENTS.md` | Index: hierarchy, mandatory rules, rules, skills, commands, MCP servers, subagents | yes |
| `.agents/rules/<NN>-<level>-<key>.md` | Rule texts, ordered from specific to general | no |
| `.agents/skills/<key>/` | Skills | no |
| `.tunestra/state/` | What tunestra generated last time | no |
| `AGENTS.override.md`, `CLAUDE.local.md` | The personal level, when there is one | no |
| `.gitignore` | A block between `# >>> tunestra` and `# <<< tunestra` | yes |
| `tunestra.lock.yaml` | The exact commits of git sources, when there are any | yes |

### Claude Code

| Path | Content | Committed |
|---|---|---|
| `CLAUDE.md` | `@AGENTS.md` | yes |
| `.claude/rules/tunestra/<NN>-<level>-<key>.md` | Copies of the rules; Claude Code loads them in every session | no |
| `.claude/skills/<key>` | Symlinks to `.agents/skills/<key>` | no |
| `.claude/commands/<key>.md` | Commands | no |
| `.claude/agents/<key>.md` | Subagents | no |
| `.mcp.json` | MCP servers | no |
| `.claude/settings.json` | `env` and `permissions`, when presets set them | yes |

`.claude/settings.json` is shared by the team, so tunestra writes it and you commit it. Keep
your personal settings in `.claude/settings.local.json` or `~/.claude/settings.json`. A
`.claude/settings.json` with other keys, like `hooks` or `model`, stops setup and asks you to
move them; a file with only `$schema`, `env` and `permissions` is replaced with a warning, for example in a
fresh clone where `.tunestra/state/` does not exist yet.

Claude Code applies project `env` and `allow` rules after you trust the folder; `deny` and
`ask` rules apply right away. It ignores some variables in
project settings: the ones that turn telemetry on or choose where it goes
(`CLAUDE_CODE_ENABLE_TELEMETRY`, `OTEL_*_EXPORTER`, `OTEL_EXPORTER_OTLP_*` and others), and
the ones that choose its own directories (`HOME`, `XDG_*`, `CLAUDE_CONFIG_DIR`). setup stops
on them, because they would not work; set them in managed settings, `~/.claude/settings.json`
or your shell. Values that turn telemetry off, like `OTEL_LOGS_EXPORTER: none`, are allowed.

A read-only subagent of Claude Code loses the tools that change files: `Write`, `Edit`,
`NotebookEdit` and `Bash`. It keeps the tools that read and search, and MCP tools.

### Codex

Codex reads `AGENTS.md` and `.agents/skills/` by itself. It does not follow the links in
`AGENTS.md`, so tunestra gives it the rule texts in its config.

| Path | Content | Committed |
|---|---|---|
| `.codex/config.toml` | `developer_instructions` with every rule, from specific to general, `[shell_environment_policy] set` with `env`, and `[mcp_servers]` | no |
| `.codex/rules/tunestra.rules` | `deny` and `ask` rules for shell commands as `prefix_rule`: `forbidden` and `prompt` | no |
| `.agents/skills/<command>/` | Each command as a skill that runs only when you call it: `$release-notes` | no |
| `.codex/agents/<key>.toml` | Subagents | no |

Codex reads `.codex/config.toml` only in a trusted project: trust the project when Codex asks.
Codex gets `env` as the environment of the commands it runs; it does not change how Codex
itself works, and Codex ignores telemetry settings in a project.

Codex rules match only the start of a shell command, so tunestra converts only `Bash` rules
like `Bash(git push *)` or `Bash(rm -rf)`. A rule without a wildcard also becomes a prefix,
which is stricter for `deny` and `ask`. Other rules (`Read`, `Edit`, `WebFetch`, MCP tools, and
`Bash` rules with wildcards in the middle or shell syntax) are skipped with a note. `allow`
rules are skipped too: in Codex, an allowed command runs outside the sandbox without asking,
which is more than an `allow` rule of Claude Code means.
Codex has no `type` for MCP servers and does not support SSE: an SSE server is skipped with a
note, and `headers` become `http_headers`. tunestra owns the whole `.codex/config.toml`; keep
your personal Codex settings in `~/.codex/config.toml`.

A Codex subagent gets the sandbox, the permissions and the MCP servers of the main session; its
file can change only the model and the instructions. So Codex cannot make a subagent
read-only: tunestra turns off its shell (`features.shell_tool = false`) and asks it not to
edit files in the instructions, and setup says so in a note.

### Cursor

Cursor reads `AGENTS.md`, but it does not follow the links in it, so tunestra gives it the
rules as `.mdc` files. Cursor also reads `.agents/skills/` by itself.

| Path | Content | Committed |
|---|---|---|
| `.cursor/rules/tunestra/<NN>-<level>-<key>.mdc` | Copies of the rules with `alwaysApply: true`; Cursor loads them in every chat | no |
| `.agents/skills/<command>/` | Each command as a skill that runs only when you call it: `/release-notes`. Codex and Cursor share this file | no |
| `.cursor/agents/<key>.md` | Subagents | no |
| `.cursor/mcp.json` | MCP servers | no |
| `.cursor/cli.json` | `allow` and `deny` rules for the Cursor CLI | no |

Cursor skips rules in a directory that `.gitignore` lists, so tunestra lists the rule files
with `/.cursor/rules/tunestra/*` instead of the directory.

The Cursor CLI reads `.cursor/cli.json`; the editor does not, so set the allowlist of the
editor in the settings of the agent. tunestra converts the rules of Claude Code:

| Claude Code | Cursor CLI |
|---|---|
| `Bash(git push *)` | `Shell(git:push *)` |
| `Bash(npm run lint)` | `Shell(npm:run lint)`, only this command |
| `Read(./.env)` | `Read(.env)` |
| `Edit(//etc/**)` | `Write(/etc/**)` |
| `WebFetch(domain:docs.github.com)` | `WebFetch(docs.github.com)` |
| `mcp__docs__search` | `Mcp(docs:search)` |

The Cursor CLI has no `ask` list, so `ask` rules are skipped with a note. Rules with shell
syntax, a wildcard in the command name or a path in your home directory are skipped too.
tunestra owns the whole `.cursor/cli.json`; keep your personal settings in
`~/.cursor/cli-config.json`.

Cursor has no project `env` and no reasoning effort for subagents: setup skips them with a
note. A read-only subagent gets `readonly: true` and runs without tools that change files.

`<NN>` orders rules from specific to general: `00` personal, `10` project, `20` team, `30` domain, `40` base.
Level instructions get the key `instructions`, and the preset name when it differs from the
level: `20-team-instructions.md`, but `20-team-instructions-frontend.md` for a `team` preset
named `frontend`.

Every generated rule starts with its origin:

```md
<!-- Generated by tunestra from team:rules/code-style.md. Do not edit. -->
> Level: team, preset: team. Overrides: base.
```

Skills and commands are copied as is: their frontmatter must stay on the first line. For
Codex and Cursor, a command gets only `name`, `description` and
`disable-model-invocation: true` in its frontmatter; other fields, like `argument-hint`, are
for Claude Code.

## Running setup again

tunestra keeps a list of what it wrote in `.tunestra/state/outputs.json` and compares every
run with it:

| Situation | What setup does |
|---|---|
| A generated file is still needed | Writes it again |
| A generated file was edited by hand | Writes it again and warns which source file to edit instead |
| A file is no longer generated (for example, a rule was deleted from a preset) | Removes it and the folders it leaves empty; warns if the file was edited by hand |
| A file is in the way, and tunestra did not create it | Stops and asks you to move it away |
| `.tunestra/state/` was deleted | Accepts its own files by their header or content and goes on |

Generated files are never kept because of manual edits: change the sources instead.

## Commands

| Command | What it does |
|---|---|
| `tunestra init` | Creates `tunestra.yaml`; `--extends <presets...>` fills `extends`. Moves a hand-written `AGENTS.md` to `.tunestra/AGENTS.md` and a `CLAUDE.md` with its own text to `.tunestra/rules/claude-md.md`; a `CLAUDE.md` that only imports `AGENTS.md` is removed |
| `tunestra init --local` | Creates your personal level, `tunestra.local.yaml` and `.tunestra.local/rules/`, in a project with `tunestra.yaml`. `--extends` adds personal presets |
| `tunestra setup` | Resolves the chain and regenerates every output |
| `tunestra setup --dry-run` | Prints what would be written or removed, and the warnings |
| `tunestra update [sources...]` | Moves git sources to the latest commit of their refs in `tunestra.lock.yaml`, all by default, and runs setup. `--dry-run` shows the plan first; `--summary` prints only a markdown table of the changes for the pull request |
| `tunestra diff [sources...]` | Shows what `tunestra update` would change in the agents: every added (`+`), changed (`~`) and removed (`-`) rule, skill, command, MCP server, subagent, variable and permission, with its level. Writes nothing. `--exit-code` exits with 1 when there are changes, for CI |
| `tunestra validate` | Checks policies, `tunestra.lock.yaml` and the committed files without writing anything; exits with 1 when something is wrong. For CI, see [Checking in CI](#checking-in-ci) |
| `tunestra setup --verbose` | Also prints where every artifact comes from, what it overrides, and which inherited artifacts a level excluded |
| `tunestra uninstall` | Removes everything tunestra generated, `tunestra.lock.yaml` and its block in `.gitignore`, and takes its entries out of `.claude/settings.local.json`; the sources stay. `--dry-run` shows the list first |

`tunestra setup` refuses to overwrite an `AGENTS.md` or `CLAUDE.md` that it did not generate
and tells you where to move their text.

## Roadmap

| Release | Scope |
|---|---|
| v0.1 | Inheritance for Claude Code |
| v0.2 | Codex (this document) |
| v0.3 | `env`, permissions, subagents, a personal `local` level and Cursor |
| v0.4 | Lock file, spaces, npm sources |
| v0.5 | `required` / `locked` policies, CI check |
| v0.6 | Hooks |
| v0.7 | LLM gateway |
| v0.8 | Local plugins |
| v0.9 | Isolated remote plugins |

## License

[MIT](LICENSE)
