# Haren Framework Feedback

Append-only log of framework improvement suggestions captured during usage.

---

## 2026-11-28 — decompose: `--repos default` rejected in monorepo with empty repos
- skill.md "No repos listed" says to use the key `default`, and decompose step 10 says to pass `--repos`. `haren track status <m> decomposed --repos default` fails with `Unknown repo key: default. manifest.yaml repos: (none)`. Workaround: omit `--repos`. Either the CLI should accept `default` when `repos` is empty, or the skill should say to omit `--repos`.
