from fontTools.ttLib import TTFont

CODE = 0xFB7D


def report(label, path):
    print(f"== {label}: {path}", flush=True)
    try:
        font = TTFont(path)
    except Exception as error:  # noqa: BLE001 - probe script, print and move on
        print("OPEN FAILED:", error, flush=True)
        return
    name = font.getBestCmap().get(CODE)
    print("glyph name:", name, flush=True)
    if name is None:
        print("NOT IN CMAP", flush=True)
        return
    glyf = font["glyf"]
    glyph = glyf[name]
    print("numberOfContours:", glyph.numberOfContours, flush=True)
    print("bbox:", (glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax), flush=True)
    if glyph.numberOfContours > 0:
        coords, ends, flags = glyph.getCoordinates(glyf)
        start = 0
        for i, end in enumerate(ends):
            points = list(range(start, end + 1))
            on_curve = sum(1 for p in points if flags[p] & 1)
            print(
                f"contour {i}: {len(points)} points, {on_curve} on-curve, "
                f"flags {[int(flags[p]) & 1 for p in points]}, "
                f"coords {[(round(coords[p][0]), round(coords[p][1])) for p in points]}",
                flush=True,
            )
            start = end + 1
    print("tables:", sorted(font.keys()), flush=True)


report("original", "/tmp/original.woff2")
report("v1.5-ttf", "/tmp/page_566.ttf")
report("deployed", "/tmp/deployed.woff2")
