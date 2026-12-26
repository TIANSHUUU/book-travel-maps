#!/usr/bin/env python3
"""Check a book data file. Prints warnings and errors; exits 1 if there are errors.

Usage: python3 tools/check_book.py books/<id>.js [--geocode]

--geocode looks each place up on OpenStreetMap's Nominatim (one request per
second, cached in work/geocode_cache.json) and warns when it is far away.
"""
import argparse
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import load_book  # noqa: E402

ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MODES = {"train", "bus", "car", "boat", "plane", "walk", "horse"}
PRECISIONS = {"exact", "approx"}
PLACE_TEXT = ("name", "name_original", "country", "about", "then_now")
COUNTRY_TEXT = ("name", "overview", "food", "peoples", "music", "at_the_time")
BASEMAPS = {"简洁", "地形", "卫星"}  # names in assets/map-view.js
PLANT_COLORS = {"white", "yellow", "pink", "red", "purple", "blue", "green"}
KIND_COLORS = {"orange", "blue", "olive", "purple", "green", "grey"}  # .kind-* in assets/style.css
KIND_SHAPES = {"dot", "ring", "square"}
SIGN_SIDES = {"N", "S", "E", "W"}
STREET_KM = 3  # signs of a street book lie this close to the middle of its frame
BBOX_TOLERANCE = 0.5
LONG_LEG_KM = 1500
SAME_SPOT_KM = 0.5
GEOCODE_LIMIT_KM = {"exact": 50, "approx": 200}
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "book-maps-checker/1.0"
CACHE_PATH = os.path.join(HERE, os.pardir, "work", "geocode_cache.json")


def _text(value):
    return isinstance(value, str) and value.strip() != ""


