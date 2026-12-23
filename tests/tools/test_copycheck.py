import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import book_data  # noqa: E402
import copycheck  # noqa: E402

SOURCE = "他在清晨登上了开往山区的慢车，车厢里挤满了赶集的农民和他们的鸡。"


def book_with(about, title="一", name="甲地"):
    book = book_data.new_book("demo-trip", "示例", "作者", 1978)
    book["chapters"].append({"n": 1, "title": title, "summary": "概要。", "stops": [{"place": "a"}]})
    book["places"]["a"] = {"name": name, "name_original": "A", "about": about,
                           "wiki": "https://zh.wikipedia.org/wiki/" + SOURCE[:20]}
    return book


class CopiedRunsTest(unittest.TestCase):
    def test_reports_field_and_length_of_copied_run(self):
        book = book_with("前缀" + SOURCE[2:20] + "后缀")
        self.assertEqual(copycheck.copied_runs(book, SOURCE, 12), [("places.a.about", 18)])

    def test_own_words_are_clean(self):
        book = book_with("作者一早坐上慢车进山，车上都是去赶集的农民。")
        self.assertEqual(copycheck.copied_runs(book, SOURCE, 12), [])

    def test_whitespace_does_not_hide_a_copy(self):
        book = book_with(" ".join(SOURCE[0:16]))
        self.assertEqual(copycheck.copied_runs(book, SOURCE, 12), [("places.a.about", 16)])

    def test_titles_and_names_are_skipped_unless_asked(self):
        book = book_with("自己的话。", title=SOURCE[0:14], name=SOURCE[0:13])
        self.assertEqual(copycheck.copied_runs(book, SOURCE, 12), [])
        self.assertEqual(sorted(copycheck.copied_runs(book, SOURCE, 12, include_names=True)),
                         [("chapters[0].title", 14), ("places.a.name", 13)])

    def test_part_titles_and_subtitles_are_skipped_unless_asked(self):
        book = book_with("自己的话。")
        book["parts"] = [{"title": SOURCE[0:13], "subtitle": SOURCE[0:14], "from": 1}]
        self.assertEqual(copycheck.copied_runs(book, SOURCE, 12), [])
        self.assertEqual(sorted(copycheck.copied_runs(book, SOURCE, 12, include_names=True)),
                         [("parts[0].subtitle", 14), ("parts[0].title", 13)])


class MainTest(unittest.TestCase):
    def run_main(self, about):
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "src")
            os.makedirs(src)
            with open(os.path.join(src, "sec01.txt"), "w", encoding="utf-8") as f:
                f.write(SOURCE + "\n")
            path = os.path.join(d, "demo-trip.js")
            book_data.save_book(path, book_with(about))
            return copycheck.main([path, "--source", src])

    def test_exit_code_reflects_copies(self):
        self.assertEqual(self.run_main("自己的话。"), 0)
        self.assertEqual(self.run_main(SOURCE[0:15]), 1)

    def test_missing_source_is_an_error(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "demo-trip.js")
            book_data.save_book(path, book_with("x"))
            self.assertEqual(copycheck.main([path, "--source", os.path.join(d, "nope")]), 2)


if __name__ == "__main__":
    unittest.main()
