#!/usr/bin/env python3
"""Read, write and merge book data files (books/<id>.js).

A book file is JSON wrapped in JavaScript so that pages opened from file://
can load it with a <script> tag:

    window.BOOK_DATA = window.BOOK_DATA || {};
    window.BOOK_DATA["<id>"] = { ...strict JSON... };

Usage:
  python3 tools/book_data.py new <path> --id ID --title T --author A --year Y
                                 [--original-title OT] [--author-original AO]
  python3 tools/book_data.py merge <path> <fragment.json>
"""
import argparse
import json
import os
import re
import sys

HEADER = "window.BOOK_DATA = window.BOOK_DATA || {};\n"
ID_PATTERN = r"[a-z0-9]+(?:-[a-z0-9]+)*"
WRAPPER_RE = re.compile(
    r'^\s*window\.BOOK_DATA\s*=\s*window\.BOOK_DATA\s*\|\|\s*\{\};\s*'
    r'window\.BOOK_DATA\["(' + ID_PATTERN + r')"\]\s*=\s*(.*?);?\s*$',
    re.S,
)


def parse_book_js(text):
    match = WRAPPER_RE.match(text)
    if not match:
        raise ValueError("not a book data file: wrapper not found")
    key, body = match.group(1), match.group(2)
    book = json.loads(body)
    if book.get("id") != key:
        raise ValueError('wrapper key "%s" does not match id "%s"' % (key, book.get("id")))
    return book


def dump_book_js(book):
    body = json.dumps(book, ensure_ascii=False, indent=2)
    return '%swindow.BOOK_DATA["%s"] = %s;\n' % (HEADER, book["id"], body)


def load_book(path):
    with open(path, encoding="utf-8") as f:
        return parse_book_js(f.read())


def save_book(path, book):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(dump_book_js(book))
    os.replace(tmp, path)


def new_book(book_id, title, author, year, original_title="", author_original=""):
    return {
        "id": book_id,
        "title": title,
        "original_title": original_title,
        "author": author,
        "author_original": author_original,
        "travel_year": year,
        "chapters": [],
        "places": {},
        "countries": {},
    }


def _filled(value):
    return value not in (None, "", [], {})


def _check_fragment(fragment):
    chapter = fragment.get("chapter")
    if chapter is not None and not (isinstance(chapter, dict) and isinstance(chapter.get("n"), int)):
        raise ValueError('"chapter" must be an object with an integer "n"')
    for key in ("places", "countries", "plants"):
        if key in fragment and not isinstance(fragment[key], dict):
            raise ValueError('"%s" must be an object' % key)
    for name, plant in fragment.get("plants", {}).items():
        if not isinstance(plant, dict):
            raise ValueError('plant "%s" must be an object' % name)
    for pid, place in fragment.get("places", {}).items():
        if not isinstance(place, dict):
            raise ValueError('place "%s" must be an object' % pid)
        visits = place.get("visits")
        if visits is None:
            continue
        if not isinstance(visits, list) or not all(
                isinstance(v, dict) and isinstance(v.get("chapter"), int) for v in visits):
            raise ValueError('visits of place "%s" must be a list of objects with an integer "chapter"' % pid)
    signs = fragment.get("signs", [])
    if not isinstance(signs, list) or not all(isinstance(s, dict) and s.get("era") and (s.get("place") or s.get("name"))
                                              for s in signs):
        raise ValueError('"signs" must be a list of objects with "era" and "place" or "name"')


def merge_life(old, new, chapter):
    """The lines of a shop's history. Those of a chapter replace the ones that
    chapter gave before; a line without a chapter replaces the one of the same date."""
    chapters = {line.get("chapter") for line in new} | {chapter}
    dates = {line.get("when") for line in new if "chapter" not in line}
    return [line for line in old
            if (line["chapter"] not in chapters if "chapter" in line else line.get("when") not in dates)] + new


