import { describe, it, expect, spyOn, beforeEach } from "bun:test";
import { parseManifest } from "../../workspace/manifest";
import {
  EXPERIMENTAL_FEATURES,
  isExperimental,
  readExperimental,
  readHosts,
  resetExperimentalWarnings,
  warnUnknownExperimental,
  writeManifestList,
} from "../../workspace/experimental";

describe("experimental", () => {
  beforeEach(() => resetExperimentalWarnings());

  it("lists the known features", () => {
    expect([...EXPERIMENTAL_FEATURES]).toEqual(["multi-host", "multi-model"]);
  });

  it("splits known and unknown values", () => {
    const m = parseManifest("experimental: [multi-host, foo, multi-model, 3]\n");
    expect(readExperimental(m)).toEqual({
      known: ["multi-host", "multi-model"],
      unknown: ["foo", "3"],
    });
  });

  it("handles a missing field and a non-list value", () => {
    expect(readExperimental(parseManifest("project: p\n"))).toEqual({ known: [], unknown: [] });
    expect(readExperimental(parseManifest("experimental: multi-host\n"))).toEqual({
      known: [],
      unknown: [],
    });
  });

  it("isExperimental is true only for listed known values", () => {
    const m = parseManifest("experimental:\n  - multi-host\n");
    expect(isExperimental(m, "multi-host")).toBe(true);
    expect(isExperimental(m, "multi-model")).toBe(false);
    expect(isExperimental({}, "multi-host")).toBe(false);
  });

  it("warns once for an unknown value and does not fail", () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const m = parseManifest("experimental: [multi-host, foo]\n");
    expect(isExperimental(m, "multi-host")).toBe(true);
    expect(isExperimental(m, "multi-model")).toBe(false);
    warnUnknownExperimental(m);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("foo");
    warn.mockRestore();
  });

  it("readHosts returns the list or undefined", () => {
    expect(readHosts(parseManifest("hosts: [claude-code, codex]\n"))).toEqual([
      "claude-code",
      "codex",
    ]);
    expect(readHosts(parseManifest("project: p\n"))).toBeUndefined();
    expect(readHosts(parseManifest("hosts: codex\n"))).toBeUndefined();
  });

  it("writer keeps comments and other keys", () => {
    const text = "# top comment\nproject: p   # inline\nrepos:\n  # a: b\nui:\n  mockups: ask\n";
    const out = writeManifestList(text, "experimental", ["multi-host"]);
    expect(out).toBe(`${text}\nexperimental: [multi-host]\n`);
    const again = writeManifestList(out, "experimental", ["multi-host", "multi-model"]);
    expect(again).toBe(`${text}\nexperimental: [multi-host, multi-model]\n`);
    expect(parseManifest(again).project).toBe("p");
    expect(writeManifestList(again, "experimental", [])).toBe(`${text}\nexperimental: []\n`);
  });

  it("writer replaces a block-style list", () => {
    const text = "project: p\nhosts:\n  - cursor\n  - claude-code\nui:\n  mockups: ask\n";
    expect(writeManifestList(text, "hosts", ["codex"])).toBe(
      "project: p\nhosts: [codex]\nui:\n  mockups: ask\n",
    );
  });
});
