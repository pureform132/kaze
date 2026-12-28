"""Extrae cadenas UTF-8 de los recursos de localización de Opera Air (formato Chromium DataPack v5).

Uso:
    python scripts/extract_opera_strings.py
    python scripts/extract_opera_strings.py --opera "C:\\ruta\\a\\Opera Air\\142.0.6098.64" --out research/opera-air/strings

El resultado es un TSV `id<TAB>texto` para es/en-US/ja. Solo se usan como evidencia de análisis;
no se redistribuyen en el repositorio (ver .gitignore).
"""
import argparse
import os
import struct

DEFAULT_OPERA = os.path.expandvars(
    r"%LOCALAPPDATA%\Programs\Opera Air\142.0.6098.64"
)
DEFAULT_OUT = os.path.join("research", "opera-air", "strings")


def parse_pak(path):
    """Devuelve [(id, bytes)] de un DataPack v5. Cabecera observada:
    version u32 (=5), encoding u32 (=1), resource_count u16, alias_count u16,
    y después resource_count + alias_count entradas de (id u16, offset u32).
    Los offsets son absolutos dentro del archivo.
    """
    data = open(path, "rb").read()
    version, encoding = struct.unpack_from("<II", data, 0)
    if version != 5:
        raise ValueError(f"{path}: versión de DataPack no soportada: {version}")
    count, aliases = struct.unpack_from("<HH", data, 8)
    entries = []
    off = 12
    for _ in range(count + aliases):
        rid, roff = struct.unpack_from("<HI", data, off)
        off += 6
        entries.append((rid, roff))
    resource_entries = entries[:count]
    offsets = sorted(set(roff for _, roff in resource_entries)) + [len(data)]
    result = []
    for rid, roff in resource_entries:
        idx = offsets.index(roff)
        raw = data[roff:offsets[idx + 1]]
        result.append((rid, raw))
    return result, encoding


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--opera", default=DEFAULT_OPERA, help="Carpeta de versión de Opera Air")
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--langs", default="es,en-US,ja")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    for lang in [x.strip() for x in args.langs.split(",") if x.strip()]:
        pak = os.path.join(args.opera, "localization", f"{lang}.pak")
        if not os.path.exists(pak):
            print("No existe:", pak)
            continue
        resources, encoding = parse_pak(pak)
        written = 0
        with open(os.path.join(args.out, f"{lang}.txt"), "w", encoding="utf-8") as f:
            for rid, raw in resources:
                try:
                    text = raw.decode("utf-8")
                except UnicodeDecodeError:
                    continue
                if all(c.isprintable() or c in "\n\r\t" for c in text):
                    f.write(f"{rid}\t{text.replace(chr(10), '\\\\n').replace(chr(13), '')}\n")
                    written += 1
        print(f"{lang}: {written} cadenas -> {os.path.join(args.out, lang + '.txt')} (encoding={encoding})")


if __name__ == "__main__":
    main()
