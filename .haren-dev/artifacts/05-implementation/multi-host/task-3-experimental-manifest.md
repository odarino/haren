## Session 2026-11-29

### Working on: experimental-manifest
- Created workspace/experimental.ts: EXPERIMENTAL_FEATURES, readExperimental, isExperimental, readHosts, writeManifestList (uses replaceTopLevelBlock), warnUnknownExperimental (once per process).
- Deviation: manifest.ts not modified; Manifest already has an index signature, so no change was needed.
- Commit: default@60aba73

### Next up
task 4
