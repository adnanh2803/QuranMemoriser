"""Temporary: build page 566 font variants to test in WebKit (see probe-webkit.mjs)."""

import array
import json
import os
import urllib.request

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates

ORIGINAL = "/tmp/original.woff2"
V15 = "/tmp/page_566.ttf"
DEPLOYED = "/tmp/deployed.woff2"
OUT = "/tmp/variants"
SITE = "https://quranmemoriser.adnanhodzic9090.workers.dev"
CODE = 0xFB7D

AAT = ["morx", "mort", "prop", "just", "feat", "bsln", "kerx", "kern", "opbd", "lcar",
       "trak", "ankr", "fmtx", "gasp", "GSUB", "GPOS", "GDEF"]
MINIMAL = {"cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "OS/2", "post"}


def fetch_deployed():
    with urllib.request.urlopen(f"{SITE}/fonts/pages/index.json") as response:
        name = json.load(response)["566"]
    with urllib.request.urlopen(f"{SITE}/fonts/pages/{name}") as response:
        data = response.read()
    with open(DEPLOYED, "wb") as handle:
        handle.write(data)
    return name, len(data)


def load(path):
    font = TTFont(path)
    font.flavor = None
    return font


def contour_bounds(glyph):
    start = 0
    for end in glyph.endPtsOfContours:
        yield start, end
        start = end + 1


def anchor_all(font):
    """Set every point of each contour with fewer than three points on-curve."""
    glyf = font["glyf"]
    glyphs = 0
    for name in glyf.keys():
        glyph = glyf[name]
        if glyph.isComposite() or glyph.numberOfContours <= 0:
            continue
        flags = glyph.flags
        touched = False
        for start, end in contour_bounds(glyph):
            if end - start + 1 >= 3:
                continue
            for i in range(start, end + 1):
                if not flags[i] & 1:
                    flags[i] |= 1
                    touched = True
        if touched:
            glyph.flags = flags
            glyphs += 1
    return glyphs


def anchor_first(font):
    """The current production patch: only the contour's first point on-curve."""
    glyf = font["glyf"]
    glyphs = 0
    for name in glyf.keys():
        glyph = glyf[name]
        if glyph.isComposite() or glyph.numberOfContours <= 0:
            continue
        flags = glyph.flags
        touched = False
        for start, end in contour_bounds(glyph):
            if end - start + 1 >= 3 or flags[start] & 1:
                continue
            flags[start] |= 1
            touched = True
        if touched:
            glyph.flags = flags
            glyphs += 1
    return glyphs


def drop_small(font, min_points=3):
    glyf = font["glyf"]
    dropped = 0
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
                dropped += 1
            start = end + 1
        glyph.coordinates = GlyphCoordinates(new_coords)
        glyph.flags = array.array("B", new_flags)
        glyph.endPtsOfContours = new_ends
        glyph.numberOfContours = len(new_ends)
    return dropped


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


def report(label, path):
    font = TTFont(path)
    name = font.getBestCmap().get(CODE)
    maxp = font["maxp"]
    upem = font["head"].unitsPerEm
    if name is None:
        print(f"{label}: glyph NOT IN CMAP", flush=True)
        return
    glyph = font["glyf"][name]
    points = len(glyph.coordinates) if glyph.numberOfContours > 0 else 0
    print(
        f"{label}: glyph {name} contours {glyph.numberOfContours} points {points} "
        f"upem {upem} maxp {maxp.maxPoints}/{maxp.maxContours}",
        flush=True,
    )


os.makedirs(OUT, exist_ok=True)
try:
    name, size = fetch_deployed()
    print("deployed font:", name, size, flush=True)
    report("deployed", DEPLOYED)
except Exception as error:  # noqa: BLE001 - probe script, report and carry on
    print("deployed fetch failed:", error, flush=True)

report("original", ORIGINAL)
save(load(ORIGINAL), "orig-roundtrip")

try:
    font = load(DEPLOYED)
    print("deployed anchor-first glyphs:", anchor_first(font), flush=True)
    save(font, "dep-anchorfirst")

    font = load(DEPLOYED)
    print("deployed anchor-all glyphs:", anchor_all(font), flush=True)
    save(font, "dep-anchorall")

    font = load(DEPLOYED)
    print("deployed dropped contours:", drop_small(font), flush=True)
    save(font, "dep-dropsmall")
except Exception as error:  # noqa: BLE001 - probe script, report and carry on
    print("deployed variants failed:", error, flush=True)

font = load(ORIGINAL)
print("original anchor-all glyphs:", anchor_all(font), flush=True)
save(font, "anchorall")

font = load(ORIGINAL)
print("original dropped contours:", drop_small(font), flush=True)
save(font, "dropsmall")

font = load(ORIGINAL)
drop_tables(font, keep=MINIMAL)
font["post"].formatType = 3.0
save(font, "minimal")

save(load(V15), "v15")
