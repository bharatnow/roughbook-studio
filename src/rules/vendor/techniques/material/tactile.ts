// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/techniques/material/tactile.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// The tactile key and hard shadow techniques' files.

export const KEY_CSS = `/* A key cap: a lit top, an edge it travels into, and a shadow that tells where the light is. */
.key {
  --cap-top: color-mix(in oklch, var(--look-brand) 86%, white);
  --cap-bottom: var(--look-brand);
  --cap-edge: color-mix(in oklch, var(--look-brand) 68%, black);
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 48px;
  padding: 0 1.25rem;
  border-radius: var(--look-radius);
  background: linear-gradient(180deg, var(--cap-top), var(--cap-bottom));
  color: var(--look-on-brand);
  box-shadow:
    inset 0 1px 0 color-mix(in oklch, white 45%, transparent),
    0 4px 0 var(--cap-edge),
    0 6px 14px color-mix(in oklch, black 22%, transparent);
}
.key:active {
  translate: 0 3px;
  box-shadow:
    inset 0 1px 0 color-mix(in oklch, white 45%, transparent),
    0 1px 0 var(--cap-edge),
    0 2px 6px color-mix(in oklch, black 22%, transparent);
}
.key:focus-visible { outline: 2px solid var(--look-text); outline-offset: 4px; }

/* A switch with a real throw. */
.throw {
  position: relative;
  width: 56px;
  height: 32px;
  border-radius: 999px;
  background: color-mix(in oklch, var(--look-text) 14%, var(--look-surface));
  box-shadow: inset 0 2px 4px color-mix(in oklch, black 20%, transparent);
}
.throw[aria-checked='true'] { background: var(--look-brand); }
.throw::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  background: linear-gradient(180deg, white, color-mix(in oklch, var(--look-surface) 80%, black));
  box-shadow: 0 2px 4px color-mix(in oklch, black 30%, transparent);
}
.throw[aria-checked='true']::after { translate: 24px 0; }
.throw:focus-visible { outline: 2px solid var(--look-text); outline-offset: 3px; }

@media (prefers-reduced-motion: no-preference) {
  .key {
    transition:
      translate calc(var(--look-motion) * 80ms) ease-out,
      box-shadow calc(var(--look-motion) * 80ms) ease-out;
  }
  .throw::after { transition: translate calc(var(--look-motion) * 220ms) cubic-bezier(0.3, 1.4, 0.5, 1); }
}

@media (prefers-contrast: more) {
  .key { background: var(--look-brand); box-shadow: 0 0 0 2px var(--look-text); }
}
`;

export const KEY_TSX = `import { useState } from 'react';
import './tactile.css';

/** One tactile object on a clean page: the primary action as a key cap, and a switch. */
export default function TactilePress() {
  const [on, setOn] = useState(true);
  return (
    <section className="flex flex-wrap items-center gap-6 px-4 py-10 md:px-10">
      <a href="#book" className="key text-lg">
        Book a fitting
      </a>
      <label className="inline-flex min-h-11 items-center gap-3 text-base">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className="throw"
          onClick={() => setOn(value => !value)}
        />
        Text me when it is ready
      </label>
    </section>
  );
}
`;

export const BRUT_CSS = `/* Hard shadow: a heavy rule, a flat colour, and a box that moves into its shadow. */
.brut {
  border: 3px solid var(--look-text);
  background: var(--look-accent);
  color: var(--look-text);
  border-radius: min(var(--look-radius), 6px);
  box-shadow: 6px 6px 0 var(--look-text);
}
a.brut, button.brut { display: inline-flex; align-items: center; min-height: 48px; padding: 0 1.25rem; }
.brut:focus-visible { outline: 3px solid var(--look-brand); outline-offset: 5px; }

.brut-sticker {
  display: inline-block;
  rotate: -3deg;
  border: 2px solid var(--look-text);
  background: var(--look-surface);
  padding: 0.25rem 0.6rem;
}

@media (hover: hover) {
  .brut:hover { translate: -2px -2px; box-shadow: 8px 8px 0 var(--look-text); }
}
.brut:active { translate: 6px 6px; box-shadow: 0 0 0 var(--look-text); }

@media (prefers-reduced-motion: no-preference) {
  .brut {
    transition:
      translate calc(var(--look-motion) * 120ms) ease-out,
      box-shadow calc(var(--look-motion) * 120ms) ease-out;
  }
}

/* Smaller offsets at phone size: the shadow must not run past the gutter. */
@media (max-width: 767px) {
  .brut { box-shadow: 4px 4px 0 var(--look-text); }
  .brut:active { translate: 4px 4px; }
}

@media (forced-colors: active) {
  .brut { border-color: CanvasText; }
}
`;

export const BRUT_TSX = `import './hard-shadow.css';

/** A hard-shadow card and action, with one tilted sticker. */
export default function HardShadow() {
  return (
    <section className="px-4 py-10 md:px-10">
      <div className="brut max-w-xl p-[calc(var(--look-space)*1.5rem)]">
        <span className="brut-sticker text-sm">Made by two people</span>
        <h2 className="mt-4 font-[family-name:var(--look-heading)] text-4xl leading-none md:text-6xl">
          Sell your zine this weekend.
        </h2>
        <p className="mt-3 text-lg">A shop page, a checkout and a mailing list in one link.</p>
      </div>
      <a href="#start" className="brut mt-8 text-lg">
        Open my shop
      </a>
    </section>
  );
}
`;
