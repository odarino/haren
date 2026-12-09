import { agentsMd } from "./agents-md";
import { antigravity } from "./antigravity";
import { claudeCode } from "./claude-code";
import { codex } from "./codex";
import { cursor } from "./cursor";
import { kimiCode } from "./kimi-code";
import { opencode } from "./opencode";
import { qwenCode } from "./qwen-code";
import type { HostAdapter } from "./types";

/** Every host haren can install. Adding a host = one adapter file + one line here. */
export const HOSTS: readonly HostAdapter[] = [
  claudeCode,
  cursor,
  agentsMd,
  codex,
  qwenCode,
  opencode,
  kimiCode,
  antigravity,
];

export function getHost(id: string): HostAdapter | undefined {
  return HOSTS.find((h) => h.id === id);
}

export function listHosts(): HostAdapter[] {
  return [...HOSTS];
}

export function hostIds(): string[] {
  return HOSTS.map((h) => h.id);
}

/**
 * Validate host ids. Throws for an empty list, an unknown id, or an
 * experimental host when the multi-host feature is off.
 */
export function resolveHosts(
  ids: string[],
  multiHost: boolean,
  hosts: readonly HostAdapter[] = HOSTS,
): string[] {
  const known = hosts.map((h) => h.id).join(", ");
  const unique = [...new Set(ids.map((i) => i.trim()).filter(Boolean))];
  if (unique.length === 0) throw new Error(`No hosts given. Known: ${known}`);
  for (const id of unique) {
    const host = hosts.find((h) => h.id === id);
    if (!host) throw new Error(`Unknown host: ${id}. Known: ${known}`);
    if (host.experimental && !multiHost) {
      throw new Error(
        `Host '${id}' is experimental. Enable it first: haren experimental enable multi-host (or haren init --experimental multi-host)`,
      );
    }
  }
  return unique;
}

/** Legacy portal CLI names: claude and cursor keep their 1.7.0 names; other hosts use their id. */
export function cliName(host: HostAdapter): string {
  return host.id === "claude-code" ? "claude" : host.id;
}

/** The host for a portal CLI name ("claude", "cursor" or a host id). */
export function hostForCli(cli: string): HostAdapter | undefined {
  return getHost(cli === "claude" ? "claude-code" : cli);
}
