/*
 * Fountain handwriting sheet — layout data.
 * Single source of truth for the printable page (grid/index.html),
 * the layout manifest (downloads/fountain-grid-layout.json) and the
 * skill reference (skill/handwriting-to-font/references/fountain-grid.md).
 * Plain script: works in a browser (window.FountainLayout) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FountainLayout = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var layout = {
    version: 2,
    name: "Fountain handwriting sheet",
    units: "mm",
    pageSizes: { letter: { width: 215.9, height: 279.4 }, a4: { width: 210, height: 297 } },
    margin: 12,
    columns: 7,
    // Inside the boxes and on the ruled lines, everything printed is this family of
    // non-photo blue: pale, so ink separates by luminance or by colour. The header and
    // footer use darker blue text, but they sit outside the geometry below: ignore them.
    printColor: "#a4dded",
    baselineColor: "#74c3da",
    bandColor: "#e4f5fb",
    labelColor: "#5fb0ca",
    fiducial: { shape: "ring", outerDiameter: 6, innerDiameter: 2, color: "#000000",
      note: "One centred on each corner of the page margin. The only black marks on the page." },
    cell: {
      // Guide lines as a fraction of the cell height, measured from the cell top.
      guides: { cap: 0.2, xHeight: 0.46, baseline: 0.76 },
      guideStyles: { cap: "dotted", xHeight: "dashed", baseline: "solid" },
      band: { from: 0.46, to: 0.76, note: "Pale tint between x-height and baseline." },
      label: { position: "top-left", font: "sans-serif", maxHeightFraction: 0.18,
        note: "Printed reference character, sometimes followed by its name; not ink." }
    },
    // Spelled out next to the label where the character alone is easy to misread.
    names: { I: "capital i", O: "capital o", l: "small L", "0": "zero", "1": "one",
      ".": "full stop", ",": "comma", ";": "semicolon", ":": "colon", "'": "apostrophe", "\"": "quotes",
      "-": "hyphen", "_": "underscore", "~": "tilde", "^": "caret", "|": "bar", "`": "backtick" },
    pages: [
      {
        title: "Letters and numbers",
        rows: ["ABCDEFG", "HIJKLMN", "OPQRSTU", "VWXYZab", "cdefghi", "jklmnop", "qrstuvw", "xyz0123", "456789"],
        note: "Rows are filled left to right, top to bottom. The last cell of the last row is intentionally not for writing."
      },
      {
        title: "Punctuation and symbols",
        rows: [".,;:!?'", "\"-_()[]", "{}&@#$%", "+=/\\*<>", "~^|`€£♥"],
        sentenceArea: {
          lines: 3,
          prompt: "Now write a sentence you love.",
          note: "Free writing on ruled lines. Use it to measure natural letter spacing, word spacing and rhythm."
        }
      }
    ]
  };

  // Exact positions in mm from the top-left of the trimmed page, for each paper size.
  function mm(v) { return Math.round(v * 100) / 100; }
  var GAP = 2, TOP = 42, CLEAR = 5;
  layout.geometry = {};
  Object.keys(layout.pageSizes).forEach(function (size) {
    var p = layout.pageSizes[size], m = layout.margin, bottom = p.height - m - CLEAR;
    var w = (p.width - 2 * m - GAP * (layout.columns - 1)) / layout.columns;
    var h = (bottom - TOP - GAP * 8) / 9;
    var linesTop = TOP + 5 * h + 4 * GAP + 15;
    layout.geometry[size] = {
      fiducialCentres: [[m, m], [mm(p.width - m), m], [m, mm(p.height - m)], [mm(p.width - m), mm(p.height - m)]],
      grid: { x: m, y: TOP, cellWidth: mm(w), cellHeight: mm(h), gap: GAP },
      sentence: { x: m, y: mm(linesTop), width: mm(p.width - 2 * m), lineHeight: mm((bottom - linesTop - 2 * GAP) / 3), gap: GAP }
    };
  });
  return layout;
});
