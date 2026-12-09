# CLAUDE.md — ATOZ Website Builder

## Always Do First
Invoke the skill whose domain is active for the work at hand — not all four on every pass. Each has final say within its own area:

| When | Skill | Why |
|---|---|---|
| Every session, before writing any frontend code — no exceptions | `frontend-design` | General aesthetic-direction baseline |
| Redesigning an *existing* site | `design-taste-frontend` | Built specifically for redesigns, audit-first |
| Any animation, motion, or micro-interaction | `emil-design-eng` | Specializes in polish and motion decisions |
| The screenshot-comparison / critique loop | `impeccable` | Ships with audit/critique commands built for this workflow |

## Reference Images
Reference images live in `reference_img/`. How a named file is used depends on the language used to invoke it:
- **No reference mentioned for a section:** design it from scratch with high craft (see guardrails below).
- **Exact-match language** ("match X to `file.png` exactly", "clone `file.png`"): match that section or component to the file's layout, spacing, typography, and color precisely. Swap in placeholder content (images via `https://placehold.co/`, generic copy). Do not improve or add to the design.
- **Directional language** ("something in the lines of `file.png`", "inspired by", "like `file.png`"): treat the file as structural/stylistic direction only — layout shape, rhythm, mood. Do not copy it verbatim; apply full craft and the Anti-Generic Guardrails on top.
- **Unclear which is meant:** ask before proceeding rather than guessing.

Screenshot your output, compare against the relevant reference file, fix mismatches, re-screenshot. Do at least 2 comparison rounds. Stop only when no visible differences remain (exact-match mode) or the direction reads right (directional mode) or user says so.

## Local Server
- **Always serve on localhost** — never screenshot a `file:///` URL.
- Start the dev server: `node serve.mjs` (serves the project root at `http://localhost:3000`)
- `serve.mjs` lives in the project root. Start it in the background before taking any screenshots.
- Before starting it, check whether it's already running: request `http://localhost:3000` first; if it responds, reuse it instead of starting a second instance.

## Screenshot Workflow
- Puppeteer is installed as a project dependency at `node_modules/puppeteer` (run `npm install` in this project to restore it on a new machine). The downloaded Chromium binary lives in the shared user-level cache at `~/.cache/puppeteer`.
- **Always screenshot from localhost:** `node screenshot.mjs http://localhost:3000`
- Screenshots are saved automatically to `./temp-screenshots/screenshot-N.png` (auto-incremented, never overwritten).
- Optional label suffix: `node screenshot.mjs http://localhost:3000 label` → saves as `screenshot-N-label.png`
- `screenshot.mjs` lives in the project root. Use it as-is.
- After screenshotting, read the PNG from `temp-screenshots/` with the Read tool — Claude can see and analyze the image directly.
- When comparing, be specific: "heading is 32px but reference shows ~24px", "card gap is 16px but should be 24px"
- Check: spacing/padding, font size/weight/line-height, colors (exact hex), alignment, border-radius, shadows, image sizing
- Screenshots are not cleaned up automatically — delete `temp-screenshots/` manually once the project is done.

## Output Defaults
- Single `index.html` file, all styles inline, unless user says otherwise
- Tailwind CSS via CDN: `<script src="https://cdn.tailwindcss.com"></script>`
- Placeholder images: `https://placehold.co/WIDTHxHEIGHT`
- Mobile-first responsive

## Brand Assets
- Always check the `brand_assets/` folder before designing. It may contain logos, color guides, style guides, or images.
- If assets exist there, use them. Do not use placeholders where real assets are available.
- If a logo is present, use it. If a color palette is defined, use those exact values — do not invent brand colors.

## Anti-Generic Guardrails
- **Colors:** Never use default Tailwind palette (indigo-500, blue-600, etc.). Pick a custom brand color and derive from it.
- **Shadows:** Never use flat `shadow-md`. Use layered, color-tinted shadows with low opacity.
- **Typography:** Never use the same font for headings and body. Pair a display/serif with a clean sans. Apply tight tracking (`-0.03em`) on large headings, generous line-height (`1.7`) on body.
- **Gradients:** Layer multiple radial gradients. Add grain/texture via SVG noise filter for depth.
- **Animations:** Only animate `transform` and `opacity`. Never `transition-all`. Use spring-style easing.
- **Interactive states:** Every clickable element needs hover, focus-visible, and active states. No exceptions.
- **Images:** Add a gradient overlay (`bg-gradient-to-t from-black/60`) and a color treatment layer with `mix-blend-multiply`.
- **Spacing:** Use intentional, consistent spacing tokens — not random Tailwind steps.
- **Depth:** Surfaces should have a layering system (base → elevated → floating), not all sit at the same z-plane.

## Hard Rules
- Do not add sections, features, or content not in the reference
- Do not "improve" a reference design — match it
- Do not stop after one screenshot pass
- Do not use `transition-all`
- Do not use default Tailwind blue/indigo as primary color
