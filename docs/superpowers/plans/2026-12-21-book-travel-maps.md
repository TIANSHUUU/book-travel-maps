# 读书地图 实施计划

> **历史文档**：这是第一版（2026-12-21）的实施计划，已全部完成。文件里的路径和步骤反映当时的状态；现在做书请看仓库根目录的 `CLAUDE.md` 和 `docs/agents/`。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做一个纯静态的“读书地图”网站，并完成《老巴塔哥尼亚快车》全书 22 章的路线数据。

**Architecture:** 书架页 `index.html` 加一个通用查看页 `book.html?book=<id>`。每本书的数据是 `books/<id>.js`，内容是 JSON，外面包一层 JS，这样从 `file://` 打开也能用 `<script>` 加载。地图用本地的 Leaflet 加在线底图。不涉及 DOM 的逻辑放在 `assets/logic.js`，用 Node 测试；地图和面板的 DOM 代码在内置浏览器里验证。Python 工具（只用标准库）负责抽取原文、合并每章的数据片段和检查数据。书的内容由 Claude 逐章阅读后写成。

**Tech Stack:** HTML/CSS/原生 JS（不需要编译）、Leaflet 1.9.4、Python 3.9 标准库（unittest）、Node 22（`node --test`）、`pdftotext`（本机已装）。

**设计文档：** `docs/superpowers/specs/2026-12-20-book-travel-maps-design.md`

## 与设计文档的差异（细化，不改需求）

- 设计里的 `assets/app.js` 拆成四个文件，每个只管一件事：`logic.js`（纯函数，可测试）、`map-view.js`（Leaflet 图层）、`panels.js`（侧栏、卡片、国家页）、`app.js`（启动和状态）。
- 新增 `tools/book_data.py`：负责读写数据文件，并把每章的 JSON 片段合并进去。这样逐章写数据时不用手改一个大 JSON 文件，不容易改坏。
- 新增 `books/demo-trip.js`：一本三章的示例书，不放上书架，供开发和测试用（`book.html?book=demo-trip`）。
- 新增 `tests/` 和 `.claude/launch.json`，后者用来启动本地 http 服务给内置浏览器预览。
- 检查脚本多查一项：一个地点第一次出现的那一章必须有经历。否则进度刚好停在这一章时，卡片里“书中经历”会是空的。
- 底图加载失败的提示文字改为“底图加载失败：需要联网，或换一种底图”，8 秒后自动消失。

## 文件结构

| 文件 | 职责 |
|---|---|
| `index.html`, `assets/shelf.js` | 书架页 |
| `book.html` | 查看页骨架，按顺序加载下面几个脚本 |
| `assets/logic.js` | 纯函数：解析书编号、进度、路线段、可见地点和经历、线型、弧线、标签文字、链接 |
| `assets/map-view.js` | Leaflet：底图切换、路线、地点圆点、缩放、底图出错回调 |
| `assets/panels.js` | 侧栏（首次提示、进度滑块、章节目录、国家页）和地点卡片 |
| `assets/app.js` | 读 URL、加载数据、保存进度、维护状态、把各部分接起来 |
| `assets/style.css` | 两个页面的样式 |
| `assets/vendor/leaflet/` | Leaflet 1.9.4 |
| `books/catalog.js` | 书架清单 |
| `books/demo-trip.js` | 示例书 |
| `books/old-patagonian-express.js` | 《老巴塔哥尼亚快车》 |
| `tools/book_data.py` | 数据文件的读写和片段合并；命令 `new`、`merge` |
| `tools/extract_text.py` | epub、PDF、txt 转成按节的纯文本 |
| `tools/check_book.py` | 数据检查 |
| `tools/country_bbox.json` | 各国经纬度范围 |
| `tests/tools/*.py` | Python 测试 |
| `tests/js/logic.test.js` | logic.js 测试 |
| `CLAUDE.md` | 加书流程和写作规则 |

常用命令（都在项目根目录 `/Users/tantianshu/Documents/code/tools/maps` 下运行）：

```bash
python3 -m unittest discover -s tests/tools -v
node --test tests/js/logic.test.js
python3 tools/check_book.py books/demo-trip.js
```

---

### Task 1: 数据文件读写与片段合并（tools/book_data.py）

**Files:**
- Create: `tools/book_data.py`
- Test: `tests/tools/test_book_data.py`

- [ ] **Step 1: 写失败的测试**

`tests/tools/test_book_data.py`：

```python
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import book_data  # noqa: E402


class RoundTripTest(unittest.TestCase):
    def test_dump_then_parse_returns_same_book(self):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        text = book_data.dump_book_js(book)
        self.assertTrue(text.startswith("window.BOOK_DATA = window.BOOK_DATA || {};\n"))
        self.assertIn('window.BOOK_DATA["demo-trip"] = ', text)
        self.assertIn("示例", text)  # not escaped as \uXXXX
        self.assertEqual(book_data.parse_book_js(text), book)

    def test_parse_rejects_missing_wrapper(self):
        with self.assertRaises(ValueError):
            book_data.parse_book_js('{"id": "x"}')

    def test_parse_rejects_key_that_differs_from_id(self):
        text = book_data.dump_book_js(book_data.new_book("a-b", "t", "a", 1))
        with self.assertRaises(ValueError):
            book_data.parse_book_js(text.replace('["a-b"]', '["c-d"]'))


class MergeTest(unittest.TestCase):
    def setUp(self):
        self.book = book_data.new_book("demo-trip", "示例", "作者", 1978)

    def chapter(self, n, title):
        return {"chapter": {"n": n, "title": title, "summary": "s", "stops": []}}

    def test_chapters_are_added_in_order(self):
        book_data.merge_fragment(self.book, self.chapter(2, "二"))
        book_data.merge_fragment(self.book, self.chapter(1, "一"))
        self.assertEqual([c["n"] for c in self.book["chapters"]], [1, 2])

    def test_chapter_with_same_number_is_replaced(self):
        book_data.merge_fragment(self.book, self.chapter(1, "旧"))
        book_data.merge_fragment(self.book, self.chapter(1, "新"))
        self.assertEqual([c["title"] for c in self.book["chapters"]], ["新"])

    def test_new_place_is_added_whole(self):
        lima = {"name": "利马", "visits": [{"chapter": 1, "text": "t"}]}
        book_data.merge_fragment(self.book, {"places": {"lima": lima}})
        self.assertEqual(self.book["places"]["lima"], lima)

    def test_existing_place_merges_visits_and_keeps_filled_fields(self):
        book_data.merge_fragment(self.book, {"places": {"lima": {
            "name": "利马", "about": "旧简介",
            "visits": [{"chapter": 16, "text": "旧16"}]}}})
        book_data.merge_fragment(self.book, {"places": {"lima": {
            "about": "",
            "visits": [{"chapter": 17, "text": "新17"}, {"chapter": 16, "text": "新16"}]}}})
        lima = self.book["places"]["lima"]
        self.assertEqual(lima["about"], "旧简介")
        self.assertEqual(lima["visits"], [{"chapter": 16, "text": "新16"},
                                          {"chapter": 17, "text": "新17"}])

    def test_existing_place_field_is_overwritten_when_given(self):
        book_data.merge_fragment(self.book, {"places": {"lima": {"lat": 1.0, "visits": []}}})
        book_data.merge_fragment(self.book, {"places": {"lima": {"lat": -12.0464}}})
        self.assertEqual(self.book["places"]["lima"]["lat"], -12.0464)

    def test_country_fields_are_filled_in(self):
        book_data.merge_fragment(self.book, {"countries": {"PE": {"name": "秘鲁", "food": ""}}})
        book_data.merge_fragment(self.book, {"countries": {"PE": {"food": "黄辣酱土豆"}}})
        self.assertEqual(self.book["countries"]["PE"], {"name": "秘鲁", "food": "黄辣酱土豆"})


class CliTest(unittest.TestCase):
    def test_new_then_merge(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "demo-trip.js")
            code = book_data.main(["new", path, "--id", "demo-trip", "--title", "示例",
                                   "--author", "作者", "--year", "1978"])
            self.assertEqual(code, 0)
            frag = os.path.join(d, "ch01.json")
            with open(frag, "w", encoding="utf-8") as f:
                json.dump({"chapter": {"n": 1, "title": "一", "summary": "s", "stops": []}}, f)
            self.assertEqual(book_data.main(["merge", path, frag]), 0)
            book = book_data.load_book(path)
            self.assertEqual(book["travel_year"], 1978)
            self.assertEqual(book["chapters"][0]["title"], "一")

    def test_new_refuses_to_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "demo-trip.js")
            args = ["new", path, "--id", "demo-trip", "--title", "t", "--author", "a", "--year", "1"]
            self.assertEqual(book_data.main(args), 0)
            self.assertEqual(book_data.main(args), 1)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: FAIL，报 `ModuleNotFoundError: No module named 'book_data'`

- [ ] **Step 3: 写实现**

`tools/book_data.py`：

```python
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
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: 11 个测试全部 `ok`

- [ ] **Step 5: 提交**

```bash
git add tools/book_data.py tests/tools/test_book_data.py
git commit -m "Add book data file reader, writer and fragment merge"
```

---

### Task 2: 抽取原文（tools/extract_text.py）

**Files:**
- Create: `tools/extract_text.py`
- Test: `tests/tools/test_extract_text.py`

- [ ] **Step 1: 写失败的测试**

`tests/tools/test_extract_text.py`：

