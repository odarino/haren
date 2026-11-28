import { claudeCode } from "./claude-code";
import { cursor } from "./cursor";
import type { HostAdapter } from "./types";

/** Every host haren can install. Adding a host = one adapter file + one line here. */
export const HOSTS: readonly HostAdapter[] = [claudeCode, cursor];

export function getHost(id: string): HostAdapter | undefined {
  return HOSTS.find((h) => h.id === id);
}

export function listHosts(): HostAdapter[] {
  return [...HOSTS];
}

export function hostIds(): string[] {
  return HOSTS.map((h) => h.id);
}
