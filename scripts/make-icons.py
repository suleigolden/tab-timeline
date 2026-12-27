#!/usr/bin/env python3
"""Generates icons/icon-{16,32,48,128}.png (pure Python, no dependencies)."""
import struct, zlib, os

SS = 4  # supersampling factor for smooth edges
BLUE, WHITE = (29, 155, 240), (255, 255, 255)


def inside_round_rect(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def shapes(u):
    """Icon in unit coordinates (0..1): blue tile + white 'feed' of posts."""
    out = [("rr", 0, 0, 1, 1, 0.22, BLUE)]
    for i, w in enumerate((0.50, 0.40, 0.46)):
        top = 0.2 + i * 0.25
        out.append(("circle", 0.27, top + 0.08, 0.07, WHITE))      # avatar
        out.append(("rr", 0.40, top + 0.03, 0.40 + w * 0.8, top + 0.075, 0.025, WHITE))  # title line
        out.append(("rr", 0.40, top + 0.10, 0.40 + w * 0.55, top + 0.135, 0.017, WHITE))  # sub line
    return out


def pixel(x, y, items):
    colour, alpha = (0, 0, 0), 0
    for s in items:
        if s[0] == "rr":
            _, x0, y0, x1, y1, r, c = s
            hit = inside_round_rect(x, y, x0, y0, x1, y1, r)
        else:
            _, cx, cy, r, c = s
            hit = (x - cx) ** 2 + (y - cy) ** 2 <= r * r
        if hit:
            colour, alpha = c, 1
    return colour, alpha


def render(size):
    items = shapes(1)
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            r = g = b = a = 0
            for sy in range(SS):
                for sx in range(SS):
                    x = (px + (sx + 0.5) / SS) / size
                    y = (py + (sy + 0.5) / SS) / size
                    (cr, cg, cb), ca = pixel(x, y, items)
                    r += cr * ca; g += cg * ca; b += cb * ca; a += ca
            n = SS * SS
            if a:
                row += bytes((round(r / a), round(g / a), round(b / a), round(255 * a / n)))
            else:
                row += bytes(4)
        rows.append(bytes(row))
    return b"".join(rows)


def png(size):
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(render(size), 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "..", "icons")
    os.makedirs(out, exist_ok=True)
    for s in (16, 32, 48, 128):
        with open(os.path.join(out, f"icon-{s}.png"), "wb") as f:
            f.write(png(s))
        print("wrote", s)
