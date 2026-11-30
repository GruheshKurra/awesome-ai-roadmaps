import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import intro_errors, prose_errors  # noqa: E402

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


if __name__ == "__main__":
    unittest.main()
