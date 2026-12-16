// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/techniques/material/clay.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// The clay technique's files.

export const CLAY_CSS = `/* Clay: a soft drop shadow, a shade and a light, on a big radius. */
.clay {
  border-radius: calc(var(--look-radius) * 2 + 18px);
  background: color-mix(in oklch, var(--look-accent) 30%, var(--look-surface));
  color: var(--look-text);
  box-shadow:
    18px 24px 40px color-mix(in oklch, black 14%, transparent),
    inset -8px -10px 16px color-mix(in oklch, black 12%, transparent),
    inset 8px 10px 16px color-mix(in oklch, white 55%, transparent);
}

.clay-press {
  border-radius: 999px;
  background: color-mix(in oklch, var(--look-brand) 85%, white);
  color: var(--look-on-brand);
  box-shadow:
    6px 10px 18px color-mix(in oklch, black 16%, transparent),
    inset -4px -6px 10px color-mix(in oklch, black 16%, transparent),
    inset 4px 6px 10px color-mix(in oklch, white 45%, transparent);
}
.clay-press:active {
  scale: 0.96 0.92;
  box-shadow:
    2px 4px 8px color-mix(in oklch, black 16%, transparent),
    inset -2px -3px 6px color-mix(in oklch, black 16%, transparent),
    inset 6px 8px 14px color-mix(in oklch, black 10%, transparent);
}
.clay-press:focus-visible { outline: 3px solid var(--look-text); outline-offset: 3px; }

@media (prefers-reduced-motion: no-preference) {
  .clay-press {
    transition:
      scale calc(var(--look-motion) * 180ms) cubic-bezier(0.3, 1.6, 0.5, 1),
      box-shadow calc(var(--look-motion) * 180ms) ease-out;
  }
}

/* Smaller shadows at phone size, so cards do not bleed into each other or past the edge. */
@media (max-width: 767px) {
  .clay {
    box-shadow:
      8px 12px 24px color-mix(in oklch, black 14%, transparent),
      inset -5px -6px 10px color-mix(in oklch, black 12%, transparent),
      inset 5px 6px 10px color-mix(in oklch, white 55%, transparent);
  }
}

@media (prefers-contrast: more) {
  .clay, .clay-press { box-shadow: none; border: 2px solid var(--look-text); }
}
`;

export const CLAY_TSX = `import './clay.css';

const ITEMS = [
  { value: '12', label: 'lessons a month' },
  { value: '4.9', label: 'from 2,310 parents' }
];

/** Two clay cards and a squashy primary action. For playful looks only. */
export default function ClaySurface() {
  return (
    <section className="grid gap-[calc(var(--look-space)*1.25rem)] px-4 py-10 sm:grid-cols-2 md:px-10">
      {ITEMS.map(item => (
        <div key={item.label} className="clay p-[calc(var(--look-space)*1.5rem)]">
          <p className="font-[family-name:var(--look-heading)] text-5xl">{item.value}</p>
          <p className="mt-1 text-base">{item.label}</p>
        </div>
      ))}
      <a
        href="#start"
        className="clay-press inline-flex min-h-12 items-center justify-self-start px-7 text-lg sm:col-span-2"
      >
        Start free
      </a>
    </section>
  );
}
`;