def merge_sign(book, sign):
    """Update the sign of the same place, or of the same name, in that year; else add one.

    Shops may share a name: then the nearest to the new position is meant.
    """
    signs = book.setdefault("signs", [])
    same_era = [s for s in signs if s["era"] == sign["era"]]
    found = [s for s in same_era if sign.get("place") and s.get("place") == sign["place"]] or \
        [s for s in same_era if sign.get("name") and s.get("name") == sign["name"]
         and s.get("place") in (None, sign.get("place"))]
    if len(found) > 1:
        if not (sign.get("lat") and sign.get("lng")):
            raise ValueError("%d signs are called %s in %s: give lat and lng" % (len(found), sign["name"], sign["era"]))
        found.sort(key=lambda s: abs(s["lat"] - sign["lat"]) + abs(s["lng"] - sign["lng"]))
    current = found[0] if found else {"era": sign["era"]}
    if not found:
        signs.append(current)
    current.update({k: v for k, v in sign.items() if _filled(v)})
    place = book["places"].get(current.get("place"), {})
    for key in ("name", "kind"):
        if key not in current and key in place:
            current[key] = place[key]


def _first_year(line):
    found = re.search(r"\d{4}", str(line.get("when", "")))
    return int(found.group()) if found else 9999


def merge_fragment(book, fragment):
    """Merge one chapter's fragment into book (in place) and return book.

    fragment = {"chapter": {...}, "places": {...}, "countries": {...}, "plants": {...},
    "signs": [...]}, each key optional.
    A chapter replaces the chapter with the same n. An existing place, country
    or plant keeps a field unless the fragment gives a non-empty value for it. Visits are
    merged by chapter; the fragment's visit wins. So are the lines of "life" in a
    book about a street; they are sorted by the first year in "when". Its "signs" are
    matched by year and place, or year and name.
    """
    _check_fragment(fragment)
    chapter = fragment.get("chapter")
    if chapter:
        others = [c for c in book["chapters"] if c["n"] != chapter["n"]]
        book["chapters"] = sorted(others + [chapter], key=lambda c: c["n"])

    for pid, place in fragment.get("places", {}).items():
        current = book["places"].setdefault(pid, {})
        for key, value in place.items():
            if key == "visits":
                by_chapter = {v["chapter"]: v for v in current.get("visits", [])}
                for visit in value:
                    by_chapter[visit["chapter"]] = visit
                current["visits"] = [by_chapter[n] for n in sorted(by_chapter)]
            elif key == "life":
                lines = merge_life(current.get("life", []), value, chapter and chapter["n"])
                current["life"] = sorted(lines, key=_first_year)
            elif _filled(value):
                current[key] = value

    for code, country in fragment.get("countries", {}).items():
        current = book["countries"].setdefault(code, {})
        for key, value in country.items():
            if _filled(value):
                current[key] = value

    for name, plant in fragment.get("plants", {}).items():
        current = book.setdefault("plants", {}).setdefault(name, {})
        for key, value in plant.items():
            if _filled(value):
                current[key] = value

    for sign in fragment.get("signs", []):
        merge_sign(book, sign)
    return book


def main(argv=None):
    parser = argparse.ArgumentParser(description="Create or update a book data file.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    new = sub.add_parser("new", help="create an empty book file")
    new.add_argument("path")
    new.add_argument("--id", required=True)
    new.add_argument("--title", required=True)
    new.add_argument("--author", required=True)
    new.add_argument("--year", required=True, type=int)
    new.add_argument("--original-title", default="")
    new.add_argument("--author-original", default="")
    merge = sub.add_parser("merge", help="merge a chapter fragment into a book file")
    merge.add_argument("path")
    merge.add_argument("fragment")
    args = parser.parse_args(argv)

    if args.cmd == "new":
        if not re.fullmatch(ID_PATTERN, args.id):
            print("invalid id: use lowercase letters, digits and hyphens", file=sys.stderr)
            return 1
        if os.path.exists(args.path):
            print("refusing to overwrite %s" % args.path, file=sys.stderr)
            return 1
        save_book(args.path, new_book(args.id, args.title, args.author, args.year,
                                      args.original_title, args.author_original))
        print("created %s" % args.path)
        return 0

    try:
        book = load_book(args.path)
        with open(args.fragment, encoding="utf-8") as f:
            merge_fragment(book, json.load(f))
    except (ValueError, OSError) as e:
        print("cannot merge %s: %s" % (args.fragment, e), file=sys.stderr)
        return 1
    save_book(args.path, book)
    print("merged %s into %s" % (args.fragment, args.path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
