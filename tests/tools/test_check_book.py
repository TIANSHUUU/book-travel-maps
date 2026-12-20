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
