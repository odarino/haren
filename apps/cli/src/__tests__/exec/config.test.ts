import { describe, expect, it } from "bun:test";
import {
  readExecutorConfig,
  requireMultiModel,
  referencedVars,
  resolveEnv,
} from "../../exec/config";
import type { Manifest } from "../../workspace/manifest";

const m = (executor: unknown): Manifest => ({ models: { executor } });

function err(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected throw");
}

describe("readExecutorConfig", () => {
  it("reads launcher", () => {
    for (const l of ["tmux", "herdr", "orca"] as const) {
      expect(readExecutorConfig(m({ runner: "claude-code", launcher: l })).launcher).toBe(l);
    }
    expect(err(() => readExecutorConfig(m({ runner: "claude-code", launcher: "screen" })))).toBe(
      "manifest models.executor.launcher must be one of: none, tmux, herdr, orca",
    );
  });

  it("reads effort and rejects unknown values", () => {
    expect(readExecutorConfig(m({ runner: "antigravity", effort: "high" })).effort).toBe("high");
    expect(err(() => readExecutorConfig(m({ runner: "antigravity", effort: "huge" })))).toBe(
      "manifest models.executor.effort must be one of: none, low, medium, high, xhigh, max",
    );
  });

  it("reads trustWorktree and rejects bad values or runners without support", () => {
    expect(
      readExecutorConfig(m({ runner: "antigravity", trustWorktree: true })).trustWorktree,
    ).toBe(true);
    expect(err(() => readExecutorConfig(m({ runner: "antigravity", trustWorktree: "yes" })))).toBe(
      "manifest models.executor.trustWorktree must be true or false",
    );
    expect(err(() => readExecutorConfig(m({ runner: "claude-code", trustWorktree: true })))).toBe(
      "manifest models.executor.trustWorktree is not supported by runner claude-code",
    );
  });

  it("reads worktreeDir and rejects unknown values", () => {
    expect(
      readExecutorConfig(m({ runner: "claude-code", worktreeDir: "sibling" })).worktreeDir,
    ).toBe("sibling");
    expect(err(() => readExecutorConfig(m({ runner: "claude-code", worktreeDir: "up" })))).toBe(
      "manifest models.executor.worktreeDir must be one of: nested, sibling",
    );
  });

  it("reads fallbackModels and rejects a non-list", () => {
    expect(
      readExecutorConfig(m({ runner: "antigravity", fallbackModels: ["claude-sonnet-5-5-medium"] }))
        .fallbackModels,
    ).toEqual(["claude-sonnet-5-5-medium"]);
    expect(err(() => readExecutorConfig(m({ runner: "antigravity", fallbackModels: "x" })))).toBe(
      "manifest models.executor.fallbackModels must be a list of model names",
    );
  });

  it("applies defaults", () => {
    expect(readExecutorConfig(m({ runner: "claude-code" }))).toEqual({
      runner: "claude-code",
      model: undefined,
      fallbackModels: [],
      trustWorktree: false,
      worktreeDir: "nested",
      env: {},
      maxRetries: 2,
      timeoutMinutes: 30,
      launcher: "none",
    });
  });

  it("throws when models.executor is missing", () => {
    expect(err(() => readExecutorConfig({}))).toContain("models.executor");
  });

  it("rejects maxRetries 6 and timeoutMinutes 0", () => {
    expect(err(() => readExecutorConfig(m({ runner: "codex", maxRetries: 6 })))).toContain(
      "maxRetries",
    );
    expect(err(() => readExecutorConfig(m({ runner: "codex", timeoutMinutes: 0 })))).toContain(
      "timeoutMinutes",
    );
    expect(err(() => readExecutorConfig(m({ runner: "codex", maxRetries: 1.5 })))).toContain(
      "0..5",
    );
  });

  it("rejects unknown runner and runner without exec, listing valid runners", () => {
    const a = err(() => readExecutorConfig(m({ runner: "nope" })));
    expect(a).toContain("claude-code");
    expect(a).not.toContain("agents-md");
    const b = err(() => readExecutorConfig(m({ runner: "agents-md" })));
    expect(b).toContain("codex");
  });

  it("rejects a literal secret without leaking the value", () => {
    const e = err(() =>
      readExecutorConfig(
        m({ runner: "claude-code", env: { ANTHROPIC_AUTH_TOKEN: "sk-secret-123" } }),
      ),
    );
    expect(e).toContain("ANTHROPIC_AUTH_TOKEN");
    expect(e).toContain("${VAR}");
    expect(e).not.toContain("sk-secret-123");
  });

  it("accepts a plain base URL and a ${VAR} secret", () => {
    const c = readExecutorConfig(
      m({
        runner: "claude-code",
        model: "glm-4.6",
        env: { ANTHROPIC_BASE_URL: "https://api.z.ai/api/anthropic", API_KEY: "${ZAI_KEY}" },
      }),
    );
    expect(c.env.ANTHROPIC_BASE_URL).toBe("https://api.z.ai/api/anthropic");
    expect(c.env.API_KEY).toBe("${ZAI_KEY}");
    expect(c.model).toBe("glm-4.6");
  });
});

describe("resolveEnv", () => {
  it("resolves vars from process env", () => {
    expect(resolveEnv({ A: "${X}", B: "http://${H}/v1", C: "plain" }, { X: "1", H: "h" })).toEqual({
      A: "1",
      B: "http://h/v1",
      C: "plain",
    });
  });

  it("names only the missing var and leaks no values", () => {
    const e = err(() => resolveEnv({ A: "${PRESENT}", B: "${ABSENT}" }, { PRESENT: "val-xyz" }));
    expect(e).toContain("ABSENT");
    expect(e).not.toContain("PRESENT");
    expect(e).not.toContain("val-xyz");
  });
});

describe("requireMultiModel", () => {
  it("fails when either flag is off", () => {
    expect(err(() => requireMultiModel({ experimental: ["multi-host"] }))).toContain(
      "haren experimental enable multi-model",
    );
    expect(err(() => requireMultiModel({ experimental: ["multi-model"] }))).toContain(
      "haren experimental enable multi-host",
    );
  });

  it("passes when both flags are on", () => {
    expect(() => requireMultiModel({ experimental: ["multi-host", "multi-model"] })).not.toThrow();
  });
});

describe("referencedVars", () => {
  it("lists the variables read through ${NAME}, once each", () => {
    expect(
      referencedVars({ A: "${KEY_A}", B: "http://${HOST}/x/${KEY_A}", C: "plain" }).sort(),
    ).toEqual(["HOST", "KEY_A"]);
  });
});
