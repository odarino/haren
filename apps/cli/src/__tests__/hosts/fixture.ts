import { mkdtemp, mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { computeRootFiles } from "../../workspace/root-files";

/** A synthetic workspace with one skill and one agent in haren/. */
export async function fixtureWorkspace(): Promise<{
  ws: string;
  run: (hosts: string[]) => ReturnType<typeof computeRootFiles>;
}> {
  const ws = await mkdtemp(join(tmpdir(), "haren-host-"));
  const harenDir = join(ws, "haren");
  await mkdir(join(harenDir, "skills", "plan"), { recursive: true });
  await mkdir(join(harenDir, "agents"), { recursive: true });
  await writeFile(
    join(harenDir, "skills", "plan", "SKILL.md"),
    "---\nname: plan\ndescription: Plan it\n---\n# Plan\n",
  );
  await writeFile(
    join(harenDir, "agents", "developer.md"),
    '---\nname: developer\ndescription: Builds "things"\nmodel: opus\n---\nUse """ and C:\\path\\x here.\nLast line "quoted"\n',
  );
  return {
    ws,
    run: (hosts) =>
      computeRootFiles({ workspaceDir: ws, harenDir, hosts, contentDir: join(ws, "none") }),
  };
}
