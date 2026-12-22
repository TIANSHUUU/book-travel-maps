import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import book_outline  # noqa: E402


def book():
    return {
        "chapters": [
            {"n": 1, "summary": "他从利马出发。", "stops": [{"place": "lima"}, {"place": "huancayo", "mode": "train"}]},
            {"n": 2, "summary": "我们坐车回去。", "stops": [{"place": "huancayo"}, {"place": "lima", "mode": "bus"}]},
        ],
        "places": {
            "lima": {"about": "秘鲁首都。", "visits": [{"chapter": 1, "text": "据我所知很大。"}]},
            "huancayo": {"about": "高原城市。", "visits": [{"chapter": 1, "text": "到站。"}]},
        },
        "countries": {"PE": {"name": "秘鲁"}},
    }


class OutlineTest(unittest.TestCase):
    def test_one_line_per_chapter_with_modes(self):
        self.assertEqual(book_outline.outline(book()), [
            "1 lima > huancayo(train)",
            "2 huancayo > lima(bus)",
        ])

    def test_chapter_range(self):
        self.assertEqual(book_outline.outline(book(), 2, 2), ["2 huancayo > lima(bus)"])

    def test_first_person_fields(self):
        self.assertEqual(book_outline.first_person_fields(book()),
                         ["chapters[1].summary", "places.lima.visits[0].text"])


if __name__ == "__main__":
    unittest.main()
