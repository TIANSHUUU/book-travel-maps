import copy
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import book_data  # noqa: E402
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

    def test_then_year_is_optional_and_must_be_a_whole_number(self):
        book = valid_book()
        book["then_year"] = 1938
        self.assertEqual(self.errors_of(book), [])
        for bad in ("1938", True, None):
            book["then_year"] = bad
            self.assertError(book, "then_year must be a whole number")

    def test_period_labels_are_optional_text(self):
        for key in ("travel_label", "then_label", "chapter_unit"):
            book = valid_book()
            book[key] = "20 世纪 40 年代"
            self.assertEqual(self.errors_of(book), [])
            for bad in ("", 1940, None):
                book[key] = bad
                self.assertError(book, "%s must be text" % key)

    def test_major_is_optional_and_must_be_true(self):
        book = valid_book()
        place = next(iter(book["places"].values()))
        place["major"] = True
        self.assertEqual(self.errors_of(book), [])
        for bad in (False, 1, "yes", None):
            place["major"] = bad
            self.assertError(book, "major must be true")

    def test_parts_are_optional_and_may_have_a_subtitle(self):
        book = valid_book()
        book["parts"] = [{"title": "上", "subtitle": "去程", "from": 1}, {"title": "下", "from": 2}]
        self.assertEqual(self.errors_of(book), [])

    def test_parts_must_start_at_chapter_one_and_go_up(self):
        for starts in ([2], [1, 1], [1, 3], [1, "2"], [1, True]):
            book = valid_book()
            book["parts"] = [{"title": "部", "from": n} for n in starts]
            self.assertError(book, "part")

    def test_parts_need_a_title_and_text_subtitle(self):
        book = valid_book()
        book["parts"] = [{"title": " ", "from": 1}]
        self.assertError(book, "part 1: missing title")
        book["parts"] = [{"title": "上", "subtitle": 3, "from": 1}]
        self.assertError(book, "part 1: subtitle")

    def test_parts_must_be_a_list_of_objects(self):
        for bad in ({}, [], ["上"]):
            book = valid_book()
            book["parts"] = bad
            self.assertError(book, "part")

    def test_altitude_and_plant_fields_are_optional_and_checked(self):
        def book():
            b = valid_book()
            b["fit_zoom"], b["basemap"] = 13, "地形"
            b["altitude_zones"] = [{"name": "河谷", "from": 0}, {"name": "森林", "from": 2600}]
            b["plants"] = {"绿绒蒿": {"latin": "Meconopsis speciosa", "color": "blue",
                                   "photo": {"id": 7, "credit": "某人，CC BY 4.0"}},
                           "松": {"latin": "Pinus armandii"}}
            b["places"]["lima"]["elevation"] = 150
            b["places"]["lima"]["visits"][0]["plants"] = [
                {"name": "绿绒蒿", "note": "天青色"}, {"name": "松", "note": "很高"}]
            return b

        self.assertEqual(self.errors_of(book()), [])
        lima = lambda b: b["places"]["lima"]  # noqa: E731
        seen = lambda b: lima(b)["visits"][0]["plants"]  # noqa: E731
        for change, fragment in [
            (lambda b: b.update(fit_zoom="13"), "fit_zoom"),
            (lambda b: b.update(fit_zoom=40), "fit_zoom"),
            (lambda b: b.update(basemap="夜间"), "basemap"),
            (lambda b: b.update(altitude_zones=[]), "altitude_zones"),
            (lambda b: b["altitude_zones"][0].update({"from": 100}), "start at 0"),
            (lambda b: b["altitude_zones"][1].update({"from": 0}), "must go up"),
            (lambda b: b["altitude_zones"][1].pop("name"), "missing name"),
            (lambda b: b.update(plants=[]), "plants must be an object"),
            (lambda b: b["plants"]["松"].pop("latin"), "missing latin"),
            (lambda b: b["plants"]["绿绒蒿"].update(color="teal"), "color"),
            (lambda b: b["plants"]["绿绒蒿"]["photo"].pop("credit"), "photo"),
            (lambda b: b["plants"]["绿绒蒿"]["photo"].update(id="7"), "photo"),
            (lambda b: b["plants"].update(柏={"latin": "Cupressus"}), "not seen at any place"),
            (lambda b: lima(b).update(elevation="150"), "elevation"),
            (lambda b: lima(b).update(elevation=9000), "elevation"),
            (lambda b: lima(b)["visits"][0].update(plants={}), "plants must be a list"),
            (lambda b: seen(b)[0].update(name="没有"), "not in the book's plants"),
            (lambda b: seen(b)[0].pop("note"), "has no note"),
            (lambda b: seen(b)[1].update(name="绿绒蒿"), "listed twice"),
        ]:
            with self.subTest(fragment=fragment):
                b = book()
                change(b)
                self.assertError(b, fragment)

    def street_book(self):
        """A valid book that shows one street through the years."""
        book = valid_book()
        for ch, era in zip(book["chapters"], ("y1903", "y1921")):
            ch["era"] = era
            for stop in ch["stops"]:
                stop.pop("mode", None)
        for i, p in enumerate(book["places"].values()):
            p.update(kind="used", life=[{"when": "1903", "text": "开业。", "chapter": 1}],
                     lat=-12.05, lng=-77.04 + i / 1000)
            del p["about"]
        book.update(
            eras=[{"id": "y1903", "label": "1903 年"}, {"id": "y1921", "label": "1921 年"}],
            kinds=[{"id": "used", "name": "旧书店", "color": "orange", "shape": "dot"}],
            frame=[[-12.051, -77.045], [-12.049, -77.035]],
            row_ends={"west": "西", "east": "东", "mark": "路口", "mark_lng": -77.04},
            signs=[{"era": "y1903", "place": "lima", "name": "利马", "kind": "used", "lat": -12.05, "lng": -77.041},
                   {"era": "y1903", "place": "huancayo", "name": "万卡约", "kind": "used", "lat": -12.05, "lng": -77.04},
                   {"era": "y1921", "place": "lima", "name": "利马", "kind": "used", "lat": -12.05, "lng": -77.039,
                    "row": True, "moved": True, "side": "S"},
                   {"era": "y1921", "place": "cusco", "name": "库斯科", "kind": "used", "lat": -12.05, "lng": -77.038},
                   {"era": "y1921", "kind": "used", "lat": -12.05, "lng": -77.0385, "row": True}])
        return book

    def test_a_street_book_with_eras_and_signs_is_valid(self):
        self.assertEqual(self.errors_of(self.street_book()), [])

    def test_street_book_mistakes_are_errors(self):
        def broken(change):
            book = self.street_book()
            change(book)
            return book
        cases = [
            (lambda b: b["chapters"][0].update(era="y1800"), "is not in eras"),
            (lambda b: b["chapters"][0].pop("era"), "is not in eras"),
            (lambda b: b["chapters"][1]["stops"][1].update(mode="walk"), "draws no route"),
            (lambda b: b["signs"][0].update(kind="cinema"), "is not in kinds"),
            (lambda b: b["eras"][0].update(row={"title": "一排", "missing": "north"}), "missing is west or east"),
            (lambda b: b["eras"][0].update(row={"title": "一排", "short": 3}), "short is text"),
            (lambda b: b["eras"][0].update(frame=[[1, 2]]), "era y1903: frame must be"),
            (lambda b: b["signs"][0].update(place="nowhere"), "is not in places"),
            (lambda b: b["signs"][0].update(lat=-13), "km from the street"),
            (lambda b: b["signs"][3].update(place="lima"), "two signs in that year"),
            (lambda b: b["signs"].append(dict(b["signs"][3], place=None)), "already on the map"),
            (lambda b: b["signs"][3].update(moved=True), "no sign in an earlier year"),
            (lambda b: b["signs"][3].pop("place"), "no sign in a year that is open"),
            (lambda b: b["signs"][1].update(era="y1921"), "no sign in a year that is open"),
            (lambda b: b["signs"][0].update(side="left"), "side must be"),
            (lambda b: b["places"]["lima"].pop("life"), "needs life"),
            (lambda b: b["places"]["lima"]["life"][0].update(when="明治"), "with a year in it"),
            (lambda b: b["places"]["lima"]["life"][0].update(chapter=9), "no such chapter"),
            (lambda b: b["places"]["lima"].update(kin=["lima"]), "is not another place"),
            (lambda b: b["places"]["lima"].pop("kind"), "is not in kinds"),
            (lambda b: b["kinds"][0].update(color="gold"), "color must be"),
            (lambda b: b.pop("frame"), "frame must be"),
            (lambda b: b.pop("eras"), "needs eras"),
        ]
        for change, fragment in cases:
            with self.subTest(fragment=fragment):
                self.assertError(broken(change), fragment)

    def test_an_always_open_year_counts_for_every_place(self):
        book = self.street_book()
        book["signs"][1]["era"] = "y1921"
        book["eras"][1]["open"] = True
        self.assertEqual(self.errors_of(book), [])

    def test_horse_is_a_known_mode(self):
        book = valid_book()
        book["chapters"][0]["stops"][1]["mode"] = "horse"
        self.assertEqual(self.errors_of(book), [])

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


