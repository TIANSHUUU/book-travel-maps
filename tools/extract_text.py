#!/usr/bin/env python3
"""Split a book into plain-text sections so Claude can read it chapter by chapter.

Usage:
  python3 tools/extract_text.py <file> <book-id> [--by-anchor] [--out work]

Writes <out>/<book-id>/secNN.txt and toc.txt, one line per section:
"NN<TAB>label<TAB>characters".

  .epub      one section per table-of-contents entry; front matter before the
             first entry is skipped; spine files after an entry belong to it.
             Entries that share a file are one section, unless --by-anchor
             splits the file where each entry's anchor is
  .pdf       one section per page (needs pdftotext); scanned PDFs are refused
  .txt .md   one section
"""
import argparse
import glob
import os
import posixpath
import re
import shutil
import subprocess
import sys
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from html.parser import HTMLParser

from book_data import ID_PATTERN

BLOCK_TAGS = {"p", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6",
              "li", "tr", "section", "blockquote",
              "td", "th", "dt", "dd", "ul", "ol", "pre", "hr", "figcaption"}
SKIP_TAGS = {"head", "script", "style", "rt", "rp"}
NS = {
    "c": "urn:oasis:names:tc:opendocument:xmlns:container",
    "opf": "http://www.idpf.org/2007/opf",
    "ncx": "http://www.daisy.org/z3986/2005/ncx/",
}
MIN_CHARS_PER_PAGE = 50


class _TextParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP_TAGS:
            self.skip += 1
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_startendtag(self, tag, attrs):
        if tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in SKIP_TAGS:
            self.skip = max(0, self.skip - 1)
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def html_to_text(html):
    parser = _TextParser()
    parser.feed(html)
    parser.close()
    lines = (re.sub(r"\s+", " ", line).strip() for line in "".join(parser.parts).split("\n"))
    return "\n".join(line for line in lines if line)


def _resolve(base, href):
    return posixpath.normpath(posixpath.join(base, urllib.parse.unquote(href.split("#")[0])))


def _anchor_offset(html, anchor):
    """Offset of the tag whose id or name is `anchor`, or None."""
    match = re.search(r"""<[^<>]*\b(?:id|name)\s*=\s*(["'])%s\1""" % re.escape(anchor), html)
    return match.start() if match else None


def epub_sections(path, notes=None, by_anchor=False):
    """Return [(label, text)] in reading order, one per table-of-contents entry.

    Entries that share a file are one section, unless `by_anchor` splits the file.
    Human-readable notes about skipped or odd content are appended to `notes`.
    """
    if notes is None:
        notes = []
    with zipfile.ZipFile(path) as z:
        container = ET.fromstring(z.read("META-INF/container.xml"))
        opf_path = container.find(".//c:rootfile", NS).get("full-path")
        opf_dir = posixpath.dirname(opf_path)
        opf = ET.fromstring(z.read(opf_path))
        manifest = {item.get("id"): item for item in opf.find("opf:manifest", NS)}
        spine_el = opf.find("opf:spine", NS)
        spine = [_resolve(opf_dir, manifest[ref.get("idref")].get("href")) for ref in spine_el]

        ncx_item = manifest.get(spine_el.get("toc") or "")
        if ncx_item is None:
            ncx_item = next((m for m in manifest.values()
                             if m.get("media-type") == "application/x-dtbncx+xml"), None)
        if ncx_item is None:
            raise ValueError("epub has no NCX table of contents")
        ncx_path = _resolve(opf_dir, ncx_item.get("href"))
        ncx = ET.fromstring(z.read(ncx_path))
        ncx_dir = posixpath.dirname(ncx_path)

        def read(name):
            return z.read(name).decode("utf-8", errors="replace")

        starts, seen = [], set()
        entries = unmatched = shared = 0
        for nav in ncx.iter("{%s}navPoint" % NS["ncx"]):
            entries += 1
            label = (nav.findtext("ncx:navLabel/ncx:text", default="", namespaces=NS) or "").strip()
            label = " ".join(label.split())
            src = nav.find("ncx:content", NS).get("src")
            target = _resolve(ncx_dir, src)
            if target not in spine:
                unmatched += 1
            elif target not in seen:
                seen.add(target)
                starts.append((spine.index(target), 0, label))
            elif by_anchor:
                offset = _anchor_offset(read(target), urllib.parse.unquote(src.partition("#")[2]))
                if offset is None:
                    notes.append("anchor not found for: %s" % label)
                else:
                    starts.append((spine.index(target), offset, label))
            else:
                shared += 1
        starts.sort()
        if not starts:
            raise ValueError("no table-of-contents entry matches a file in the spine")
        if unmatched:
            notes.append("%d of %d contents entries did not match a spine file" % (unmatched, entries))
        if shared:
            notes.append("%d contents entries share a file with an earlier entry" % shared)

        front = [read(name) for name in spine[:starts[0][0]]]
        front_chars = sum(len(html_to_text(h)) for h in front)
        if front_chars:
            notes.append("skipped %d spine file(s) before the first contents entry (%d characters)"
                         % (len(front), front_chars))

        sections = []
        for k, (first, offset, label) in enumerate(starts):
            last, end = starts[k + 1][:2] if k + 1 < len(starts) else (len(spine), 0)
            pages = [read(name) for name in spine[first:last + 1]]
            if last < len(spine):
                pages[-1] = pages[-1][:end]
            pages[0] = pages[0][offset:]
            texts = [html_to_text(page) for page in pages]
            sections.append((label or "第 %d 节" % (k + 1), "\n".join(t for t in texts if t)))
        return sections