```python
import os
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import extract_text  # noqa: E402


def page(body):
    return ('<?xml version="1.0" encoding="utf-8"?>'
            '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>未知</title></head>'
            '<body>%s</body></html>' % body)


def make_epub(path):
    files = {
        "mimetype": "application/epub+zip",
        "META-INF/container.xml": (
            '<?xml version="1.0"?><container version="1.0" '
            'xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
            '<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>'
            '</rootfiles></container>'),
        "OEBPS/content.opf": (
            '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0">'
            '<manifest>'
            '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'
            '<item id="cover" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="c1" href="Text/c1.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="c2a" href="Text/c2a.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="c2b" href="Text/c2b.xhtml" media-type="application/xhtml+xml"/>'
            '</manifest><spine toc="ncx"><itemref idref="cover"/><itemref idref="c1"/>'
            '<itemref idref="c2a"/><itemref idref="c2b"/></spine></package>'),
        "OEBPS/toc.ncx": (
            '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">'
            '<docTitle><text>书名</text></docTitle><navMap>'
            '<navPoint id="n1" playOrder="1"><navLabel><text>第一章 出发</text></navLabel>'
            '<content src="Text/c1.xhtml#a"/></navPoint>'
            '<navPoint id="n2" playOrder="2"><navLabel><text>第二章 到达</text></navLabel>'
            '<content src="Text/c2a.xhtml"/></navPoint>'
            '</navMap></ncx>'),
        "OEBPS/Text/cover.xhtml": page("<p>封面</p>"),
        "OEBPS/Text/c1.xhtml": page("<h1>第一章\u3000出发</h1><p>在波士顿上车。</p>"),
        "OEBPS/Text/c2a.xhtml": page("<h1>第二章 到达</h1><p>到了芝加哥。</p>"),
        "OEBPS/Text/c2b.xhtml": page("<p>[1]译注。</p>"),
    }
    with zipfile.ZipFile(path, "w") as z:
        for name, content in files.items():
            z.writestr(name, content)


class HtmlToTextTest(unittest.TestCase):
    def test_strips_tags_head_and_keeps_paragraphs(self):
        html = page("<h1>标题</h1><p>第一段。</p><p>第二<br/>行</p>")
        self.assertEqual(extract_text.html_to_text(html), "标题\n第一段。\n第二\n行")


class EpubTest(unittest.TestCase):
    def test_one_section_per_toc_entry(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "book.epub")
            make_epub(path)
            sections = extract_text.epub_sections(path)
        self.assertEqual(sections, [
            ("第一章 出发", "第一章 出发\n在波士顿上车。"),
            ("第二章 到达", "第二章 到达\n到了芝加哥。\n[1]译注。"),
        ])


class PdfTest(unittest.TestCase):
    def test_one_section_per_page(self):
        text = "x" * 60 + "\n  line two  \f" + "y" * 60 + "\f"
        sections = extract_text.pdf_sections("any.pdf", runner=lambda p: text)
        self.assertEqual(sections, [("第 1 页", "x" * 60 + "\nline two"),
                                    ("第 2 页", "y" * 60)])

    def test_scanned_pdf_is_refused(self):
        with self.assertRaises(ValueError):
            extract_text.pdf_sections("any.pdf", runner=lambda p: "\f \f\f")


class WriteTest(unittest.TestCase):
    def test_writes_sections_and_toc_and_removes_stale_files(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "sec09.txt"), "w") as f:
                f.write("old")
            extract_text.write_sections([("一", "a"), ("二", "bb")], d)
            self.assertEqual(sorted(os.listdir(d)), ["sec01.txt", "sec02.txt", "toc.txt"])
            with open(os.path.join(d, "toc.txt"), encoding="utf-8") as f:
                self.assertEqual(f.read(), "01\t一\t1\n02\t二\t2\n")
            with open(os.path.join(d, "sec02.txt"), encoding="utf-8") as f:
                self.assertEqual(f.read(), "bb\n")


class MainTest(unittest.TestCase):
    def test_epub_end_to_end(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "book.epub")
            make_epub(path)
            self.assertEqual(extract_text.main([path, "demo", "--out", d]), 0)
            self.assertTrue(os.path.exists(os.path.join(d, "demo", "toc.txt")))

    def test_unsupported_type(self):
        self.assertEqual(extract_text.main(["book.mobi", "demo"]), 2)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: `test_extract_text` 报 `ModuleNotFoundError: No module named 'extract_text'`

- [ ] **Step 3: 写实现**

`tools/extract_text.py`：

```python
#!/usr/bin/env python3
"""Split a book into plain-text sections so Claude can read it chapter by chapter.

Usage:
  python3 tools/extract_text.py <file> <book-id> [--out work]

Writes <out>/<book-id>/secNN.txt and toc.txt, one line per section:
"NN<TAB>label<TAB>characters".

  .epub      one section per table-of-contents entry; front matter before the
             first entry is skipped; spine files after an entry belong to it
  .pdf       one section per page (needs pdftotext); scanned PDFs are refused
  .txt .md   one section
"""
import argparse
import glob
import os
import posixpath
import re
import subprocess
import sys
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from html.parser import HTMLParser

BLOCK_TAGS = {"p", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6",
              "li", "tr", "section", "blockquote"}
SKIP_TAGS = {"head", "script", "style"}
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


def epub_sections(path):
    """Return [(label, text)] in reading order, one per table-of-contents entry."""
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

        starts, seen = [], set()
        for nav in ncx.iter("{%s}navPoint" % NS["ncx"]):
            label = (nav.findtext("ncx:navLabel/ncx:text", default="", namespaces=NS) or "").strip()
            target = _resolve(ncx_dir, nav.find("ncx:content", NS).get("src"))
            if target in spine and target not in seen:
                seen.add(target)
                starts.append((spine.index(target), label))
        starts.sort()

        sections = []
        for k, (first, label) in enumerate(starts):
            last = starts[k + 1][0] if k + 1 < len(starts) else len(spine)
            texts = [html_to_text(z.read(name).decode("utf-8", errors="replace"))
                     for name in spine[first:last]]
            sections.append((label, "\n".join(t for t in texts if t)))
        return sections


