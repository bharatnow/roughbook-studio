// The detector (ROUGHBOOK-METHODS-PLAN.md, D7): the backend's own utils/compile/detector.ts, copied
// by scripts/sync-rules.mjs into src/rules/vendor/ and checked byte for byte by
// src/rules/sync.test.ts (ROUGHBOOK-HARNESS-PLAN.md, H7): the model tells a source scan can see,
// read from the files on this machine. Each tell found is a warning, never a failure.
export {
  DETECTED_TELLS,
  detectorFindings,
  type DetectorOptions
} from '../rules/vendor/detector.js';
