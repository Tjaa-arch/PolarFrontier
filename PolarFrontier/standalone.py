"""Build a local, single-file edition with no network dependencies."""
import base64
import json
from pathlib import Path

root = Path(__file__).resolve().parent
site = root / "web"
def data_uri(p, mime):
    return f"data:{mime};base64,"+base64.b64encode(p.read_bytes()).decode("ascii")

page = (site / "index.html").read_text(encoding="utf-8")
for font in (site / "fonts").glob("*.ttf"):
    page = page.replace("fonts/"+font.name, data_uri(font, "font/ttf"))
images = {p.stem:data_uri(p, "image/"+p.suffix[1:]) for p in sorted((site / "art").iterdir()) if p.suffix in {".png",".webp"}}
for script in site.glob("*.js"):
    source = script.read_text(encoding="utf-8")
    if script.name == "render.js":
        source = "const embeddedImages="+json.dumps(images)+";\n"+source
        assert "embeddedImages[k]" in source
    page = page.replace(f'<script src="{script.name}"></script>',"<script>\n"+source+"\n</script>")
for license_file in (site / "fonts").glob("*-LICENSE.txt"):
    page = page.replace("</head>","<!--\n"+license_file.read_text(encoding="utf-8")+"\n-->\n</head>")
dest = root.parent / "PolarFrontier.html"
dest.write_text(page,encoding="utf-8")
print(dest)

