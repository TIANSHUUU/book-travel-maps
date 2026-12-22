#!/usr/bin/env python3
"""Check every wiki link in a book data file: the article must exist and must
not be a disambiguation page (many plain city names are).

Usage: python3 tools/wikicheck.py books/<id>.js

Needs network: asks each Wikipedia's API, up to 40 titles per request.
Exit status: 0 all links fine, 1 problems found, 2 lookup failed.
"""
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import load_book  # noqa: E402

BATCH = 40
USER_AGENT = "book-maps-checker/1.0"


def links_by_host(book):
    """{"https://zh.wikipedia.org": [(place id, article title)], ...} in place order."""
    found = {}
    for pid, place in book.get("places", {}).items():
        url = place.get("wiki")
        if not url or "/wiki/" not in url:
            continue
        host, title = url.split("/wiki/", 1)
        found.setdefault(host, []).append((pid, urllib.parse.unquote(title).replace("_", " ")))
    return found


def api_query(host, titles):
    params = urllib.parse.urlencode({"action": "query", "titles": "|".join(titles),
                                     "redirects": 1, "prop": "pageprops", "format": "json"})
    request = urllib.request.Request(host + "/w/api.php?" + params, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)["query"]


def check_links(by_host, query=api_query):
    """Return [(kind, place id, title)] with kind "missing" or "disambiguation"."""
    problems = []
    for host, items in by_host.items():
        for start in range(0, len(items), BATCH):
            chunk = items[start:start + BATCH]
            data = query(host, [title for _, title in chunk])
            alias = {}
            for key in ("normalized", "redirects"):
                for entry in data.get(key, []):
                    alias[entry["from"]] = entry["to"]
            pages = {page["title"]: page for page in data.get("pages", {}).values()}
            for pid, title in chunk:
                resolved, seen = title, set()
                while resolved in alias and resolved not in seen:
                    seen.add(resolved)
                    resolved = alias[resolved]
                page = pages.get(resolved)
                if page is None or "missing" in page:
                    problems.append(("missing", pid, title))
                elif "disambiguation" in page.get("pageprops", {}):
                    problems.append(("disambiguation", pid, title))
    return problems


def main(argv=None):
    parser = argparse.ArgumentParser(description="Check wiki links in a book data file.")
    parser.add_argument("path")
    args = parser.parse_args(argv)
    by_host = links_by_host(load_book(args.path))
    try:
        problems = check_links(by_host)
    except (OSError, ValueError, KeyError) as e:
        print("lookup failed: %s" % e, file=sys.stderr)
        return 2
    for kind, pid, title in problems:
        print("%-14s %s  %s" % (kind.upper(), pid, title))
    total = sum(len(items) for items in by_host.values())
    print("%d link(s) checked, %d problem(s)" % (total, len(problems)))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
