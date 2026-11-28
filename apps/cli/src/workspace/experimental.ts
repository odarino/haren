import { type Manifest, replaceTopLevelBlock } from "./manifest";

export type ExperimentalFeature = "multi-host" | "multi-model";

export const EXPERIMENTAL_FEATURES: readonly ExperimentalFeature[] = ["multi-host", "multi-model"];

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((v) => v !== null && v !== undefined).map((v) => String(v));
}

/** The `experimental:` list, split into known features and unknown values. */
export function readExperimental(m: Manifest): {
  known: ExperimentalFeature[];
  unknown: string[];
} {
  const known: ExperimentalFeature[] = [];
  const unknown: string[] = [];
  for (const v of stringList(m.experimental) ?? []) {
    if ((EXPERIMENTAL_FEATURES as readonly string[]).includes(v)) {
      if (!known.includes(v as ExperimentalFeature)) known.push(v as ExperimentalFeature);
    } else if (!unknown.includes(v)) {
      unknown.push(v);
    }
  }
  return { known, unknown };
}

const warned = new Set<string>();

/** Print one warning per unknown value, once per process (one command). */
export function warnUnknownExperimental(m: Manifest): void {
  for (const v of readExperimental(m).unknown) {
    if (warned.has(v)) continue;
    warned.add(v);
    console.warn(
      `  warning: unknown experimental feature "${v}" in manifest.yaml (known: ${EXPERIMENTAL_FEATURES.join(", ")}); ignored`,
    );
  }
}

/** For tests: forget which values already got a warning. */
export function resetExperimentalWarnings(): void {
  warned.clear();
}

export function isExperimental(m: Manifest, name: ExperimentalFeature): boolean {
  warnUnknownExperimental(m);
  return readExperimental(m).known.includes(name);
}

/** The `hosts:` list, or undefined when the field is missing or not a list. */
export function readHosts(m: Manifest): string[] | undefined {
  return stringList(m.hosts);
}

/** Set a top-level `key: [a, b]` line. Comments and other keys stay. */
export function writeManifestList(text: string, key: string, values: string[]): string {
  return replaceTopLevelBlock(text, key, `${key}: [${values.join(", ")}]\n`);
}
