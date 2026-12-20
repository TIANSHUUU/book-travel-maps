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
