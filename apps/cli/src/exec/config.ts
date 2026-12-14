import { getHost, listHosts } from "../hosts/registry";
import type { HostAdapter } from "../hosts/types";
import { isExperimental } from "../workspace/experimental";
import type { Manifest } from "../workspace/manifest";
import { WORKTREE_LAYOUTS, type WorktreeLayout } from "./worktree";

export const LAUNCHERS = ["none", "tmux", "herdr", "orca"] as const;
export type LauncherId = (typeof LAUNCHERS)[number];

/** The `models.executor` block. env values stay raw (`${VAR}` unresolved). */
export interface ExecutorConfig {
  runner: string;
  model?: string;
  /** Passed to runners that have an effort flag (antigravity). */
  effort?: string;
  /** Models tried in order when the runner stops on a usage quota. */
  fallbackModels: string[];
  /** Opt-in: add the exact worktree path to the runner's trust list for the run. */
  trustWorktree: boolean;
  /** Where the worktree goes: nested (in the repo) or sibling (next to the repo). */
  worktreeDir: WorktreeLayout;
  env: Record<string, string>;
  maxRetries: number;
  timeoutMinutes: number;
  /** Where the executor runs: `none` is a hidden child process. */
  launcher: LauncherId;
}

export const EFFORTS = ["none", "low", "medium", "high", "xhigh", "max"] as const;

const SECRET_KEY = /KEY|TOKEN|SECRET/i;
const VAR_REF = /^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/;
const VAR_ANY = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

function intInRange(value: unknown, def: number, min: number, max: number, field: string): number {
  if (value === undefined || value === null) return def;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`manifest models.executor.${field} must be an integer in ${min}..${max}`);
  }
  return value;
}

function execRunners(): string[] {
  return listHosts()
    .filter((h) => h.exec)
    .map((h) => h.id);
}

export function readExecutorConfig(
  m: Manifest,
  lookup: (id: string) => HostAdapter | undefined = getHost,
): ExecutorConfig {
  const models = m.models as Record<string, unknown> | undefined;
  const b = models && typeof models === "object" ? models.executor : undefined;
  if (!b || typeof b !== "object" || Array.isArray(b)) {
    throw new Error(
      "manifest.yaml has no models.executor block; add models.executor with at least a runner",
    );
  }
  const e = b as Record<string, unknown>;

  const runner = e.runner;
  const host = typeof runner === "string" ? lookup(runner) : undefined;
  if (!host?.exec) {
    throw new Error(`manifest models.executor.runner must be one of: ${execRunners().join(", ")}`);
  }

  if (e.model !== undefined && e.model !== null && typeof e.model !== "string") {
    throw new Error("manifest models.executor.model must be a string");
  }

  if (
    e.effort !== undefined &&
    e.effort !== null &&
    !(EFFORTS as readonly unknown[]).includes(e.effort)
  ) {
    throw new Error(`manifest models.executor.effort must be one of: ${EFFORTS.join(", ")}`);
  }

  if (
    e.trustWorktree !== undefined &&
    e.trustWorktree !== null &&
    typeof e.trustWorktree !== "boolean"
  ) {
    throw new Error("manifest models.executor.trustWorktree must be true or false");
  }
  if (e.trustWorktree === true && !host.trustWorkspace) {
    throw new Error(`manifest models.executor.trustWorktree is not supported by runner ${host.id}`);
  }

  const fallbackModels = e.fallbackModels ?? [];
  if (!Array.isArray(fallbackModels) || fallbackModels.some((x) => typeof x !== "string" || !x)) {
    throw new Error("manifest models.executor.fallbackModels must be a list of model names");
  }

  const worktreeDir = e.worktreeDir ?? "nested";
  if (
    typeof worktreeDir !== "string" ||
    !(WORKTREE_LAYOUTS as readonly string[]).includes(worktreeDir)
  ) {
    throw new Error(
      `manifest models.executor.worktreeDir must be one of: ${WORKTREE_LAYOUTS.join(", ")}`,
    );
  }

  const env: Record<string, string> = {};
  if (e.env !== undefined && e.env !== null) {
    if (typeof e.env !== "object" || Array.isArray(e.env)) {
      throw new Error("manifest models.executor.env must be a map of string values");
    }
    for (const [k, v] of Object.entries(e.env as Record<string, unknown>)) {
      if (typeof v !== "string") {
        throw new Error(`manifest models.executor.env.${k} must be a string`);
      }
      if (SECRET_KEY.test(k) && !VAR_REF.test(v)) {
        throw new Error(
          `manifest models.executor.env.${k} looks like a secret; do not write it in manifest.yaml, use \${VAR} to read it from the environment`,
        );
      }
      env[k] = v;
    }
  }

  const launcher = e.launcher ?? "none";
  if (typeof launcher !== "string" || !(LAUNCHERS as readonly string[]).includes(launcher)) {
    throw new Error(`manifest models.executor.launcher must be one of: ${LAUNCHERS.join(", ")}`);
  }

  return {
    runner: host.id,
    model: typeof e.model === "string" && e.model ? e.model : undefined,
    effort: typeof e.effort === "string" ? e.effort : undefined,
    fallbackModels: fallbackModels as string[],
    trustWorktree: e.trustWorktree === true,
    worktreeDir: worktreeDir as WorktreeLayout,
    env,
    maxRetries: intInRange(e.maxRetries, 2, 0, 5, "maxRetries"),
    timeoutMinutes: intInRange(e.timeoutMinutes, 30, 1, 240, "timeoutMinutes"),
    launcher: launcher as LauncherId,
  };
}

/** Replace `${NAME}` references from processEnv. Error lists missing names only. */
export function resolveEnv(
  env: Record<string, string>,
  processEnv: Record<string, string | undefined>,
): Record<string, string> {
  const missing: string[] = [];
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    out[k] = v.replace(VAR_ANY, (_, name: string) => {
      const val = processEnv[name];
      if (val === undefined || val === "") {
        if (!missing.includes(name)) missing.push(name);
        return "";
      }
      return val;
    });
  }
  if (missing.length > 0) {
    throw new Error(`missing environment variables for models.executor.env: ${missing.join(", ")}`);
  }
  return out;
}

export function requireMultiModel(m: Manifest): void {
  const off = (["multi-host", "multi-model"] as const).filter((f) => !isExperimental(m, f));
  if (off.length > 0) {
    throw new Error(
      `this command needs experimental features; run: ${off.map((f) => `haren experimental enable ${f}`).join(" && ")}`,
    );
  }
}

/** Names of the process env variables that `env` reads through `${NAME}`. */
export function referencedVars(env: Record<string, string>): string[] {
  const names = new Set<string>();
  for (const v of Object.values(env)) for (const m of v.matchAll(VAR_ANY)) names.add(m[1] ?? "");
  return [...names].filter(Boolean);
}
