// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/techniques/material/depth.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// The dark depth technique's files.

export const DEPTH_CSS = `/* Dark depth: lifted surfaces are lighter, not shadowed; hairlines and one glow do the rest. */
.depth {
  --raise-1: color-mix(in oklch, var(--look-surface), var(--look-text) 4%);
  --raise-2: color-mix(in oklch, var(--look-surface), var(--look-text) 8%);
  --hairline: color-mix(in oklch, var(--look-text) 10%, transparent);
  background: var(--look-bg);
  color: var(--look-text);
}
.depth-panel {
  background: var(--raise-1);
  border: 1px solid var(--hairline);
  border-radius: calc(var(--look-radius) + 8px);
  box-shadow:
    inset 0 1px 0 color-mix(in oklch, var(--look-text) 7%, transparent),
    0 0 0 1px color-mix(in oklch, black 40%, transparent),
    0 30px 60px -20px color-mix(in oklch, black 60%, transparent);
}
.depth-panel.lift { background: var(--raise-2); }

/* One glow, behind the one thing that matters. Never on every card. */
.depth-glow {
  box-shadow:
    0 0 0 1px color-mix(in oklch, var(--look-accent) 40%, transparent),
    0 0 80px -10px color-mix(in oklch, var(--look-accent) 55%, transparent);
}

@media (max-width: 767px) {
  .depth-panel { box-shadow: inset 0 1px 0 color-mix(in oklch, var(--look-text) 7%, transparent), 0 16px 32px -16px color-mix(in oklch, black 60%, transparent); }
  .depth-glow { box-shadow: 0 0 0 1px color-mix(in oklch, var(--look-accent) 40%, transparent), 0 0 40px -10px color-mix(in oklch, var(--look-accent) 55%, transparent); }
}

@media (prefers-contrast: more) {
  .depth-panel { border-color: var(--look-text); box-shadow: none; }
  .depth-glow { box-shadow: 0 0 0 2px var(--look-accent); }
}
`;

export const DEPTH_TSX = `import './dark-depth.css';

/** A dark look with depth: two lifted panels, hairlines, and one glow on the main action. */
export default function DarkDepth() {
  return (
    <section className="depth px-4 py-12 md:px-10">
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="depth-panel lift p-[calc(var(--look-space)*1.5rem)]">
          <h2 className="font-[family-name:var(--look-heading)] text-3xl md:text-5xl">
            Builds in 41 seconds.
          </h2>
          <p className="mt-3 max-w-prose text-(--look-text)">Median across 12,000 builds last week.</p>
        </div>
        <div className="depth-panel p-[calc(var(--look-space)*1.5rem)]">
          <p className="text-(--look-text)">Cache hits</p>
          <p className="mt-1 font-[family-name:var(--look-heading)] text-5xl">93%</p>
        </div>
      </div>
      <a
        href="#start"
        className="depth-glow mt-8 inline-flex min-h-12 items-center rounded-(--look-radius) bg-(--look-brand) px-6 text-lg text-(--look-on-brand)"
      >
        Start building
      </a>
    </section>
  );
}
`;
