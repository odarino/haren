---
module: multi-host
date: 2026-11-29
---

# Design: multi-host

Spec: `artifacts/03-modules/multi-host/spec.md`
Size: medium (10 tasks)

## Architecture Overview

```
commands/init.ts ─┐                      ┌─ hosts/claude-code.ts   (stable, level 3)
commands/upgrade ─┼─> workspace/root-files.computeRootFiles(hosts[])
commands/experimental.ts                 ├─ hosts/cursor.ts        (stable, level 3)
                  │        │             ├─ hosts/agents-md.ts     (exp, level 1)
                  │        └─> hosts/registry.ts ─┼─ hosts/codex.ts        (exp, level 3)
                  │                      ├─ hosts/qwen-code.ts     (exp, level 3)
workspace/manifest.ts                    ├─ hosts/opencode.ts      (exp, level 2)
  experimental[], hosts[]                └─ hosts/kimi-code.ts     (exp, level 2)
```

- `computeRootFiles` stops knowing host names. It asks each selected adapter for `FileSpec[]`, then merges specs that target the same path (`AGENTS.md`, `.agents/skills/...`), reads the old file, and builds `RootFile[]` as today.
- Shared builders live in `hosts/shared.ts`: `instructionBlock(file)` (wraps `upsertBlock`), `skillFiles(dir)`, `mdAgentFiles(dir, convert?)`, `claudeStyleHook(path, matcher, command)`.
- Spec merge rule: two adapters that emit the same path must emit the same `make` result for the same input. The merger keeps the first spec and, in tests, asserts equality. `AGENTS.md` and `.agents/skills/**` are produced by shared builders, so they are equal by construction.
- The gate script takes `--host <id>`. The command in each hook config is `bun <haren>/hooks/brainstorm-gate.ts --host <id>`. Without `--host` the script keeps the current guess (old hook configs keep working).

## Data Model

`manifest.yaml`:
```yaml
experimental: [multi-host]          # optional, known: multi-host, multi-model
hosts: [claude-code, codex, opencode]  # optional, written by init/upgrade
```

```ts
type ExperimentalFeature = "multi-host" | "multi-model";
const EXPERIMENTAL_FEATURES: readonly ExperimentalFeature[];
function readExperimental(m: Manifest): { known: ExperimentalFeature[]; unknown: string[] };
function isExperimental(m: Manifest, name: ExperimentalFeature): boolean;
function readHosts(m: Manifest): string[] | undefined;

interface InstallContext { workspaceDir: string; harenDir: string; harenName: string; framework: FrameworkFile[]; }
interface FileSpec { path: string; make: (old: string | null) => string; markdown?: boolean; group?: string; }
interface ExecInput { prompt: string; cwd: string; model?: string; env?: Record<string, string>; }
interface HostAdapter {
  id: string;
  label: string;
  experimental: boolean;
  level: 1 | 2 | 3;
  roots: string[];            // paths this host may write, for isSafeRootPath
  files(ctx: InstallContext): FileSpec[];
  detect(workspaceDir: string): boolean;   // only used for legacy workspaces with no hosts:
  exec?(input: ExecInput): string[];
  gateNote?: string;          // printed when level < 3
}
```

Upgrade of a workspace with no `hosts:`: `detectEditor()` result maps to `["claude-code"]`, `["cursor"]` or `["claude-code","cursor"]`; upgrade writes it to `manifest.yaml`. No other host is ever detected from files.

## Verified host facts (2026-11-28)

| Host | Instructions | Skills | Agents | Gate hook | exec argv |
|------|-------------|--------|--------|-----------|-----------|
| codex | `AGENTS.md` | `.agents/skills/<n>/SKILL.md` (`description` required, `name` optional) | `.codex/agents/<n>.toml` (`name`, `description`, `developer_instructions`, opt `model`) | `.codex/hooks.json`, Claude-style `PreToolUse`, tools `Bash` and `apply_patch` (matcher aliases `Edit`, `Write`), exit 2 + non-empty stderr blocks | `codex exec [-m M] -C <cwd> -s workspace-write <prompt>` (sandbox: `read-only`, `workspace-write`, `danger-full-access`) |
| qwen-code | `AGENTS.md` (read natively, also `QWEN.md`) | `.agents/skills/` | `.qwen/agents/<n>.md` (`name`, `description`, opt `model`, `tools`) | `.qwen/settings.json` `hooks.PreToolUse`, tools `run_shell_command`, `edit`, `write_file`, exit 2 blocks | `qwen -p <prompt> [-m M] --approval-mode auto-edit` (cwd via spawn) |
| opencode | `AGENTS.md` | `.agents/skills/` (compat root) | `.opencode/agents/<n>.md` (`description`, `mode: subagent`, opt `model`) | none as shell hook (JS plugin only) → level 2 | `opencode run [--model P/M] <prompt>` (cwd via spawn) |
| kimi-code | `AGENTS.md` | `.agents/skills/` (`name` and `description` required) | `.agents/agents/<n>.md` (`description`, opt `name`) | user-level only (`~/.kimi-code/config.toml`) → level 2 | `kimi -p <prompt> [-m M]` (cwd via spawn; `--yolo` cannot be combined with `-p`) |
| agents-md | `AGENTS.md` | — | — | — | — |

