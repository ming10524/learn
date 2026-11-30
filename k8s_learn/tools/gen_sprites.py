#!/usr/bin/env python3
"""程式化產生第一版像素美術（純 python3 標準函式庫，不依賴 PIL）。

輸出到 src/assets/：
  sprites.png   sprite sheet（RGBA 8-bit）
  sprites.json  manifest：{ name: { w, h, fps, states: { state: { x, y, frames } } } }
  bg_1..5.png   360x200 區域背景
  assets.js     window.ASSETS = {...}（開發模式用，內容與 build.py 內嵌的相同）

名稱、state 名稱、尺寸、幀數是契約（spec §9），換圖時只能換像素內容。
"""
import json
import math
import random
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "assets"

SHEET_W, SHEET_H = 512, 136
FPS = 4
FPS_WALK = 6  # manifest 的 fps 為整個 sprite 共用；皮克敏以走路為主，用 6


# ---------------------------------------------------------------- 顏色
def hexc(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def mul(c, f):
    return tuple(max(0, min(255, round(v * f))) for v in c[:3]) + (c[3],)


def mix(c1, c2, t):
    return tuple(round(a + (b - a) * t) for a, b in zip(c1[:3], c2[:3])) + (255,)


def palette(base):
    b = hexc(base)
    return {"base": b, "dark": mul(b, 0.68), "light": mix(b, hexc("#ffffff"), 0.45), "line": mul(b, 0.28)}


OUTLINE = hexc("#1a1410")
WHITE = hexc("#ffffff")
BLACK = hexc("#111111")
PIKMIN = {"red": palette("#e8453c"), "yellow": palette("#f5c518"), "blue": palette("#3b82f6")}
LEAF = hexc("#5cbf4a")
LEAF_DARK = hexc("#2f7a2a")
LEAF_LINE = hexc("#173d16")
STEM = hexc("#3f8f35")
SOIL = hexc("#8a5a32")
SOIL_DARK = hexc("#4a2e18")


# ---------------------------------------------------------------- 畫布
class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [None] * (w * h)

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[y * self.w + x]
        return None

    def set(self, x, y, c):
        if c is not None and 0 <= x < self.w and 0 <= y < self.h:
            self.px[y * self.w + x] = c

    def rect(self, x, y, w, h, c):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, c)

    def ellipse(self, cx, cy, rx, ry, c, shade=None):
        """以連續座標 (cx, cy) 為中心的實心橢圓；shade(nx, ny) 可回傳覆寫色。"""
        for y in range(max(0, int(cy - ry) - 1), min(self.h, int(cy + ry) + 2)):
            for x in range(max(0, int(cx - rx) - 1), min(self.w, int(cx + rx) + 2)):
                nx = (x + 0.5 - cx) / rx
                ny = (y + 0.5 - cy) / ry
                if nx * nx + ny * ny <= 1.0:
                    self.set(x, y, (shade(nx, ny) if shade else None) or c)

    def line(self, x0, y0, x1, y1, c):
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            self.set(x0, y0, c)
            if x0 == x1 and y0 == y1:
                return
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def outline(self, c=OUTLINE):
        """在所有不透明像素的四鄰透明格補上外框。"""
        add = []
        for y in range(self.h):
            for x in range(self.w):
                if self.get(x, y) is None and any(
                    self.get(x + dx, y + dy) is not None for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                ):
                    add.append((x, y))
        for x, y in add:
            self.set(x, y, c)
        return self

    def blit(self, src, dx, dy, clip_bottom=None):
        for y in range(src.h):
            ty = y + dy
            if clip_bottom is not None and ty >= clip_bottom:
                continue
            for x in range(src.w):
                c = src.px[y * src.w + x]
                if c is not None:
                    self.set(x + dx, ty, c)

    def mirror_x(self, axis_cols):
        """把左半邊複製到右半邊；axis_cols = 寬度（偶數寬度為 w，奇數對稱為 2*中心欄+1）。"""
        for y in range(self.h):
            for x in range(axis_cols // 2):
                self.px[y * self.w + (axis_cols - 1 - x)] = self.px[y * self.w + x]

    def scaled(self, k):
        out = Canvas(self.w * k, self.h * k)
        for y in range(out.h):
            for x in range(out.w):
                out.px[y * out.w + x] = self.px[(y // k) * self.w + (x // k)]
        return out

    def png_bytes(self):
        rows = []
        for y in range(self.h):
            row = bytearray(b"\x00")
            for x in range(self.w):
                row += bytes(self.px[y * self.w + x] or (0, 0, 0, 0))
            rows.append(bytes(row))
        return encode_png(self.w, self.h, b"".join(rows))


def encode_png(w, h, raw):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def vshade(pal, low=0.5, high=-0.55):
    """上亮下暗（只看垂直方向，保持左右對稱）。"""
    def f(nx, ny):
        if ny > low:
            return pal["dark"]
        if ny < high and abs(nx) < 0.45:
            return pal["light"]
        return None
    return f


# ---------------------------------------------------------------- 皮克敏 24x24（對稱軸：第 11 欄）
def pikmin_leaf(c, cx, top):
    c.set(cx, top, LEAF)
    c.rect(cx - 1, top + 1, 3, 2, LEAF)
    c.set(cx, top + 1, mix(LEAF, WHITE, 0.4))
    c.set(cx, top + 3, LEAF_DARK)
    for (x, y) in ((cx, top - 1), (cx - 1, top), (cx + 1, top), (cx - 2, top + 1), (cx + 2, top + 1),
                   (cx - 2, top + 2), (cx + 2, top + 2), (cx - 1, top + 3), (cx + 1, top + 3)):
        if c.get(x, y) is None:
            c.set(x, y, LEAF_LINE)


def pikmin(pal, legs=(0, 0), arms="down", bob=0):
    c = Canvas(24, 24)
    cx = 11
    oy = bob
    # 頭
    c.ellipse(11.5, 12.5 + oy, 5.0, 4.5, pal["base"], vshade(pal))
    # 眼睛（2 格寬，瞳孔在內下側）
    for ex in (8, 13):
        c.rect(ex, 11 + oy, 2, 2, WHITE)
    c.set(9, 12 + oy, BLACK)
    c.set(13, 12 + oy, BLACK)
    # 身體
    c.rect(10, 17 + oy, 3, 4 - oy, pal["base"])
    c.rect(10, 20, 3, 1, pal["dark"])
    # 手
    if arms == "down":  # 走路時與抬起的腳同側的手往前擺（上移 1px）
        for side, sx in ((0, 1), (1, -1)):
            lift = legs[1 - side]
            for x, y in ((9, 17), (8, 18), (8, 19)):
                c.set(cx + (x - cx) * sx, y + oy - lift, pal["base"])
    else:  # up：雙手往外、往上舉（搬運姿勢）
        for x, y in ((9, 17), (8, 17), (7, 17), (6, 16), (5, 15), (5, 14)):
            c.set(x, y, pal["base"])
            c.set(2 * cx - x, y, pal["base"])
        c.set(5, 13, pal["light"])
        c.set(2 * cx - 5, 13, pal["light"])
    # 腳：legs=(左抬起, 右抬起)，抬起 = 往上 1px
    for x, up in ((10, legs[0]), (12, legs[1])):
        c.rect(x, 21 - up, 1, 2, pal["dark"])
    c.outline()
    # 莖與葉（外框之後畫，莖保持 1px 細）
    c.set(cx, 7 + oy, STEM)
    c.set(cx, 6 + oy, STEM)
    pikmin_leaf(c, cx, 2 + oy)
    return c


def pluck_frame(pal, dy, soil_top=19):
    full = pikmin(pal)
    c = Canvas(24, 24)
    c.blit(full, 0, dy, clip_bottom=soil_top + 1 if dy > 0 else None)
    # 土堆
    c.ellipse(11.5, 22.0, 8.0, 2.6, SOIL)
    c.ellipse(11.5, 21.6, 3.5, 1.0, SOIL_DARK)
    return c


# ---------------------------------------------------------------- 歐利瑪 24x32
def olimar(bright=False, arm_up=False, notes=0):
    c = Canvas(24, 32)
    cx = 11
    suit = hexc("#e6dcb4")
    suit_d = hexc("#b5a77a")
    skin = hexc("#f1c69b")
    glass = hexc("#cdeefc")
    glass_d = hexc("#8cc8e6")
    # 腳與靴
    for x in (8, 12):
        c.rect(x, 26, 3, 2, suit_d)
        c.rect(x, 28, 3, 2, hexc("#6b4a2e"))
    # 身體
    c.ellipse(11.5, 23.0, 5.5, 4.6, suit, lambda nx, ny: suit_d if ny > 0.55 else None)
    c.rect(8, 25, 8, 1, hexc("#7a7f86"))  # 腰帶
    c.rect(11, 21, 1, 2, hexc("#d8383a"))  # 胸前徽章
    # 手臂
    for x in (5, 6):
        c.rect(x, 20, 1, 4, suit)
        c.rect(2 * cx - x, 20, 1, 4, suit)
    c.set(5, 24, hexc("#c0392b"))
    c.set(17, 24, hexc("#c0392b"))
    if arm_up:  # 右手舉到嘴邊吹哨
        for x, y in ((17, 20), (17, 21), (17, 22), (17, 23), (17, 24)):
            c.px[y * c.w + x] = None
        for x, y in ((16, 19), (16, 18), (15, 17)):
            c.set(x, y, suit)
        c.set(15, 16, hexc("#c0392b"))
    # 頭盔
    def gshade(nx, ny):
        if ny > 0.6:
            return glass_d
        return None
    c.ellipse(11.5, 12.5, 7.6, 7.0, glass, gshade)
    # 臉
    c.ellipse(11.5, 13.5, 4.4, 4.0, skin)
    c.ellipse(11.5, 10.6, 4.0, 1.4, hexc("#5a3b22"))  # 頭髮
    c.set(9, 13, BLACK)
    c.set(14, 13, BLACK)
    c.ellipse(11.5, 15.4, 1.6, 1.3, hexc("#e0826a"))  # 大鼻子
    # 反光
    c.set(6, 9, WHITE)
    c.set(7, 8, WHITE)
    c.set(6, 10, WHITE)
    c.outline()
    # 天線與燈
    c.set(cx, 5, hexc("#7a7f86"))
    c.set(cx, 4, hexc("#7a7f86"))
    light = hexc("#fff6b0") if bright else hexc("#f5a524")
    c.ellipse(11.5, 2.5, 1.6, 1.6, light)
    for (x, y) in ((11, 0), (10, 1), (12, 1), (9, 2), (13, 2), (10, 3), (12, 3)):
        if c.get(x, y) is None:
            c.set(x, y, OUTLINE)
    if bright:
        for (x, y) in ((8, 1), (14, 1), (8, 3), (14, 3)):
            c.set(x, y, hexc("#fff6b0", 200))
    # 哨音
    note = hexc("#fff6b0")
    if notes >= 1:
        for (x, y) in ((19, 12), (20, 11), (20, 13)):
            c.set(x, y, note)
    if notes >= 2:
        for (x, y) in ((22, 10), (23, 11), (23, 12), (23, 13), (22, 14)):
            c.set(x, y, note)
    return c


# ---------------------------------------------------------------- 洋蔥 48x48（對稱軸：23|24）
def onion(pal):
    c = Canvas(48, 48)
    leg = pal["dark"]
    # 三隻腳
    for t in range(2):
        c.line(16 + t, 33, 6 + t, 45, leg)
    c.rect(4, 45, 5, 1, leg)
    c.rect(23, 34, 2, 11, leg)
    c.rect(21, 45, 6, 1, leg)
    # 身體
    c.ellipse(24, 26, 16, 10.5, pal["base"], vshade(pal, 0.45, -2))
    c.rect(9, 26, 30, 2, pal["dark"])
    c.ellipse(24, 26, 16, 10.5, pal["base"], lambda nx, ny: pal["dark"] if (ny > 0.45 or abs(ny - 0.05) < 0.1) else None)
    for x in (12, 17, 22):  # 窗口光點
        c.set(x, 26, pal["light"])
        c.set(x, 27, pal["light"])
    # 上方圓頂
    c.ellipse(24, 15.5, 9.5, 6.5, pal["light"], lambda nx, ny: pal["base"] if ny > 0.4 else None)
    c.ellipse(24, 13.5, 3.0, 2.0, WHITE)
    # 底部出口
    c.ellipse(24, 34.5, 4.5, 1.6, pal["line"])
    c.mirror_x(48)
    c.outline()
    # 頂端的花
    c.rect(23, 4, 2, 5, STEM)
    c.ellipse(24, 3.2, 7.0, 2.2, hexc("#fbe9f0"), lambda nx, ny: hexc("#e7b3c6") if ny > 0.3 else None)
    c.ellipse(24, 3.0, 1.6, 1.2, pal["base"])
    for x in range(48):
        for y in range(9):
            if c.get(x, y) is None and any(
                (c.get(x + dx, y + dy) or (0, 0, 0, 0))[:3] in ((251, 233, 240), (231, 179, 198))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
            ):
                c.set(x, y, OUTLINE)
    return c


# ---------------------------------------------------------------- 紅斑大嘴怪 40x32（對稱軸：19|20）
def bulborb(blink=False, mouth="closed", legs=(0, 0), drop=0):
    c = Canvas(40, 32)
    red = hexc("#d8383a")
    red_d = hexc("#9e2226")
    belly = hexc("#f3e6c8")
    belly_d = hexc("#d6c49c")
    oy = drop
    # 腳
    c.rect(9, 28 - legs[0], 4, 2, red_d)
    c.rect(27, 28 - legs[1], 4, 2, red_d)
    # 身體：上紅下白肚
    def bshade(nx, ny):
        if ny > 0.35:
            return belly_d if ny > 0.8 else belly
        if ny < -0.7 and abs(nx) < 0.4:
            return hexc("#ef6a66")
        return None
    c.ellipse(20, 19.5 + oy, 18.5, 9.8, red, bshade)
    # 白斑
    for (sx, sy, r) in ((8.5, 16.5, 1.9), (14, 12.5, 1.5), (20, 15.5, 2.2), (4.6, 21, 1.2)):
        c.ellipse(sx, sy + oy, r, r, WHITE)
        c.ellipse(40 - sx, sy + oy, r, r, WHITE)
    # 嘴
    if mouth == "closed":
        for x in range(8, 32):
            dx = (x + 0.5 - 20) / 12
            y = round(23 + oy - 2.2 * (1 - dx * dx))
            c.set(x, y, OUTLINE)
    else:
        ry = 2.4 if mouth == "open" else 3.4
        c.ellipse(20, 23.5 + oy, 11.0, ry, hexc("#5a1416"))
        for x in range(11, 29, 3):
            c.set(x, int(23.5 + oy - ry) + 1, WHITE)
            c.set(39 - x, int(23.5 + oy - ry) + 1, WHITE)
    # 眼柄與眼睛
    for ex in (12, 27):
        c.rect(ex, 6 + oy, 1, 5, red)
    c.ellipse(12.5, 5.5 + oy, 3.2, 3.0, WHITE)
    c.ellipse(27.5, 5.5 + oy, 3.2, 3.0, WHITE)
    if blink:
        c.rect(10, 3 + oy, 6, 3, red)
        c.rect(25, 3 + oy, 6, 3, red)
        c.rect(10, 6 + oy, 6, 1, OUTLINE)
        c.rect(25, 6 + oy, 6, 1, OUTLINE)
    else:
        c.rect(12, 5 + oy, 2, 2, BLACK)
        c.rect(26, 5 + oy, 2, 2, BLACK)
    c.outline()
    return c


# ---------------------------------------------------------------- 船零件 16x16 x30
PART_TINTS = [palette("#9aa4ad"), palette("#c47a3a"), palette("#2fa39a")]


def part(shape, pal):
    c = Canvas(16, 16)
    b, d, l = pal["base"], pal["dark"], pal["light"]
    if shape == 0:  # 齒輪
        for y in range(16):
            for x in range(16):
                dx, dy = x + 0.5 - 8, y + 0.5 - 8
                r = math.hypot(dx, dy)
                a = math.atan2(dy, dx)
                tooth = math.cos(a * 8) > 0.2
                if r <= 5.2 or (r <= 6.8 and tooth):
                    c.set(x, y, d if r > 5.2 else b)
        c.ellipse(8, 8, 2.0, 2.0, None)
        for (x, y) in ((7, 7), (8, 7), (7, 8), (8, 8)):
            c.px[y * 16 + x] = None
        c.set(6, 5, l)
        c.set(5, 6, l)
    elif shape == 1:  # 螺栓
        c.rect(4, 2, 8, 4, b)
        c.rect(4, 2, 8, 1, l)
        c.rect(4, 5, 8, 1, d)
        c.rect(6, 6, 4, 8, b)
        for y in range(7, 14, 2):
            c.rect(6, y, 4, 1, d)
    elif shape == 2:  # 天線
        c.rect(7, 5, 2, 9, d)
        c.rect(5, 13, 6, 1, b)
        c.ellipse(8, 4, 4.5, 2.2, b, lambda nx, ny: l if ny < -0.2 else None)
        c.rect(7, 0, 2, 2, hexc("#f5a524"))
    elif shape == 3:  # 面板
        c.rect(2, 3, 12, 10, b)
        c.rect(4, 5, 8, 5, hexc("#1f3b4d"))
        c.rect(5, 6, 3, 1, hexc("#5fd3f3"))
        for (x, y) in ((2, 3), (13, 3), (2, 12), (13, 12)):
            c.set(x, y, l)
        c.rect(2, 12, 12, 1, d)
    elif shape == 4:  # 電池
        c.rect(4, 3, 8, 11, b)
        c.rect(6, 1, 4, 2, d)
        c.rect(4, 3, 2, 11, l)
        c.rect(7, 6, 2, 1, WHITE)
        c.set(7, 5, WHITE)
        c.set(7, 7, WHITE)
        c.rect(4, 11, 8, 1, d)
    elif shape == 5:  # 彈簧
        for i, y in enumerate(range(2, 14, 2)):
            c.rect(4, y, 8, 1, b if i % 2 == 0 else d)
            c.set(4 if i % 2 else 11, y + 1, b)
    elif shape == 6:  # 管線
        c.rect(3, 3, 4, 10, b)
        c.rect(3, 9, 10, 4, b)
        c.rect(3, 3, 1, 10, l)
        c.rect(2, 2, 6, 2, d)
        c.rect(12, 8, 2, 6, d)
    elif shape == 7:  # 晶片
        c.rect(4, 4, 8, 8, hexc("#2b2f36"))
        c.rect(5, 5, 2, 2, l)
        for i in range(5, 12, 2):
            c.set(i, 3, b)
            c.set(i, 12, b)
            c.set(3, i, b)
            c.set(12, i, b)
    elif shape == 8:  # 輪子
        c.ellipse(8, 8, 6.5, 6.5, hexc("#2b2f36"))
        c.ellipse(8, 8, 3.8, 3.8, b, lambda nx, ny: l if ny < -0.5 else None)
        c.ellipse(8, 8, 1.4, 1.4, d)
    else:  # 透鏡
        c.ellipse(8, 8, 6.0, 6.0, b)
        c.ellipse(8, 8, 4.4, 4.4, hexc("#9fe3ff"), lambda nx, ny: WHITE if (nx < -0.2 and ny < -0.2) else None)
    c.outline()
    return c


# ---------------------------------------------------------------- 花 12x12（對稱軸：第 5 欄）
def flower(kind):
    c = Canvas(12, 12)
    c.rect(5, 6, 1, 5, STEM)
    c.set(4, 9, LEAF)
    c.set(6, 8, LEAF)
    if kind == "leaf":
        pikmin_leaf(c, 5, 2)
        c.set(5, 6, STEM)
    elif kind == "bud":
        c.ellipse(5.5, 4.0, 2.2, 3.0, hexc("#f7c6d9"), lambda nx, ny: hexc("#e389ab") if ny > 0.3 else None)
        c.set(5, 6, LEAF)
        c.set(4, 6, LEAF)
        c.set(6, 6, LEAF)
        c.outline(LEAF_LINE)
    else:
        petal = hexc("#ffffff")
        for (px, py) in ((5.5, 1.9), (3.1, 3.6), (7.9, 3.6), (4.0, 6.2), (7.0, 6.2)):
            c.ellipse(px, py, 1.7, 1.7, petal)
        c.ellipse(5.5, 4.4, 1.5, 1.5, hexc("#f5c518"))
        c.outline(hexc("#6b5a7a"))
    return c


# ---------------------------------------------------------------- 太空船 64x48（側面，船頭朝右）
def ship(complete):
    c = Canvas(64, 48)
    if complete:
        hull, hull_d, hull_l = hexc("#d9dee4"), hexc("#97a0aa"), hexc("#ffffff")
        stripe, glass = hexc("#d8383a"), hexc("#7fd6ff")
    else:
        hull, hull_d, hull_l = hexc("#9a9a94"), hexc("#64645f"), hexc("#bdbdb6")
        stripe, glass = hexc("#7a4a40"), hexc("#4c6f80")
    # 尾翼
    for y in range(8, 22):
        w = (y - 8) // 2 + 2
        c.rect(12 - (y - 8) // 3, y, w, 1, stripe)
    for y in range(30, 38):
        c.rect(10, y, 4 + (y - 30) // 2, 1, stripe)
    # 船身 + 船頭
    c.ellipse(30, 25, 21, 9.5, hull, lambda nx, ny: hull_d if ny > 0.45 else (hull_l if ny < -0.6 else None))
    for x in range(48, 60):
        half = max(1, round(7.5 * (1 - (x - 48) / 12) ** 0.8))
        for y in range(26 - half, 26 + half):
            c.set(x, y, hull_d if y > 26 + half * 0.4 else hull)
    c.rect(10, 25, 46, 2, stripe)
    # 引擎
    c.rect(7, 21, 3, 9, hull_d)
    # 駕駛艙
    c.ellipse(34, 17, 8.5, 6.5, glass, lambda nx, ny: hexc("#ffffff") if (nx < -0.3 and ny < -0.3) else None)
    # 著陸腳
    for x0 in (20, 40):
        c.line(x0, 33, x0 - 3, 41, hull_d)
        c.rect(x0 - 5, 41, 5, 1, hull_d)
    if not complete:
        # 船頭斷裂：挖掉尖端
        for x in range(54, 64):
            for y in range(16, 36):
                if (x - 54) * 2 + abs(y - 25) % 3 > 2:
                    c.px[y * 64 + x] = None
        # 艙罩裂痕
        for (x, y) in ((31, 12), (32, 13), (32, 14), (33, 15), (34, 15), (35, 16), (34, 17), (35, 18)):
            c.set(x, y, OUTLINE)
        # 船身裂痕
        crack = [(22, 18), (23, 19), (22, 20), (23, 21), (24, 22), (23, 23), (24, 24), (25, 25), (24, 26),
                 (25, 27), (26, 28), (25, 29), (26, 30)]
        for x, y in crack:
            c.set(x, y, OUTLINE)
    c.outline()
    if complete:
        flame = [hexc("#fff3a0"), hexc("#f5a524"), hexc("#e8453c")]
        c.rect(2, 23, 3, 5, flame[1])
        c.rect(3, 24, 2, 3, flame[0])
        c.set(1, 25, flame[2])
        c.set(34, 9, hexc("#f5a524"))
        c.set(34, 10, hexc("#7a7f86"))
    else:
        smoke = hexc("#6e6e6e", 200)
        for (x, y, r) in ((56, 10, 2.2), (59, 5, 1.8), (61, 1.5, 1.2)):
            c.ellipse(x, y, r, r, smoke)
    return c


# ---------------------------------------------------------------- 背景 360x200（以 180x100 繪製再 2 倍放大）
BAYER = [[0, 2], [3, 1]]
AREAS = {
    # 衝擊地點：黎明、焦土
    1: dict(sky=["#2b2d5c", "#7a4a78", "#e0805a", "#f6c27a"], hill="#5a4636", hill2="#3d3027",
            grass="#8a7a4a", dirt="#6b4e33", deco="rock", seed=1),
    # 希望之森：晴天、綠地
    2: dict(sky=["#5fb0e8", "#8ecdf2", "#c4e8f7", "#e8f6fb"], hill="#4f9a50", hill2="#2f6b3a",
            grass="#62b04a", dirt="#6b4a2c", deco="tree", seed=2),
    # 森之臍：深林、潮濕
    3: dict(sky=["#1d3b2e", "#2c5a40", "#3f7a52", "#6a9e6a"], hill="#24452f", hill2="#163222",
            grass="#3f7d3a", dirt="#3d2c1e", deco="mushroom", seed=3),
    # 遙遠的泉水：水邊
    4: dict(sky=["#7cc4e4", "#a8dcef", "#d4f0f6", "#eefafa"], hill="#5f9c8a", hill2="#3e7468",
            grass="#5aa05a", dirt="#2f78b8", deco="water", seed=4),
    # 最終試煉：夜空
    5: dict(sky=["#0e0b24", "#241a4a", "#4a2c6a", "#7a3a6a"], hill="#2a1f3d", hill2="#1a1428",
            grass="#4a3a5a", dirt="#2a2030", deco="stars", seed=5),
}


def background(n):
    a = AREAS[n]
    rng = random.Random(a["seed"])
    W, H = 180, 100
    c = Canvas(W, H)
    sky = [hexc(s) for s in a["sky"]]
    ground_y = 78
    # 天空：分段漸層 + Bayer 抖色
    for y in range(ground_y):
        t = y / ground_y * (len(sky) - 1)
        i = min(int(t), len(sky) - 2)
        frac = t - i
        for x in range(W):
            th = (BAYER[y % 2][x % 2] + 0.5) / 4
            c.set(x, y, sky[i + 1] if frac > th else sky[i])
    if a["deco"] == "stars":
        for _ in range(40):
            c.set(rng.randrange(W), rng.randrange(55), hexc("#fff6d0"))
        c.ellipse(140, 18, 7, 7, hexc("#f3ead0"))
        c.ellipse(143, 16, 6, 6, sky[0])
    if a["deco"] == "rock":
        c.ellipse(140, 22, 9, 9, hexc("#ffe6a0"))
    # 遠山（兩層，取整成階梯狀）
    for layer, (col, base, amp, freq, ph) in enumerate(
        ((a["hill"], 58, 8, 0.045, 0.7), (a["hill2"], 68, 6, 0.08, 2.1))
    ):
        for x in range(W):
            top = round(base - amp * (0.6 * math.sin(x * freq + ph) + 0.4 * math.sin(x * freq * 2.3 + ph * 1.7)))
            for y in range(top, ground_y):
                c.set(x, y, hexc(col))
    # 裝飾
    if a["deco"] == "tree":
        for tx in (18, 52, 120, 160):
            ty = 64 + rng.randrange(4)
            c.rect(tx - 1, ty, 3, 14, hexc("#5a3b22"))
            c.ellipse(tx + 0.5, ty - 3, 7, 6, hexc("#2f7a2a"), lambda nx, ny: hexc("#5cbf4a") if ny < -0.4 else None)
    if a["deco"] == "mushroom":
        for tx in (25, 70, 135, 165):
            c.rect(tx - 1, 70, 3, 8, hexc("#e8dcc0"))
            c.ellipse(tx + 0.5, 70, 5, 3, hexc("#c0392b"), lambda nx, ny: hexc("#ffffff") if abs(nx) < 0.2 and ny < -0.2 else None)
    # 地面
    for y in range(ground_y, H):
        for x in range(W):
            c.set(x, y, hexc(a["dirt"]))
    for x in range(W):
        h = 2 + (1 if (x * 7 + 3) % 5 == 0 else 0)
        for y in range(ground_y, ground_y + h):
            c.set(x, y, hexc(a["grass"]))
        c.set(x, ground_y - 1, hexc(a["grass"]) if x % 4 == 1 else c.get(x, ground_y - 1))
    if a["deco"] == "water":
        for y in range(ground_y + 3, H):
            for x in range(W):
                if (x // 6 + y) % 7 == 0 and x % 6 < 3:
                    c.set(x, y, hexc("#7cc4e4"))
    else:
        speck = mul(hexc(a["dirt"]), 0.75)
        for _ in range(140):
            c.set(rng.randrange(W), rng.randrange(ground_y + 4, H), speck)
    if a["deco"] == "rock":
        for rx in (30, 95, 150):
            c.ellipse(rx, ground_y + 1, 6, 4, hexc("#7a6a5a"), lambda nx, ny: hexc("#9a8a76") if ny < -0.3 else None)
    return c.scaled(2)


# ---------------------------------------------------------------- 介紹頁圖示 16x16
def blueprint_icon():
    """藍圖：藍底方格紙，上面一個六角形節點。"""
    c = Canvas(16, 16)
    paper, grid, ink = hexc("#2457c5"), hexc("#3b74e0"), hexc("#dbe9ff")
    c.rect(1, 1, 14, 14, paper)
    for i in (4, 8, 11):
        c.rect(1, i, 14, 1, grid)
        c.rect(i, 1, 1, 14, grid)
    for x, y in ((7, 4), (8, 4), (5, 5), (6, 5), (9, 5), (10, 5), (4, 6), (11, 6), (4, 7), (11, 7), (4, 8), (11, 8),
                 (5, 9), (6, 9), (9, 9), (10, 9), (7, 10), (8, 10)):
        c.set(x, y, ink)
    c.rect(7, 7, 2, 1, ink)
    c.line(8, 10, 8, 13, ink)
    c.outline(hexc("#12306e"))
    return c


def sunset_icon():
    """日落：橘色太陽沉到地平線下一半，天空漸層。"""
    c = Canvas(16, 16)
    sky_hi, sky_lo, sun, sun_hi, ground = hexc("#5b3f8a"), hexc("#e8743c"), hexc("#ffb13b"), hexc("#ffe08a"), hexc("#2f5d2a")
    for y in range(0, 11):
        c.rect(0, y, 16, 1, mix(sky_hi, sky_lo, y / 10))
    c.ellipse(8.0, 10.0, 4.5, 4.5, sun, lambda nx, ny: sun_hi if ny < -0.45 else None)
    c.rect(0, 11, 16, 5, ground)
    c.rect(0, 11, 16, 1, hexc("#4a8a3c"))
    c.outline(hexc("#1c1430"))
    return c


# ---------------------------------------------------------------- 組裝
def build_sheet():
    sheet = Canvas(SHEET_W, SHEET_H)
    manifest = {}

    def place(name, w, h, fps, states):
        """states: [(state, x, y, [Canvas...])]"""
        manifest[name] = {"w": w, "h": h, "fps": fps, "states": {}}
        for state, x, y, frames in states:
            for i, f in enumerate(frames):
                assert (f.w, f.h) == (w, h), (name, state)
                sheet.blit(f, x + i * w, y)
            manifest[name]["states"][state] = {"x": x, "y": y, "frames": len(frames)}

    # 皮克敏：每色一列（y=0/24/48），x 0..216
    for row, color in enumerate(("red", "yellow", "blue")):
        p = PIKMIN[color]
        y = row * 24
        place(f"pikmin_{color}", 24, 24, FPS_WALK, [
            ("idle", 0, y, [pikmin(p), pikmin(p, bob=1)]),
            ("walk", 48, y, [pikmin(p, legs=(1, 0)), pikmin(p, legs=(0, 1))]),
            ("carry", 96, y, [pikmin(p, legs=(1, 0), arms="up"), pikmin(p, legs=(0, 1), arms="up")]),
            ("pluck", 144, y, [pluck_frame(p, 11), pluck_frame(p, 6), pluck_frame(p, -3)]),
        ])

    place("olimar", 24, 32, FPS, [
        ("idle", 216, 0, [olimar(), olimar(bright=True)]),
        ("whistle", 264, 0, [olimar(arm_up=True, notes=1), olimar(bright=True, arm_up=True, notes=2)]),
    ])
    place("bulborb", 40, 32, FPS, [
        ("idle", 312, 0, [bulborb(), bulborb(blink=True, legs=(1, 0))]),
        ("bite", 392, 0, [bulborb(mouth="open"), bulborb(mouth="wide", drop=1)]),
    ])
    for i, color in enumerate(("red", "yellow", "blue")):
        place(f"onion_{color}", 48, 48, FPS, [("idle", i * 48, 72, [onion(PIKMIN[color])])])
    place("ship", 64, 48, FPS, [
        ("broken", 144, 72, [ship(False)]),
        ("complete", 208, 72, [ship(True)]),
    ])
    for i, kind in enumerate(("leaf", "bud", "bloom")):
        place(f"flower_{kind}", 12, 12, FPS, [("idle", 272 + i * 12, 72, [flower(kind)])])
    place("blueprint", 16, 16, FPS, [("idle", 320, 72, [blueprint_icon()])])
    place("sunset", 16, 16, FPS, [("idle", 336, 72, [sunset_icon()])])
    parts = [part(i % 10, PART_TINTS[i // 10]) for i in range(30)]
    place("ship_part", 16, 16, FPS, [("idle", 0, 120, parts)])
    return sheet, manifest


def main(out_dir=OUT):
    """產生全部資產到 out_dir（預設 src/assets）。測試可指定暫存目錄，不覆寫版控檔案。"""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet, manifest = build_sheet()
    (out_dir / "sprites.png").write_bytes(sheet.png_bytes())
    (out_dir / "sprites.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for n in AREAS:
        (out_dir / f"bg_{n}.png").write_bytes(background(n).png_bytes())
    # assets.js 與 build.py 內嵌內容共用同一個組裝函式
    sys.path.insert(0, str(ROOT / "tools"))
    from build import build_assets
    (out_dir / "assets.js").write_text(build_assets(ROOT / "src", assets_dir=out_dir) + "\n", encoding="utf-8")
    print(f"已輸出 {out_dir}：sprites.png {SHEET_W}x{SHEET_H}、{len(manifest)} 個 sprite、bg_1..5、assets.js")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else OUT)
