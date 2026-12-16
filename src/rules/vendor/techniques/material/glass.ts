// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/techniques/material/glass.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// The glass and liquid glass techniques' files.

export const GLASS_CSS = `/* Frosted glass, for floating chrome over a picture, a video loop or a mesh ground. */
.glass {
  background: color-mix(in oklch, var(--look-surface) 58%, transparent);
  -webkit-backdrop-filter: blur(16px) saturate(1.5);
  backdrop-filter: blur(16px) saturate(1.5);
  border: 1px solid color-mix(in oklch, var(--look-surface) 45%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in oklch, white 40%, transparent),
    0 8px 32px color-mix(in oklch, black 16%, transparent);
  color: var(--look-text);
}

/* No blur: an opaque pane, never a see-through one with nothing behind it. */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: var(--look-surface); }
}

/* One pane at phone size, with a lighter blur: each pane repaints what is behind it on scroll. */
@media (max-width: 767px) {
  .glass {
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    backdrop-filter: blur(12px) saturate(1.4);
  }
}

/* Reduce Transparency and Increase Contrast each get a designed, solid version, last, so no
   size rule turns the blur back on. */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .glass {
    background: var(--look-surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    border-color: var(--look-border);
  }
}
`;

export const GLASS_TSX = `import './glass.css';

/**
 * A glass header floating over the opener. The glass needs something rich behind it: the
 * project's photo, a video loop or a mesh ground. Over a flat colour it is invisible, so use a
 * plain header there instead.
 */
export default function GlassHeader() {
  return (
    <div
      className="relative isolate"
      style={{
        background:
          'linear-gradient(160deg, var(--look-brand), color-mix(in oklch, var(--look-accent) 70%, var(--look-bg)))'
      }}
    >
      <header className="glass sticky top-3 z-10 mx-3 flex min-h-14 items-center justify-between gap-3 rounded-[calc(var(--look-radius)*2+8px)] px-4">
        <a
          href="#top"
          className="font-[family-name:var(--look-heading)] text-lg focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Name
        </a>
        <nav aria-label="Main" className="flex items-center gap-1 text-base">
          <a href="#menu" className="hidden min-h-11 items-center px-3 md:inline-flex">
            Menu
          </a>
          <a
            href="#book"
            className="inline-flex min-h-11 items-center rounded-(--look-radius) bg-(--look-brand) px-4 text-(--look-on-brand)"
          >
            Book
          </a>
        </nav>
      </header>
      <div className="h-[min(70svh,640px)]" aria-hidden="true" />
    </div>
  );
}
`;

export const LIQUID_TSX = `import { useEffect, useState } from 'react';
import './glass.css';
import './liquid.css';

/**
 * Liquid refraction on top of frosted glass, for Chromium only. Elsewhere the frosted rule
 * stays as it is, so the pane never looks broken. A garnish, not a default.
 */
export default function LiquidPill() {
  const [liquid, setLiquid] = useState(false);

  useEffect(() => {
    const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } })
      .userAgentData?.brands;
    const chromium = Boolean(brands?.some(item => /Chromium/.test(item.brand)));
    const solid = window.matchMedia(
      '(prefers-reduced-transparency: reduce), (prefers-contrast: more)'
    ).matches;
    setLiquid(chromium && !solid);
  }, []);

  return (
    <div
      className="relative isolate grid min-h-[50svh] place-items-center overflow-clip p-4"
      style={{
        background:
          'linear-gradient(120deg, var(--look-brand), var(--look-accent) 55%, var(--look-bg))'
      }}
    >
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <filter id="liquid-lens" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" result="noise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="40"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <a
        href="#book"
        className={
          'glass inline-flex min-h-12 items-center rounded-full px-6 text-lg' +
          (liquid ? ' liquid' : '')
        }
      >
        Book a table
      </a>
    </div>
  );
}
`;

export const LIQUID_CSS = `/* Chromium reads an SVG filter inside backdrop-filter; the class is set only there. */
.glass.liquid {
  -webkit-backdrop-filter: url(#liquid-lens) blur(2px) saturate(1.8);
  backdrop-filter: url(#liquid-lens) blur(2px) saturate(1.8);
}

/* At phone size the bend is barely visible and costs a repaint: keep it frosted. */
@media (max-width: 767px) {
  .glass.liquid {
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    backdrop-filter: blur(12px) saturate(1.4);
  }
}

/* If the setting changes after load, the pane still turns solid. */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .glass.liquid {
    background: var(--look-surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;
