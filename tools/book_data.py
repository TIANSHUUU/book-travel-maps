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
WRAPPER_RE = re.compile(
    r'^\s*window\.BOOK_DATA\s*=\s*window\.BOOK_DATA\s*\|\|\s*\{\};\s*'
    r'window\.BOOK_DATA\["([a-z0-9-]+)"\]\s*=\s*(.*?);?\s*$',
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
    with open(path, "w", encoding="utf-8") as f:
        f.write(dump_book_js(book))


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


def merge_fragment(book, fragment):
    """Merge one chapter's fragment into book (in place) and return book.

    fragment = {"chapter": {...}, "places": {...}, "countries": {...}}, each key optional.
    A chapter replaces the chapter with the same n. An existing place or country
    keeps a field unless the fragment gives a non-empty value for it. Visits are
    merged by chapter; the fragment's visit wins.
    """
    chapter = fragment.get("chapter")
    if chapter:
        others = [c for c in book["chapters"] if c["n"] != chapter["n"]]
        book["chapters"] = sorted(others + [chapter], key=lambda c: c["n"])

    for pid, place in fragment.get("places", {}).items():
        current = book["places"].get(pid)
        if current is None:
            book["places"][pid] = place
            continue
        for key, value in place.items():
            if key == "visits":
                by_chapter = {v["chapter"]: v for v in current.get("visits", [])}
                for visit in value:
                    by_chapter[visit["chapter"]] = visit
                current["visits"] = [by_chapter[n] for n in sorted(by_chapter)]
            elif _filled(value):
                current[key] = value

    for code, country in fragment.get("countries", {}).items():
        current = book["countries"].setdefault(code, {})
        for key, value in country.items():
            if _filled(value):
                current[key] = value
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
        if os.path.exists(args.path):
            print("refusing to overwrite %s" % args.path, file=sys.stderr)
            return 1
        save_book(args.path, new_book(args.id, args.title, args.author, args.year,
                                      args.original_title, args.author_original))
        print("created %s" % args.path)
        return 0

    book = load_book(args.path)
    with open(args.fragment, encoding="utf-8") as f:
        merge_fragment(book, json.load(f))
    save_book(args.path, book)
    print("merged %s into %s" % (args.fragment, args.path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