def run_pdftotext(path):
    result = subprocess.run(["pdftotext", "-enc", "UTF-8", path, "-"],
                            check=True, capture_output=True)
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
    with open(path, encoding="utf-8") as f:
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
    parser.add_argument("--out", default=default_out)
    args = parser.parse_args(argv)

    ext = os.path.splitext(args.file)[1].lower()
    try:
        if ext == ".epub":
            sections = epub_sections(args.file)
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

    out_dir = os.path.normpath(os.path.join(args.out, args.book_id))
    write_sections(sections, out_dir)
    print("%d sections written to %s" % (len(sections), out_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: 全部 `ok`（Task 1 的 11 个，加这里的 7 个）

- [ ] **Step 5: 对真书运行一次**

Run:
```bash
python3 tools/extract_text.py "/Users/tantianshu/Documents/read/旅行/老巴塔哥尼亚快车.epub" old-patagonian-express
cat work/old-patagonian-express/toc.txt
```
Expected: 输出 `22 sections written to .../work/old-patagonian-express`；`toc.txt` 共 22 行，第一行是 `01	第一章 湖岸快车	…`，第 22 行是 `22	第二十二章 老巴塔哥尼亚快车	…`。所以 `secNN.txt` 就是第 NN 章。`sec22.txt` 的末尾是全书的译注（`[1]`、`[2]`……），读第二十二章时要知道这一点；查地名时也可以参考这些译注。

- [ ] **Step 6: 确认 work/ 没被 git 跟踪，然后提交**

Run: `git status --short`
Expected: 只列出 `tools/extract_text.py` 和 `tests/tools/test_extract_text.py`，没有 `work/`

```bash
git add tools/extract_text.py tests/tools/test_extract_text.py
git commit -m "Add text extraction for epub, PDF and plain text"
```

---

### Task 3: 检查脚本：结构检查与国家范围（tools/check_book.py）

**Files:**
- Create: `tools/country_bbox.json`
- Create: `tools/check_book.py`
- Test: `tests/tools/test_check_book.py`

- [ ] **Step 1: 写国家范围数据**

`tools/country_bbox.json`，格式是 `代码: [最小经度, 最小纬度, 最大经度, 最大纬度]`，数值是近似值，检查时还会再放宽 0.5°。美国只算本土，厄瓜多尔包括加拉帕戈斯群岛，智利不包括复活节岛。

```json
{
  "US": [-125.0, 24.4, -66.9, 49.4],
  "MX": [-118.4, 14.5, -86.7, 32.7],
  "GT": [-92.3, 13.7, -88.2, 17.8],
  "BZ": [-89.2, 15.9, -87.5, 18.5],
  "SV": [-90.1, 13.1, -87.7, 14.5],
  "HN": [-89.4, 12.9, -83.1, 16.5],
  "NI": [-87.7, 10.7, -82.7, 15.0],
  "CR": [-85.95, 8.0, -82.55, 11.22],
  "PA": [-83.05, 7.2, -77.17, 9.65],
  "CO": [-79.0, -4.23, -66.87, 12.46],
  "VE": [-73.4, 0.65, -59.8, 12.2],
  "EC": [-92.0, -5.0, -75.2, 1.7],
  "PE": [-81.4, -18.35, -68.65, -0.04],
  "BO": [-69.65, -22.9, -57.45, -9.68],
  "BR": [-74.0, -33.75, -34.8, 5.27],
  "PY": [-62.65, -27.6, -54.25, -19.3],
  "UY": [-58.45, -34.95, -53.1, -30.1],
  "CL": [-75.7, -55.9, -66.4, -17.5],
  "AR": [-73.6, -55.1, -53.6, -21.8]
}
```

- [ ] **Step 2: 写失败的测试**

`tests/tools/test_check_book.py`：

```python
import copy
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import check_book  # noqa: E402

BBOXES = {"PE": [-81.4, -18.35, -68.65, -0.04]}


def place(name, orig, lat, lng, chapters):
    return {"name": name, "name_original": orig, "country": "PE", "lat": lat, "lng": lng,
            "precision": "exact", "visits": [{"chapter": c, "text": "经历。"} for c in chapters],
            "about": "简介。", "then_now": "今昔。"}


def valid_book():
    return {
        "id": "demo-trip", "title": "示例", "original_title": "", "author": "作者",
        "author_original": "", "travel_year": 1978,
        "chapters": [
            {"n": 1, "title": "一", "summary": "概要。", "stops": [
                {"place": "lima"}, {"place": "huancayo", "mode": "train"}]},
            {"n": 2, "title": "二", "summary": "概要。", "stops": [
                {"place": "lima", "mode": "train"}, {"place": "cusco", "mode": "plane"}]},
        ],
        "places": {
            "lima": place("利马", "Lima", -12.0464, -77.0428, [1, 2]),
            "huancayo": place("万卡约", "Huancayo", -12.0651, -75.2049, [1]),
            "cusco": place("库斯科", "Cusco", -13.5320, -71.9675, [2]),
        },
        "countries": {"PE": {"name": "秘鲁", "overview": "x", "food": "x", "peoples": "x",
                             "music": "x", "at_the_time": "x"}},
    }


class CheckTest(unittest.TestCase):
    def errors_of(self, book):
        errors, _ = check_book.check_book(book, BBOXES)
        return errors

    def assertError(self, book, fragment):
        errors = self.errors_of(book)
        self.assertTrue(any(fragment in e for e in errors),
                        "no error containing %r in %r" % (fragment, errors))

    def test_valid_book_has_no_errors(self):
        self.assertEqual(self.errors_of(valid_book()), [])

    def test_chapters_must_be_numbered_in_order(self):
        book = valid_book()
        book["chapters"][1]["n"] = 3
        self.assertError(book, "numbered 1, 2, 3")

    def test_stop_must_reference_a_known_place(self):
        book = valid_book()
        book["chapters"][0]["stops"].append({"place": "nowhere", "mode": "bus"})
        self.assertError(book, "'nowhere' is not in places")

    def test_unknown_mode_is_an_error(self):
        book = valid_book()
        book["chapters"][0]["stops"][1]["mode"] = "rocket"
        self.assertError(book, "unknown mode 'rocket'")

    def test_place_outside_its_country_is_an_error(self):
        book = valid_book()
        book["places"]["lima"]["lng"] = -60.0
        self.assertError(book, "is outside PE")

    def test_country_missing_from_bbox_file_is_an_error(self):
        book = valid_book()
        book["places"]["cusco"]["country"] = "BO"
        book["countries"]["BO"] = copy.deepcopy(book["countries"]["PE"])
        self.assertError(book, "country_bbox.json has no entry for BO")

    def test_visit_must_be_in_a_chapter_that_stops_there(self):
        book = valid_book()
        book["places"]["huancayo"]["visits"].append({"chapter": 2, "text": "t"})
        self.assertError(book, "not in that chapter's stops")

    def test_first_appearance_needs_a_visit(self):
        book = valid_book()
        book["places"]["lima"]["visits"] = [{"chapter": 2, "text": "t"}]
        self.assertError(book, "first appears in chapter 1")

    def test_unused_place_is_an_error(self):
        book = valid_book()
        book["places"]["puno"] = place("普诺", "Puno", -15.8402, -70.0219, [1])
        self.assertError(book, "place puno: not used")

    def test_place_country_must_be_described(self):
        book = valid_book()
        del book["countries"]["PE"]
        self.assertError(book, "'PE' is not in countries")

    def test_missing_text_is_an_error(self):
        book = valid_book()
        book["places"]["cusco"]["about"] = " "
        self.assertError(book, "place cusco: missing about")

    def test_missing_country_text_is_an_error(self):
        book = valid_book()
        book["countries"]["PE"]["food"] = ""
        self.assertError(book, "country PE: missing food")


class MainTest(unittest.TestCase):
    def test_bad_file_returns_1(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "x.js")
            with open(path, "w") as f:
                f.write("{}")
            self.assertEqual(check_book.main([path]), 1)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 3: 运行测试，确认失败**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: `test_check_book` 报 `ModuleNotFoundError: No module named 'check_book'`

- [ ] **Step 4: 写实现**

`tools/check_book.py`：

```python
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
```

- [ ] **Step 5: 运行测试，确认通过**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: 全部 `ok`

- [ ] **Step 6: 提交**

```bash
git add tools/check_book.py tools/country_bbox.json tests/tools/test_check_book.py
git commit -m "Add book data checks for structure, links and country bounds"
```

---

### Task 4: 检查脚本：路段距离与地名比对

**Files:**
- Modify: `tools/check_book.py`
- Test: `tests/tools/test_check_book.py`

- [ ] **Step 1: 写失败的测试**

在 `tests/tools/test_check_book.py` 的 `class MainTest` 之前加入：

```python
class LegTest(unittest.TestCase):
    def test_haversine_one_degree_on_equator(self):
        self.assertAlmostEqual(check_book.haversine_km((0, 0), (0, 1)), 111.19, delta=0.5)

    def test_build_legs_joins_across_chapters(self):
        legs = [(l["from"], l["to"], l["mode"], l["chapter"])
                for l in check_book.build_legs(valid_book())]
        self.assertEqual(legs, [("lima", "huancayo", "train", 1),
                                ("huancayo", "lima", "train", 2),
                                ("lima", "cusco", "plane", 2)])

    def test_long_ground_leg_warns_but_plane_does_not(self):
        book = {"chapters": [{"n": 1, "stops": [
                    {"place": "a"}, {"place": "b", "mode": "bus"}, {"place": "c", "mode": "plane"}]}],
                "places": {"a": {"lat": 0, "lng": 0}, "b": {"lat": 0, "lng": 20},
                           "c": {"lat": 0, "lng": 40}}}
        warnings = check_book.leg_warnings(book)
        self.assertEqual(len(warnings), 1)
        self.assertIn("a -> b by bus", warnings[0])

    def test_valid_book_has_no_warnings(self):
        self.assertEqual(check_book.check_book(valid_book(), BBOXES)[1], [])


class GeocodeTest(unittest.TestCase):
    COORDS = {"Lima": [-12.05, -77.04], "Huancayo": [-12.07, -75.21], "Cusco": [-13.53, -71.97]}

    def fake(self, coords):
        calls = []

        def fetch(name, country):
            calls.append((name, country))
            return coords.get(name)
        return fetch, calls

    def test_close_matches_give_no_warnings(self):
        fetch, calls = self.fake(self.COORDS)
        cache = {}
        self.assertEqual(check_book.geocode_warnings(valid_book(), cache, fetch), [])
        self.assertEqual(len(calls), 3)
        self.assertEqual(cache["Lima|PE"], [-12.05, -77.04])

    def test_far_match_warns(self):
        coords = dict(self.COORDS, Cusco=[-16.4, -71.5])
        fetch, _ = self.fake(coords)
        warnings = check_book.geocode_warnings(valid_book(), {}, fetch)
        self.assertEqual(len(warnings), 1)
        self.assertIn("place cusco:", warnings[0])
        self.assertIn("km from OpenStreetMap", warnings[0])

    def test_approx_place_allows_more_distance(self):
        book = valid_book()
        book["places"]["cusco"]["precision"] = "approx"
        coords = dict(self.COORDS, Cusco=[-14.4, -71.97])  # about 100 km away
        fetch, _ = self.fake(coords)
        self.assertEqual(check_book.geocode_warnings(book, {}, fetch), [])

    def test_no_result_warns(self):
        coords = dict(self.COORDS)
        del coords["Cusco"]
        fetch, _ = self.fake(coords)
        warnings = check_book.geocode_warnings(valid_book(), {}, fetch)
        self.assertEqual(warnings, ["place cusco: OpenStreetMap found nothing for 'Cusco'"])

    def test_cached_names_are_not_fetched_again(self):
        fetch, calls = self.fake(self.COORDS)
        cache = {"Lima|PE": [-12.05, -77.04], "Huancayo|PE": [-12.07, -75.21],
                 "Cusco|PE": [-13.53, -71.97]}
        check_book.geocode_warnings(valid_book(), cache, fetch)
        self.assertEqual(calls, [])

    def test_fetch_error_becomes_a_warning(self):
        def broken(name, country):
            raise OSError("offline")
        warnings = check_book.geocode_warnings(valid_book(), {}, broken)
        self.assertEqual(len(warnings), 3)
        self.assertIn("lookup failed (offline)", warnings[0])
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: 新增的测试 FAIL，报 `AttributeError: module 'check_book' has no attribute 'haversine_km'`（或 `build_legs`、`leg_warnings`、`geocode_warnings`）

- [ ] **Step 3: 写实现**

在 `tools/check_book.py` 中：

1. 把文件开头的说明和 import 换成：

```python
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
import urllib.parse
import urllib.request
```

2. 在 `BBOX_TOLERANCE = 0.5` 下面加：

```python
LONG_LEG_KM = 1500
GEOCODE_LIMIT_KM = {"exact": 50, "approx": 200}
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "book-maps-checker/1.0"
CACHE_PATH = os.path.join(HERE, os.pardir, "work", "geocode_cache.json")
```

3. 在 `check_book` 函数最后的 `return errors, warnings` 之前加：

```python
    if not errors:
        warnings.extend(leg_warnings(book))
```

4. 在 `def load_bboxes():` 之前加这些函数：

```python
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
        if km > LONG_LEG_KM:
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


def geocode_warnings(book, cache, fetch=nominatim_fetch):
    """Compare each place with OpenStreetMap. Fills cache: "name|CC" -> [lat, lng] or None."""
    out = []
    for pid, p in book.get("places", {}).items():
        name, country = p.get("name_original", ""), p.get("country", "")
        key = "%s|%s" % (name, country)
        if key not in cache:
            try:
                cache[key] = fetch(name, country)
            except Exception as e:  # network trouble must not stop the check
                out.append("place %s: lookup failed (%s)" % (pid, e))
                continue
        found = cache[key]
        if found is None:
            out.append("place %s: OpenStreetMap found nothing for %r" % (pid, name))
            continue
        km = haversine_km((p["lat"], p["lng"]), found)
        if km > GEOCODE_LIMIT_KM.get(p.get("precision"), 50):
            out.append("place %s: %d km from OpenStreetMap's %r at (%.4f, %.4f)"
                       % (pid, km, name, found[0], found[1]))
    return out
```

5. 把 `main` 换成：

```python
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
    errors, warnings = check_book(book, load_bboxes())
    if args.geocode and not errors:
        cache = {}
        if os.path.exists(CACHE_PATH):
            with open(CACHE_PATH, encoding="utf-8") as f:
                cache = json.load(f)
        try:
            warnings.extend(geocode_warnings(book, cache))
        finally:
            os.makedirs(os.path.dirname(CACHE_PATH), exist_ok=True)
            with open(CACHE_PATH, "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False, indent=1)
    report(errors, warnings)
    return 1 if errors else 0
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `python3 -m unittest discover -s tests/tools -v`
Expected: 全部 `ok`

- [ ] **Step 5: 提交**

```bash
git add tools/check_book.py tests/tools/test_check_book.py
git commit -m "Warn on long ground legs and coordinates far from OpenStreetMap"
```

---

### Task 5: 示例书与网页逻辑（assets/logic.js）

**Files:**
- Create: `books/demo-trip.js`
- Create: `assets/logic.js`
- Test: `tests/js/logic.test.js`

- [ ] **Step 1: 写示例书**

`books/demo-trip.js`（文字都标了“示例数据”，坐标是真实的）：

```js
window.BOOK_DATA = window.BOOK_DATA || {};
window.BOOK_DATA["demo-trip"] = {
  "id": "demo-trip",
  "title": "示例：安第斯山之旅",
  "original_title": "Demo trip",
  "author": "示例作者",
  "author_original": "",
  "travel_year": 1978,
  "chapters": [
    {"n": 1, "title": "利马到万卡约", "summary": "示例数据：从利马坐火车翻过安第斯山，到达万卡约。", "stops": [
      {"place": "lima"}, {"place": "ticlio", "mode": "train"}, {"place": "huancayo", "mode": "train"}]},
    {"n": 2, "title": "回到利马，飞往库斯科", "summary": "示例数据：坐火车回利马，飞到库斯科，再坐火车去马丘比丘。", "stops": [
      {"place": "lima", "mode": "train"}, {"place": "cusco", "mode": "plane"}, {"place": "machu-picchu", "mode": "train"}]},
    {"n": 3, "title": "去拉巴斯", "summary": "示例数据：从库斯科坐火车到普诺，坐船过的的喀喀湖到拉巴斯。", "stops": [
      {"place": "cusco", "mode": "train"}, {"place": "puno", "mode": "train"}, {"place": "la-paz", "mode": "boat"}]}
  ],
  "places": {
    "lima": {"name": "利马", "name_original": "Lima", "country": "PE", "lat": -12.0464, "lng": -77.0428, "precision": "exact",
      "visits": [{"chapter": 1, "text": "示例数据：从这里出发。"}, {"chapter": 2, "text": "示例数据：第二章回到这里。"}],
      "about": "示例数据：秘鲁首都。", "then_now": "示例数据：今昔对比。"},
    "ticlio": {"name": "蒂克里奥", "name_original": "Ticlio", "country": "PE", "lat": -11.5945, "lng": -76.1922, "precision": "approx",
      "visits": [{"chapter": 1, "text": "示例数据：翻越垭口。"}],
      "about": "示例数据：安第斯山的高山垭口。", "then_now": "示例数据：今昔对比。"},
    "huancayo": {"name": "万卡约", "name_original": "Huancayo", "country": "PE", "lat": -12.0651, "lng": -75.2049, "precision": "exact",
      "visits": [{"chapter": 1, "text": "示例数据：山中铁路的终点。"}],
      "about": "示例数据：曼塔罗河谷的中心城市。", "then_now": "示例数据：今昔对比。"},
    "cusco": {"name": "库斯科", "name_original": "Cusco", "country": "PE", "lat": -13.532, "lng": -71.9675, "precision": "exact",
      "visits": [{"chapter": 2, "text": "示例数据：飞到这里。"}, {"chapter": 3, "text": "示例数据：从这里继续南下。"}],
      "about": "示例数据：印加帝国的旧都。", "then_now": "示例数据：今昔对比。"},
    "machu-picchu": {"name": "马丘比丘", "name_original": "Machu Picchu", "country": "PE", "lat": -13.1631, "lng": -72.545, "precision": "exact",
      "visits": [{"chapter": 2, "text": "示例数据：参观遗址。"}],
      "about": "示例数据：山脊上的印加遗址。", "then_now": "示例数据：今昔对比。"},
    "puno": {"name": "普诺", "name_original": "Puno", "country": "PE", "lat": -15.8402, "lng": -70.0219, "precision": "exact",
      "visits": [{"chapter": 3, "text": "示例数据：湖边小城。"}],
      "about": "示例数据：的的喀喀湖西岸的城市。", "then_now": "示例数据：今昔对比。"},
    "la-paz": {"name": "拉巴斯", "name_original": "La Paz", "country": "BO", "lat": -16.4897, "lng": -68.1193, "precision": "exact",
      "visits": [{"chapter": 3, "text": "示例数据：到达玻利维亚。"}],
      "about": "示例数据：玻利维亚的政府所在地。", "then_now": "示例数据：今昔对比。"}
  },
  "countries": {
    "PE": {"name": "秘鲁", "overview": "示例数据：概况。", "food": "示例数据：饮食。", "peoples": "示例数据：民族与语言。",
      "music": "示例数据：音乐与节庆。", "at_the_time": "示例数据：当年的时局。"},
    "BO": {"name": "玻利维亚", "overview": "示例数据：概况。", "food": "示例数据：饮食。", "peoples": "示例数据：民族与语言。",
      "music": "示例数据：音乐与节庆。", "at_the_time": "示例数据：当年的时局。"}
  }
};
```

- [ ] **Step 2: 用检查脚本验证示例书**

Run: `python3 tools/check_book.py books/demo-trip.js`
Expected: 最后一行是 `0 error(s), 0 warning(s)`，退出码 0

- [ ] **Step 3: 写失败的测试**

`tests/js/logic.test.js`：

```js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BL = require('../../assets/logic.js');

globalThis.window = globalThis.window || {};
require('../../books/demo-trip.js');
const book = globalThis.window.BOOK_DATA['demo-trip'];

test('parseBookId accepts only safe ids', () => {
  assert.equal(BL.parseBookId('?book=demo-trip'), 'demo-trip');
  assert.equal(BL.parseBookId('?book=../secret'), null);
  assert.equal(BL.parseBookId('?book=Demo'), null);
  assert.equal(BL.parseBookId(''), null);
});

test('clampProgress keeps a whole chapter number in range', () => {
  assert.equal(BL.clampProgress('5', 3), 3);
  assert.equal(BL.clampProgress('0', 3), 1);
  assert.equal(BL.clampProgress('2', 3), 2);
  assert.equal(BL.clampProgress(null, 3), null);
  assert.equal(BL.clampProgress('abc', 3), null);
});

test('buildLegs follows stops up to the progress, across chapters', () => {
  assert.deepEqual(BL.buildLegs(book, 1), [
    { from: 'lima', to: 'ticlio', mode: 'train', chapter: 1 },
    { from: 'ticlio', to: 'huancayo', mode: 'train', chapter: 1 }
  ]);
  const legs2 = BL.buildLegs(book, 2);
  assert.deepEqual(legs2[2], { from: 'huancayo', to: 'lima', mode: 'train', chapter: 2 });
  assert.deepEqual(legs2[3], { from: 'lima', to: 'cusco', mode: 'plane', chapter: 2 });
  assert.equal(legs2.length, 5);
});

test('visiblePlaceIds lists places in order of first appearance', () => {
  assert.deepEqual(BL.visiblePlaceIds(book, 1), ['lima', 'ticlio', 'huancayo']);
  assert.deepEqual(BL.visiblePlaceIds(book, 3),
    ['lima', 'ticlio', 'huancayo', 'cusco', 'machu-picchu', 'puno', 'la-paz']);
});

test('chaptersOfPlace and visibleVisits hide unread chapters', () => {
  assert.deepEqual(BL.chaptersOfPlace(book, 'lima', 1), [1]);
  assert.deepEqual(BL.chaptersOfPlace(book, 'lima', 3), [1, 2]);
  assert.deepEqual(BL.visibleVisits(book.places.lima, 1).map(v => v.chapter), [1]);
  assert.deepEqual(BL.visibleVisits(book.places.lima, 2).map(v => v.chapter), [1, 2]);
});

test('visibleCountryCodes follows visible places', () => {
  assert.deepEqual(BL.visibleCountryCodes(book, 2), ['PE']);
  assert.deepEqual(BL.visibleCountryCodes(book, 3), ['PE', 'BO']);
});

test('chapterPlaceIds includes where the chapter starts from', () => {
  assert.deepEqual(BL.chapterPlaceIds(book, 2), ['huancayo', 'lima', 'cusco', 'machu-picchu']);
});

test('legStyle gives each mode a line style', () => {
  assert.equal(BL.legStyle('train').dashArray, null);
  assert.equal(BL.legStyle('bus').dashArray, '8 6');
  assert.equal(BL.legStyle('plane').weight, 1.5);
  assert.deepEqual(BL.legStyle('rocket'), BL.legStyle('train'));
});

test('arcPoints bows the line between two points', () => {
  const pts = BL.arcPoints([0, 0], [0, 10]);
  assert.equal(pts.length, 25);
  assert.deepEqual(pts[0], [0, 0]);
  assert.deepEqual(pts[24], [0, 10]);
  assert.ok(Math.abs(pts[12][0] - 0.75) < 1e-9);
});

test('yearLabel builds headings from the travel year', () => {
  assert.equal(BL.yearLabel(1978, 'then_now'), '1978 年与今天');
  assert.equal(BL.yearLabel(1978, 'at_the_time'), '1978 年前后的时局');
  assert.equal(BL.yearLabel(undefined, 'then_now'), '当年与今天');
});

test('links', () => {
  assert.equal(BL.googleMapsUrl({ lat: -12.0651, lng: -75.2049 }),
    'https://www.google.com/maps/search/?api=1&query=-12.0651,-75.2049');
  assert.equal(BL.wikiUrl({ name_original: 'La Paz' }),
    'https://en.wikipedia.org/w/index.php?search=La%20Paz');
  assert.equal(BL.wikiUrl({ name_original: 'Lima', wiki: 'https://zh.wikipedia.org/wiki/利马' }),
    'https://zh.wikipedia.org/wiki/利马');
});

test('paragraphs splits on blank lines and trims', () => {
  assert.deepEqual(BL.paragraphs('a\n\n b \n'), ['a', 'b']);
  assert.deepEqual(BL.paragraphs(undefined), []);
});
```

- [ ] **Step 4: 运行测试，确认失败**

Run: `node --test tests/js/logic.test.js`
Expected: FAIL，报 `Cannot find module '../../assets/logic.js'`

- [ ] **Step 5: 写实现**

`assets/logic.js`：

```js
/* Pure functions shared by the pages: no DOM, no Leaflet.
   Loaded as a plain script in the browser (window.BookLogic)
   and with require() in Node tests. */
(function (root) {
  'use strict';

  var ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var MODES = ['train', 'bus', 'car', 'boat', 'plane', 'walk'];
  var LEG_STYLES = {
    train: { weight: 3, dashArray: null },
    bus: { weight: 3, dashArray: '8 6' },
    car: { weight: 3, dashArray: '8 6' },
    boat: { weight: 3, dashArray: '1 7' },
    walk: { weight: 2, dashArray: '3 5' },
    plane: { weight: 1.5, dashArray: null }
  };

  function parseBookId(search) {
    var id = new URLSearchParams(search || '').get('book');
    return id && ID_RE.test(id) ? id : null;
  }

  function clampProgress(value, total) {
    if (value === null || value === undefined || value === '') return null;
    var n = Math.round(Number(value));
    if (!isFinite(n)) return null;
    return Math.min(Math.max(n, 1), total);
  }

  function sortedChapters(book) {
    return book.chapters.slice().sort(function (a, b) { return a.n - b.n; });
  }

  function unique(list) {
    var seen = {};
    return list.filter(function (x) {
      if (seen[x]) return false;
      seen[x] = true;
      return true;
    });
  }

  // A stop with a mode is joined to the stop before it in reading order,
  // across chapter boundaries. Same rule as build_legs in tools/check_book.py.
  function buildLegs(book, progress) {
    var legs = [];
    var prev = null;
    sortedChapters(book).forEach(function (ch) {
      if (ch.n > progress) return;
      ch.stops.forEach(function (stop) {
        if (prev !== null && stop.mode) {
          legs.push({ from: prev, to: stop.place, mode: stop.mode, chapter: ch.n });
        }
        prev = stop.place;
      });
    });
    return legs;
  }

  function visiblePlaceIds(book, progress) {
    var ids = [];
    sortedChapters(book).forEach(function (ch) {
      if (ch.n > progress) return;
      ch.stops.forEach(function (stop) { ids.push(stop.place); });
    });
    return unique(ids);
  }

  function chaptersOfPlace(book, placeId, progress) {
    return sortedChapters(book).filter(function (ch) {
      return ch.n <= progress && ch.stops.some(function (s) { return s.place === placeId; });
    }).map(function (ch) { return ch.n; });
  }

  function visibleVisits(place, progress) {
    return place.visits.filter(function (v) { return v.chapter <= progress; })
      .sort(function (a, b) { return a.chapter - b.chapter; });
  }

  function visibleCountryCodes(book, progress) {
    return unique(visiblePlaceIds(book, progress).map(function (id) {
      return book.places[id].country;
    }));
  }

  // The chapter's own stops plus the stop its first leg comes from.
  function chapterPlaceIds(book, n) {
    var ids = [];
    buildLegs(book, n).forEach(function (leg) {
      if (leg.chapter === n) ids.push(leg.from);
    });
    book.chapters.forEach(function (ch) {
      if (ch.n === n) ch.stops.forEach(function (s) { ids.push(s.place); });
    });
    return unique(ids);
  }

  function legStyle(mode) {
    return LEG_STYLES[mode] || LEG_STYLES.train;
  }

  // Quadratic curve from a to b ([lat, lng]), bowed sideways by 15% of the gap.
  function arcPoints(a, b, steps) {
    steps = steps || 24;
    var dLat = b[0] - a[0];
    var dLng = b[1] - a[1];
    var ctrl = [(a[0] + b[0]) / 2 + dLng * 0.15, (a[1] + b[1]) / 2 - dLat * 0.15];
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var u = 1 - t;
      pts.push([
        u * u * a[0] + 2 * u * t * ctrl[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * ctrl[1] + t * t * b[1]
      ]);
    }
    return pts;
  }

  function yearLabel(year, kind) {
    var when = year ? year + ' 年' : '当年';
    return kind === 'at_the_time' ? when + '前后的时局' : when + '与今天';
  }

  function googleMapsUrl(place) {
    return 'https://www.google.com/maps/search/?api=1&query=' + place.lat + ',' + place.lng;
  }

  function wikiUrl(place) {
    return place.wiki ||
      'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(place.name_original);
  }

  function paragraphs(text) {
    return String(text || '').split(/\n+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  var api = {
    MODES: MODES,
    parseBookId: parseBookId,
    clampProgress: clampProgress,
    buildLegs: buildLegs,
    visiblePlaceIds: visiblePlaceIds,
    chaptersOfPlace: chaptersOfPlace,
    visibleVisits: visibleVisits,
    visibleCountryCodes: visibleCountryCodes,
    chapterPlaceIds: chapterPlaceIds,
    legStyle: legStyle,
    arcPoints: arcPoints,
    yearLabel: yearLabel,
    googleMapsUrl: googleMapsUrl,
    wikiUrl: wikiUrl,
    paragraphs: paragraphs
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BookLogic = api;
  }
})(typeof window !== 'undefined' ? window : this);
```

- [ ] **Step 6: 运行测试，确认通过**

Run: `node --test tests/js/logic.test.js`
Expected: `# pass 12`、`# fail 0`

- [ ] **Step 7: 提交**

```bash
git add books/demo-trip.js assets/logic.js tests/js/logic.test.js
git commit -m "Add page logic with tests and a demo book"
```

---

### Task 6: Leaflet 与本地预览配置

**Files:**
- Create: `assets/vendor/leaflet/`（下载）
- Create: `.claude/launch.json`

- [ ] **Step 1: 从 cdnjs 下载 Leaflet 1.9.4**

```bash
mkdir -p assets/vendor/leaflet/images
B=https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4
for f in leaflet.js leaflet.css images/layers.png images/layers-2x.png images/marker-icon.png images/marker-icon-2x.png images/marker-shadow.png; do
  curl -fsSL "$B/$f" -o "assets/vendor/leaflet/$f" || echo "FAILED $f"
done
head -c 60 assets/vendor/leaflet/leaflet.js; echo; ls -la assets/vendor/leaflet assets/vendor/leaflet/images
```
Expected: 没有 `FAILED`；`leaflet.js` 开头是 `/* @preserve` 并含 `Leaflet 1.9.4`；七个文件都不是空的

- [ ] **Step 2: 写本地预览配置**

`.claude/launch.json`：

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "maps",
      "runtimeExecutable": "python3",
      "runtimeArgs": ["-m", "http.server", "8765"],
      "port": 8765
    }
  ]
}
```

- [ ] **Step 3: 提交**

```bash
git add assets/vendor/leaflet .claude/launch.json
git commit -m "Vendor Leaflet 1.9.4 and add a local preview server config"
```

---

### Task 7: 样式与书架页

**Files:**
- Create: `assets/style.css`
- Create: `index.html`
- Create: `assets/shelf.js`
- Create: `books/catalog.js`

- [ ] **Step 1: 写样式**

`assets/style.css`：

```css
:root {
  --ink: #1c1f24;
  --muted: #5f6b7a;
  --faint: #9aa5b1;
  --line: #e3e6ea;
  --paper: #ffffff;
  --wash: #f4f6f8;
  --accent: #0b7285;
  --route: #d9480f;
  --sidebar-w: 320px;
  color: var(--ink);
  font-family: -apple-system, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif;
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--paper); font-size: 15px; line-height: 1.6; }
a { color: var(--accent); }
button { font: inherit; cursor: pointer; }
button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.serif { font-family: "Songti SC", "Noto Serif SC", "STSong", serif; }
[hidden] { display: none !important; }

