import json
import os

from fontTools.ttLib import TTFont

CODE = 0xFB7D


def prop_mirrors(data):
    if data is None or len(data) < 20:
        return None
    if int.from_bytes(data[4:6], "big") == 0:
        return 0
    lookup = int.from_bytes(data[8:10], "big")
    if lookup != 2:
        return f"lookup {lookup}"
    unit_size = int.from_bytes(data[10:12], "big")
    units = int.from_bytes(data[12:14], "big")
    mirrored = 0
    for unit in range(units):
        at = 20 + unit * unit_size
        if int.from_bytes(data[at : at + 2], "big") == 0xFFFF:
            continue
        if int.from_bytes(data[at + 4 : at + 6], "big") & 0x1F00:
            mirrored += 1
    return mirrored


def probe(label, path):
    info = {"label": label, "bytes": os.path.getsize(path)}
    try:
        font = TTFont(path)
    except Exception as error:  # noqa: BLE001 - probe prints and moves on
        info["error"] = str(error)
        print(json.dumps(info), flush=True)
        return info
    glyph_name = font.getBestCmap().get(CODE)
    info["glyph"] = glyph_name
    if glyph_name is not None:
        glyf = font["glyf"]
        glyph = glyf[glyph_name]
        info["nContours"] = glyph.numberOfContours
        info["bbox"] = [glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax]
        info["advance"] = font["hmtx"][glyph_name][0]
        if glyph.numberOfContours > 0:
            _, ends, flags = glyph.getCoordinates(glyf)
            start = 0
            contours = []
            for end in ends:
                points = list(range(start, end + 1))
                on = sum(1 for point in points if flags[point] & 1)
                contours.append([len(points), on])
                start = end + 1
            info["contours"] = contours
            program = glyph.program.getBytecode()
            info["instructions"] = len(program)
            info["instructionBytes"] = program[:24].hex()
    morx = font.getTableData("morx") if "morx" in font.reader.tables else None
    info["morxBytes"] = len(morx) if morx is not None else None
    if morx is not None and len(morx) >= 8:
        info["morxVersion"] = int.from_bytes(morx[0:2], "big")
        info["morxChains"] = int.from_bytes(morx[4:8], "big")
    prop = font.getTableData("prop") if "prop" in font.reader.tables else None
    info["propBytes"] = len(prop) if prop is not None else None
    info["propMirrors"] = prop_mirrors(prop) if prop is not None else None
    print(json.dumps(info), flush=True)
    return info


original = probe("original", "/tmp/original.woff2")
v15 = probe("v1.5", "/tmp/page_566.ttf")
deployed = probe("deployed", "/tmp/deployed.woff2")

print("== VERDICT", flush=True)
print(
    "sizes: original %d, deployed %d, patched-woff2 %s"
    % (original["bytes"], deployed["bytes"], original["bytes"] != deployed["bytes"]),
    flush=True,
)
print("contours original %s" % (original.get("contours"),), flush=True)
print("contours deployed %s" % (deployed.get("contours"),), flush=True)
print(
    "morx chains %s prop mirrors %s"
    % (deployed.get("morxChains"), deployed.get("propMirrors")),
    flush=True,
)
print(
    "v1.5 contours %s advance %s"
    % (v15.get("contours"), v15.get("advance")),
    flush=True,
)
