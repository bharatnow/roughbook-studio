// The craft floor every iteration keeps (ROUGHBOOK-METHODS-PLAN.md, D3): the backend's own
// utils/compile/craftFloor.ts, copied by scripts/sync-rules.mjs into src/rules/vendor/ and checked
// byte for byte by src/rules/sync.test.ts (ROUGHBOOK-HARNESS-PLAN.md, H7), read from the files on
// this machine. Each slip is named once per file, with how often, and is a warning, never a failure.
export { craftFloorFindings } from '../rules/vendor/craftFloor.js';