/* bookshelf */
.shelf { max-width: 960px; margin: 0 auto; padding: 48px 20px; }
.shelf h1 { font-size: 40px; line-height: 1.1; margin: 0 0 8px; }
.shelf .lede { color: var(--muted); margin: 0 0 32px; }
.shelf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
.book-card { display: block; padding: 20px; border: 1px solid var(--line); border-radius: 12px; color: inherit; text-decoration: none; }
.book-card:hover { border-color: var(--accent); }
.book-card h2 { font-size: 22px; line-height: 1.2; margin: 0 0 4px; }
.book-card .orig { color: var(--muted); font-style: italic; margin: 0 0 12px; }
.book-card .meta { color: var(--muted); font-size: 13px; margin: 0; }
.empty { color: var(--muted); }

/* book page */
.book-page { overflow: hidden; }
.layout { display: flex; height: 100vh; }
.sidebar { width: var(--sidebar-w); flex: none; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--line); background: var(--paper); }
.sidebar-head { padding: 16px 18px 12px; border-bottom: 1px solid var(--line); }
.sidebar-head .back { font-size: 13px; text-decoration: none; }
.sidebar-head h1 { font-size: 24px; line-height: 1.15; margin: 6px 0 2px; }
.sidebar-head .orig, .sidebar-head .meta { color: var(--muted); font-size: 13px; margin: 0; }
.drawer-toggle { display: none; }
.sidebar-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 18px 24px; }
.progress label { display: block; font-size: 14px; margin-bottom: 4px; }
.progress input { width: 100%; accent-color: var(--route); }
.first-run { padding: 14px; border-radius: 10px; background: var(--wash); }
.first-run p { margin: 0 0 10px; }
.first-run button { margin: 0 8px 4px 0; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--paper); }
.first-run button.primary { background: var(--ink); border-color: var(--ink); color: #fff; }
.chapter-list { list-style: none; padding: 0; margin: 16px 0 0; }
.chapter-list li { border-bottom: 1px solid var(--line); }
.chapter-list button, .chapter-list .locked { display: flex; gap: 8px; width: 100%; padding: 9px 4px; border: 0; background: none; color: inherit; text-align: left; }
.chapter-list .locked { color: var(--faint); }
.chapter-list .num { min-width: 2.2em; color: var(--muted); font-variant-numeric: tabular-nums; }
.chapter-list li.selected button { color: var(--route); font-weight: 600; }
.chapter-summary { margin: 0 4px 10px 2.9em; color: var(--muted); font-size: 14px; }
.country-panel h2 { font-size: 24px; margin: 8px 0 12px; }
.country-panel h3, .card h3 { margin: 16px 0 4px; color: var(--muted); font-size: 13px; font-weight: 600; }
.country-panel p, .card p { margin: 0 0 6px; }
.link-button { padding: 0; border: 0; background: none; color: var(--accent); text-decoration: underline; }
.map-wrap { position: relative; flex: 1; min-width: 0; }
#map { position: absolute; inset: 0; }
.notice { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 1000; padding: 6px 12px; border-radius: 8px; background: var(--ink); color: #fff; font-size: 13px; }
.card { position: absolute; right: 12px; bottom: 24px; z-index: 1000; width: 340px; max-height: calc(100% - 48px); overflow-y: auto; padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--paper); box-shadow: 0 6px 24px rgba(0, 0, 0, .12); }
.card .close { position: absolute; top: 6px; right: 6px; padding: 6px 10px; border: 0; background: none; color: var(--muted); font-size: 20px; line-height: 1; }
.card h2 { font-size: 22px; margin: 0; padding-right: 28px; }
.card .orig { color: var(--muted); }
.card .meta { color: var(--muted); font-size: 13px; }
.card .visit-ch { margin-right: 6px; color: var(--route); font-size: 13px; }
.card .links { display: flex; gap: 16px; margin-top: 14px; font-size: 14px; }
.error-box { max-width: 520px; margin: 80px auto; padding: 24px; text-align: center; }
.leaflet-tooltip.place-label { display: none; padding: 0 0 0 2px; border: 0; background: transparent; box-shadow: none; color: var(--ink); font-size: 12px; font-weight: 600; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff; }
.leaflet-tooltip.place-label::before { display: none; }
.show-labels .leaflet-tooltip.place-label { display: block; }

@media (max-width: 760px) {
  .layout { flex-direction: column; height: 100vh; height: 100dvh; }
  .sidebar { width: 100%; max-height: 50%; border-right: 0; border-bottom: 1px solid var(--line); }
  .sidebar.collapsed .sidebar-body { display: none; }
  .drawer-toggle { display: inline-block; float: right; margin-top: 2px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--paper); }
  .card { left: 0; right: 0; bottom: 0; width: auto; max-height: 60%; border-radius: 12px 12px 0 0; }
}
```

- [ ] **Step 2: 写书架页**

`index.html`：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>读书地图</title>
<link rel="stylesheet" href="assets/style.css">
</head>
<body>
<main class="shelf">
  <h1 class="serif">读书地图</h1>
  <p class="lede">书里走过的路，画在地图上。</p>
  <div id="shelf" class="shelf-grid"></div>
  <p id="empty" class="empty" hidden>书架还是空的。把书交给 Claude，按 CLAUDE.md 里的流程做好数据，书就会出现在这里。</p>
</main>
<script src="books/catalog.js"></script>
<script src="assets/shelf.js"></script>
</body>
</html>
```