def run_pdftotext(path):
    if shutil.which("pdftotext") is None:
        raise ValueError("pdftotext is not installed")
    try:
        result = subprocess.run(["pdftotext", "-enc", "UTF-8", path, "-"],
                                check=True, capture_output=True)
    except subprocess.CalledProcessError as e:
        raise ValueError("pdftotext failed: " + e.stderr.decode("utf-8", errors="replace").strip())
    return result.stdout.decode("utf-8", errors="replace")


def pdf_sections(path, runner=run_pdftotext):
    pages = runner(path).split("\f")
    if pages and not pages[-1].strip():
        pages.pop()
    texts = ["\n".join(line.strip() for line in p.splitlines() if line.strip()) for p in pages]
    if not texts or sum(len(t) for t in texts) < MIN_CHARS_PER_PAGE * len(texts):
        raise ValueError("this PDF has almost no text layer (scanned?); it needs OCR first")
    return [("第 %d 页" % (i + 1), t) for i, t in enumerate(texts)]


def text_sections(path):
    with open(path, encoding="utf-8-sig") as f:
        return [(os.path.basename(path), f.read().strip())]


def write_sections(sections, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for stale in glob.glob(os.path.join(out_dir, "sec*.txt")):
        os.remove(stale)
    width = max(2, len(str(len(sections))))
    toc = []
    for i, (label, text) in enumerate(sections, 1):
        num = str(i).zfill(width)
        with open(os.path.join(out_dir, "sec%s.txt" % num), "w", encoding="utf-8") as f:
            f.write(text + "\n")
        toc.append("%s\t%s\t%d" % (num, label, len(text)))
    with open(os.path.join(out_dir, "toc.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(toc) + "\n")


def main(argv=None):
    default_out = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir, "work")
    parser = argparse.ArgumentParser(description="Split a book into plain-text sections.")
    parser.add_argument("file")
    parser.add_argument("book_id")
    parser.add_argument("--by-anchor", action="store_true",
                        help="epub: split a file shared by several contents entries at their anchors")
    parser.add_argument("--out", default=default_out)
    args = parser.parse_args(argv)

    if not re.fullmatch(ID_PATTERN, args.book_id):
        print("invalid book id: use lowercase letters, digits and hyphens", file=sys.stderr)
        return 2
    if not os.path.isfile(args.file):
        print("not found: %s" % args.file, file=sys.stderr)
        return 2

    ext = os.path.splitext(args.file)[1].lower()
    notes = []
    try:
        if ext == ".epub":
            sections = epub_sections(args.file, notes, by_anchor=args.by_anchor)
        elif ext == ".pdf":
            sections = pdf_sections(args.file)
        elif ext in (".txt", ".md"):
            sections = text_sections(args.file)
        else:
            print("unsupported file type: %s" % (ext or args.file), file=sys.stderr)
            return 2
    except FileNotFoundError as e:
        print("not found: %s" % e.filename, file=sys.stderr)
        return 2
    except (ValueError, KeyError, zipfile.BadZipFile, ET.ParseError,
            subprocess.CalledProcessError) as e:
        print("cannot extract: %s" % e, file=sys.stderr)
        return 2

    if not sections or all(not text for _, text in sections):
        print("cannot extract: no text found", file=sys.stderr)
        return 2
    for note in notes:
        print("note: %s" % note, file=sys.stderr)

    out_dir = os.path.normpath(os.path.join(args.out, args.book_id))
    write_sections(sections, out_dir)
    print("%d sections written to %s" % (len(sections), out_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main())