class SameSpotLegTest(unittest.TestCase):
    def test_leg_between_nearly_the_same_spot_warns(self):
        book = {"chapters": [{"n": 1, "stops": [{"place": "a"}, {"place": "b", "mode": "train"}]},
                             {"n": 2, "stops": [{"place": "b", "mode": "bus"}]}],
                "places": {"a": {"lat": 0, "lng": 0}, "b": {"lat": 0, "lng": 0.003}}}
        warnings = check_book.leg_warnings(book)
        self.assertEqual(len(warnings), 2)
        self.assertIn("chapter 1: a -> b by train is under 0.5 km", warnings[0])
        self.assertIn("chapter 2: b -> b by bus is under 0.5 km", warnings[1])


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
        self.assertEqual(len(warnings), 4)  # three failures, then the back-off notice
        self.assertIn("lookup failed (offline)", warnings[0])
        self.assertIn("geocoding aborted", warnings[-1])


MALFORMED = {
    "chapter is a string": lambda b: b["chapters"].__setitem__(0, "x"),
    "stop is None": lambda b: b["chapters"][0]["stops"].__setitem__(1, None),
    "stop place is a list": lambda b: b["chapters"][0]["stops"][0].__setitem__("place", ["lima"]),
    "place is None": lambda b: b["places"].__setitem__("lima", None),
    "visit is a string": lambda b: b["places"]["lima"]["visits"].__setitem__(0, "x"),
    "place country is a list": lambda b: b["places"]["lima"].__setitem__("country", ["PE"]),
    "country is a string": lambda b: b["countries"].__setitem__("PE", "x"),
    "chapter n is True": lambda b: b["chapters"][0].__setitem__("n", True),
    "chapter n is a string": lambda b: b["chapters"][0].__setitem__("n", "1"),
}


