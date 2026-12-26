"""Build a self-contained static web app from the shared game. Requires Pillow."""
import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "web"
ICON = HERE.parent / "App/Assets.xcassets/AppIcon.appiconset/Icon.png"
DEFAULT = WEB.parent.parent / "test-output/ios/site"
META = """<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Полярный рубеж">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<link rel="icon" sizes="192x192" href="./icon-192.png">
<link rel="manifest" href="./manifest.webmanifest">
<script defer src="./offline.js"></script>
"""


def build(dest):
    dest = dest.resolve()
    if dest == WEB or WEB in dest.parents or dest == HERE or dest in HERE.parents:
        raise ValueError("Use a separate output directory")
    dest.mkdir(parents=True, exist_ok=True)
    names = []

    def write(name, data):
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        names.append(name)

    for path in sorted(WEB.rglob("*")):
        if not path.is_file() or path.suffix not in {".html", ".js", ".png", ".webp", ".ttf", ".txt", ".css"}:
            continue
        name = path.relative_to(WEB).as_posix()
        # No WebView TCP bridge in Safari. Three-player terrain is never used.
        if name.startswith("art/zone3x"):
            continue
        data = path.read_bytes()
        if name == "index.html":
            data = data.replace(b"</head>", META.encode() + b"</head>", 1)
        write(name, data)

    with Image.open(ICON) as icon:
        for side in (180, 192, 512):
            buf = BytesIO()
            icon.convert("RGB").resize((side, side), Image.Resampling.LANCZOS).save(buf, "PNG")
            write("apple-touch-icon.png" if side == 180 else f"icon-{side}.png", buf.getvalue())

    for name in ("manifest.webmanifest", "offline.js"):
        write(name, (HERE / name).read_bytes())
    # Change the SW URL's contents even when only one sprite changed.
    template = (HERE / "sw.js").read_text(encoding="utf-8")
    digest = hashlib.sha256(template.encode())
    for name in names:
        digest.update(name.encode())
        digest.update((dest / name).read_bytes())
    worker = template.replace("__REVISION__", digest.hexdigest()[:20])
    worker = worker.replace("/* ASSET_LIST */[]", json.dumps(names, ensure_ascii=False, indent=2))
    (dest / "sw.js").write_text(worker, encoding="utf-8")
    print(f"{dest} · {len(names)} offline assets · {digest.hexdigest()[:20]}")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("dest", nargs="?", type=Path, default=DEFAULT)
    build(cli.parse_args().dest)
