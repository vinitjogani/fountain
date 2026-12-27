# Fountain

**[fountain.vj.ms](https://fountain.vj.ms)**

Turn your handwriting into a real font. Print a sheet, write it out with any pen,
photograph it, and hand the photo to your AI agent.

Fountain is a static landing page plus two downloadable assets:

- **The printable sheet** (`downloads/fountain-grid-letter.pdf`, `downloads/fountain-grid-a4.pdf`):
  two pages with a box for every letter, number and mark, guide lines for cap, x-height and
  baseline, corner fiducials for perspective correction, and ruled lines for a free sentence.
  Also viewable at `grid/`, and described machine-readably in
  `downloads/fountain-grid-layout.json`.
- **The Fountain skill** (`downloads/handwriting-to-font.skill`): a zipped skill folder that
  teaches an AI agent (Claude Code, or anything that reads skills) how to segment, trace,
  normalise, space, kern and compile a font from photos of the sheet. It carries a reference
  describing the sheet, plus the same layout manifest. Source lives in `skill/`.

## Design

Ultramarine ink on white paper, with the red sheen that good blue inks have, and the pale
non-photo blue that the sheet itself is printed in. The UI is set in **Familjen Grotesk**; the
handwriting is **Vinit Hand Natural**, a font made from one handwritten alphabet sheet with
exactly this process. Everything is self-hosted, so there is no third-party request at runtime.

- **The hero pen** (`pen.js`, three.js) writes any word a visitor types. `data/glyphs.js` holds
  each glyph's outline plus a centreline recovered from it; the pen follows the centreline and
  the ink is clipped to the outline, so the result is exactly the font.
- **How it works** (`main.js`, GSAP ScrollTrigger) follows one sheet from blank to typed.
- With reduced motion the page is static, and without WebGL the hero word is plain text.

## Run it locally

The page is plain HTML, CSS and JS with no build step:

```sh
npx http-server . -p 4173 -o
```

## Rebuild the downloads

The PDFs, the layout manifest and the skill zip are generated from `grid/` and `skill/`:

```sh
npm install        # playwright, for rendering the PDFs
npm run build      # writes into downloads/ and skill/.../references/
npm run screenshots
npm run glyphs     # data/glyphs.js, after changing the handwriting font (needs Python, see the script)
npm run vendor     # vendor/, after bumping three or gsap
```

`grid/layout.js` is the single source of truth for the sheet: the printable page, the JSON
manifest and the skill's `references/fountain-grid.md` all follow it. It also publishes the
exact position of every box in millimetres, per paper size, under `geometry`.

## Deploy

Dokploy builds `docker-compose.yml` (nginx serving the static files) on every push to `main`.
A new top-level file or folder has to be added to the `Dockerfile` to be served.

## Layout

```
index.html, styles.css, main.js   the landing page
pen.js                            the hero: 3D pen and ink
data/                             glyph outlines and centrelines, generated
images/                           sheet previews, generated
vendor/                           three.js (trimmed) and GSAP
grid/                             printable sheet (layout.js is the source of truth)
skill/handwriting-to-font/        the skill, zipped into downloads/ by the build
fonts/                            Vinit Hand Natural, Familjen Grotesk
downloads/                        generated assets shipped with the site
scripts/                          build and screenshot helpers
```
