import { describe, expect, it } from "bun:test";
import { resolvePosixShell, toShPath, toShPathList } from "../../exec/shell";
import { runScript } from "../../exec/launcher";

const win = (over: Partial<Parameters<typeof resolvePosixShell>[0]> = {}) => ({
  platform: "win32" as const,
  which: () => null,
  exists: () => false,
  env: { ProgramFiles: "C:\\Program Files" },
  ...over,
});

describe("resolvePosixShell", () => {
  it("is sh on POSIX", () => {
    expect(resolvePosixShell({ ...win(), platform: "darwin" })).toBe("sh");
  });

  it("uses bash on PATH on Windows", () => {
    const which = (b: string) =>
      b === "bash" ? "C:\\Program Files\\Git\\usr\\bin\\bash.exe" : null;
    expect(resolvePosixShell(win({ which }))).toBe("C:\\Program Files\\Git\\usr\\bin\\bash.exe");
  });

  it("skips WSL bash and falls back to Git Bash", () => {
    const which = (b: string) => (b === "bash" ? "C:\\Windows\\System32\\bash.exe" : null);
    const exists = (p: string) => p === "C:\\Program Files\\Git\\bin\\bash.exe";
    expect(resolvePosixShell(win({ which, exists }))).toBe("C:\\Program Files\\Git\\bin\\bash.exe");
  });

  it("throws when no shell is found", () => {
    expect(() => resolvePosixShell(win())).toThrow(/POSIX shell/);
  });
});

describe("Windows paths", () => {
  it("converts drive paths and PATH lists", () => {
    expect(toShPath("C:\\Users\\a b\\x.sh", "win32")).toBe("/c/Users/a b/x.sh");
    expect(toShPath("/tmp/x", "darwin")).toBe("/tmp/x");
    expect(toShPathList("C:\\bin;D:\\tools;", "win32")).toBe("/c/bin:/d/tools");
  });

  it("writes POSIX paths into the run script", () => {
    const s = runScript(
      {
        cwd: "C:\\ws\\wt",
        argv: ["agy"],
        stdinFile: "C:\\ws\\brief-1.md",
        envFile: "C:\\Temp\\haren-env-x\\env",
        logPath: "C:\\ws\\run-1.log",
        exitPath: "C:\\ws\\run-1.exit",
      },
      "win32",
    );
    expect(s).toContain("cd '/c/ws/wt'");
    expect(s).toContain("< '/c/ws/brief-1.md'");
    expect(s).toContain(". '/c/Temp/haren-env-x/env'");
    expect(s).toContain("mv '/c/ws/run-1.exit.tmp' '/c/ws/run-1.exit'");
    expect(s).not.toContain("\\");
  });
});
