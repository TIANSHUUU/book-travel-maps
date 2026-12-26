#!/usr/bin/env python3
"""Save the streets, railways and water of a small area for the street map of a book.

Usage: python3 tools/street_lines.py <name> <south> <west> <north> <east>

Asks OpenStreetMap (Overpass API) once and writes assets/streets/<name>.js:
lines grouped by their width in metres, as [lat, lng] pairs with five decimals.
The data is under the Open Database Licence; the map page names the source.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
USER_AGENT = "book-maps-checker/1.0"
ROADS = {"primary": 13, "secondary": 14, "tertiary": 11, "unclassified": 7,
         "residential": 6, "living_street": 5, "pedestrian": 5}
WATER_WIDTH = 20
HEADER = """/* Streets, railways and water, from OpenStreetMap contributors, under the
   Open Database Licence: https://www.openstreetmap.org/copyright
   Written by tools/street_lines.py; don't edit by hand. */
"""


def query(south, west, north, east):
    box = "(%s,%s,%s,%s)" % (south, west, north, east)
    return ('[out:json][timeout:60];(way["highway"~"^(%s)$"]%s;way["railway"="rail"]%s;'
            'way["waterway"~"^(river|canal)$"]%s;);out tags geom;' % ("|".join(sorted(ROADS)), box, box, box))


def _metres(text):
    try:
        return float(str(text).split()[0])
    except (ValueError, IndexError):
        return None


def group(elements):
    """{"roads": [{"width", "lines"}], "rails": [...], "water": [...]}, widest roads last.
    Tunnels are left out: they are not part of the street scene."""
    roads, rails, water = {}, [], []
    for e in elements:
        tags, geometry = e.get("tags", {}), e.get("geometry") or []
        if len(geometry) < 2 or tags.get("tunnel") not in (None, "no") or tags.get("area") == "yes":
            continue
        line = [[round(p["lat"], 5), round(p["lon"], 5)] for p in geometry]
        if tags.get("railway"):
            rails.append(line)
        elif tags.get("waterway"):
            water.append(line)
        else:
            width = _metres(tags.get("width")) or ROADS[tags["highway"]]
            roads.setdefault(max(3, min(30, round(width))), []).append(line)
    return {"roads": [{"width": w, "lines": roads[w]} for w in sorted(roads)],
            "rails": rails, "water": [{"width": WATER_WIDTH, "lines": water}]}


def dump(name, box, lines):
    data = dict(lines, bounds=[[box[0], box[1]], [box[2], box[3]]])
    return "%swindow.STREETS = window.STREETS || {};\nwindow.STREETS[%s] = %s;\n" % (
        HEADER, json.dumps(name), json.dumps(data, separators=(",", ":")))


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 5:
        print(__doc__, file=sys.stderr)
        return 2
    name, box = args[0], [float(a) for a in args[1:]]
    request = urllib.request.Request(
        OVERPASS_URL, data=urllib.parse.urlencode({"data": query(*box)}).encode(),
        headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=90) as response:
        elements = json.load(response)["elements"]
    path = os.path.join(HERE, os.pardir, "assets", "streets", name + ".js")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(dump(name, box, group(elements)))
    print("%d lines, %d KB" % (len(elements), os.path.getsize(path) // 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