`assets/shelf.js`：

```js
(function () {
  'use strict';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var books = window.BOOK_CATALOG || [];
  var grid = document.getElementById('shelf');
  if (!books.length) {
    document.getElementById('empty').hidden = false;
    return;
  }
  books.forEach(function (b) {
    var card = el('a', 'book-card');
    card.href = 'book.html?book=' + encodeURIComponent(b.id);
    card.appendChild(el('h2', 'serif', b.title));
    if (b.original_title) card.appendChild(el('p', 'orig', b.original_title));
    var meta = [b.author, b.travel_year ? b.travel_year + ' 年旅行' : '', b.region];
    card.appendChild(el('p', 'meta', meta.filter(Boolean).join(' · ')));
    grid.appendChild(card);
  });
})();
```

`books/catalog.js`（先是空的；示例书不放上书架）：

```js
window.BOOK_CATALOG = [];
```

- [ ] **Step 3: 在浏览器里看空书架**

用 `mcp__Claude_Browser__preview_start`（name: `maps`）启动本地服务，打开 `http://localhost:8765/index.html`。
Expected: 标题“读书地图”，下面显示“书架还是空的……”；`mcp__Claude_Browser__read_console_messages`（onlyErrors）没有错误。

- [ ] **Step 4: 提交**

```bash
git add assets/style.css index.html assets/shelf.js books/catalog.js
git commit -m "Add styles and the bookshelf page"
```

---

### Task 8: 地图图层（assets/map-view.js）

**Files:**
- Create: `assets/map-view.js`

- [ ] **Step 1: 写实现**

`assets/map-view.js`：

