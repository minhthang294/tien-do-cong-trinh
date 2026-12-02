# Design: Tiến độ công trình

The locked system. Every Hallmark run reads this first and pages share it. Change it on purpose; the file is the rule.

## System
- Genre: modern-minimal
- Shape of the first page: app screen (four screens: Tổng hợp, dashboard, form nhập, ảnh)
- Theme: Blueprint (whiteprint sheet; red pencil for overdue)
- Axes: mid/geometric-sans/neutral · posture: drenched

## Tokens
`tokens.css` is the source of truth. The roles:
```css
:root {
  --color-paper: oklch(97.5% 0.008 240);  --color-paper-2: oklch(94.5% 0.012 244);  --color-paper-3: oklch(89% 0.018 246);
  --color-ink: oklch(32% 0.08 256);  --color-ink-2: oklch(43% 0.07 255);  --color-muted: oklch(46% 0.055 254);  --color-rule: oklch(36% 0.08 256 / 0.28);
  --color-accent: oklch(32% 0.08 256);  --color-accent-ink: oklch(97.5% 0.008 240);  --color-focus: oklch(55% 0.18 256);
  --color-alert: oklch(45% 0.19 28);  --color-alert-soft: oklch(94% 0.035 30);
  --font-display: "Chakra Petch", ui-sans-serif, sans-serif;  --font-body: "IBM Plex Sans", ui-sans-serif, sans-serif;
  --font-outlier: "IBM Plex Mono", ui-monospace, monospace;
  --radius-card: 0;  --radius-pill: 0;  --rule-hair: 1px;  --shadow-card: none;
}
```
The spacing scale, the type scale, the easings and the durations are the scaffold's and live in `tokens.css`.

## Controls
- Primary: ink fill · square · 44 to 48px; the page's one filled action.
- Secondary: 1px ink or rule outline · square · same height; quiet links for navigation.

## Motion
- Character: still. Colour and press only; no reveal, no loop; under reduced motion everything ends at once.

## Exports
`tokens.css` in this project. Tailwind, DTCG or shadcn blocks are added here on request, per `export-formats.md`.
