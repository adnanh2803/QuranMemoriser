"""Temporary: build page 566 font variants to test in WebKit (see probe-webkit.mjs)."""

import array
import os
import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates

ORIGINAL = "/tmp/original.woff2"
V15 = "/tmp/page_566.ttf"
OUT = "/tmp/variants"
CODE = 0xFB7D

AAT = ["morx", "mort", "prop", "just", "feat", "bsln", "kerx", "kern", "opbd", "lcar",
       "trak", "ankr", "fmtx", "gasp", "GSUB", "GPOS", "GDEF"]
MINIMAL = {"cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "OS/2", "post"}


def load(path):
    font = TTFont(path)
    font.flavor = None
    return font


def drop_small(font, min_points=3):
    glyf = font["glyf"]
    removed = 0
    for name in glyf.keys():
        glyph = glyf[name]
        if glyph.isComposite() or glyph.numberOfContours <= 0:
            continue
        coords, flags, ends = glyph.coordinates, glyph.flags, glyph.endPtsOfContours
        new_coords, new_flags, new_ends, start = [], [], [], 0
        for end in ends:
            if end - start + 1 >= min_points:
                new_coords.extend(coords[start : end + 1])
                new_flags.extend(flags[start : end + 1])
                new_ends.append(len(new_coords) - 1)
            else:
                removed += 1
            start = end + 1
        glyph.coordinates = GlyphCoordinates(new_coords)
        glyph.flags = array.array("B", new_flags)
        glyph.endPtsOfContours = new_ends
        glyph.numberOfContours = len(new_ends)
    return removed


def drop_tables(font, keep=None):
    for tag in list(font.keys()):
        if tag == "GlyphOrder":
            continue
        if keep is not None and tag not in keep:
            del font[tag]
        elif keep is None and tag in AAT:
            del font[tag]


def save(font, name):
    path = os.path.join(OUT, name + ".ttf")
    font.save(path)
    print("variant", name, os.path.getsize(path), flush=True)


os.makedirs(OUT, exist_ok=True)

base = TTFont(ORIGINAL)
print("tables:", sorted(base.keys()), flush=True)
maxp = base["maxp"]
name = base.getBestCmap().get(CODE)
glyf = base["glyf"]
points = {n: len(glyf[n].coordinates) for n in glyf.keys() if glyf[n].numberOfContours > 0}
print("upem", base["head"].unitsPerEm, "glyph", name, "points", points.get(name), flush=True)
print("maxp declared: points", maxp.maxPoints, "contours", maxp.maxContours,
      "| actual max points", max(points.values()), flush=True)
print("indexToLocFormat", base["head"].indexToLocFormat, "numGlyphs", maxp.numGlyphs, flush=True)

save(load(ORIGINAL), "orig-roundtrip")

font = load(ORIGINAL)
drop_tables(font)
save(font, "noaat")

font = load(ORIGINAL)
print("small contours removed:", drop_small(font), flush=True)
save(font, "dropsmall")

font = load(ORIGINAL)
font["post"].formatType = 3.0
save(font, "post3")

font = load(ORIGINAL)
drop_tables(font, keep=MINIMAL)
font["post"].formatType = 3.0
drop_small(font)
save(font, "minimal")

font = load(V15)
save(font, "v15")
