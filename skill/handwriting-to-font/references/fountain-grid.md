# The Fountain sheet

If the handwriting sample was written on a **Fountain sheet** (printed from
https://github.com/vinitjogani/fountain, `fountain-grid-letter.pdf` or `fountain-grid-a4.pdf`),
the expected character sequence is already known. Use it instead of guessing from the ink.
The exact same data is shipped as `fountain-grid-layout.json`, both beside this file in
`references/` and next to the PDFs on the site.

## What is on the page

- **Two sheets.** Sheet 1: letters and numbers. Sheet 2: punctuation and symbols, then a
  ruled free-writing area ("Now write a sentence you love.").
- **7 columns.** Cells are filled left to right, top to bottom, in the order below.
  The last cell of sheet 1 (row 9, column 7) is not for writing: it is dashed and holds a
  printed note in pale blue. Skip it.
- **Four fiducials**: black rings (6 mm outer, 2 mm white centre) at the four corners of the
  content area, i.e. at the corners of the 12 mm page margin. Use them to correct perspective
  before segmenting. They are the only black printed marks on the page.
- **Inside the cells and on the ruled lines, all print is pale non-photo blue** (`#a4dded`
  rules, `#74c3da` baseline, `#e4f5fb` tint between x-height and baseline, `#5fb0ca` labels),
  so ink separates cleanly by luminance. Blue ink shares the hue, so threshold on darkness,
  not hue alone. The label in each cell's top-left corner is the printed reference character,
  sometimes with its name ("zero", "small L"), not ink. Drop it: it is small, pale, and stays
  in the top 18 percent of the cell.
- **The header and footer are dark blue, and are not ink.** They hold instructions and a worked
  example ("Ag"). They lie outside the grid geometry below, so crop to the grid first.
- **"Name your font"** in the footer of sheet 1: if the writer filled it in, use it as the
  font's family name (confirm the spelling with them).
- **Guides inside each cell**, as a fraction of the cell height from the top:
  `cap` 0.20 (dotted), `x-height` 0.46 (dashed), `baseline` 0.76 (solid). Descenders hang in
  the remaining 24 percent. These give you the writer's intended cap, x and base positions,
  which the normalization stage in SKILL.md can use as priors (still measure each foot).

## Character order

Sheet 1 (9 rows of 7):

```
ABCDEFG
HIJKLMN
OPQRSTU
VWXYZab
cdefghi
jklmnop
qrstuvw
xyz0123
456789  (7th cell empty)
```

Sheet 2 (5 rows of 7):

```
.,;:!?'
"-_()[]
{}&@#$%
+=/\*<>
~^|`€£♥
```

## Working with it

1. Find the four rings and warp the page so their centres land on
   `geometry.<letter|a4>.fiducialCentres` from the manifest (mm from the page's top-left).
   Cell `(row, col)` then starts at `x = grid.x + col * (cellWidth + gap)`,
   `y = grid.y + row * (cellHeight + gap)`. Tell letter from A4 by the ring rectangle's
   aspect ratio: height / width is 1.33 on Letter and 1.47 on A4.
   Older sheets (`version: 1`, teal, no gaps between cells) have no `geometry`: there, divide
   the bordered grid under the header into 7 × rows equal cells.
2. Segment ink inside each cell. Assert the per-row count matches the rows above before
   going further; a blank cell means the writer skipped it, and you should ask rather than
   fabricate the glyph.
3. The free-writing lines on sheet 2 (`geometry.*.sentence`) carry the same guides as the
   cells, at the same fractions of the line height. They are for spacing: measure natural inter-letter gaps,
   word gaps and the rhythm of connected strokes there, and use them to sanity-check the
   optical sidebearings and kerning you derive.
4. Page sizes: US Letter 215.9 × 279.4 mm or A4 210 × 297 mm, printed at 100 percent.
   The order is identical on both; cell sizes differ slightly, so read them from `geometry`.
