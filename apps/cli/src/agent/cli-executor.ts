import { hostForCli } from "../hosts/registry";
import { type ExecSpec, toExecSpec } from "../hosts/types";

type OutputCallback = (chunk: string, done: boolean) => void;

export async function executeCLI(
  cli: string,
  prompt: string,
  onOutput: OutputCallback,
): Promise<void> {
  const { argv, stdin } = buildCLIArgs(cli, prompt);

  try {
    const proc = Bun.spawn(argv, {
      stdin: stdin === undefined ? "ignore" : new TextEncoder().encode(stdin),
      stdout: "pipe",
      stderr: "pipe",
      cwd: process.cwd(),
    });

    const reader = proc.stdout.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      onOutput(chunk, false);
    }

    const stderrReader = proc.stderr.getReader();
    while (true) {
      const { done, value } = await stderrReader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      onOutput(chunk, false);
    }

    await proc.exited;
    onOutput("", true);
  } catch (err) {
    onOutput(`Error executing ${cli}: ${err}\n`, false);
    onOutput("", true);
  }
}

export function buildCLIArgs(cli: string, prompt: string): ExecSpec {
  const host = hostForCli(cli);
  if (host?.exec) return toExecSpec(host.exec({ prompt, cwd: process.cwd() }));
  switch (cli) {
    case "github-copilot-cli":
      return { argv: ["github-copilot-cli", prompt] };
    default:
      return { argv: [cli, prompt] };
  }
}