```js
/* Leaflet map: base layers, route legs and place markers.
   Depends on window.L and window.BookLogic. */
(function () {
  'use strict';
  var BL = window.BookLogic;

  // Base maps. Change tile URLs and attributions here only.
  var BASEMAPS = [
    {
      name: '简洁',
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      options: {
        subdomains: 'abcd', maxZoom: 20,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      }
    },
    {
      name: '地形',
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      options: {
        subdomains: 'abc', maxZoom: 17,
        attribution: 'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
      }
    },
    {
      name: '卫星',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      options: {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
      }
    }
  ];
  var COLORS = { route: '#d9480f', highlight: '#c2255c', muted: '#c9b8ae' };
  var LABEL_MIN_ZOOM = 6;

  function create(container, handlers) {
    var map = L.map(container, { worldCopyJump: true, zoomSnap: 0.5 }).setView([0, -70], 3);
    var baseLayers = {};
    var tileErrorReported = false;
    BASEMAPS.forEach(function (b, i) {
      var layer = L.tileLayer(b.url, b.options);
      layer.on('tileerror', function () {
        if (tileErrorReported) return;
        tileErrorReported = true;
        handlers.onTileError();
      });
      baseLayers[b.name] = layer;
      if (i === 0) layer.addTo(map);
    });
    var narrow = window.matchMedia('(max-width: 760px)').matches;
    L.control.layers(baseLayers, null, { position: 'topright', collapsed: narrow }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);

    var routeLayer = L.layerGroup().addTo(map);
    var placeLayer = L.layerGroup().addTo(map);

    function updateLabels() {
      container.classList.toggle('show-labels', map.getZoom() >= LABEL_MIN_ZOOM);
    }
    map.on('zoomend', updateLabels);
    updateLabels();

    function latlng(book, id) {
      var p = book.places[id];
      return [p.lat, p.lng];
    }

    function draw(book, progress, chapter) {
      routeLayer.clearLayers();
      placeLayer.clearLayers();
      if (!progress) return;

      BL.buildLegs(book, progress).forEach(function (leg) {
        var a = latlng(book, leg.from);
        var b = latlng(book, leg.to);
        var style = BL.legStyle(leg.mode);
        var on = chapter === leg.chapter;
        L.polyline(leg.mode === 'plane' ? BL.arcPoints(a, b) : [a, b], {
          color: chapter ? (on ? COLORS.highlight : COLORS.muted) : COLORS.route,
          weight: style.weight + (on ? 2 : 0),
          dashArray: style.dashArray,
          opacity: 0.9,
          interactive: false
        }).addTo(routeLayer);
      });

      var inChapter = chapter ? BL.chapterPlaceIds(book, chapter) : null;
      BL.visiblePlaceIds(book, progress).forEach(function (id) {
        var p = book.places[id];
        var color = !inChapter ? COLORS.route
          : (inChapter.indexOf(id) >= 0 ? COLORS.highlight : COLORS.muted);
        var label = document.createElement('span');
        label.textContent = p.name;
        L.circleMarker([p.lat, p.lng], {
          radius: 5,
          color: color,
          weight: 2,
          fillColor: p.precision === 'approx' ? '#ffffff' : color,
          fillOpacity: 1
        })
          .bindTooltip(label, { permanent: true, direction: 'right', offset: [6, 0], className: 'place-label' })
          .on('click', function () { handlers.onPlaceClick(id); })
          .addTo(placeLayer);
      });
    }

    function fitPlaces(book, ids) {
      if (!ids.length) return;
      var pts = ids.map(function (id) { return latlng(book, id); });
      if (pts.length === 1) {
        map.setView(pts[0], 8);
      } else {
        map.fitBounds(pts, { padding: [40, 40], maxZoom: 9 });
      }
    }

    function resize() {
      setTimeout(function () { map.invalidateSize(); }, 0);
    }

    return { draw: draw, fitPlaces: fitPlaces, resize: resize };
  }

  window.MapView = { create: create };
})();
```

- [ ] **Step 2: 语法检查**

Run: `node --check assets/map-view.js`
Expected: 没有输出，退出码 0

- [ ] **Step 3: 提交**

```bash
git add assets/map-view.js
git commit -m "Add the Leaflet map view"
```

---

### Task 9: 侧栏、卡片与国家页（assets/panels.js）

**Files:**
- Create: `assets/panels.js`

- [ ] **Step 1: 写实现**

`assets/panels.js`：

```js
/* Sidebar (first-run prompt, progress slider, chapter list, country page)
   and the place card. All text goes in through textContent.
   Depends on window.BookLogic. */
(function () {
  'use strict';
  var BL = window.BookLogic;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function addParagraphs(parent, text) {
    BL.paragraphs(text).forEach(function (t) { parent.appendChild(el('p', null, t)); });
  }

  // h: { onFirstRun(n), onProgress(n), onChapter(n), onCloseCountry() }
  function sidebar(root, state, h) {
    if (state.country) {
      renderCountry(root, state, h);
      return;
    }
    if (state.progress === null) {
      renderFirstRun(root, state, h);
      return;
    }
    // Keep the slider element across renders so dragging is not interrupted.
    var progress = root.querySelector('.progress');
    if (!progress) {
      root.textContent = '';
      progress = buildProgress(state, h);
      root.appendChild(progress);
      root.appendChild(el('ol', 'chapter-list'));
    }
    updateProgress(progress, state);
    renderChapterList(root.querySelector('.chapter-list'), state, h);
  }

  function renderFirstRun(root, state, h) {
    root.textContent = '';
    var box = el('div', 'first-run');
    box.appendChild(el('p', null, '你读到哪里了？选好后才画路线，没读到的章节会先藏起来。'));
    box.appendChild(button('primary', '我已读完', function () {
      h.onFirstRun(state.book.chapters.length);
    }));
    box.appendChild(button(null, '从头开始读', function () { h.onFirstRun(1); }));
    root.appendChild(box);
  }

  function buildProgress(state, h) {
    var wrap = el('div', 'progress');
    var label = el('label');
    label.htmlFor = 'progress-input';
    var input = el('input');
    input.type = 'range';
    input.id = 'progress-input';
    input.min = '1';
    input.max = String(state.book.chapters.length);
    input.step = '1';
    input.addEventListener('input', function () { h.onProgress(Number(input.value)); });
    wrap.appendChild(label);
    wrap.appendChild(input);
    return wrap;
  }

  function updateProgress(wrap, state) {
    var input = wrap.querySelector('input');
    if (input.value !== String(state.progress)) input.value = String(state.progress);
    wrap.querySelector('label').textContent =
      '读到第 ' + state.progress + ' 章（共 ' + state.book.chapters.length + ' 章）';
  }

  function renderChapterList(list, state, h) {
    list.textContent = '';
    state.book.chapters.forEach(function (ch) {
      var li = el('li');
      if (ch.n > state.progress) {
        var locked = el('div', 'locked');
        locked.appendChild(el('span', 'num', String(ch.n)));
        locked.appendChild(el('span', null, '未读'));
        li.appendChild(locked);
      } else {
        var b = button(null, null, function () { h.onChapter(ch.n); });
        b.appendChild(el('span', 'num', String(ch.n)));
        b.appendChild(el('span', null, ch.title));
        b.setAttribute('aria-expanded', String(state.chapter === ch.n));
        li.appendChild(b);
        if (state.chapter === ch.n) {
          li.className = 'selected';
          BL.paragraphs(ch.summary).forEach(function (t) {
            li.appendChild(el('p', 'chapter-summary', t));
          });
        }
      }
      list.appendChild(li);
    });
  }

  function renderCountry(root, state, h) {
    var c = state.book.countries[state.country];
    root.textContent = '';
    var panel = el('section', 'country-panel');
    panel.appendChild(button('link-button', '← 回到章节目录', h.onCloseCountry));
    panel.appendChild(el('h2', 'serif', c.name));
    [
      ['overview', '概况'],
      ['food', '饮食'],
      ['peoples', '民族与语言'],
      ['music', '音乐与节庆'],
      ['at_the_time', BL.yearLabel(state.book.travel_year, 'at_the_time')]
    ].forEach(function (field) {
      if (!c[field[0]]) return;
      panel.appendChild(el('h3', null, field[1]));
      addParagraphs(panel, c[field[0]]);
    });
    root.appendChild(panel);
    root.scrollTop = 0;
  }

  function link(href, text) {
    var a = el('a', null, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  // h: { onClose(), onCountry(code) }
  function card(box, state, h) {
    if (!state.place || !state.progress) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    var p = state.book.places[state.place];
    var country = state.book.countries[p.country];
    box.textContent = '';

    var close = button('close', '×', h.onClose);
    close.setAttribute('aria-label', '关闭');
    box.appendChild(close);
    box.appendChild(el('h2', 'serif', p.name));
    box.appendChild(el('p', 'orig', p.name_original));

    var meta = el('p', 'meta');
    meta.appendChild(button('link-button', country ? country.name : p.country, function () {
      h.onCountry(p.country);
    }));
    var chapters = BL.chaptersOfPlace(state.book, state.place, state.progress);
    meta.appendChild(document.createTextNode(
      ' · 第 ' + chapters.join('、') + ' 章' + (p.precision === 'approx' ? ' · 位置为大致估计' : '')));
    box.appendChild(meta);

    box.appendChild(el('h3', null, '书中经历'));
    BL.visibleVisits(p, state.progress).forEach(function (v) {
      var para = el('p');
      para.appendChild(el('span', 'visit-ch', '第 ' + v.chapter + ' 章'));
      para.appendChild(document.createTextNode(v.text));
      box.appendChild(para);
    });
    box.appendChild(el('h3', null, '这是个什么地方'));
    addParagraphs(box, p.about);
    box.appendChild(el('h3', null, BL.yearLabel(state.book.travel_year, 'then_now')));
    addParagraphs(box, p.then_now);

    var links = el('div', 'links');
    links.appendChild(link(BL.wikiUrl(p), '维基百科'));
    links.appendChild(link(BL.googleMapsUrl(p), '在 Google 地图中打开'));
    box.appendChild(links);
    box.hidden = false;
    box.scrollTop = 0;
  }

  window.Panels = { sidebar: sidebar, card: card };
})();
```

- [ ] **Step 2: 语法检查**

Run: `node --check assets/panels.js`
Expected: 没有输出，退出码 0

- [ ] **Step 3: 提交**

```bash
git add assets/panels.js
git commit -m "Add sidebar, place card and country panels"
```

---

### Task 10: 查看页骨架与启动（book.html、assets/app.js），用示例书验证

**Files:**
- Create: `book.html`
- Create: `assets/app.js`

- [ ] **Step 1: 写 book.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>读书地图</title>
<link rel="stylesheet" href="assets/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="assets/style.css">
</head>
<body class="book-page">
<div class="layout" id="layout" hidden>
  <aside class="sidebar" id="sidebar">
    <header class="sidebar-head">
      <button class="drawer-toggle" id="drawer-toggle" type="button">目录</button>
      <a class="back" href="index.html">← 书架</a>
      <h1 class="serif" id="book-title"></h1>
      <p class="orig" id="book-orig"></p>
      <p class="meta" id="book-meta"></p>
    </header>
    <div class="sidebar-body" id="sidebar-body"></div>
  </aside>
  <div class="map-wrap">
    <div id="map"></div>
    <div class="notice" id="tile-notice" hidden>底图加载失败：需要联网，或换一种底图</div>
    <article class="card" id="card" hidden></article>
  </div>
</div>
<div class="error-box" id="error" hidden>
  <h1 class="serif">找不到这本书</h1>
  <p id="error-detail"></p>
  <p><a href="index.html">返回书架</a></p>
</div>
<script src="assets/vendor/leaflet/leaflet.js"></script>
<script src="assets/logic.js"></script>
<script src="assets/map-view.js"></script>
<script src="assets/panels.js"></script>
<script src="assets/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: 写 app.js**

`assets/app.js`：

