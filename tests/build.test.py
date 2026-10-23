import subprocess, re, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
class BuildTest(unittest.TestCase):
    def test_build_single_file(self):
        subprocess.run(["python3", ROOT/"tools/build.py"], check=True)
        html = (ROOT/"dist/k8s-pikmin.html").read_text(encoding="utf-8")
        self.assertNotRegex(html, r'<(script|link|img)[^>]+(src|href)="(https?:)?//')
        self.assertNotRegex(html, r'<script[^>]+src=')
        self.assertNotRegex(html, r'<link[^>]+href=')
        self.assertIn('<meta name="viewport"', html)
        self.assertLess(len(html.encode("utf-8")), 2*1024*1024)

if __name__ == "__main__":
    unittest.main()
