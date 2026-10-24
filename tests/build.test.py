import sys, tempfile, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from build import build  # noqa: E402


class BuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = pathlib.Path(cls.tmp.name) / "k8s-pikmin.html"
        build(ROOT / "src", cls.out)
        cls.html = cls.out.read_text(encoding="utf-8")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_build_single_file(self):
        html = self.html
        self.assertNotRegex(html, r'<(script|link|img)[^>]+(src|href)="(https?:)?//')
        self.assertNotRegex(html, r'<script[^>]+src=')
        self.assertNotRegex(html, r'<link[^>]+href=')
        self.assertIn('<meta name="viewport"', html)
        self.assertNotIn("<!-- BUILD:", html)
        self.assertLess(len(html.encode("utf-8")), 2 * 1024 * 1024)

    def test_dist_is_up_to_date(self):
        """版控的 dist 必須等於目前 src 的建置結果（改了 src 要重新 build）。"""
        dist = (ROOT / "dist" / "k8s-pikmin.html").read_text(encoding="utf-8")
        self.assertEqual(dist, self.html, "dist/k8s-pikmin.html 過期，請執行 python3 tools/build.py")


if __name__ == "__main__":
    unittest.main()
