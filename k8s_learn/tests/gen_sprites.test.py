import json, struct, sys, tempfile, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
COMMITTED = ROOT / "src" / "assets"
sys.path.insert(0, str(ROOT / "tools"))
import gen_sprites  # noqa: E402

REQUIRED = {}
for c in ("red", "yellow", "blue"):
    REQUIRED[f"pikmin_{c}"] = (24, 24, {"idle": 2, "walk": 2, "carry": 2, "pluck": 3})
    REQUIRED[f"onion_{c}"] = (48, 48, {"idle": 1})
REQUIRED["olimar"] = (24, 32, {"idle": 2, "whistle": 2})
REQUIRED["bulborb"] = (40, 32, {"idle": 2, "bite": 2})
REQUIRED["ship_part"] = (16, 16, {"idle": 30})
for f in ("leaf", "bud", "bloom"):
    REQUIRED[f"flower_{f}"] = (12, 12, {"idle": 1})
REQUIRED["ship"] = (64, 48, {"broken": 1, "complete": 1})
REQUIRED["blueprint"] = (16, 16, {"idle": 1})
REQUIRED["sunset"] = (16, 16, {"idle": 1})


def png_size(path):
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    length, ctype = struct.unpack(">I4s", data[8:16])
    assert ctype == b"IHDR"
    w, h, depth, color = struct.unpack(">IIBB", data[16:26])
    return w, h, depth, color


class GenSpritesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # 產生到暫存目錄，不覆寫版控的 src/assets
        cls.tmp = tempfile.TemporaryDirectory()
        global ASSETS
        ASSETS = pathlib.Path(cls.tmp.name)
        gen_sprites.main(ASSETS)
        cls.manifest = json.loads((ASSETS / "sprites.json").read_text(encoding="utf-8"))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_committed_assets_up_to_date(self):
        """版控的 src/assets 必須等於目前產生器的輸出（改了 gen_sprites.py 要重跑）。"""
        for name in ["sprites.png", "sprites.json", "assets.js"] + [f"bg_{i}.png" for i in range(1, 6)]:
            self.assertEqual((COMMITTED / name).read_bytes(), (ASSETS / name).read_bytes(), f"{name} 過期，請執行 python3 tools/gen_sprites.py")

    def test_sheet_png_rgba(self):
        w, h, depth, color = png_size(ASSETS / "sprites.png")
        self.assertEqual((depth, color), (8, 6))
        self.assertGreater(w, 0)
        self.assertGreater(h, 0)

    def test_manifest_names_sizes_states(self):
        self.assertEqual(set(self.manifest), set(REQUIRED))
        for name, (w, h, states) in REQUIRED.items():
            m = self.manifest[name]
            self.assertEqual((m["w"], m["h"]), (w, h), name)
            self.assertIsInstance(m["fps"], int, name)
            self.assertGreater(m["fps"], 0, name)
            self.assertEqual({k: v["frames"] for k, v in m["states"].items()}, states, name)

    def test_regions_inside_sheet(self):
        sw, sh, _, _ = png_size(ASSETS / "sprites.png")
        for name, m in self.manifest.items():
            for state, s in m["states"].items():
                self.assertGreaterEqual(s["x"], 0)
                self.assertGreaterEqual(s["y"], 0)
                self.assertLessEqual(s["x"] + m["w"] * s["frames"], sw, f"{name}.{state}")
                self.assertLessEqual(s["y"] + m["h"], sh, f"{name}.{state}")

    def test_regions_do_not_overlap(self):
        rects = []
        for name, m in self.manifest.items():
            for state, s in m["states"].items():
                rects.append((f"{name}.{state}", s["x"], s["y"], s["x"] + m["w"] * s["frames"], s["y"] + m["h"]))
        for i, a in enumerate(rects):
            for b in rects[i + 1:]:
                overlap = a[1] < b[3] and b[1] < a[3] and a[2] < b[4] and b[2] < a[4]
                self.assertFalse(overlap, f"{a[0]} overlaps {b[0]}")

    def test_backgrounds(self):
        for i in range(1, 6):
            w, h, _, _ = png_size(ASSETS / f"bg_{i}.png")
            self.assertEqual((w, h), (360, 200), f"bg_{i}")

    def test_assets_js(self):
        text = (ASSETS / "assets.js").read_text(encoding="utf-8")
        self.assertTrue(text.startswith("window.ASSETS ="))
        self.assertIn('"dataUri": "data:image/png;base64,', text)
        for i in range(1, 6):
            self.assertIn(f'"bg_{i}": "data:image/png;base64,', text)


if __name__ == "__main__":
    unittest.main()
