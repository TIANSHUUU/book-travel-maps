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
