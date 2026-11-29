#!/usr/bin/env python3
"""Inline the scripts and the map data into one self-contained HTML file.

Usage (from the repository root):  python3 tools/build_standalone.py
Writes yamatai.html, which runs when opened directly (no server needed)
and can be uploaded as a single page to Neocities or any static host.
"""
import json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
geo = json.loads((root / 'geo.json').read_text(encoding='utf-8'))

def inline(match):
    name = match.group(1)
    code = (root / name).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return f'<script>\n/* {name} */\n{code}\n</script>'

geo_tag = '<script>window.WaGeo = ' + json.dumps(geo, separators=(',', ':'), ensure_ascii=False).replace('</', '<\\/') + ';</script>\n'
out, n = re.subn(r'<script src="([\w.]+\.js)"></script>', inline, html)
assert n == 5, f'expected 5 script tags, found {n}'
out = out.replace('<script>\n/* i18n.js */', geo_tag + '<script>\n/* i18n.js */', 1)
(root / 'yamatai.html').write_text(out, encoding='utf-8')
print(f'yamatai.html written: {len(out.encode("utf-8")) / 1024:.0f} KB, {n} scripts inlined')
