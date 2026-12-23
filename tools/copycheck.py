#!/usr/bin/env python3
"""Find text in a book data file that was copied from the book itself.

Usage: python3 tools/copycheck.py books/<id>.js [--min 12] [--source DIR] [--all]

Compares every text field of the book data with the extracted chapters
(work/<id>/sec*.txt by default) and lists the fields that share a run of at
least --min non-space characters with the book. It prints field paths and run
lengths, never the book's text. Chapter and part titles and place or country
names may legitimately match the book, so they are skipped unless --all is given.
Exit status: 0 nothing found, 1 copies found, 2 no source text.
"""
import argparse
import glob
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import load_book  # noqa: E402

NAME_FIELD_RE = re.compile(r"^chapters\[\d+\]\.title$|^parts\[\d+\]\.(sub)?title$|\.name(_original)?$")


def _squash(text):
    return re.sub(r"\s+", "", text)


def _text_fields(obj, path=""):
    if isinstance(obj, dict):
        for key, value in obj.items():
            yield from _text_fields(value, "%s.%s" % (path, key) if path else key)
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from _text_fields(value, "%s[%d]" % (path, i))
    elif isinstance(obj, str) and not obj.startswith("http"):
        yield path, obj


def copied_runs(book, source, n=12, include_names=False):
    """Return [(field path, longest copied run)] for fields sharing >= n characters with source."""
    source = _squash(source)
    grams = {source[i:i + n] for i in range(len(source) - n + 1)}
    found = []
    for path, text in _text_fields(book):
        if not include_names and NAME_FIELD_RE.search(path):
            continue
        t = _squash(text)
        best, i = 0, 0
        while i <= len(t) - n:
            if t[i:i + n] in grams:
                j = i + n
                while j < len(t) and t[i:j + 1] in source:
                    j += 1
                best = max(best, j - i)
                i = j
            else:
                i += 1
        if best:
            found.append((path, best))
    return found


def load_source(folder):
    parts = []
    for name in sorted(glob.glob(os.path.join(folder, "sec*.txt"))):
        with open(name, encoding="utf-8") as f:
            parts.append(f.read())
    return "\n".join(parts)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Find book text copied into a book data file.")
    parser.add_argument("path")
    parser.add_argument("--min", type=int, default=12, help="shortest run to report (default 12)")
    parser.add_argument("--source", help="folder with secNN.txt (default work/<id>)")
    parser.add_argument("--all", action="store_true", help="also check chapter and part titles and names")
    args = parser.parse_args(argv)

    book = load_book(args.path)
    folder = args.source or os.path.join(HERE, os.pardir, "work", book["id"])
    source = load_source(folder)
    if not source:
        print("no sec*.txt in %s: run tools/extract_text.py first" % folder, file=sys.stderr)
        return 2
    found = copied_runs(book, source, args.min, include_names=args.all)
    for path, length in found:
        print("%s: shares %d consecutive characters with the book" % (path, length))
    print("%d field(s) with copied runs of >= %d characters" % (len(found), args.min))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
