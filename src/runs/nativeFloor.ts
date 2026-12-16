// The craft floor for the native families (decision 23 of the frameworks plan): the backend's own
// utils/compile/nativeFloor.ts, copied by scripts/sync-rules.mjs into src/rules/vendor/ and checked
// byte for byte by src/rules/sync.test.ts (ROUGHBOOK-HARNESS-PLAN.md, H7), read from the files on
// this machine. Placeholder copy, and icon-only buttons with no name for a screen reader; each is a
// warning, named once per file with how often.
import type { NativeFamily } from '../rules/vendor/nativeFloor.js';

export {
  NATIVE_FAMILIES,
  nativeFloorFindings,
  unescapeNative,
  type NativeFamily
} from '../rules/vendor/nativeFloor.js';

/**
 * An icon-only button with no name, as a native family's code has one: what get_checks says the
 * warning names. The copy keeps these words to itself; nativeFloor.test.ts holds them to its
 * warning, so they cannot drift from it.
 */
const UNNAMED_BUTTON: Record<NativeFamily, string> = {
  flutter: 'an IconButton with no tooltip',
  swiftui: 'a Button labelled by an Image alone with no accessibilityLabel',
  compose: 'an IconButton whose Icon has contentDescription = null'
};

export function unnamedButtonIn(family: NativeFamily): string {
  return UNNAMED_BUTTON[family];
}
