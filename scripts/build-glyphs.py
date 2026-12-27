"""Builds data/glyphs.js from the handwriting font.

A font stores outlines, not pen movement. So that the landing page can *write*
a word instead of just showing it, this recovers a centreline for every glyph:
rasterise, skeletonise, then walk the skeleton the way a pen would (start at a
loose end, go straight on through crossings, lift when stuck).

Run: pip install fonttools scikit-image scipy numpy && python3 scripts/build-glyphs.py
"""
import json, math, os
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from skimage.draw import polygon
from skimage.morphology import skeletonize
from scipy.ndimage import gaussian_filter1d, distance_transform_edt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
font = TTFont(os.path.join(ROOT, "fonts/VinitHandNatural-Regular.ttf"))
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
SCALE, PAD = 0.4, 20            # px per font unit, px
REVERSE = set("aesS5pPr@Q")     # main stroke comes out back to front for these
N8 = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]


def contours(name):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    out, cur = [], []
    for op, a in pen.value:
        if op == "moveTo": cur = [a[0]]
        elif op == "lineTo": cur.append(a[0])
        elif op == "qCurveTo":
            pts = list(a)
            if pts[-1] is None:          # closed contour with no on-curve point
                off = pts[:-1]
                start = tuple((off[-1][k] + off[0][k]) / 2 for k in (0, 1))
                cur, pts = [start], off + [start]
            off, end, p0 = pts[:-1], pts[-1], cur[-1]
            for i, c in enumerate(off):
                p2 = end if i == len(off) - 1 else tuple((c[k] + off[i + 1][k]) / 2 for k in (0, 1))
                for t in np.linspace(0.125, 1, 8):
                    cur.append(tuple((1-t)**2*p0[k] + 2*(1-t)*t*c[k] + t*t*p2[k] for k in (0, 1)))
                p0 = p2
            if not off: cur.append(end)
        elif op == "closePath": out.append(cur)
    return out


def raster(cs):
    pts = np.array([p for c in cs for p in c])
    x0, y1 = pts[:, 0].min(), pts[:, 1].max()
    w = int((pts[:, 0].max() - x0) * SCALE) + 2 * PAD
    h = int((y1 - pts[:, 1].min()) * SCALE) + 2 * PAD
    wind = np.zeros((h, w), int)          # non-zero winding, so counters stay open
    for c in cs:
        c = np.array(c)
        area = np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1])
        rr, cc = polygon((y1 - c[:, 1]) * SCALE + PAD, (c[:, 0] - x0) * SCALE + PAD, (h, w))
        wind[rr, cc] += 1 if area > 0 else -1
    return wind != 0, x0, y1


def graph(skel):
    """Skeleton pixels -> edges between nodes (loose ends and junction clusters)."""
    px = set(map(tuple, np.argwhere(skel)))
    def nb(p):
        out = []
        for d in N8:
            q = (p[0] + d[0], p[1] + d[1])
            if q not in px: continue
            # skip a diagonal already reachable through a 4-neighbour
            if d[0] and d[1] and ((p[0] + d[0], p[1]) in px or (p[0], p[1] + d[1]) in px): continue
            out.append(q)
        return out
    adj = {p: nb(p) for p in px}
    special = {p for p in px if len(adj[p]) != 2}
    node, nodes = {}, []
    for p in special:
        if p in node: continue
        i, stack, members = len(nodes), [p], []
        node[p] = i
        while stack:
            q = stack.pop(); members.append(q)
            if len(adj[q]) < 3: continue
            for r in adj[q]:
                if r in special and len(adj[r]) > 2 and r not in node: node[r] = i; stack.append(r)
        nodes.append(np.mean(members, axis=0))
    edges, seen = [], set()
    for p in special:
        for q in adj[p]:
            if (p, q) in seen or node.get(q) == node[p]: continue
            path, a, b = [p, q], p, q
            while b not in special:
                nxt = [r for r in adj[b] if r != a]
                if not nxt: break
                a, b = b, nxt[0]; path.append(b)
            seen.add((p, q)); seen.add((path[-1], path[-2]))
            if path[-1] not in node: continue
            edges.append([node[p], node[path[-1]], np.array(path, float)])
    covered = set(special) | {tuple(map(int, q)) for e in edges for q in e[2]}
    for p in sorted(px - covered):        # pure loops (o, 0)
        if p in covered: continue
        path, a, b = [p], None, p
        while True:
            nxt = [r for r in adj[b] if r != a and r not in covered and (r != p or len(path) > 3)]
            covered.add(b)
            if not nxt or nxt[0] == p: break
            a, b = b, nxt[0]; path.append(b)
        path.append(p)
        nodes.append(np.array(p, float)); edges.append([len(nodes) - 1] * 2 + [np.array(path, float)])
    return nodes, edges


