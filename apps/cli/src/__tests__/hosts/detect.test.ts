import { describe, it, expect } from "bun:test";
import { mkdtemp, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { listHosts } from "../../hosts/registry";
import { writeRootFiles } from "../../workspace/root-files";

describe("detect matches what each adapter writes", () => {
  for (const host of listHosts()) {
    it(host.id, async () => {
      const ws = await mkdtemp(join(tmpdir(), "haren-detect-"));
      try {
        expect(host.detect(ws)).toBe(false);
        await writeRootFiles({ workspaceDir: ws, harenDir: join(ws, "haren"), hosts: [host.id] });
        expect(host.detect(ws)).toBe(true);
      } finally {
        await rm(ws, { recursive: true, force: true });
      }
    });
  }
});
