import { existsSync } from "fs";
import { readFile, writeFile } from "fs/promises";
import { join } from "path";
import {
  EXPERIMENTAL_FEATURES,
  type ExperimentalFeature,
  readExperimental,
  warnUnknownExperimental,
  writeManifestList,
} from "../workspace/experimental";
import { parseManifest } from "../workspace/manifest";
import { harenDirFlag, resolveHarenDir } from "../workspace/resolve";

const USAGE = `Usage: haren experimental enable <name> | disable <name> | list
Known features: ${EXPERIMENTAL_FEATURES.join(", ")}
Options: --haren-dir <path>`;

/** Throws when `name` is not a known feature. */
export function checkFeature(name: string | undefined): ExperimentalFeature {
  if (!name || !(EXPERIMENTAL_FEATURES as readonly string[]).includes(name)) {
    throw new Error(
      `Unknown experimental feature '${name ?? ""}'. Known: ${EXPERIMENTAL_FEATURES.join(", ")}`,
    );
  }
  return name as ExperimentalFeature;
}

export async function experimental(args: string[], cwd = process.cwd()): Promise<void> {
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--haren-dir");
  const [sub, name] = positional;
  if (!sub) {
    console.log(USAGE);
    return;
  }
  if (sub !== "enable" && sub !== "disable" && sub !== "list") {
    throw new Error(`Unknown experimental command: ${sub}\n${USAGE}`);
  }
  const location = await resolveHarenDir(cwd, { harenDir: harenDirFlag(args), env: process.env });
  if (!location) throw new Error("No haren folder found. Run `haren init` first.");
  const path = join(location.harenDir, "manifest.yaml");
  if (!existsSync(path)) throw new Error(`No manifest.yaml in ${location.harenDir}`);
  const text = await readFile(path, "utf-8");
  const m = parseManifest(text);
  warnUnknownExperimental(m);
  const { known } = readExperimental(m);

  if (sub === "list") {
    for (const f of EXPERIMENTAL_FEATURES) {
      console.log(`  ${f.padEnd(12)} ${known.includes(f) ? "on" : "off"}`);
    }
    return;
  }
  const feature = checkFeature(name);
  if (sub === "enable") {
    if (known.includes(feature)) return;
    await writeFile(path, writeManifestList(text, "experimental", [...known, feature]));
    console.log(`  Enabled experimental feature: ${feature}`);
    return;
  }
  if (!known.includes(feature)) return;
  await writeFile(
    path,
    writeManifestList(
      text,
      "experimental",
      known.filter((f) => f !== feature),
    ),
  );
  console.log(`  Disabled experimental feature: ${feature}`);
}