class MalformedTest(unittest.TestCase):
    def test_malformed_books_give_errors_not_crashes(self):
        for name, mutate in MALFORMED.items():
            with self.subTest(case=name):
                book = valid_book()
                mutate(book)
                errors, _ = check_book.check_book(book, BBOXES)
                self.assertTrue(errors, "expected at least one error")


class GeocodeRobustnessTest(unittest.TestCase):
    COORDS = {"Lima": [-12.05, -77.04], "Huancayo": [-12.07, -75.21], "Cusco": [-13.53, -71.97]}

    def fake(self, coords):
        calls = []

        def fetch(name, country):
            calls.append((name, country))
            return coords.get(name)
        return fetch, calls

    def test_bad_cached_value_is_fetched_again(self):
        fetch, calls = self.fake(self.COORDS)
        cache = {"Lima|PE": "x"}
        check_book.geocode_warnings(valid_book(), cache, fetch)
        self.assertIn("Lima", [name for name, _ in calls])
        self.assertEqual(cache["Lima|PE"], [-12.05, -77.04])

    def test_http_429_aborts_after_one_call(self):
        calls = []

        def limited(name, country):
            calls.append(name)
            raise urllib.error.HTTPError("https://x", 429, "Too Many Requests", None, None)
        warnings = check_book.geocode_warnings(valid_book(), {}, limited)
        self.assertEqual(len(calls), 1)
        self.assertTrue(any("geocoding aborted" in w for w in warnings), warnings)

    def test_three_consecutive_failures_abort(self):
        calls = []

        def down(name, country):
            calls.append(name)
            raise OSError("offline")
        warnings = check_book.geocode_warnings(valid_book(), {}, down)
        self.assertEqual(len(calls), 3)
        self.assertTrue(any("geocoding aborted" in w for w in warnings), warnings)


