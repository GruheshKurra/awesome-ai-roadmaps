import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import intro_errors, load, load_extras, prose_errors  # noqa: E402
from core import TOPICS, extras_errors, prerequisites, project_id  # noqa: E402
from pages import layout_map  # noqa: E402

GOOD = "Learn classical computer vision with OpenCV, from filters and edges to SIFT and panoramas."


class ProseTest(unittest.TestCase):
    def check(self, text, ok):
        # Padded so the description also meets its length and full-stop rules.
        for key, value in (("intro", text), ("description", text + " Learn it with free videos.")):
            with self.subTest(key=key, text=value):
                self.assertEqual(prose_errors({key: value}) == [], ok)

    def test_allowed(self):
        for text in [
            GOOD,
            "Builds on Python & Math for AI and Machine Learning.",
            "Covers BFS, A* search, minimax, etc. Does it scale? Yes.",
            "Two spaces  between sentences.  Still fine.",
            "Ends with an exclamation mark!",
            "Quotes like 'U.S.' and “curly” ones are fine.",
        ]:
            self.check(text, True)

    def test_rejected(self):
        for text in [
            "- starts like a list item.",
            "1. starts like a numbered list.",
            "* starts with an asterisk.",
            "Uses **bold** text.",
            "Mentions __init__ here.",
            "Has `code` in it.",
            "Has <b>HTML</b> in it.",
            "Links to HTTPS://example.com here.",
            "Links to WWW.example.org here.",
            "Mail someone@example.com today.",
            "Has a [link](x) in it.",
            "Has a # heading mark.",
            "Has a | table pipe.",
        ]:
            self.check(text, False)

    def test_description_shape(self):
        self.assertEqual(prose_errors({"description": GOOD}), [])
        for text in [
            "Too short.",
            "x" * 160 + ".",
            GOOD[:-1],
            " " * 48 + "A.",
            GOOD.replace(" with", "\r with", 1),
            GOOD.replace(" with", "\n with", 1),
            GOOD.replace(" with", "\u2028 with", 1),
            None,
        ]:
            with self.subTest(text=text):
                self.assertNotEqual(prose_errors({"description": text}), [])

    def test_absent_and_wrong_type(self):
        self.assertEqual(prose_errors({}), [])
        self.assertNotEqual(prose_errors({"intro": 5}), [])


class IntroTest(unittest.TestCase):
    def test_intro_rules(self):
        words = " ".join(["word"] * 70) + "."
        self.assertEqual(intro_errors({}), [])
        self.assertEqual(intro_errors({"intro": words, "description": GOOD}), [])
        self.assertNotEqual(intro_errors({"intro": "Too short.", "description": GOOD}), [])
        self.assertNotEqual(intro_errors({"intro": words}), [])

    def test_wrong_type_does_not_crash(self):
        for intro in (None, 5, ["a"]):
            with self.subTest(intro=intro):
                r = {"intro": intro, "description": GOOD}
                self.assertEqual(intro_errors(r), [])
                self.assertNotEqual(prose_errors(r), [])


class ExtrasTest(unittest.TestCase):
    Q = {"id": "a", "topic": "ML", "level": "Easy", "q": "Why?", "a": "Because.", "roadmap": "ml"}
    D = {"slug": "d", "title": "D", "tagline": "t", "try": ["x"], "how": "h", "roadmaps": ["ml"]}

    def test_good_data_passes(self):
        self.assertEqual(extras_errors([self.Q], [self.D], {"ml"}), [])

    def test_bad_data_fails(self):
        self.assertTrue(extras_errors([self.Q, self.Q], [], {"ml"}))
        self.assertTrue(extras_errors([{**self.Q, "roadmap": "gone"}], [], {"ml"}))
        self.assertTrue(extras_errors([{**self.Q, "level": "Tricky"}], [], {"ml"}))
        self.assertTrue(extras_errors([], [{**self.D, "roadmaps": ["gone"]}], {"ml"}))

    def test_longest_title_wins(self):
        roadmaps = [{"slug": "ml", "title": "Machine Learning", "order": 1, "prereqs": "None."},
                    {"slug": "qml", "title": "Quantum Machine Learning", "order": 2, "prereqs": "Machine Learning."},
                    {"slug": "x", "title": "X", "order": 3, "prereqs": "Quantum Machine Learning helps."}]
        self.assertEqual(prerequisites(roadmaps), {"ml": [], "qml": ["ml"], "x": ["qml"]})

    def test_real_data(self):
        roadmaps, _, _ = load()
        load_extras(roadmaps)
        self.assertEqual({r["topic"] for r in roadmaps}, set(TOPICS))
        spots = layout_map(roadmaps)["spots"]
        self.assertEqual(len(set(spots.values())), len(roadmaps))
        for r in roadmaps:
            for n in r["needs"]:
                self.assertLess(spots[n][0], spots[r["slug"]][0], f"{n} must sit left of {r['slug']}")
        ids = [project_id(r["slug"], p) for r in roadmaps for p in r["projects"]]
        self.assertEqual(len(ids), len(set(ids)))

if __name__ == "__main__":
    unittest.main()
