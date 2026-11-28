---
name: multi-host
repos: [default]
dependencies: []
complexity: medium
---

# Module: multi-host

## Description
Replace the fixed `Editor` type (`claude-code | cursor | both`) with a host registry, so haren can install its instructions, skills, agents and gate hook for more coding agents. New hosts sit behind the `multi-host` experimental flag in `manifest.yaml`. Each host adapter also defines how to run that agent non-interactively (`exec`), which the multi-model module uses.

## Responsibilities
- The `experimental` field in `manifest.yaml` and the `haren experimental` command
- The host registry and one adapter per host (`apps/cli/src/hosts/`)
- Install and upgrade of host files for: claude-code, cursor (stable); agents-md, codex, qwen-code, opencode, kimi-code (experimental)
- The `exec()` argv builder per host (defined and unit-tested, not called)

## Interfaces

### Exposed

| Interface | Type | Description |
|-----------|------|-------------|
| `isExperimental(manifest, name)` | TS function | True when the feature is in `manifest.experimental` |
| `HostAdapter` | TS interface | `id`, `experimental`, `files()`, `detect()`, `exec?()` |
| `getHost(id)` / `listHosts()` | TS functions | Registry lookup |
| `ExecInput` | TS type | `prompt`, `cwd`, `model?`, `env?` |
| `haren init --hosts <list>` | CLI | Install files for several hosts |
| `haren experimental enable\|disable\|list` | CLI | Change the flag list |

### Consumed

| Dependency | Interface | Description |
|------------|-----------|-------------|
| none — leaf module | | |

## Target Repos
- default: `apps/cli/src/hosts/`, `apps/cli/src/workspace/{manifest,root-files}.ts`, `apps/cli/src/commands/{init,upgrade}.ts`, `apps/cli/src/agent/cli-*.ts`, `content/` (skill.md note)

## Related Artifacts
- Spec: `artifacts/03-modules/multi-host/spec.md`
