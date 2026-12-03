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

## Data viz (vòng 3)
- Forms: đường cong S, thanh tiến độ, thanh thành phần nhân lực, bảng nhiệt 14 ngày, sparkline. SVG tự vẽ, không thư viện. Không biểu đồ cột nhân lực, không cột xếp chồng sản lượng.
- Segments: the project-wide block (progress, plan, S curve, manpower, contract value) sits above the sticky PĐ1 · PĐ2 · PĐ3 picker. Everything below the picker filters to that segment: milestones, classification, task progress, map, open queues, heat table, acceptance, extras and register. No segment-level plan or pace label.
- Default segment: `Phân đoạn đang theo dõi` in Cấu hình; `&pd=` in the URL wins. `Khu vực đã nghiệm thu` marks every done step in those areas accepted without a Nhật ký row.
- Bunke: no separate area and no `khuVucThuoc` mapping. A bunke pile belongs to the segment containing its X on `matBang`; within a segment it is a filterable subgroup in the register only.
- Contract value: headline figures use the short `tỷ` / `triệu` form; the full amount is the tooltip and the before-tax amount is the sub-line. The block is public, no gate.
- Categorical for work steps: `--stepcat-1..9`, fixed order blue, orange, aqua, yellow, magenta, green, red, violet, teal. Adjacent validation on `--color-paper`: CVD 8.3, normal 20.5, contrast relief via direct labels. Same colour for classification, task progress, map and heat output.
- Milestone cells take the colour of the step they measure: 4px top rule, 8% tint, matching bar. `Phát sinh` uses `--color-extra`, a neutral outside the step palette.
- S curve: no section heading; it sits with the overall progress block. The actual line stops today; from today to the deadline a dashed projection uses the last 7 days' pace, excluding `CHUYEN-` rows. The legend is Thực tế · Dự kiến · Kế hoạch; past tooltips show actual and plan, future tooltips show projection and plan. Zero pace draws flat with the note "Chưa có sản lượng 7 ngày gần nhất."
- Heat table is the default form for daily output: rows tasks, 14 day columns, cell count, `*` for an extra pile, row total and day total; sequential `--heat-1..4`.
- Manpower: hero total, one stacked composition bar (CHT · Kỹ thuật · Công nhân · Lái xe · Bảo vệ), 80px 14-day area/line with gaps for days without a report.
- Categorical for identity: `--cat-1..8` for manpower types, areas and actual/plan; actual uses `--color-actual`, plan `--color-plan`. The eight slots pass adjacent CVD and normal-vision checks on the paper surface; four light slots need direct labels or a table view, which every chart ships.
- Status is fixed: `--status-good`, `--status-warning`, `--status-serious`, `--status-critical`. Every status carries a text symbol (▲ ● ▼ ✓) and a label; colour never carries the meaning alone.
- Threshold: `Cấu hình` → `Ngưỡng đúng tiến độ` (default 3 points). Fast > +3, on time ±3, slow < −3. 100% reads "Hoàn thành". Applied to the whole project, each Cọc/Dầm category and each project card; never a separate plan for a segment.
- Plan: whole project linearly from `Ngày khởi công` to `Hạn hoàn thành`; a category uses its column in `Kế hoạch` when present. `Khởi công <tên khu vực>` is no longer used.
- Validation: `validate_palette.js` on `--cat-1..8` light/paper surface: PASS (CVD 11.8, normal 20.5, contrast relief via labels/table); `--stepcat-1..9 --mode light --surface "#f7f9fa"`: PASS (CVD 8.3, normal 20.5, contrast relief via direct labels).

## Trang trí bản vẽ (vòng 3)
- Header: drafting grid at 8px and 40px, 4–6% ink, header band only.
- Title block (`khung tên`) at the header's right and in the footer: Công trình · Chủ đầu tư · Ngày báo cáo · Hạn; hairline grid, no fill.
- Section rules are dimension lines (`├────┤`), with drawing-style numbers `01`, `02` before each section head.
- Slow labels carry a 4px yellow/black safety stripe on the left edge; warnings only.
- Site plan: axis marks in circles `(50)`, small north arrow, scale bar `0 — 5 — 10 m`.
- Inline thin SVG icons only, always with text: crane (progress), hard hat (manpower), pile (category), camera (photos), flag (milestones). No emoji, no icon library.
- Cards are square, one radius per level; no card inside a card, no purple/blue gradient, no stock or hand-drawn illustration.

## Motion
- Enter once with IntersectionObserver: bars grow with `transform: scaleX(1)` from the left, S curve with `stroke-dashoffset`, counters 0→value in 600ms, heat cells fade by column. 400–800ms, `cubic-bezier(.2,.7,.2,1)`; segment switch 200ms.
- Only `transform`, `opacity`, `stroke-dashoffset`. No `transition: all`, no animating width/height/top/left. Reduced motion removes all animation; content is complete without JS.

## Exports
`tokens.css` in this project. Tailwind, DTCG or shadcn blocks are added here on request, per `export-formats.md`.
