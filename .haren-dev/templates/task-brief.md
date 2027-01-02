# Task {{number}}: {{title}}

You are the executor for one task of a planned module. Write the code and the tests for this task only.

## Goal

{{description}}

## Acceptance criteria

The task must meet the acceptance criteria of these stories in the spec: {{stories}}.

## Files to read

- Spec: `{{specPath}}`
- Design: `{{designPath}}`

## Files to change

{{files}}

## Interfaces

{{interfaces}}

## Test command

Run this command before you stop. It must pass:

```
{{test}}
```

## Rules

- Do not write to the haren folder (`{{harenDir}}`). Read it only.
- Do not commit. Do not create, switch or change branches.
- Do not write files outside this repo. Work only in your current directory (a git worktree), never in the main checkout of the same repo.
- Change only what the task needs.
- Do not leave background tasks running when you stop. Wait for every build, test or server you start to finish, or stop it.
{{feedback}}
