// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/techniques/material.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// Materials: glass, clay, tactile, hard shadow and dark depth (reports/Expressive web audit.html,
// Part 2). Shadows and highlights mix black or white into transparent; every colour of the
// material itself comes from the look.
import type { Technique } from './types.js';
import { GLASS_CSS, GLASS_TSX, LIQUID_CSS, LIQUID_TSX } from './material/glass.js';
import { CLAY_CSS, CLAY_TSX } from './material/clay.js';
import { BRUT_CSS, BRUT_TSX, KEY_CSS, KEY_TSX } from './material/tactile.js';
import { DEPTH_CSS, DEPTH_TSX } from './material/depth.js';

export const MATERIAL_TECHNIQUES: Technique[] = [
  {
    id: 'frosted-glass',
    name: 'Frosted glass',
    styles: ['glass'],
    summary:
      'A translucent, blurred pane for floating chrome (header, booking bar, pill) over a picture or a rich ground.',
    keywords: [
      'glass',
      'frosted',
      'blur',
      'translucent',
      'header',
      'nav',
      'bar',
      'pill',
      'chrome',
      'sticky',
      'ios',
      'overlay'
    ],
    use: 'Use it only on the control layer that floats over content: a sticky header, a booking bar over the hero photo, a price pill on a product shot. Never on body text, forms or cards on a plain ground: glass over a flat colour is invisible. Tune the fill (55 to 70% surface) until text passes contrast against the busiest part of what is behind it.',
    code: [
      { path: 'parts/glass-header.tsx', content: GLASS_TSX },
      { path: 'parts/glass.css', content: GLASS_CSS }
    ],
    needs: {
      packages: [],
      browsers: 'backdrop-filter in every current browser (with -webkit- for Safari).',
      assets: 'Something rich behind it: a project photo, a video loop or a mesh ground.'
    },
    cost: {
      bytes: '0 KB beyond the CSS.',
      phone:
        'Fine in small areas. Each pane repaints what is behind it on every scroll frame; one pane at 390 px, never stacked panes.'
    },
    floors: {
      reducedMotion: 'Nothing moves, so nothing changes.',
      phone:
        'One pane, blur lowered to 12 px, controls at least 44 px tall, the secondary links folded away.',
      fallback:
        'Opaque surface under prefers-reduced-transparency, prefers-contrast: more, and where backdrop-filter is unsupported.'
    },
    checks: [
      {
        id: 'contrast-behind',
        what: 'Text on the pane against the rendered pixels behind it, at its busiest scroll position.'
      },
      {
        id: 'opaque-fallback',
        what: 'The pane is opaque under reduced transparency and increased contrast.'
      },
      { id: 'dropped-frames', what: 'Scrolling under the pane on a throttled phone.' },
      { id: 'overflow-390', what: 'The header fits at 390 px with its action reachable.' }
    ]
  },
  {
    id: 'liquid-refraction',
    name: 'Liquid refraction',
    styles: ['glass'],
    summary:
      'An SVG displacement filter inside backdrop-filter that bends what is behind a glass pane, Chromium only, over frosted glass.',
    keywords: [
      'liquid',
      'refraction',
      'lens',
      'ios 26',
      'bend',
      'distort',
      'displacement',
      'glass'
    ],
    use: 'A garnish on frosted glass for a maker who asks for "iOS 26": one pill or one control, over a picture with strong edges so the bend shows. Build frosted-glass first; this adds only the filter and a class set in an effect.',
    code: [
      { path: 'parts/liquid-pill.tsx', content: LIQUID_TSX },
      { path: 'parts/glass.css', content: GLASS_CSS },
      { path: 'parts/liquid.css', content: LIQUID_CSS }
    ],
    needs: {
      packages: [],
      browsers: 'Chromium only for the bend; frosted glass everywhere else.',
      assets: 'A picture or ground with visible edges behind the pane.'
    },
    cost: {
      bytes: '0 KB.',
      phone: 'Barely visible at phone size and costs a full filter pass; turned off below 768 px.'
    },
    floors: {
      reducedMotion: 'Static, so nothing changes.',
      phone: 'Frosted glass only below 768 px.',
      fallback:
        'Frosted glass outside Chromium; an opaque surface under reduced transparency or increased contrast (the class is never set).'
    },
    checks: [
      { id: 'contrast-behind', what: 'The label on the pane against the bent pixels behind it.' },
      { id: 'opaque-fallback', what: 'No bend and an opaque pane under reduced transparency.' },
      { id: 'dropped-frames', what: 'Scrolling with the filtered pane on screen.' }
    ]
  },
  {
    id: 'clay-surface',
    name: 'Clay surface',
    styles: ['claymorphism'],
    summary:
      'Soft, puffy cards and a squashy button: a drop shadow plus a light and a shade inside, on big radii.',
    keywords: [
      'clay',
      'claymorphism',
      'soft',
      'puffy',
      'playful',
      'toy',
      'kids',
      'squishy',
      'friendly',
      'inflated'
    ],
    use: "Only when the look's personality is playful (kids, games, consumer fintech, wellness). Tint the clay from the accent toward the surface; keep text in --look-text and check it, because pastel on pastel fails contrast.",
    code: [
      { path: 'parts/clay-surface.tsx', content: CLAY_TSX },
      { path: 'parts/clay.css', content: CLAY_CSS }
    ],
    needs: {
      packages: [],
      browsers: 'Every current browser.',
      assets: 'None; toy renders are optional project media.'
    },
    cost: { bytes: '0 KB.', phone: 'Cheap. Shadows are smaller below 768 px.' },
    floors: {
      reducedMotion: 'The press still changes state, with no transition.',
      phone: 'Cards stack in one column; shadows shrink so they stay inside the gutter.',
      fallback: 'A plain 2 px border and no shadow under prefers-contrast: more.'
    },
    checks: [
      { id: 'contrast-behind', what: 'Text on the tinted clay.' },
      { id: 'focus-visible', what: 'The clay button shows a focus ring.' },
      { id: 'overflow-390', what: 'Shadows do not push past the edge at 390 px.' }
    ]
  },
  {
    id: 'tactile-press',
    name: 'Tactile press',
    styles: ['neo-skeuomorphism'],
    summary:
      'A key-cap primary action that travels into its edge when pressed, and a switch with a real throw.',
    keywords: [
      'tactile',
      'press',
      'key',
      'button',
      'skeuomorphic',
      'physical',
      'switch',
      'toggle',
      'hardware',
      'primary action'
    ],
    use: 'One tactile object on an otherwise clean page: the primary action, a switch, a dial. The cap takes the brand colour; the edge is the brand mixed toward black. Never a whole page of it, and never grey on grey.',
    code: [
      { path: 'parts/tactile-press.tsx', content: KEY_TSX },
      { path: 'parts/tactile.css', content: KEY_CSS }
    ],
    needs: { packages: [], browsers: 'Every current browser.', assets: 'None.' },
    cost: { bytes: '0 KB.', phone: 'Cheap; the press reads well on touch.' },
    floors: {
      reducedMotion: 'The press and the throw change state instantly, with no transition.',
      phone: 'At least 48 px tall; the label wraps beside the switch.',
      fallback: 'A flat brand fill with a 2 px ring under prefers-contrast: more.'
    },
    checks: [
      { id: 'focus-visible', what: 'The key and the switch show a focus ring.' },
      { id: 'contrast-behind', what: 'The label on the cap gradient, at its lightest point.' },
      { id: 'motion-under-reduced', what: 'No transition runs under reduced motion.' }
    ]
  },
  {
    id: 'hard-shadow',
    name: 'Neubrutalist hard shadow',
    styles: ['neubrutalism'],
    summary:
      'Thick rules, a hard offset shadow with no blur, flat colour, and a box that moves into its shadow.',
    keywords: [
      'brutalist',
      'neubrutalism',
      'brutal',
      'hard shadow',
      'offset',
      'outline',
      'border',
      'sticker',
      'raw',
      'indie',
      'handmade'
    ],
    use: 'For creator tools, indie products, events and youth brands. Rule and shadow are --look-text; the fill is the accent or the surface. One tilted sticker at most; loud blocks overwhelm at 390 px.',
    code: [
      { path: 'parts/hard-shadow.tsx', content: BRUT_TSX },
      { path: 'parts/hard-shadow.css', content: BRUT_CSS }
    ],
    needs: { packages: [], browsers: 'Every current browser.', assets: 'None.' },
    cost: { bytes: '0 KB.', phone: 'Cheap; contrast is usually excellent.' },
    floors: {
      reducedMotion: 'Hover and press change position instantly, with no transition.',
      phone: 'Shadow offset 4 px so it stays inside the gutter.',
      fallback: 'Borders follow the system colour in forced colours.'
    },
    checks: [
      { id: 'overflow-390', what: 'Offsets do not push past the edge at 390 px.' },
      { id: 'focus-visible', what: 'A focus ring distinct from the hard shadow.' }
    ]
  },
  {
    id: 'dark-depth',
    name: 'Dark depth',
    styles: ['dark-spatial'],
    summary:
      'Dark surfaces lifted by lightening, hairline borders from colour-mix, and one accent glow.',
    keywords: [
      'dark',
      'depth',
      'glow',
      'hairline',
      'lifted',
      'raised',
      'spatial',
      'linear',
      'night',
      'premium',
      'elevation'
    ],
    use: 'For a look that is genuinely dark (tech, nightlife, music, film). Lift by mixing the text colour into the surface; one glow behind the one thing that matters. Muted grey text on near-black fails contrast, so check it.',
    code: [
      { path: 'parts/dark-depth.tsx', content: DEPTH_TSX },
      { path: 'parts/dark-depth.css', content: DEPTH_CSS }
    ],
    needs: { packages: [], browsers: 'color-mix() in every current browser.', assets: 'None.' },
    cost: { bytes: '0 KB.', phone: 'Cheap; large blurred shadows are halved below 768 px.' },
    floors: {
      reducedMotion: 'Static, so nothing changes.',
      phone: 'Panels stack; the glow shrinks to stay inside the gutter.',
      fallback: 'Solid borders and no shadows under prefers-contrast: more.'
    },
    checks: [
      { id: 'contrast-behind', what: 'Muted and body text on the lifted panels.' },
      { id: 'overflow-390', what: 'The glow does not cause sideways scroll at 390 px.' }
    ]
  }
];