```js
/* Book page: reads ?book=, loads books/<id>.js, keeps the state and wires
   MapView and Panels together. */
(function () {
  'use strict';
  var BL = window.BookLogic;
  var state = { book: null, progress: null, chapter: null, place: null, country: null };
  var mapView = null;

  function $(id) { return document.getElementById(id); }

  function showError(detail) {
    $('layout').hidden = true;
    $('error').hidden = false;
    $('error-detail').textContent = detail;
  }

  function loadProgress(id) {
    try { return localStorage.getItem('progress:' + id); } catch (e) { return null; }
  }

  function saveProgress(id, n) {
    try {
      localStorage.setItem('progress:' + id, String(n));
    } catch (e) {
      // Storage unavailable: progress lasts for this visit only.
    }
  }

  function start() {
    var id = BL.parseBookId(location.search);
    if (!id) {
      showError('网址里没有有效的书籍编号。');
      return;
    }
    var script = document.createElement('script');
    script.src = 'books/' + id + '.js';
    script.onload = function () {
      var book = window.BOOK_DATA && window.BOOK_DATA[id];
      if (!book) {
        showError('数据文件里没有这本书：' + id);
      } else if (!book.chapters.length) {
        showError('这本书还没有章节数据。');
      } else {
        init(book);
      }
    };
    script.onerror = function () { showError('没有找到数据文件 books/' + id + '.js'); };
    document.body.appendChild(script);
  }

  function init(book) {
    state.book = book;
    document.title = book.title + ' · 读书地图';
    $('book-title').textContent = book.title;
    $('book-orig').textContent = [book.original_title, book.author_original].filter(Boolean).join(' · ');
    $('book-meta').textContent = book.author + (book.travel_year ? ' · ' + book.travel_year + ' 年旅行' : '');
    $('drawer-toggle').addEventListener('click', toggleDrawer);
    $('layout').hidden = false;
    mapView = window.MapView.create($('map'), {
      onPlaceClick: selectPlace,
      onTileError: function () {
        $('tile-notice').hidden = false;
        setTimeout(function () { $('tile-notice').hidden = true; }, 8000);
      }
    });
    state.progress = BL.clampProgress(loadProgress(book.id), book.chapters.length);
    render();
    fitAll();
  }

  function fitAll() {
    if (state.progress) mapView.fitPlaces(state.book, BL.visiblePlaceIds(state.book, state.progress));
  }

  function setProgress(n) {
    state.progress = n;
    saveProgress(state.book.id, n);
    if (state.chapter && state.chapter > n) state.chapter = null;
    if (state.place && BL.visiblePlaceIds(state.book, n).indexOf(state.place) < 0) state.place = null;
    if (state.country && BL.visibleCountryCodes(state.book, n).indexOf(state.country) < 0) state.country = null;
    render();
  }

  function selectChapter(n) {
    state.chapter = state.chapter === n ? null : n;
    render();
    if (state.chapter) mapView.fitPlaces(state.book, BL.chapterPlaceIds(state.book, n));
  }

  function selectPlace(id) {
    state.place = id;
    renderCard();
  }

  function render() {
    renderSidebar();
    mapView.draw(state.book, state.progress, state.chapter);
    renderCard();
  }

  function renderSidebar() {
    window.Panels.sidebar($('sidebar-body'), state, {
      onFirstRun: function (n) { setProgress(n); fitAll(); },
      onProgress: setProgress,
      onChapter: selectChapter,
      onCloseCountry: function () { state.country = null; renderSidebar(); }
    });
  }

  function renderCard() {
    window.Panels.card($('card'), state, {
      onClose: function () { state.place = null; renderCard(); },
      onCountry: function (code) {
        state.country = code;
        renderSidebar();
        $('sidebar').classList.remove('collapsed');
        mapView.resize();
      }
    });
  }

  function toggleDrawer() {
    $('sidebar').classList.toggle('collapsed');
    mapView.resize();
  }

  start();
})();
```

- [ ] **Step 3: 语法检查**

Run: `node --check assets/app.js`
Expected: 没有输出，退出码 0

- [ ] **Step 4: 在内置浏览器里用示例书逐项验证**

预览服务已在 Task 7 启动；如果没在运行，用 `mcp__Claude_Browser__preview_start`（name: `maps`）重新启动。每一项都用 `read_page`、`find` 或 `javascript_tool` 读取页面状态来确认，需要看图的地方再截图。

1. 打开 `http://localhost:8765/book.html?book=demo-trip`，先执行 `localStorage.clear(); location.reload()`。
   Expected: 侧栏显示“我已读完”和“从头开始读”；`document.querySelectorAll('#map path.leaflet-interactive').length` 为 0。
2. 点“从头开始读”。
   Expected: 滑块标签是“读到第 1 章（共 3 章）”；地点圆点数（上面那条选择器）为 3；第 2、3 章显示“未读”。
3. 用 `javascript_tool` 执行：
   ```js
   const r = document.getElementById('progress-input'); r.value = '2'; r.dispatchEvent(new Event('input', {bubbles: true}));
   ```
   Expected: 圆点数为 5；`localStorage.getItem('progress:demo-trip')` 为 `"2"`；有一条飞机弧线（利马→库斯科）。
4. 点击利马的圆点（截图找到坐标后点击）。
   Expected: 卡片显示“利马 / Lima / 秘鲁 · 第 1、2 章”，“书中经历”下有第 1 章和第 2 章两条；有“1978 年与今天”这一节和两个链接。
5. 把进度拖回 1。
   Expected: 利马卡片里只剩第 1 章的经历。
6. 进度设为 3，点章节目录里的第 2 章。
   Expected: 目录里第 2 章展开概要，地图缩放到万卡约、利马、库斯科、马丘比丘一带，这一章的线是高亮色，其他线变淡。再点一次第 2 章，取消选中。
7. 点蒂克里奥的圆点。
   Expected: 圆点是空心的，卡片 meta 里有“位置为大致估计”。
8. 在卡片里点“秘鲁”。
   Expected: 侧栏变成国家页，有“概况、饮食、民族与语言、音乐与节庆、1978 年前后的时局”五节；点“← 回到章节目录”回到目录，滑块还在第 3 章。
9. 用右上角的图层控件依次切换“地形”“卫星”“简洁”，每次截图确认底图有图像。如果“地形”从这里加载不出来（OpenTopoMap 有时会拒绝没有来源页的请求），把 `assets/map-view.js` 里 `地形` 那一项的 `url` 换成 `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`，`attribution` 换成 `Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO, NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), and the GIS User Community`，删掉 `subdomains`，`maxZoom` 改为 19，然后再验证一次。
10. 打开 `http://localhost:8765/book.html?book=no-such-book`。
    Expected: 显示“找不到这本书”“没有找到数据文件 books/no-such-book.js”，以及返回书架的链接。打开 `book.html?book=../x`，Expected: “网址里没有有效的书籍编号。”
11. `mcp__Claude_Browser__read_console_messages`（onlyErrors: true）。
    Expected: 除了第 10 项故意制造的 404，没有其他错误。

发现问题就先修好，再从出问题的那一项起重新验证。

- [ ] **Step 5: 提交**

```bash
git add book.html assets/app.js assets/map-view.js
git commit -m "Add the book page and wire map, panels and progress together"
```

---

### Task 11: 窄屏验证

**Files:**
- Modify（只在发现问题时）: `assets/style.css`

- [ ] **Step 1: 窄屏逐项验证**

1. `mcp__Claude_Browser__resize_window`（preset: `mobile`），重新加载 `http://localhost:8765/book.html?book=demo-trip`。
   Expected: 侧栏在顶部，最多占一半高度；右上角有“目录”按钮；地图在下方，有高度。
2. 点“目录”。
   Expected: 侧栏收起，只剩书名栏，地图变高。再点一次就展开。
3. 点一个圆点。
   Expected: 卡片变成从底部弹出的面板，铺满宽度，可以滚动，“×”能关闭。
4. 页面没有横向滚动条：`document.documentElement.scrollWidth <= innerWidth` 为 `true`。
5. 用 `resize_window`（preset: `desktop`）恢复窗口大小。

- [ ] **Step 2: 有修改就提交**

```bash
git add assets/style.css
git commit -m "Fix narrow-screen layout"
```

---

### Task 12: CLAUDE.md 与第一次推送

**Files:**
- Create: `CLAUDE.md`

- [ ] **Step 1: 写 CLAUDE.md**

````markdown
# 读书地图

把游记和地理书里作者走过的路线做成交互地图。设计文档：`docs/superpowers/specs/2026-12-20-book-travel-maps-design.md`；实施计划：`docs/superpowers/plans/2026-12-21-book-travel-maps.md`。

## 打开和测试

- 直接双击 `index.html`；或者 `python3 -m http.server 8765`（内置浏览器用 `.claude/launch.json` 里的 `maps`），再打开 http://localhost:8765/
- Python 测试：`python3 -m unittest discover -s tests/tools -v`
- JS 测试：`node --test tests/js/logic.test.js`
- 示例书 `book.html?book=demo-trip` 不在书架上，开发和测试用，不要删

## 加一本书

1. 抽原文：`python3 tools/extract_text.py <书的路径> <id>`，生成 `work/<id>/secNN.txt` 和 `toc.txt`。先看 `toc.txt`，弄清每一节对应哪一章。扫描版 PDF 会被拒绝，需要先做文字识别。文章可以把正文存成 `.txt` 再抽取。
2. 建数据文件：`python3 tools/book_data.py new books/<id>.js --id <id> --title <中文书名> --author <作者> --year <旅行年份> --original-title <原书名> --author-original <作者原名>`。旅行年份要从书里核实。
3. 一章一章地做，步骤见下面的“加一章”。
4. 前两章做完后，在 `books/catalog.js` 里加一条：`{"id": ..., "title": ..., "original_title": ..., "author": ..., "travel_year": ..., "region": "地区，用顿号隔开"}`。
5. 全部章节做完后运行 `python3 tools/check_book.py books/<id>.js --geocode`（每个地点大约一秒，放到后台跑），逐条处理警告。
6. 在内置浏览器里检查，提交，然后 `git push`。

## 加一章

1. 读完 `work/<id>/secNN.txt` 全文。
2. 写片段 `work/<id>/fragments/chNN.json`，格式见下面。
3. “旅行当年与今天”和国家页里会随时间变化的事实（铁路是否还在运营、人口、政体等），先用 WebSearch 查证再写。
4. 合并：`python3 tools/book_data.py merge books/<id>.js work/<id>/fragments/chNN.json`
5. 检查：`python3 tools/check_book.py books/<id>.js`，必须是 0 个错误，警告要逐条看过。
6. 每做完一组章节就提交一次（`work/` 不提交）。

## 片段格式

```json
{
  "chapter": {
    "n": 16,
    "title": "山脉列车",
    "summary": "两三句本章概要。",
    "stops": [
      {"place": "lima"},
      {"place": "ticlio", "mode": "train"},
      {"place": "huancayo", "mode": "train"}
    ]
  },
  "places": {
    "huancayo": {
      "name": "万卡约", "name_original": "Huancayo", "country": "PE",
      "lat": -12.0651, "lng": -75.2049, "precision": "exact",
      "visits": [{"chapter": 16, "text": "书中经历，一到三句。"}],
      "about": "这是个什么地方，两到四句。",
      "then_now": "旅行当年与今天，一到三句。",
      "wiki": "https://zh.wikipedia.org/wiki/万卡约"
    },
    "lima": {"visits": [{"chapter": 16, "text": "已有地点只需给出本章的经历。"}]}
  },
  "countries": {
    "PE": {"name": "秘鲁", "overview": "…", "food": "…", "peoples": "…", "music": "…", "at_the_time": "…"}
  }
}
```

