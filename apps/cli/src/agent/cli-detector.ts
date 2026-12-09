import { cliName, listHosts } from "../hosts/registry";
import { toExecSpec } from "../hosts/types";

/** CLIs without a host adapter that the portal still runs. */
const EXTRA_CLIS = ["github-copilot-cli"] as const;

export async function checkCLI(command: string): Promise<boolean> {
  // Bun.which works on every OS; the `which` command does not exist on Windows.
  return Bun.which(command) !== null;
}

/** Portal CLI name and the binary to look for, for every host with `exec` plus the extras. */
export function knownCLIs(): { name: string; binary: string }[] {
  const hosts = listHosts().flatMap((h) =>
    h.exec
      ? [{ name: cliName(h), binary: toExecSpec(h.exec({ prompt: "", cwd: "." })).argv[0]! }]
      : [],
  );
  return [...hosts, ...EXTRA_CLIS.map((c) => ({ name: c, binary: c }))];
}

export async function detectCLIs(): Promise<string[]> {
  const results = await Promise.all(
    knownCLIs().map(async (cli) => ({ name: cli.name, available: await checkCLI(cli.binary) })),
  );
  return results.filter((r) => r.available).map((r) => r.name);
}
