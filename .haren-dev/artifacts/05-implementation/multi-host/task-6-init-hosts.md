## Session 2026-11-29

### Working on: init-hosts
- init: --hosts (validated, comma list), --editor maps via editorHosts, both flags -> error; selectHosts/promptHosts (stable-only prompt unless multi-host); scaffoldWorkspace writes hosts:; runSetup reads/writes hosts:; gateNotes printed for hosts with gateNote.
- registry.resolveHosts(ids, multiHost, hosts?) gives the 'haren experimental enable multi-host' error.
- upgrade: reads hosts:, else detectEditor once and writes hosts: (step 'manifest.yaml: add hosts: [...]'). MigrationPlan keeps editor and adds hosts. plan.ts takes hosts.
- Deviation: experimental-host CLI test deferred to Task 9 (no experimental host until then); logic covered by a fake adapter.
- Commit: default@9df5ed5

### Next up
task 7