class MainGeocodeTest(unittest.TestCase):
    COORDS = {"Lima": [-12.05, -77.04], "Huancayo": [-12.07, -75.21], "Cusco": [-13.53, -71.97]}

    def run_main(self, cache_path, fetch):
        with tempfile.TemporaryDirectory() as d:
            book_path = os.path.join(d, "demo-trip.js")
            book_data.save_book(book_path, valid_book())
            with mock.patch.object(check_book, "CACHE_PATH", cache_path), \
                    mock.patch.object(check_book, "nominatim_fetch", fetch):
                return check_book.main([book_path, "--geocode"])

    def test_corrupt_cache_is_ignored_with_a_note(self):
        with tempfile.TemporaryDirectory() as d:
            cache_path = os.path.join(d, "cache.json")
            with open(cache_path, "w", encoding="utf-8") as f:
                f.write("{not json")
            fetch = lambda name, country: self.COORDS.get(name)
            out = io_capture(lambda: self.assertEqual(self.run_main(cache_path, fetch), 0))
            self.assertIn("note: ignoring unreadable geocode cache", out)
            with open(cache_path, encoding="utf-8") as f:
                self.assertEqual(json.load(f)["Lima|PE"], [-12.05, -77.04])

    def test_geocode_run_rewrites_cache_as_valid_json(self):
        with tempfile.TemporaryDirectory() as d:
            cache_path = os.path.join(d, "cache.json")
            fetch = lambda name, country: self.COORDS.get(name)
            self.assertEqual(self.run_main(cache_path, fetch), 0)
            with open(cache_path, encoding="utf-8") as f:
                cache = json.load(f)
            self.assertEqual(cache["Cusco|PE"], [-13.53, -71.97])
            self.assertFalse(os.path.exists(cache_path + ".tmp"))


def io_capture(fn):
    import contextlib
    import io
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        fn()
    return buf.getvalue()


class BboxFileTest(unittest.TestCase):
    def test_every_bbox_is_sane(self):
        for code, box in check_book.load_bboxes().items():
            with self.subTest(country=code):
                self.assertEqual(len(box), 4)
                min_lng, min_lat, max_lng, max_lat = box
                self.assertTrue(all(isinstance(v, (int, float)) for v in box))
                self.assertLess(min_lng, max_lng)
                self.assertLess(min_lat, max_lat)
                self.assertTrue(-180 <= min_lng and max_lng <= 180)
                self.assertTrue(-90 <= min_lat and max_lat <= 90)


class MainTest(unittest.TestCase):
    def test_bad_file_returns_1(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "x.js")
            with open(path, "w") as f:
                f.write("{}")
            self.assertEqual(check_book.main([path]), 1)


if __name__ == "__main__":
    unittest.main()
