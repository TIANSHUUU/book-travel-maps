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


    def test_plants_are_added_and_keep_filled_fields(self):
        merge = lambda plants: book_data.merge_fragment(self.book, {"plants": plants})  # noqa: E731
        merge({"绿绒蒿": {"latin": "Meconopsis", "color": "blue"}})
        merge({"绿绒蒿": {"latin": "Meconopsis speciosa", "color": ""}, "松": {"latin": "Pinus"}})
        self.assertEqual(self.book["plants"], {
            "绿绒蒿": {"latin": "Meconopsis speciosa", "color": "blue"}, "松": {"latin": "Pinus"}})
        with self.assertRaises(ValueError):
            merge({"松": "Pinus"})

    def test_a_book_without_plants_gets_no_plants_field(self):
        self.assertNotIn("plants", book_data.merge_fragment(self.book, self.chapter(1, "一")))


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


class HardeningTest(unittest.TestCase):
    def test_save_is_atomic_and_leaves_no_tmp_file(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "demo-trip.js")
            book = book_data.new_book("demo-trip", "示例", "作者", 1978)
            book_data.save_book(path, book)
            self.assertFalse(os.path.exists(path + ".tmp"))
            self.assertEqual(book_data.load_book(path), book)

    def test_new_rejects_invalid_id_without_creating_file(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "Lima_Trip.js")
            args = ["new", path, "--id", "Lima_Trip", "--title", "t", "--author", "a", "--year", "1"]
            self.assertEqual(book_data.main(args), 1)
            self.assertFalse(os.path.exists(path))

    def test_chapter_without_n_raises_value_error(self):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"chapter": {"title": "无编号"}})

    def test_non_dict_places_and_countries_raise_value_error(self):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"places": []})
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"countries": "PE"})

    def test_visits_must_be_list_of_dicts_with_int_chapter(self):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"places": {"lima": {"visits": "x"}}})
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"places": {"lima": {"visits": [{"text": "t"}]}}})

    def test_invalid_fragment_json_leaves_book_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "demo-trip.js")
            book_data.main(["new", path, "--id", "demo-trip", "--title", "示例",
                            "--author", "作者", "--year", "1978"])
            before = open(path, "rb").read()
            frag = os.path.join(d, "bad.json")
            with open(frag, "w", encoding="utf-8") as f:
                f.write("{not json")
            self.assertEqual(book_data.main(["merge", path, frag]), 1)
            self.assertEqual(open(path, "rb").read(), before)

    def test_new_place_visits_are_sorted_by_chapter(self):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        book_data.merge_fragment(book, {"places": {"lima": {
            "name": "利马", "visits": [{"chapter": 3, "text": "c3"}, {"chapter": 1, "text": "c1"}]}}})
        self.assertEqual([v["chapter"] for v in book["places"]["lima"]["visits"]], [1, 3])


class StreetTest(unittest.TestCase):
    """Books about a street: "life" of a shop and the "signs" of each year."""

    def merged(self, *fragments):
        book = book_data.new_book("demo-trip", "示例", "作者", 1978)
        for fragment in fragments:
            book_data.merge_fragment(book, fragment)
        return book

    def test_life_lines_are_replaced_by_chapter_and_sorted_by_year(self):
        def life(n, *lines):
            return {"chapter": {"n": n}, "places": {"ohya": {"life": list(lines)}}}
        outside = {"when": "1882", "text": "创业"}
        book = self.merged(
            life(2, {"when": "约 1921", "text": "旧", "chapter": 2}, outside),
            life(3, {"when": "1903", "text": "三", "chapter": 3}, {"when": "2020", "text": "外"}),
            life(2, {"when": "约 1921", "text": "新", "chapter": 2}))
        self.assertEqual([(line["when"], line["text"]) for line in book["places"]["ohya"]["life"]],
                         [("1882", "创业"), ("1903", "三"), ("约 1921", "新"), ("2020", "外")])

    def test_a_sign_is_matched_by_year_and_name_and_linked_to_its_place(self):
        book = self.merged(
            {"signs": [{"era": "1921", "name": "大屋书房", "kind": "used", "lat": 1, "lng": 2, "row": True}]},
            {"places": {"ohya": {"name": "大屋书房", "kind": "used"}},
             "signs": [{"era": "1921", "name": "大屋书房", "place": "ohya", "moved": True},
                       {"era": "1903", "place": "ohya", "lat": 3, "lng": 4}]})
        self.assertEqual(book["signs"], [
            {"era": "1921", "name": "大屋书房", "kind": "used", "lat": 1, "lng": 2, "row": True,
             "place": "ohya", "moved": True},
            {"era": "1903", "place": "ohya", "lat": 3, "lng": 4, "name": "大屋书房", "kind": "used"}])

    def test_a_sign_of_another_shop_with_the_same_name_is_left_alone(self):
        book = self.merged({"signs": [{"era": "1921", "name": "松村", "place": "a"}]},
                           {"signs": [{"era": "1921", "name": "松村", "place": "b"}]})
        self.assertEqual([s["place"] for s in book["signs"]], ["a", "b"])

    def test_shops_that_share_a_name_are_told_apart_by_where_they_stand(self):
        both = {"signs": [{"era": "1939", "name": "松村", "lat": 1, "lng": 1, "place": "a"},
                          {"era": "1939", "name": "松村", "lat": 1, "lng": 2, "place": "b"}]}
        book = self.merged(both)
        for sign in book["signs"]:
            del sign["place"]
        book_data.merge_fragment(book, {"signs": [{"era": "1939", "name": "松村", "place": "c", "lat": 1, "lng": 1.9}]})
        self.assertEqual([s.get("place") for s in book["signs"]], [None, "c"])
        book_data.merge_fragment(book, {"signs": [{"era": "1939", "name": "松村", "lat": 1, "lng": 1}]})
        self.assertEqual(len(book["signs"]), 2)
        for sign in book["signs"]:
            sign.pop("place", None)
        with self.assertRaises(ValueError):
            book_data.merge_fragment(book, {"signs": [{"era": "1939", "name": "松村", "place": "c"}]})

    def test_signs_need_a_year_and_a_name_or_place(self):
        for signs in ({}, [{"era": "1921"}], [{"name": "松村"}]):
            with self.subTest(signs=signs), self.assertRaises(ValueError):
                self.merged({"signs": signs})


if __name__ == "__main__":
    unittest.main()
