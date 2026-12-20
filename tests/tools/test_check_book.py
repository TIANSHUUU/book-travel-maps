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


class MainTest(unittest.TestCase):
    def test_bad_file_returns_1(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "x.js")
            with open(path, "w") as f:
                f.write("{}")
            self.assertEqual(check_book.main([path]), 1)


if __name__ == "__main__":
    unittest.main()