- `title` 不带“第几章”字样。
- `stops` 只列作者在本章按顺序实际到过的地方。`mode` 是从上一站（可以是上一章的最后一站）到这一站的交通方式，取值 `train`、`bus`、`car`、`boat`、`plane`、`walk`。本章第一站和上一章最后一站是同一个地方，或者不知道是怎么过去的，就不写 `mode`，也就不画线。
- 一个地点第一次出现的那一章必须写经历；之后再经过时，有值得记的事才写。
- `countries` 只在某个国家第一次出现时给出；如果 `tools/country_bbox.json` 里还没有这个国家，要先补上（`[最小经度, 最小纬度, 最大经度, 最大纬度]`）。
- 地点编号：用原文名转成小写字母、数字和连字符，比如 `la-paz`、`huancayo`；同一个地方在全书里只用一个编号。重名时加上国家或地区，比如 `san-jose-cr`。
- 坐标保留四位小数：城市取市中心，车站或港口取它本身的位置。书里说得模糊、只能大致定位的，`precision` 写 `approx`。
- `wiki` 可以不写。写的话优先用中文维基百科条目，没有中文条目就用英文的。

## 写作规则

- 全部用中文；地名写中文名，原文名放在 `name_original` 里。
- 概要和经历都用自己的话写，不摘抄原文；只在必要时引用很短的词组，并加引号。
- 篇幅：章节概要两三句；经历一到三句；“这是个什么地方”两到四句；“旅行当年与今天”一到三句；国家页每个字段两到四句。
- 只收作者实际到过的地方；只是回忆或顺口提到的地方不收。
- 会随时间变化的事实要查证；查不到或者不确定的就写得含糊些，不要编造。

## 注意

- `work/` 里有书的原文，已写进 `.gitignore`，不要提交，也不要部署。
- `books/*.js` 里赋值号右边必须是严格的 JSON。尽量用 `tools/book_data.py merge` 修改，不要手改。
````

- [ ] **Step 2: 跑一遍全部测试**

Run: `python3 -m unittest discover -s tests/tools -v && node --test tests/js/logic.test.js && python3 tools/check_book.py books/demo-trip.js`
Expected: 全部通过，最后一行 `0 error(s), 0 warning(s)`

- [ ] **Step 3: 提交并推送**

```bash
git add CLAUDE.md
git commit -m "Add project guide for adding books"
git push
```
Expected: 推送到 `origin/main` 成功

---

### Tasks 13–18：《老巴塔哥尼亚快车》逐章数据

这几个任务都按 `CLAUDE.md` 的“加一章”来做，原文在 `work/old-patagonian-express/secNN.txt`（NN 就是章号，Task 2 已经确认）。每一章都要做完这五步：

1. 读完 `secNN.txt` 全文；
2. 写 `work/old-patagonian-express/fragments/chNN.json`；
3. 写“1978 年与今天”和国家页之前，先用 WebSearch 查证会随时间变化的事实；
4. `python3 tools/book_data.py merge books/old-patagonian-express.js work/old-patagonian-express/fragments/chNN.json`；
5. `python3 tools/check_book.py books/old-patagonian-express.js`，结果必须是 0 个错误。

每组做完后提交一次：

```bash
git add books/old-patagonian-express.js books/catalog.js tools/country_bbox.json
git commit -m "Add Old Patagonian Express chapters <起>-<止>"
```

下面括号里的国家只是提示，以原文为准。

### Task 13: 建数据文件，做第 1–4 章（美国、墨西哥）

- [ ] **Step 1: 建数据文件**

```bash
python3 tools/book_data.py new books/old-patagonian-express.js --id old-patagonian-express --title 老巴塔哥尼亚快车 --original-title "The Old Patagonian Express" --author 保罗·索鲁 --author-original "Paul Theroux" --year 1978
```
读第 1 章时核实旅行年份（书里的日期、天气、新闻）。如果不是 1978，趁还没合并任何章节，删掉 `books/old-patagonian-express.js`，用正确的 `--year` 重新运行上面的命令；Step 4 书架清单里的 `travel_year` 也要用同一个年份。

- [ ] **Step 2: 第 1 章 湖岸快车**（五步）
- [ ] **Step 3: 第 2 章 “孤星”号**（五步）
- [ ] **Step 4: 把书加进书架**

`books/catalog.js`：

```js
window.BOOK_CATALOG = [
  {
    "id": "old-patagonian-express",
    "title": "老巴塔哥尼亚快车",
    "original_title": "The Old Patagonian Express",
    "author": "保罗·索鲁",
    "travel_year": 1978,
    "region": "北美、中美洲、南美洲"
  }
];
```
在浏览器里打开书架，点进这本书，确认前两章正常显示。

- [ ] **Step 5: 第 3 章 阿兹特克之鹰**（五步）
- [ ] **Step 6: 第 4 章 搭“莽夫”号前往韦拉克鲁斯**（五步）
- [ ] **Step 7: 提交**（第 1–4 章）

### Task 14: 第 5–9 章（墨西哥南部、危地马拉、萨尔瓦多一带）

- [ ] **Step 1: 第 5 章 通往塔帕丘拉的客车**（五步）
- [ ] **Step 2: 第 6 章 往危地马拉城的七点半班车**（五步）
- [ ] **Step 3: 第 7 章 往萨卡帕的七点整班车**（五步）
- [ ] **Step 4: 第 8 章 往圣萨尔瓦多的单节小火车**（五步）
- [ ] **Step 5: 第 9 章 往库图科的慢车**（五步）。注意他是怎么从萨尔瓦多去哥斯达黎加的：途经的国家都要收进 `countries`，没坐地面交通就不要画地面线。
- [ ] **Step 6: 提交**（第 5–9 章）

### Task 15: 第 10–12 章（哥斯达黎加、巴拿马）

- [ ] **Step 1: 第 10 章 大西洋线：往利蒙的十二点班车**（五步）
- [ ] **Step 2: 第 11 章 太平洋线：往蓬塔雷纳斯的十点班车**（五步）。圣何塞在这里是往返的枢纽，沿用第 10 章已有的地点编号。
- [ ] **Step 3: 第 12 章 到科隆的巴尔博亚子弹列车**（五步）
- [ ] **Step 4: 提交**（第 10–12 章）

### Task 16: 第 13–15 章（哥伦比亚、厄瓜多尔）

- [ ] **Step 1: 第 13 章 到波哥大的“太阳”号快车**（五步）。巴拿马到哥伦比亚之间的交通方式以原文为准。
- [ ] **Step 2: 第 14 章 卡利马快车**（五步）
- [ ] **Step 3: 第 15 章 驶往瓜亚基尔的自动火车**（五步）
- [ ] **Step 4: 提交**（第 13–15 章）

### Task 17: 第 16–18 章（秘鲁、玻利维亚）

- [ ] **Step 1: 第 16 章 山脉列车**（五步）。利马→蒂克里奥→万卡约，再回利马，按原文的先后顺序写成站点。
- [ ] **Step 2: 第 17 章 开往马丘比丘的火车**（五步）
- [ ] **Step 3: 第 18 章 “泛美”号**（五步）
- [ ] **Step 4: 提交**（第 16–18 章）

### Task 18: 第 19–22 章（阿根廷）

- [ ] **Step 1: 第 19 章 往布宜诺斯艾利斯的“北极星”号**（五步）
- [ ] **Step 2: 第 20 章 布宜诺斯艾利斯地铁**（五步）。可以只有一个站点（布宜诺斯艾利斯）；书里写到的具体地方，也可以作为城内的站点、用 `walk` 连起来。
- [ ] **Step 3: 第 21 章 南湖快车**（五步）
- [ ] **Step 4: 第 22 章 老巴塔哥尼亚快车**（五步）。`sec22.txt` 后面附有全书译注，不属于本章的内容。
- [ ] **Step 5: 提交**（第 19–22 章）

---

### Task 19: 坐标比对与整书复查

**Files:**
- Modify: `books/old-patagonian-express.js`（通过片段合并修改）

- [ ] **Step 1: 跑地名比对**

在后台运行（大约每个地点一秒）：
```bash
python3 tools/check_book.py books/old-patagonian-express.js --geocode
```
Expected: 0 个错误；看完输出的每条警告。

- [ ] **Step 2: 逐条处理警告**

- 是我们的坐标错了：写一个修正片段 `work/old-patagonian-express/fragments/fix-coords.json`，内容是 `{"places": {"<id>": {"lat": …, "lng": …}}}`，然后 merge。
- 是 OpenStreetMap 找到了另一个同名的地方，或者是已经撤销的车站：不用改，把这些地点写进本任务的提交说明里。
- 地面交通超过 1500 公里：回原文看，确认这一段真是这么走的，不是中间漏了站，也不是其实坐了飞机。

处理完再跑一次（这次大多会命中缓存，很快），直到剩下的警告都确认过。

- [ ] **Step 3: 通读复查**

逐章检查：每章都有概要和至少一个站点；每个地点都有经历、简介和今昔对比；书中到过的每个国家都有国家页；经历和概要里没有大段原文。

- [ ] **Step 4: 提交**

```bash
git add books/old-patagonian-express.js
git commit -m "Check Old Patagonian Express coordinates against OpenStreetMap"
```

---

### Task 20: 验收与推送

- [ ] **Step 1: 全部测试**

Run: `python3 -m unittest discover -s tests/tools -v && node --test tests/js/logic.test.js && python3 tools/check_book.py books/demo-trip.js && python3 tools/check_book.py books/old-patagonian-express.js`
Expected: 全部通过，两本书都是 `0 error(s)`

- [ ] **Step 2: 按设计文档第 9 节在浏览器里验收（用真书）**

打开 `http://localhost:8765/index.html`：

1. 书架上有《老巴塔哥尼亚快车》，点进去能打开这本书。
2. 执行 `localStorage.clear(); location.reload()`，出现首次提示，选择之前没有任何圆点。
3. 点“从头开始读”，把进度设为 15：第十六章才第一次出现的地点（比如万卡约）不显示，第 16 章显示“未读”。
4. 进度设为 16：万卡约出现。从数据里找一个第十六、十七两章都到过的地点（用 `javascript_tool` 查 `BOOK_DATA['old-patagonian-express'].places` 里 visits 同时有 16 和 17 的），点开卡片，只有第 16 章及以前的经历。
5. 进度设为 22，点几章确认能缩放并高亮，包括第 20 章这种只在一座城市里的章节。
6. 三种底图都能切换。
7. 国家页（秘鲁、阿根廷）能打开，也能返回。
8. 窄屏（`resize_window` preset `mobile`）：侧栏变抽屉，卡片变底部面板；检查完恢复 `desktop`。
9. 控制台没有错误。

- [ ] **Step 3: 双击打开验证（file://）**

试着用 `mcp__Claude_Browser__navigate` 打开 `file:///Users/tantianshu/Documents/code/tools/maps/index.html`。如果内置浏览器打不开本地文件，就请用户在 Finder 里双击 `index.html`，点进这本书看看，告诉我结果。

- [ ] **Step 4: 推送**

```bash
git push
```
Expected: 推送成功；`git status` 显示 `nothing to commit, working tree clean`
