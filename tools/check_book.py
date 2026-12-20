#!/usr/bin/env python3
"""Check a book data file. Prints warnings and errors; exits 1 if there are errors.

Usage: python3 tools/check_book.py books/<id>.js
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import load_book  # noqa: E402

ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MODES = {"train", "bus", "car", "boat", "plane", "walk"}
PRECISIONS = {"exact", "approx"}
PLACE_TEXT = ("name", "name_original", "country", "about", "then_now")
COUNTRY_TEXT = ("name", "overview", "food", "peoples", "music", "at_the_time")
BBOX_TOLERANCE = 0.5


def _text(value):
    return isinstance(value, str) and value.strip() != ""


def _num(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def check_book(book, bboxes):
    """Return (errors, warnings), both lists of strings."""
    errors, warnings = [], []
    err = errors.append

    if not (isinstance(book.get("id"), str) and ID_RE.match(book["id"])):
        err("book: id must use lowercase letters, digits and hyphens")
    for key in ("title", "author"):
        if not _text(book.get(key)):
            err("book: missing %s" % key)
    year = book.get("travel_year")
    if not isinstance(year, int) or isinstance(year, bool):
        err("book: travel_year must be a whole number")
    chapters, places, countries = book.get("chapters"), book.get("places"), book.get("countries")
    if not isinstance(chapters, list) or not isinstance(places, dict) or not isinstance(countries, dict):
        err("book: chapters must be a list; places and countries must be objects")
        return errors, warnings

    stops_by_chapter = {}
    for expected, ch in enumerate(chapters, 1):
        n = ch.get("n")
        where = "chapter %s" % n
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
            pid, mode = stop.get("place"), stop.get("mode")
            ids.add(pid)
            if pid not in places:
                err("%s: stop %r is not in places" % (where, pid))
            if mode is not None and mode not in MODES:
                err("%s: unknown mode %r at stop %r" % (where, mode, pid))

    for pid, p in places.items():
        where = "place %s" % pid
        appears = sorted(n for n, ids in stops_by_chapter.items()
                         if pid in ids and isinstance(n, int))
        if not ID_RE.match(pid):
            err("%s: id must use lowercase letters, digits and hyphens" % where)
        for key in PLACE_TEXT:
            if not _text(p.get(key)):
                err("%s: missing %s" % (where, key))
        if p.get("precision") not in PRECISIONS:
            err("%s: precision must be exact or approx" % where)
        if "wiki" in p and not (isinstance(p["wiki"], str) and p["wiki"].startswith("https://")):
            err("%s: wiki must be an https:// link" % where)
        if not appears:
            err("%s: not used in any chapter's stops" % where)
        visits = p.get("visits")
        if not isinstance(visits, list) or not visits:
            err("%s: needs at least one visit" % where)
            visits = []
        for visit in visits:
            c = visit.get("chapter")
            if not _text(visit.get("text")):
                err("%s: visit in chapter %s has no text" % (where, c))
            if c not in appears:
                err("%s: visit in chapter %s, but the place is not in that chapter's stops" % (where, c))
        if appears and not any(v.get("chapter") == appears[0] for v in visits):
            err("%s: first appears in chapter %d but has no visit for it" % (where, appears[0]))
        code = p.get("country")
        if code not in countries:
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
        for key in COUNTRY_TEXT:
            if not _text(c.get(key)):
                err("country %s: missing %s" % (code, key))
    return errors, warnings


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
    args = parser.parse_args(argv)
    try:
        book = load_book(args.path)
    except (OSError, ValueError) as e:
        print("ERROR %s" % e)
        return 1
    errors, warnings = check_book(book, load_bboxes())
    report(errors, warnings)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