def prune(edges, pen):
    while True:
        deg = {}
        for a, b, _ in edges: deg[a] = deg.get(a, 0) + 1; deg[b] = deg.get(b, 0) + 1
        bad = [i for i, (a, b, p) in enumerate(edges)
               if (deg[a] == 1) != (deg[b] == 1) and len(p) < pen * 0.9]
        if not bad: return edges
        edges.pop(min(bad, key=lambda i: len(edges[i][2])))


def heading(path, k=14):
    v = path[min(k, len(path) - 1)] - path[0]
    return v / (np.linalg.norm(v) + 1e-9)


def walk(edges):
    left, strokes = list(edges), []
    while left:
        deg = {}
        for a, b, _ in left: deg[a] = deg.get(a, 0) + 1; deg[b] = deg.get(b, 0) + 1
        starts = []
        for i, (a, b, p) in enumerate(left):
            for rev, n in ((False, a), (True, b)):
                q = p[::-1] if rev else p
                # prefer loose ends, then the upper left, which is where hands begin
                starts.append((0 if deg[n] == 1 else 1, q[0][0] * 0.6 + q[0][1], i, rev))
        _, _, i, rev = min(starts)
        a, b, p = left.pop(i)
        stroke, end = (p[::-1], a) if rev else (p, b)
        while True:
            inc = heading(stroke[::-1]) * -1
            best = None
            for j, (a, b, p) in enumerate(left):
                for rev, n in ((False, a), (True, b)):
                    if n != end: continue
                    q = p[::-1] if rev else p
                    s = float(np.dot(inc, heading(q)))
                    if best is None or s > best[0]: best = (s, j, rev)
            if best is None or best[0] < -0.75: break
            a, b, p = left.pop(best[1])
            q, end = (p[::-1], a) if best[2] else (p, b)
            stroke = np.vstack([stroke, q])
        strokes.append(stroke)
    return strokes


out = {}
for code, name in sorted(cmap.items()):
    svg = SVGPathPen(glyphs, ntos=lambda v: str(int(round(v))))
    glyphs[name].draw(TransformPen(svg, (1, 0, 0, -1, 0, 0)))
    entry = {"w": int(round(glyphs[name].width)), "d": svg.getCommands(), "s": []}
    cs = contours(name)
    if cs:
        mask, x0, y1 = raster(cs)
        skel = skeletonize(mask)
        pen = float(np.median(distance_transform_edt(mask)[skel])) * 2
        strokes = walk(prune(graph(skel)[1], pen))
        if not strokes:                   # a dot: one tiny dab in the middle
            r, c = np.argwhere(mask).mean(axis=0)
            strokes = [np.array([[r, c - 1], [r, c + 1]])]
        # long strokes first; dots and crossbars go on afterwards, as they do by hand
        big = max(len(s) for s in strokes)
        strokes.sort(key=lambda s: len(s) < big * 0.3)
        if chr(code) in REVERSE: strokes[0] = strokes[0][::-1]
        for s in strokes:
            if len(s) > 12: s = gaussian_filter1d(s, 2.5, axis=0, mode="nearest")
            n = max(2, int(len(s) / 7))
            s = s[np.linspace(0, len(s) - 1, n).round().astype(int)]
            pts = [v for r, c in s for v in (int(round((c - PAD) / SCALE + x0)), int(round((r - PAD) / SCALE - y1)))]
            entry["s"].append(pts)
        entry["p"] = round(pen / SCALE)
    out[chr(code)] = entry

with open(os.path.join(ROOT, "data/glyphs.js"), "w") as f:
    f.write("/* Generated by scripts/build-glyphs.py from Vinit Hand Natural. y points down, baseline at 0, 1000 units per em. */\n")
    f.write("window.FountainGlyphs=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(out), "glyphs", os.path.getsize(os.path.join(ROOT, "data/glyphs.js")) // 1024, "KB")
