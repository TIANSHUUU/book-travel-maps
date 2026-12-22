#!/usr/bin/env python3
"""Print a book's route as one line per chapter, for quick checks after merging.

Usage: python3 tools/book_outline.py books/<id>.js [first] [last]

Each line is the chapter number and its stop ids, with the travel mode in
brackets. It also lists text fields that use the first person (我), which the
writing rules forbid. Exit status 1 if any are found.
"""
import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import load_book  # noqa: E402

FIRST_PERSON = re.compile("我")


def outline(book, first=1, last=None):
    lines = []
    for ch in book.get("chapters", []):
        if ch["n"] < first or (last is not None and ch["n"] > last):
            continue
        stops = " > ".join(s["place"] + ("(%s)" % s["mode"] if s.get("mode") else "") for s in ch["stops"])
        lines.append("%d %s" % (ch["n"], stops))
    return lines


def _text_fields(obj, path=""):
    if isinstance(obj, dict):
        for key, value in obj.items():
            yield from _text_fields(value, "%s.%s" % (path, key) if path else key)
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from _text_fields(value, "%s[%d]" % (path, i))
    elif isinstance(obj, str):
        yield path, obj


def first_person_fields(book):
    return [path for path, text in _text_fields(book) if FIRST_PERSON.search(text)]


def main(argv=None):
    parser = argparse.ArgumentParser(description="Print a book's stops chapter by chapter.")
    parser.add_argument("path")
    parser.add_argument("first", nargs="?", type=int, default=1)
    parser.add_argument("last", nargs="?", type=int)
    args = parser.parse_args(argv)
    book = load_book(args.path)
    print("%d chapters, %d places, countries: %s" % (
        len(book["chapters"]), len(book["places"]), " ".join(sorted(book["countries"]))))
    for line in outline(book, args.first, args.last):
        print(line)
    found = first_person_fields(book)
    print("first person: " + (", ".join(found) if found else "none"))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