Sources: openai/codex (`codex-rs/core/src/agents_md.rs`, `codex-rs/ext/skills/src/loader/discovery.rs`, `codex-rs/hooks/`, `codex-rs/exec/src/cli.rs`), learn.chatgpt.com/docs/hooks and /agent-configuration/subagents; QwenLM/qwen-code `docs/users/features/{memory,skills,sub-agents,hooks,headless}.md`; anomalyco/opencode docs `instructions.mdx`, `skills` (compat roots `.claude/skills`, `.agents/skills`), `agents.mdx`, `plugins.mdx`, `cli/commands.mdx`; moonshotai/kimi-code `docs/en/customization/{agents,skills,hooks}.md`, `docs/en/reference/kimi-command.md`; agents.md.

Checked in Task 1 (2026-11-29), all closed:
- Codex sandbox enum `SandboxMode`: https://github.com/openai/codex/blob/main/codex-rs/protocol/src/config_types.rs ; flags `-s`, `-m`, `-C`: https://github.com/openai/codex/blob/main/codex-rs/utils/cli/src/shared_options.rs ; positional prompt: https://github.com/openai/codex/blob/main/codex-rs/exec/src/cli.rs
- Codex hook tool names (`Bash`, `apply_patch` with aliases `Edit`/`Write`): https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/hook_names.rs ; exit 2 blocks only with non-empty stderr: https://github.com/openai/codex/blob/main/codex-rs/hooks/src/events/pre_tool_use.rs . Project file `.codex/hooks.json`: loader `load_hooks_json` reads `<config folder>/hooks.json` per config layer (https://github.com/openai/codex/blob/main/codex-rs/hooks/src/engine/discovery.rs , layer folder from codex-rs/config/src/state.rs `hooks_config_folder`); file shape `{ hooks: {...} }` (codex-rs/config/src/hook_config.rs). apply_patch PreToolUse payload: `tool_input.command` holds the patch text (https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/handlers/apply_patch.rs). Inner `PreToolUse`/`matcher` keys not checked line by line.
- Cursor CLI (review fix): binary `agent`, `-p/--print`, `--model`, `--trust` for headless (https://cursor.com/docs/cli/headless.md , https://cursor.com/docs/cli/reference/parameters.md). `cursor-agent` alias not confirmed, so it is not used.
- Codex skill frontmatter: https://github.com/openai/codex/blob/main/codex-rs/skills/src/parser.rs ; `.agents` root: codex-rs/ext/skills/src/host_roots.rs
- Kimi skill fields: https://github.com/MoonshotAI/kimi-code/blob/main/packages/agent-core-v2/src/features/skill/catalog/parser.ts ; agents root `.agents/agents`: .../projectAgentProfileLoader/internal/agentRoots.ts ; `-p` rejects `--yolo`: https://github.com/MoonshotAI/kimi-code/blob/main/apps/kimi-code/src/cli/options.ts . Haren agent files keep `name` and `description`, so they satisfy both hosts.

Known overlap: OpenCode also reads `.claude/skills/`. With `claude-code` + `opencode`, OpenCode sees each haren skill twice with the same content. Accepted (no behavior change).

## Existing Code

| Item | Existing code (file:line) | Verdict | Note |
|------|---------------------------|---------|------|
| Editor type | `apps/cli/src/workspace/root-files.ts:9` | supersede | Kept as an alias that maps to host ids for `--editor` |
| Host file writing | `root-files.ts:288` `computeRootFiles` (`useClaude`/`useCursor`) | extend | Body moves to `hosts/claude-code.ts`, `hosts/cursor.ts` |
| Marker block | `root-files.ts:43` `upsertBlock`, `hasUserContent` | reuse | For `AGENTS.md` |
| Skills/agents copy | `root-files.ts:194` `frameworkFiles`, `:250` `pluginFiles`, `harenName`, `withFrontmatterName` | reuse | Source list for every host |
| Hook merge | `root-files.ts:95` `parseJson`, `withoutGate`, `mergeClaudeSettings`, `mergeCursorHooks` | reuse / extend | Generalize `mergeClaudeSettings` to `claudeStyleHook(path, matcher)` for Codex and Qwen |
| Safe path check | `root-files.ts:377` `isSafeRootPath` | extend | Union of `roots` of all adapters |
| Editor detection | `root-files.ts:399` `detectEditor` | reuse | Only for legacy workspaces with no `hosts:` |
| Gate script | `workspace/templates.ts:125-563` (source guess at `:190-214`) | extend | Add `--host`, map Qwen tool names |
| Gate command | `workspace/templates.ts:14` `gateCommand` | extend | Optional host argument |
| Manifest parse | `workspace/manifest.ts:17` `Manifest`, `parseManifest` | extend | `experimental`, `hosts` readers |
| init flags | `commands/init.ts:48` `EDITORS`, `:571` `--editor`, `:758`, `:968` prompts | extend | `--hosts`, `--experimental` |
| upgrade | `commands/upgrade.ts:127` | extend | Read `hosts:`, migrate legacy |
| Portal CLI list | `agent/cli-detector.ts:1`, `agent/cli-executor.ts:43` | extend | Read registry ids that have `exec()`; keep `claude`/`cursor` names working |
| Tests | `__tests__/workspace/root-files.test.ts`, `__snapshots__/`, `__tests__/hooks/brainstorm-gate.test.ts`, `__tests__/commands/{init,upgrade}.test.ts` | reuse | Snapshot baseline for byte-identical output |

## Key Decisions

| Decision | Choice | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| Experimental switch | `experimental:` list in manifest.yaml | per-command flag; env var | User choice. Skills can read it |
| Which hosts are installed | `hosts:` list in manifest.yaml; legacy workspaces detected once and migrated | detect from files; mixed | User choice. Four new hosts share `AGENTS.md`, so files cannot tell them apart |
| Skills folder for new hosts | one copy in `.agents/skills/` | one folder per host | User choice; verified that Codex, Qwen, Kimi and OpenCode all read it |
| Gate host detection | `--host <id>` argument in the hook command | guess from payload | Payloads of Codex/Qwen/Kimi look like Claude's; an argument is exact |
| Codex agents | convert `.md` to TOML (`developer_instructions` = body) | skip agents | Codex needs TOML |
| OpenCode/Kimi gate | level 2, print gate note | JS plugin / user config | Spec scope; user-level config is outside the workspace |
| `--editor` | kept, mapped to hosts | remove | No break for 1.7.0 users and scripts |
| Unknown experimental value | warn, ignore | fail | Spec requirement 1 |

## File Structure

```
apps/cli/src/
  hosts/
    types.ts          HostAdapter, FileSpec, ExecInput, InstallContext
    shared.ts         instructionBlock, skillFiles, mdAgentFiles, claudeStyleHook, tomlAgentFiles
    registry.ts       HOSTS, getHost, listHosts, resolveHosts(ids, manifest)
    claude-code.ts  cursor.ts  agents-md.ts  codex.ts  qwen-code.ts  opencode.ts  kimi-code.ts
  workspace/
    experimental.ts   EXPERIMENTAL_FEATURES, readExperimental, isExperimental, readHosts, writeManifestList
    root-files.ts     computeRootFiles(hosts) + merge; Editor kept as alias
    templates.ts      gate script: --host, Qwen tool map
  commands/
    experimental.ts   haren experimental enable|disable|list
    init.ts  upgrade.ts
  agent/cli-detector.ts  cli-executor.ts
  __tests__/hosts/*.test.ts, __tests__/workspace/experimental.test.ts, __tests__/commands/experimental.test.ts
content/skill.md     one line: experimental features are listed in manifest.yaml
README.md, apps/cli/CHANGELOG.md (or root CHANGELOG.md)
```

## External Dependencies
- None new. TOML for Codex agents is written by a small string builder (`"""` multiline strings with escaping), tested.
