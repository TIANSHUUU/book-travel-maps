import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import ocr_pdf  # noqa: E402


class ChunksTest(unittest.TestCase):
    def test_splits_into_nearly_equal_contiguous_parts(self):
        self.assertEqual(ocr_pdf.chunks(list(range(1, 11)), 4), [[1, 2, 3], [4, 5, 6], [7, 8], [9, 10]])

    def test_never_returns_empty_parts(self):
        self.assertEqual(ocr_pdf.chunks([1, 2], 4), [[1], [2]])
        self.assertEqual(ocr_pdf.chunks([], 4), [])


class SplitSectionsTest(unittest.TestCase):
    PAGES = {1: "封面", 2: "目录", 3: "第一章开头", 4: "第一章结尾", 5: "第二章", 6: "后记"}

    def test_each_section_runs_to_the_next_one(self):
        sections = ocr_pdf.split_sections(self.PAGES, [(3, "一"), (5, "二"), (6, "后记")])
        self.assertEqual(sections, [("一", "第一章开头\n第一章结尾"), ("二", "第二章"), ("后记", "后记")])

    def test_front_matter_is_left_out(self):
        self.assertEqual(ocr_pdf.split_sections(self.PAGES, [(5, "二")]), [("二", "第二章\n后记")])

    def test_sections_must_increase_and_exist(self):
        with self.assertRaises(ValueError):
            ocr_pdf.split_sections(self.PAGES, [(5, "二"), (3, "一")])
        with self.assertRaises(ValueError):
            ocr_pdf.split_sections(self.PAGES, [(9, "九")])
        with self.assertRaises(ValueError):
            ocr_pdf.split_sections(self.PAGES, [])


class ReadSectionsFileTest(unittest.TestCase):
    def test_parses_pages_and_labels_and_skips_comments(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "sections.tsv")
            with open(path, "w", encoding="utf-8") as f:
                f.write("# first page<TAB>label\n27\t墨江——迤南的福地\n\n40\t普洱\n")
            self.assertEqual(ocr_pdf.read_sections_file(path), [(27, "墨江——迤南的福地"), (40, "普洱")])

    def test_bad_line_is_an_error(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "sections.tsv")
            with open(path, "w", encoding="utf-8") as f:
                f.write("twenty\t墨江\n")
            with self.assertRaises(ValueError):
                ocr_pdf.read_sections_file(path)


class LoadPagesTest(unittest.TestCase):
    def test_reads_page_numbers_from_file_names(self):
        with tempfile.TemporaryDirectory() as d:
            for name, text in (("p-001.txt", "一\n"), ("p-010.txt", "十\n")):
                with open(os.path.join(d, name), "w", encoding="utf-8") as f:
                    f.write(text)
            self.assertEqual(ocr_pdf.load_pages(d), {1: "一", 10: "十"})


if __name__ == "__main__":
    unittest.main()