def _num(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _valid_coords(value):
    return isinstance(value, list) and len(value) == 2 and all(_num(v) for v in value)


def part_errors(parts, chapter_count):
    """Errors in the optional "parts" list: each part names its first chapter."""
    if not isinstance(parts, list) or not parts:
        return ["book: parts must be a non-empty list (leave it out if the book has none)"]
    out, previous = [], 0
    for i, part in enumerate(parts, 1):
        where = "part %d" % i
        if not isinstance(part, dict):
            out.append("%s: must be an object" % where)
            continue
        if not _text(part.get("title")):
            out.append("%s: missing title" % where)
        if "subtitle" in part and not _text(part["subtitle"]):
            out.append("%s: subtitle must be text (leave it out if there is none)" % where)
        start = part.get("from")
        if not _is_int(start):
            out.append("%s: from must be a whole number" % where)
            continue
        if i == 1 and start != 1:
            out.append("%s: the first part must start at chapter 1" % where)
        elif not previous < start <= chapter_count:
            out.append("%s: from must be after the part before it and within the book" % where)
        previous = start
    return out


def zone_errors(zones):
    """Errors in the optional "altitude_zones" list: vegetation belts from low to high."""
    if not isinstance(zones, list) or not zones:
        return ["book: altitude_zones must be a non-empty list (leave it out if there are none)"]
    out, previous = [], None
    for i, zone in enumerate(zones, 1):
        where = "altitude zone %d" % i
        if not isinstance(zone, dict):
            out.append("%s: must be an object" % where)
            continue
        if not _text(zone.get("name")):
            out.append("%s: missing name" % where)
        start = zone.get("from")
        if not _is_int(start):
            out.append("%s: from must be a whole number of metres" % where)
            continue
        if i == 1 and start != 0:
            out.append("%s: the first zone must start at 0" % where)
        elif previous is not None and start <= previous:
            out.append("%s: from must go up from zone to zone" % where)
        previous = start
    return out


def plant_errors(book):
    """Errors in the optional "plants" of the book and of each visit."""
    catalog, out = book.get("plants", {}), []
    if not isinstance(catalog, dict):
        return ["book: plants must be an object keyed by the plant's name"]
    for name, plant in catalog.items():
        where = "plant %s" % name
        if not isinstance(plant, dict):
            out.append("%s: must be an object" % where)
            continue
        if not _text(plant.get("latin")):
            out.append("%s: missing latin" % where)
        if "color" in plant and plant["color"] not in PLANT_COLORS:
            out.append("%s: color must be one of %s" % (where, ", ".join(sorted(PLANT_COLORS))))
        photo = plant.get("photo")
        if photo is not None and not (isinstance(photo, dict) and _is_int(photo.get("id"))
                                      and _text(photo.get("credit"))):
            out.append("%s: photo needs a whole-number id and a credit" % where)
    seen = set()
    for pid, place in book["places"].items():
        visits = place.get("visits") if isinstance(place, dict) else None
        for visit in visits if isinstance(visits, list) else []:
            if not isinstance(visit, dict) or "plants" not in visit:
                continue
            where = "place %s: visit in chapter %s" % (pid, visit.get("chapter"))
            if not isinstance(visit["plants"], list):
                out.append("%s: plants must be a list" % where)
                continue
            here = set()
            for item in visit["plants"]:
                name = item.get("name") if isinstance(item, dict) else None
                if not isinstance(name, str) or name not in catalog:
                    out.append("%s: plant %r is not in the book's plants" % (where, name))
                    continue
                if name in here:
                    out.append("%s: plant %s is listed twice" % (where, name))
                if not _text(item.get("note")):
                    out.append("%s: plant %s has no note" % (where, name))
                here.add(name)
            seen |= here
    out.extend("plant %s: not seen at any place" % name for name in catalog if name not in seen)
    return out


def check_book(book, bboxes):
    """Return (errors, warnings), both lists of strings."""
    errors, warnings = [], []
    err = errors.append
    if not isinstance(book, dict):
        err("book: must be an object")
        return errors, warnings

    if not (isinstance(book.get("id"), str) and ID_RE.match(book["id"])):
        err("book: id must use lowercase letters, digits and hyphens")
    for key in ("title", "author"):
        if not _text(book.get(key)):
            err("book: missing %s" % key)
    year = book.get("travel_year")
    if not isinstance(year, int) or isinstance(year, bool):
        err("book: travel_year must be a whole number")
    if "then_year" in book and not _is_int(book["then_year"]):
        err("book: then_year must be a whole number (leave it out if it is travel_year)")
    for key in ("travel_label", "then_label", "chapter_unit"):
        if key in book and not _text(book[key]):
            err("book: %s must be text (leave it out if there is none)" % key)
    chapters, places, countries = book.get("chapters"), book.get("places"), book.get("countries")
    if not isinstance(chapters, list) or not isinstance(places, dict) or not isinstance(countries, dict):
        err("book: chapters must be a list; places and countries must be objects")
        return errors, warnings

    if "fit_zoom" in book and not (_is_int(book["fit_zoom"]) and 5 <= book["fit_zoom"] <= 19):
        err("book: fit_zoom must be a whole number from 5 to 19")
    if "basemap" in book and book["basemap"] not in BASEMAPS:
        err("book: basemap must be one of %s" % "、".join(sorted(BASEMAPS)))
    if "altitude_zones" in book:
        errors.extend(zone_errors(book["altitude_zones"]))
    errors.extend(plant_errors(book))
    errors.extend(street_errors(book))
    if "parts" in book:
        errors.extend(part_errors(book["parts"], len(chapters)))

    stops_by_chapter = {}
    for expected, ch in enumerate(chapters, 1):
        if not isinstance(ch, dict):
            err("chapter %d: must be an object" % expected)
            continue
        n = ch.get("n")
        where = "chapter %s" % n
        if not _is_int(n):
            err("chapter %s: n must be a whole number" % (n,))
            continue
        if n != expected:
            err("%s: chapters must be numbered 1, 2, 3... in order (expected %d)" % (where, expected))
        for key in ("title", "summary"):
            if not _text(ch.get(key)):
                err("%s: missing %s" % (where, key))
        stops = ch.get("stops")
        if not isinstance(stops, list) or not stops:
            err("%s: needs at least one stop" % where)
            continue
        ids = stops_by_chapter.setdefault(n, set())
        for stop in stops:
            if not isinstance(stop, dict):
                err("%s: stop must be an object" % where)
                continue
            pid, mode = stop.get("place"), stop.get("mode")
            if not isinstance(pid, str):
                err("%s: stop place must be a string" % where)
                continue
            if mode is not None and not isinstance(mode, str):
                err("%s: stop mode must be a string (stop %r)" % (where, pid))
                continue
            ids.add(pid)
            if pid not in places:
                err("%s: stop %r is not in places" % (where, pid))
            if mode is not None and mode not in MODES:
                err("%s: unknown mode %r at stop %r" % (where, mode, pid))

    for pid, p in places.items():
        where = "place %s" % pid
        if not isinstance(p, dict):
            err("%s: must be an object" % where)
            continue
        appears = sorted(n for n, ids in stops_by_chapter.items()
                         if pid in ids and _is_int(n))
        if not ID_RE.match(pid):
            err("%s: id must use lowercase letters, digits and hyphens" % where)
        for key in PLACE_TEXT:
            if key == "about" and "eras" in book:
                continue  # a street book tells it in "life"
            if not _text(p.get(key)):
                err("%s: missing %s" % (where, key))
        if p.get("precision") not in PRECISIONS:
            err("%s: precision must be exact or approx" % where)
        if "wiki" in p and not (isinstance(p["wiki"], str) and p["wiki"].startswith("https://")):
            err("%s: wiki must be an https:// link" % where)
        if "major" in p and p["major"] is not True:
            err("%s: major must be true (leave it out otherwise)" % where)
        if "elevation" in p and not (_is_int(p["elevation"]) and -430 <= p["elevation"] <= 8849):
            err("%s: elevation must be a whole number of metres" % where)
        if not appears:
            err("%s: not used in any chapter's stops" % where)
        visits = p.get("visits")
        if not isinstance(visits, list) or not visits:
            err("%s: needs at least one visit" % where)
            visits = []
        good_visits = []
        for visit in visits:
            if not isinstance(visit, dict):
                err("%s: visit must be an object" % where)
                continue
            c = visit.get("chapter")
            if not _is_int(c):
                err("%s: visit chapter must be a whole number" % where)
                continue
            good_visits.append(visit)
            if not _text(visit.get("text")):
                err("%s: visit in chapter %s has no text" % (where, c))
            if c not in appears:
                err("%s: visit in chapter %s, but the place is not in that chapter's stops" % (where, c))
        if appears and not any(v.get("chapter") == appears[0] for v in good_visits):
            err("%s: first appears in chapter %d but has no visit for it" % (where, appears[0]))
        code = p.get("country")
        if not isinstance(code, str):
            err("%s: country must be a string" % where)
            code = None
        elif code not in countries:
            err("%s: country %r is not in countries" % (where, code))
        lat, lng = p.get("lat"), p.get("lng")
        if not (_num(lat) and _num(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
            err("%s: lat/lng missing or out of range" % where)
        elif code in bboxes:
            min_lng, min_lat, max_lng, max_lat = bboxes[code]
            t = BBOX_TOLERANCE
            if not (min_lat - t <= lat <= max_lat + t and min_lng - t <= lng <= max_lng + t):
                err("%s: (%s, %s) is outside %s" % (where, lat, lng, code))
        elif _text(code):
            err("%s: tools/country_bbox.json has no entry for %s" % (where, code))

    for code, c in countries.items():
        if not isinstance(c, dict):
            err("country %s: must be an object" % code)
            continue
        for key in COUNTRY_TEXT:
            if not _text(c.get(key)):
                err("country %s: missing %s" % (code, key))
    if not errors:
        warnings.extend(leg_warnings(book))
    return errors, warnings


def _ids(items, what, out):
    """The ids of a list of objects, reporting missing and repeated ones."""
    seen = []
    for i, item in enumerate(items if isinstance(items, list) else [], 1):
        found = item.get("id") if isinstance(item, dict) else None
        if not (isinstance(found, str) and ID_RE.match(found)):
            out.append("%s %d: id must use lowercase letters, digits and hyphens" % (what, i))
        elif found in seen:
            out.append("%s %s: listed twice" % (what, found))
        else:
            seen.append(found)
    return seen


def _is_frame(frame):
    return isinstance(frame, list) and len(frame) == 2 and all(_valid_coords(c) for c in frame)


def street_errors(book):
    """Errors in a book that shows one street through the years ("eras" and "signs")."""
    if "eras" not in book:
        return ["book: %s needs eras" % key for key in ("signs", "kinds") if key in book]
    out, places = [], book["places"]
    for key in ("eras", "kinds", "signs"):
        if not isinstance(book.get(key), list) or not book[key]:
            return ["book: %s must be a non-empty list in a book with eras" % key]
    eras, kinds = _ids(book["eras"], "era", out), _ids(book["kinds"], "kind", out)
    for item in book["eras"] + book["kinds"]:
        if isinstance(item, dict) and not _text(item.get("label", item.get("name"))):
            out.append("%s: missing its label or name" % item.get("id"))
    for era in book["eras"]:
        row = era.get("row") if isinstance(era, dict) else None
        if row is not None and not (isinstance(row, dict) and _text(row.get("title"))
                                    and row.get("count", kinds[0]) in kinds
                                    and row.get("missing", "west") in ("west", "east")
                                    and _text(row.get("short", "-"))):
            out.append("era %s: row needs a title; count is a kind, missing is west or east, short is text" % era.get("id"))
        if isinstance(era, dict) and "frame" in era and not _is_frame(era["frame"]):
            out.append("era %s: frame must be two [lat, lng] corners" % era.get("id"))
    for kind in book["kinds"]:
        if isinstance(kind, dict) and (kind.get("color") not in KIND_COLORS or kind.get("shape") not in KIND_SHAPES):
            out.append("kind %s: color must be one of %s, shape one of %s" % (
                kind.get("id"), ", ".join(sorted(KIND_COLORS)), ", ".join(sorted(KIND_SHAPES))))
    frame = book.get("frame")
    if not _is_frame(frame):
        return out + ["book: frame must be two [lat, lng] corners"]
    ends = book.get("row_ends")
    if not (isinstance(ends, dict) and all(_text(ends.get(k)) for k in ("west", "east", "mark"))
            and _num(ends.get("mark_lng"))):
        out.append("book: row_ends needs west, east, mark and mark_lng")
    middle = tuple((frame[0][i] + frame[1][i]) / 2 for i in (0, 1))

    first_read, opened = {}, {}
    for ch in book["chapters"]:
        if not isinstance(ch, dict):
            continue
        if ch.get("era") not in eras:
            out.append("chapter %s: era %r is not in eras" % (ch.get("n"), ch.get("era")))
        opened.setdefault(ch.get("era"), ch.get("n"))
        for stop in ch.get("stops") or []:
            if isinstance(stop, dict):
                first_read.setdefault(stop.get("place"), ch.get("n"))
                if stop.get("mode"):
                    out.append("chapter %s: a street book draws no route, so stops have no mode" % ch.get("n"))
    for era in book["eras"]:
        if isinstance(era, dict) and era.get("open"):
            opened[era.get("id")] = 0

    names, placed, shown = set(), set(), {}
    for i, sign in enumerate(book["signs"], 1):
        if not isinstance(sign, dict):
            out.append("sign %d: must be an object" % i)
            continue
        era, name, pid = sign.get("era"), sign.get("name"), sign.get("place")
        where = "sign %d (%s, %s)" % (i, era, name or pid or "no name")
        if era not in eras:
            out.append("%s: era is not in eras" % where)
        if sign.get("kind") not in kinds:
            out.append("%s: kind %r is not in kinds" % (where, sign.get("kind")))
        if name is not None:
            if not _text(name):
                out.append("%s: name must be text (leave it out if it can't be read)" % where)
            elif (era, name, sign.get("lat"), sign.get("lng")) in names:  # two shops may share a name
                out.append("%s: the same sign is already on the map of that year" % where)
            names.add((era, name, sign.get("lat"), sign.get("lng")))
        if "side" in sign and sign["side"] not in SIGN_SIDES:
            out.append("%s: side must be N, S, E or W" % where)
        for key in ("row", "moved"):
            if key in sign and sign[key] is not True:
                out.append("%s: %s must be true (leave it out otherwise)" % (where, key))
        if not (_num(sign.get("lat")) and _num(sign.get("lng"))):
            out.append("%s: lat/lng missing" % where)
        elif haversine_km(middle, (sign["lat"], sign["lng"])) > STREET_KM:
            out.append("%s: more than %d km from the street" % (where, STREET_KM))
        if pid is not None:
            if pid not in places:
                out.append("%s: place is not in places" % where)
            elif not name:
                out.append("%s: a sign with a place needs its name" % where)
            if (era, pid) in placed:
                out.append("%s: the place has two signs in that year" % where)
            placed.add((era, pid))
            shown.setdefault(pid, []).append(era)

    for sign in book["signs"]:
        if isinstance(sign, dict) and sign.get("moved") and sign.get("era") in eras:
            earlier = eras[:eras.index(sign["era"])]
            if not any(e in earlier for e in shown.get(sign.get("place"), [])):
                out.append("sign (%s, %s): moved, but it has no sign in an earlier year" % (sign["era"], sign.get("name")))

    for pid, p in places.items():
        if not isinstance(p, dict):
            continue
        if p.get("kind") not in kinds:
            out.append("place %s: kind %r is not in kinds" % (pid, p.get("kind")))
        n = first_read.get(pid)
        if n is not None and not any(opened.get(e) is not None and opened[e] <= n for e in shown.get(pid, [])):
            out.append("place %s: no sign in a year that is open at chapter %s" % (pid, n))
        life = p.get("life", [])
        if not isinstance(life, list) or not life:
            out.append("place %s: needs life, a list of dated lines" % pid)
            life = []
        for line in life:
            if not (isinstance(line, dict) and _text(line.get("text")) and _text(line.get("when"))
                    and re.search(r"\d{4}", line["when"])):
                out.append("place %s: each line of life needs text, and a when with a year in it" % pid)
            elif "chapter" in line and not (_is_int(line["chapter"]) and 1 <= line["chapter"] <= len(book["chapters"])):
                out.append("place %s: life line %s has no such chapter" % (pid, line["when"]))
        for other in p.get("kin", []):
            if other not in places or other == pid:
                out.append("place %s: kin %r is not another place" % (pid, other))
    return out


def haversine_km(a, b):
    lat1, lng1 = math.radians(a[0]), math.radians(a[1])
    lat2, lng2 = math.radians(b[0]), math.radians(b[1])
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2)
    return 2 * 6371.0 * math.asin(math.sqrt(h))


def build_legs(book):
    """Same rule as BookLogic.buildLegs: a stop with a mode is joined to the
    stop before it in reading order, across chapter boundaries."""
    legs, prev = [], None
    for ch in sorted(book.get("chapters", []), key=lambda c: c.get("n", 0)):
        for stop in ch.get("stops", []):
            if prev is not None and stop.get("mode"):
                legs.append({"from": prev, "to": stop.get("place"),
                             "mode": stop["mode"], "chapter": ch.get("n")})
            prev = stop.get("place")
    return legs


def leg_warnings(book):
    places = book.get("places", {})
    out = []
    for leg in build_legs(book):
        a, b = places.get(leg["from"]), places.get(leg["to"])
        if not a or not b or leg["mode"] == "plane":
            continue
        km = haversine_km((a["lat"], a["lng"]), (b["lat"], b["lng"]))
        if km < SAME_SPOT_KM:
            # usually a mode on a chapter's first stop that repeats the previous chapter's last stop
            out.append("chapter %s: %s -> %s by %s is under %s km; drop the mode if he didn't travel"
                       % (leg["chapter"], leg["from"], leg["to"], leg["mode"], SAME_SPOT_KM))
        elif km > LONG_LEG_KM:
            out.append("chapter %s: %s -> %s by %s is %d km"
                       % (leg["chapter"], leg["from"], leg["to"], leg["mode"], km))
    return out


def nominatim_fetch(name, country):
    query = urllib.parse.urlencode({"q": name, "countrycodes": country.lower(),
                                    "format": "json", "limit": 1})
    request = urllib.request.Request(NOMINATIM_URL + "?" + query,
                                     headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            data = json.load(response)
    finally:
        time.sleep(1)  # Nominatim usage policy: at most one request per second
    return [float(data[0]["lat"]), float(data[0]["lon"])] if data else None


def geocode_warnings(book, cache, fetch=None):
    """Compare each place with OpenStreetMap. Fills cache: "name|CC" -> [lat, lng] or None.

    Stops looking up new names after a 403/429 response or three failures in a row."""
    fetch = fetch or nominatim_fetch
    out = []
    failures, aborted = 0, False
    for pid, p in book.get("places", {}).items():
        if not isinstance(p, dict):
            continue
        name, country = p.get("name_original", ""), p.get("country", "")
        key = "%s|%s" % (name, country)
        if key not in cache or not (cache[key] is None or _valid_coords(cache[key])):
            if aborted:
                continue
            try:
                cache[key] = fetch(name, country)
                failures = 0
            except Exception as e:  # network trouble must not stop the check
                out.append("place %s: lookup failed (%s)" % (pid, e))
                failures += 1
                if (isinstance(e, urllib.error.HTTPError) and e.code in (403, 429)) or failures >= 3:
                    aborted = True
                continue
        found = cache[key]
        if found is None:
            out.append("place %s: OpenStreetMap found nothing for %r" % (pid, name))
            continue
        km = haversine_km((p["lat"], p["lng"]), found)
        if km > GEOCODE_LIMIT_KM.get(p.get("precision"), 50):
            out.append("place %s: %d km from OpenStreetMap's %r at (%.4f, %.4f)"
                       % (pid, km, name, found[0], found[1]))
    if aborted:
        out.append("geocoding aborted after repeated failures; rerun later")
    return out


def load_bboxes():
    with open(os.path.join(HERE, "country_bbox.json"), encoding="utf-8") as f:
        return json.load(f)


def report(errors, warnings):
    for w in warnings:
        print("WARN  " + w)
    for e in errors:
        print("ERROR " + e)
    print("%d error(s), %d warning(s)" % (len(errors), len(warnings)))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Check a book data file.")
    parser.add_argument("path")
    parser.add_argument("--geocode", action="store_true",
                        help="compare coordinates with OpenStreetMap (slow, needs network)")
    args = parser.parse_args(argv)
    try:
        book = load_book(args.path)
    except (OSError, ValueError) as e:
        print("ERROR %s" % e)
        return 1
    try:
        errors, warnings = check_book(book, load_bboxes())
    except Exception as e:
        print("ERROR internal: %s: %s" % (type(e).__name__, e))
        return 1
    if args.geocode and not errors:
        cache = {}
        if os.path.exists(CACHE_PATH):
            try:
                with open(CACHE_PATH, encoding="utf-8") as f:
                    cache = json.load(f)
                if not isinstance(cache, dict):
                    raise ValueError("not an object")
            except (OSError, ValueError):
                print("note: ignoring unreadable geocode cache")
                cache = {}
        try:
            warnings.extend(geocode_warnings(book, cache))
        finally:
            os.makedirs(os.path.dirname(CACHE_PATH), exist_ok=True)
            tmp = CACHE_PATH + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False, indent=1)
            os.replace(tmp, CACHE_PATH)
    report(errors, warnings)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
