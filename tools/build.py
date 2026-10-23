#!/usr/bin/env python3
"""把 src/ 內嵌成單一檔案 dist/k8s-pikmin.html。可從任何 cwd 執行。"""
import json
import re
import sys
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# 內嵌順序固定
JS_ORDER = [
    "data/levels.js",
    "data/blueprint.js",
    "engine/validate.js",
    "engine/interactions.js",
    "engine/save.js",
    "engine/blueprint.js",
    "engine/sprites.js",
    "engine/flow.js",
    "engine/game.js",
]

EMPTY_ASSETS = 'window.ASSETS = {sprites:{manifest:{},dataUri:""},backgrounds:{}};'


def _data_uri(path: Path) -> str:
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def build_assets(src_dir: Path) -> str:
    png = src_dir / "assets" / "sprites.png"
    manifest = src_dir / "assets" / "sprites.json"
    if not png.exists() or not manifest.exists():
        return EMPTY_ASSETS
    backgrounds = {}
    for bg in sorted((src_dir / "assets").glob("bg_*.png")):
        backgrounds[bg.stem] = _data_uri(bg)
    data = {
        "sprites": {
            "manifest": json.loads(manifest.read_text(encoding="utf-8")),
            "dataUri": _data_uri(png),
        },
        "backgrounds": backgrounds,
    }
    return "window.ASSETS = " + json.dumps(data, ensure_ascii=False) + ";"


def _safe(text: str) -> str:
    # 避免內嵌內容提早結束標籤
    return text.replace("</script", "<\\/script").replace("</style", "<\\/style")


def build(src_dir: Path, out_file: Path) -> None:
    src_dir, out_file = Path(src_dir), Path(out_file)
    html = (src_dir / "index.html").read_text(encoding="utf-8")

    # 去除開發用 <script src> 與 <link rel="stylesheet">
    html = re.sub(r'[ \t]*<script\b[^>]*\bsrc=[^>]*>\s*</script>[ \t]*\n?', "", html)
    html = re.sub(r'[ \t]*<link\b[^>]*rel="stylesheet"[^>]*>[ \t]*\n?', "", html)

    css = _safe((src_dir / "style.css").read_text(encoding="utf-8"))
    parts = []
    for rel in JS_ORDER:
        f = src_dir / rel
        if not f.exists():
            print(f"警告：略過不存在的檔案 {rel}", file=sys.stderr)
            continue
        parts.append(f"/* {rel} */\n" + _safe(f.read_text(encoding="utf-8")))
    js = "\n".join(parts)

    html = html.replace("<!-- BUILD:CSS -->", f"<style>\n{css}\n</style>")
    html = html.replace("<!-- BUILD:ASSETS -->", f"<script>\n{_safe(build_assets(src_dir))}\n</script>")
    html = html.replace("<!-- BUILD:JS -->", f"<script>\n{js}\n</script>")

    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    out = ROOT / "dist" / "k8s-pikmin.html"
    build(ROOT / "src", out)
    print(f"已輸出 {out} ({out.stat().st_size} bytes)")
