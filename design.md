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
  --step-1..7: blue sequential;  --cat-1..8: categorical identity;
  --status-good/warning/serious/critical: fixed status;
  --radius-card: 0;  --radius-pill: 0;  --rule-hair: 1px;  --shadow-card: none;
}
```
The spacing scale, the type scale, the easings and the durations are the scaffold's and live in `tokens.css`.

## Controls
- Primary: ink fill · square · 44 to 48px; the page's one filled action.
- Secondary: 1px ink or rule outline · square · same height; quiet links for navigation.

## Data viz (vòng 2)
- Forms: đường cong S, thanh tiến độ, thanh ngang xếp chồng, cột xếp chồng 14 ngày, sparkline. SVG tự vẽ, không thư viện.
- Segments: the project-wide block (progress, plan, S curve, manpower, contract value) sits above tabs PĐ1 · PĐ2 · PĐ3. Segment tabs show completion, task progress, the scaled map, open queues, 14-day output and the filtered register; no segment-level plan or pace label. PĐ1 complete still opens its detail.
- Contract value: headline figures use `12,35 tỷ` / `850 triệu`; the full amount is the tooltip and the before-tax amount is the sub-line. The block is public, no gate.
- Sequential for work steps: `--step-1` light to `--step-7` dark, one blue hue. Same ramp for dashboard, map and classification.
- Categorical for identity: `--cat-1..8` for manpower types, areas and actual/plan; actual uses `--color-actual`, plan `--color-plan`. The eight slots pass adjacent CVD and normal-vision checks on the paper surface; four light slots need direct labels or a table view, which every chart ships.
- Status is fixed: `--status-good`, `--status-warning`, `--status-serious`, `--status-critical`. Every status carries a text symbol (▲ ● ▼ ✓) and a label; colour never carries the meaning alone.
- Threshold: `Cấu hình` → `Ngưỡng đúng tiến độ` (default 3 points). Fast > +3, on time ±3, slow < −3. 100% reads "Hoàn thành". Applied to the whole project, each Cọc/Dầm category and each project card; never a separate plan for a segment.
- Plan: whole project linearly from `Ngày khởi công` to `Hạn hoàn thành`; a category uses its column in `Kế hoạch` when present. `Khởi công <tên khu vực>` is no longer used.
- Validation: `validate_palette.js` on `--cat-1..8` light/paper surface: PASS (CVD 11.8, normal 20.5, contrast relief via labels/table); `--step-1..7 --ordinal`: PASS (light end 2.28:1, gaps ≥ 0.06).

## Motion
- Character: still. Colour and press only; no reveal, no loop; under reduced motion everything ends at once.

## Exports
`tokens.css` in this project. Tailwind, DTCG or shadcn blocks are added here on request, per `export-formats.md`.
