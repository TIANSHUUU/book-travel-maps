#!/usr/bin/env python3
"""Recognise the text of a scanned PDF on this Mac, then split it into sections.

Usage:
  python3 tools/ocr_pdf.py ocr <file.pdf> <book-id> [--dpi 200] [--jobs 4]
  python3 tools/ocr_pdf.py split <book-id> <sections.tsv>

ocr    Renders every page with pdftoppm and recognises it with macOS's Vision
       framework (tools/ocr_pages.js, run by osascript; nothing is uploaded),
       writing work/<id>/ocr/p-NNN.txt. Work is split over --jobs processes.
       Pages already recognised are skipped, so an interrupted run resumes.
       The page images are deleted afterwards.
split  sections.tsv has one line per section: "<first PDF page><TAB><label>",
       in order; take the pages from the book's table of contents in the OCR
       text (PDF page = printed page + offset). Writes work/<id>/secNN.txt and
       toc.txt in the same format as extract_text.py. Pages before the first
       section (front matter) are left out.
"""
import argparse
import glob
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from book_data import ID_PATTERN  # noqa: E402
from extract_text import write_sections  # noqa: E402

WORK = os.path.normpath(os.path.join(HERE, os.pardir, "work"))
OCR_SCRIPT = os.path.join(HERE, "ocr_pages.js")
PAGE_RE = re.compile(r"-(\d+)\.(?:png|txt)$")


def chunks(items, n):
    """Split items into at most n contiguous, nearly equal, non-empty parts."""
    n = max(1, min(n, len(items)))
    size, extra = divmod(len(items), n)
    parts, start = [], 0
    for i in range(n):
        end = start + size + (1 if i < extra else 0)
        if end > start:
            parts.append(items[start:end])
        start = end
    return parts


def load_pages(folder):
    """{page number: text} from p-NNN.txt files."""
    pages = {}
    for path in glob.glob(os.path.join(folder, "p-*.txt")):
        with open(path, encoding="utf-8") as f:
            pages[int(PAGE_RE.search(path).group(1))] = f.read().strip()
    return pages


def split_sections(pages, sections):
    """[(label, text)] with each section running from its first page to the next section."""
    if not sections:
        raise ValueError("no sections given")
    last_page = max(pages)
    firsts = [first for first, _ in sections]
    if firsts != sorted(set(firsts)) or firsts[-1] > last_page or firsts[0] < 1:
        raise ValueError("section pages must increase and lie within 1-%d" % last_page)
    out = []
    for k, (first, label) in enumerate(sections):
        end = sections[k + 1][0] if k + 1 < len(sections) else last_page + 1
        out.append((label, "\n".join(pages[p] for p in range(first, end) if pages.get(p))))
    return out


def read_sections_file(path):
    sections = []
    with open(path, encoding="utf-8") as f:
        for number, line in enumerate(f, 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            first, _, label = line.partition("\t")
            if not first.isdigit() or not label.strip():
                raise ValueError("line %d: expected <page><TAB><label>" % number)
            sections.append((int(first), label.strip()))
    return sections


def page_count(pdf):
    info = subprocess.run(["pdfinfo", pdf], check=True, capture_output=True, text=True).stdout
    return int(re.search(r"^Pages:\s+(\d+)", info, re.M).group(1))


def ocr(pdf, book_id, dpi, jobs):
    base = os.path.join(WORK, book_id)
    images, texts = os.path.join(base, "pages"), os.path.join(base, "ocr")
    os.makedirs(images, exist_ok=True)
    os.makedirs(texts, exist_ok=True)
    total = page_count(pdf)
    width = len(str(total))
    name = lambda p, ext: "p-%0*d.%s" % (width, p, ext)  # noqa: E731 - pdftoppm's own naming
    todo = [p for p in range(1, total + 1) if not os.path.exists(os.path.join(texts, name(p, "txt")))]
    print("%d pages, %d to recognise" % (total, len(todo)))

    def render_and_recognise(pages):
        missing = [p for p in pages if not os.path.exists(os.path.join(images, name(p, "png")))]
        if missing:
            subprocess.run(["pdftoppm", "-f", str(missing[0]), "-l", str(missing[-1]), "-r", str(dpi),
                            "-png", pdf, os.path.join(images, "p")], check=True)
        files = [os.path.join(images, name(p, "png")) for p in pages]
        result = subprocess.run(["osascript", "-l", "JavaScript", OCR_SCRIPT, texts] + files,
                                capture_output=True, text=True)
        return result.stdout + result.stderr

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        logs = list(pool.map(render_and_recognise, chunks(todo, jobs)))
    failed = [line for log in logs for line in log.splitlines() if not line.startswith("ok ")]
    pages = load_pages(texts)
    blank = sorted(p for p, text in pages.items() if len(text) < 20)
    print("%d of %d pages recognised" % (len(pages), total))
    if blank:
        print("nearly empty pages (check them): %s" % ", ".join(map(str, blank)))
    if failed or len(pages) < total:
        print("\n".join(failed) or "some pages are missing", file=sys.stderr)
        return 1
    shutil.rmtree(images)
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description="Recognise a scanned PDF and split it into sections.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("ocr", help="recognise every page")
    run.add_argument("pdf")
    run.add_argument("book_id")
    run.add_argument("--dpi", type=int, default=200)
    run.add_argument("--jobs", type=int, default=4, help="parallel processes (default 4)")
    split = sub.add_parser("split", help="split recognised pages into sections")
    split.add_argument("book_id")
    split.add_argument("sections")
    args = parser.parse_args(argv)

    if not re.fullmatch(ID_PATTERN, args.book_id):
        print("invalid book id: use lowercase letters, digits and hyphens", file=sys.stderr)
        return 2
    if args.cmd == "ocr":
        if not os.path.isfile(args.pdf):
            print("not found: %s" % args.pdf, file=sys.stderr)
            return 2
        return ocr(args.pdf, args.book_id, args.dpi, args.jobs)

    pages = load_pages(os.path.join(WORK, args.book_id, "ocr"))
    if not pages:
        print("no recognised pages: run the ocr command first", file=sys.stderr)
        return 2
    try:
        sections = split_sections(pages, read_sections_file(args.sections))
    except (OSError, ValueError) as e:
        print("cannot split: %s" % e, file=sys.stderr)
        return 2
    out_dir = os.path.join(WORK, args.book_id)
    write_sections(sections, out_dir)
    print("%d sections written to %s" % (len(sections), out_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main())
