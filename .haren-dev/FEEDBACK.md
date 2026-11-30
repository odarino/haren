# Haren Framework Feedback

Append-only log of framework improvement suggestions captured during usage.

---

## 2026-11-28 — decompose: `--repos default` rejected in monorepo with empty repos
- skill.md "No repos listed" says to use the key `default`, and decompose step 10 says to pass `--repos`. `haren track status <m> decomposed --repos default` fails with `Unknown repo key: default. manifest.yaml repos: (none)`. Workaround: omit `--repos`. Either the CLI should accept `default` when `repos` is empty, or the skill should say to omit `--repos`.

## 2026-11-29 — `default` repo key: track commit vs track check disagree
- Monorepo with empty `repos:`. `haren track commit multi-host default <sha>` succeeds and stores `default` in the module repos, but `haren track check` then fails with "module 'multi-host' uses repo 'default', but manifest.yaml has no repos.default entry". skill.md says `default` is the valid key for this case. `track check` should accept `default` when `repos` is empty (monorepo layout).
