import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import wikicheck  # noqa: E402

ZH = "https://zh.wikipedia.org"
EN = "https://en.wikipedia.org"


def book_with(links):
    return {"places": {pid: ({"wiki": url} if url else {}) for pid, url in links.items()}}


class LinksByHostTest(unittest.TestCase):
    def test_groups_titles_by_host_and_decodes_them(self):
        book = book_with({"lima": ZH + "/wiki/%E5%88%A9%E9%A9%AC", "tula": EN + "/wiki/Tula_de_Allende",
                          "plain": None})
        self.assertEqual(wikicheck.links_by_host(book),
                         {ZH: [("lima", "利马")], EN: [("tula", "Tula de Allende")]})


class CheckLinksTest(unittest.TestCase):
    def fake(self, answers):
        calls = []

        def query(host, titles):
            calls.append((host, list(titles)))
            return answers[host]
        return query, calls

    def test_finds_missing_and_disambiguation_pages_through_redirects(self):
        by_host = {ZH: [("lima", "利马"), ("cartagena", "卡塔赫纳"), ("ghost", "不存在"),
                        ("colon", "科隆 (巴拿马)")]}
        answer = {
            "normalized": [{"from": "科隆 (巴拿马)", "to": "科隆 (巴拿马)"}],
            "redirects": [{"from": "利马", "to": "利馬"}],
            "pages": {
                "1": {"title": "利馬"},
                "2": {"title": "卡塔赫纳", "pageprops": {"disambiguation": ""}},
                "-1": {"title": "不存在", "missing": ""},
                "3": {"title": "科隆 (巴拿马)"},
            },
        }
        query, calls = self.fake({ZH: answer})
        self.assertEqual(wikicheck.check_links(by_host, query),
                         [("disambiguation", "cartagena", "卡塔赫纳"), ("missing", "ghost", "不存在")])
        self.assertEqual(len(calls), 1)

    def test_queries_in_batches_of_forty(self):
        by_host = {EN: [("p%d" % i, "T%d" % i) for i in range(45)]}
        query, calls = self.fake({EN: {"pages": {str(i): {"title": "T%d" % i} for i in range(45)}}})
        self.assertEqual(wikicheck.check_links(by_host, query), [])
        self.assertEqual([len(t) for _, t in calls], [40, 5])


if __name__ == "__main__":
    unittest.main()
