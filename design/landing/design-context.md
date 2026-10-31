# Prvo Landing Page Design Context

Extracted from Stitch Screen 1 (Warm Editorial Validation, Design System `assets/df1c5acbf0494602b8e5fb4d88851300`).

## Brand & Philosophy
The design system embodies the rigor, intellect, and physical weight of classic broadsheet investigative journalism, high-end economic journals, and archival research institutions. It rejects superficial SaaS conventions—translucency, artificial glows, hyper-saturated gradients, and generic illustration libraries—in favor of structural discipline, authoritative typography, and tangible paper-like warmth.

### Core Tenets
- **Editorial Authority**: Every layout feels typeset rather than assembled from default component libraries. Information is curated, measured, and final.
- **Physical Paper Metaphor**: High tactile legibility via flat paper surfaces, hairline rules, archival ink, and crisp borders.
- **Analytical Precision**: Startup validation demands clear, unsentimental assessment. Data readouts, verdicts, and validation matrices are structured with tabular clarity.

## Colors
- **Canvas Base**: `#FBF8F1` (Warm paper canvas)
- **Alternate Surface & Image Slots**: `#F4EFE6` (Subtle tint for wells, codeblocks, structured metadata, and media slots)
- **Stone Surface & Borders**: `#E8E2D4` (Stone band background, card borders, dividers)
- **Pronounced Rule**: `#DCD5C4` (Header underlines, table boundaries, media slot borders)
- **Primary Ink**: `#16140F` (Headlines, body, high-emphasis text)
- **Muted Ink**: `#575248` (Secondary descriptions, metadata, labels)
- **Faint Ink**: `#8C8474` (Form placeholders, disabled icons, footnotes)
- **Primary Action (Seal Vermilion)**: `#C93B17` (Used deliberately for primary CTAs, active highlights, score ring, logo dot; hover `#B23313` or `#AE3314`)
- **Editorial Secondary (Verdigris)**: `#1F5C4D` (Editorial links, supporting marks, high-confidence verdicts)

### Verdict Accents (Icon + Text Label Required)
- **Brick (Weak, 0–39)**: `#7C2616` (Bg: `#F9EBE8`, 10% tint)
- **Ochre (Mixed / Pivot, 40–59)**: `#9A6A12` (Bg: `#FCF6E9`, 10% tint)
- **Moss (Promising, 60–79)**: `#4F7A3A` (Bg: `#F0F6EC`, 10% tint)
- **Verdigris (Strong, 80–100)**: `#1F5C4D` (Bg: `#EAF3F0`, 10% tint)

### Prohibited
- No gradients, glow effects, glassmorphism, purple or blue palettes, sparkle or robot icons, 3D blobs, neon looks, or stock photos.

## Typography
- **Headlines & Editorial Titles**: Fraunces (serif) / Newsreader optical grade, classical proportions, literary tone.
- **Body & Buttons**: Instrument Sans / Work Sans (crisp, highly readable geometric-humanist sans-serif).
- **Scores, Metadata, Metrics & Tables**: IBM Plex Mono / Space Mono (precise, monospaced tabular clarity for analytical rigor).

## Layout & Rules
- **Grid**: Desktop 1200px–1440px max-width container, centered with 2.5rem padding. Mobile <768px with 1rem–1.25rem gutters.
- **Borders & Radii**: Flat surfaces, 1px stone borders (`#E8E2D4` or `#DCD5C4`), 6px radius (`rounded-md`).
- **Hairlines**: Partitioned by 1px rules in `#E8E2D4`.
- **Alternating Sections**: Paper `#FBF8F1` -> Stone `#E8E2D4` -> Paper `#FBF8F1` -> Full-width Ink `#16140F` band with paper text -> Paper `#FBF8F1`.
- **Media / Image Slots**: Clearly framed blank slot in `#F4EFE6` with 1px border `#DCD5C4` and centered caption describing the illustration.
- **Voice**: Short sentences, plain words, honest about uncertainty, no hype. All sample content labelled "Sample".
