"""Captura la ventana real de un proceso (incluidos los WebView2 hijos) con PrintWindow.

Uso:
    python scripts/dev/capture_window.py <nombre_proceso> <salida.png> [--no-crop]

Requiere Pillow. Se usa para la galería porque una captura CDP del WebView de la
interfaz no incluye el contenido nativo que se dibuja encima.
"""
import ctypes
import ctypes.wintypes as wt
import subprocess
import sys

from PIL import Image

u = ctypes.windll.user32
g = ctypes.windll.gdi32

if len(sys.argv) < 3:
    print("uso: capture_window.py <proceso.exe> <salida.png>")
    sys.exit(2)
label = sys.argv[1]
out = sys.argv[2]
crop = "--no-crop" not in sys.argv[3:]

listing = subprocess.run(
    ["tasklist", "/FI", f"IMAGENAME eq {label}", "/FO", "CSV", "/NH"],
    capture_output=True,
    text=True,
).stdout
pids = set()
for line in listing.splitlines():
    parts = [p.strip('"') for p in line.split('","')]
    if len(parts) > 1 and parts[1].isdigit():
        pids.add(int(parts[1]))

CB = ctypes.WINFUNCTYPE(ctypes.c_bool, wt.HWND, wt.LPARAM)
candidates = []


def collect(h, _):
    pid = wt.DWORD()
    u.GetWindowThreadProcessId(h, ctypes.byref(pid))
    if pid.value in pids and u.IsWindowVisible(h):
        r = wt.RECT()
        u.GetWindowRect(h, ctypes.byref(r))
        if r.right - r.left > 300 and r.bottom - r.top > 300:
            candidates.append((h, r))
    return True


u.EnumWindows(CB(collect), 0)
if not candidates:
    print(f"No se encontró ventana visible para {label}")
    sys.exit(1)
h, wr = candidates[0]
ow, oh = wr.right - wr.left, wr.bottom - wr.top

hdc = u.GetWindowDC(h)
mdc = g.CreateCompatibleDC(hdc)
bmp = g.CreateCompatibleBitmap(hdc, ow, oh)
g.SelectObject(mdc, bmp)
if not u.PrintWindow(h, mdc, 2):
    print("PrintWindow devolvió 0")
    sys.exit(1)


class BMIH(ctypes.Structure):
    _fields_ = [
        ("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG),
        ("biPlanes", wt.WORD), ("biBitCount", wt.WORD), ("biCompression", wt.DWORD),
        ("biSizeImage", wt.DWORD), ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG),
        ("biClrUsed", wt.DWORD), ("biClrImportant", wt.DWORD),
    ]


bmi = BMIH()
bmi.biSize = ctypes.sizeof(BMIH)
bmi.biWidth = ow
bmi.biHeight = -oh
bmi.biPlanes = 1
bmi.biBitCount = 32
bmi.biCompression = 0
buf = ctypes.create_string_buffer(ow * oh * 4)
g.GetDIBits(mdc, bmp, 0, oh, buf, ctypes.byref(bmi), 0)
image = Image.frombuffer("RGBA", (ow, oh), buf, "raw", "BGRA", 0, 1).convert("RGB")

if crop:
    pt = wt.POINT(0, 0)
    u.ClientToScreen(h, ctypes.byref(pt))
    cr = wt.RECT()
    u.GetClientRect(h, ctypes.byref(cr))
    left = max(0, pt.x - wr.left)
    top = max(0, pt.y - wr.top)
    cw = min(ow - left, cr.right - cr.left)
    ch = min(oh - top, cr.bottom - cr.top)
    if cw > 100 and ch > 100:
        image = image.crop((left, top, left + cw, top + ch))

image.save(out)
print(f"captured {out} {image.size[0]}x{image.size[1]} from {label} pid(s) {sorted(pids)}")
