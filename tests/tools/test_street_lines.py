import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import street_lines  # noqa: E402

LINE = [{"lat": 35.1234567, "lon": 139.7654321}, {"lat": 35.2, "lon": 139.8}]


def way(**tags):
    return {"tags": tags, "geometry": LINE}


class GroupTest(unittest.TestCase):
    def test_roads_are_grouped_by_width_and_rounded(self):
        out = street_lines.group([way(highway="primary"), way(highway="residential"),
                                  way(highway="residential", width="4.2 m"), way(highway="residential", width="wide")])
        self.assertEqual([(r["width"], len(r["lines"])) for r in out["roads"]], [(4, 1), (6, 2), (13, 1)])
        self.assertEqual(out["roads"][0]["lines"][0], [[35.12346, 139.76543], [35.2, 139.8]])

    def test_tunnels_areas_and_stubs_are_left_out(self):
        out = street_lines.group([way(railway="rail", tunnel="yes"), way(highway="pedestrian", area="yes"),
                                  {"tags": {"highway": "primary"}, "geometry": LINE[:1]},
                                  way(railway="rail"), way(waterway="river")])
        self.assertEqual((len(out["roads"]), len(out["rails"]), len(out["water"][0]["lines"])), (0, 1, 1))

    def test_the_file_is_a_script_that_names_its_source(self):
        text = street_lines.dump("demo", [1, 2, 3, 4], street_lines.group([way(highway="primary")]))
        self.assertIn("openstreetmap.org/copyright", text)
        body = text.split('window.STREETS["demo"] = ')[1].rstrip(";\n")
        self.assertEqual(json.loads(body)["bounds"], [[1, 2], [3, 4]])


if __name__ == "__main__":
    unittest.main()
