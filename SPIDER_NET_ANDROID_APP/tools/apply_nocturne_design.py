#!/usr/bin/env python3
"""Apply the approved SPIDER NET 3.0 visual layer to the extracted v3 web bundle.

This is a build-time presentation patch only. It must never edit accounting JS,
domain services, schemas, seed data, or persisted records.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "app" / "src" / "main" / "assets" / "v3"
HTML = ASSETS / "index.html"
CSS_SOURCE = ROOT / "design" / "nocturne-light-dense.css"
CSS_TARGET = ASSETS / "assets" / "css" / "nocturne-light.css"
LINK = '<link rel="stylesheet" href="./assets/css/nocturne-light.css" data-spider-net-design="nocturne-light">'

if not HTML.is_file():
    raise SystemExit(f"Missing extracted SPIDER NET 3.0 entrypoint: {HTML}")
if not CSS_SOURCE.is_file():
    raise SystemExit(f"Missing approved design stylesheet: {CSS_SOURCE}")

document = HTML.read_text(encoding="utf-8")
if not re.search(r"</head\s*>", document, flags=re.IGNORECASE):
    raise SystemExit("The extracted v3 entrypoint has no closing </head>; refusing an unsafe patch.")

# Mark the actual v3 document and set the approved initial display mode.
def mark_html(match: re.Match[str]) -> str:
    tag = match.group(0)
    if not re.search(r"\bdata-design\s*=", tag, flags=re.IGNORECASE):
        tag = tag[:-1] + ' data-design="nocturne" data-theme="light">'
    else:
        tag = re.sub(r'\bdata-design\s*=\s*["\'][^"\']*["\']', 'data-design="nocturne"', tag, flags=re.IGNORECASE)
        if re.search(r"\bdata-theme\s*=", tag, flags=re.IGNORECASE):
            tag = re.sub(r'\bdata-theme\s*=\s*["\'][^"\']*["\']', 'data-theme="light"', tag, flags=re.IGNORECASE)
        else:
            tag = tag[:-1] + ' data-theme="light">'
    return tag

document, count = re.subn(r"<html\b[^>]*>", mark_html, document, count=1, flags=re.IGNORECASE)
if count != 1:
    raise SystemExit("Could not identify the v3 HTML root; refusing to continue.")

if 'name="theme-color"' in document:
    document = re.sub(r'<meta\s+name=["\']theme-color["\']\s+content=["\'][^"\']*["\']\s*/?>',
                      '<meta name="theme-color" content="#F6F4FA">', document, count=1, flags=re.IGNORECASE)
else:
    document = re.sub(r"</head\s*>", '<meta name="theme-color" content="#F6F4FA">\\n</head>', document, count=1, flags=re.IGNORECASE)

if 'data-spider-net-design="nocturne-light"' not in document:
    document = re.sub(r"</head\s*>", LINK + "\\n</head>", document, count=1, flags=re.IGNORECASE)

CSS_TARGET.parent.mkdir(parents=True, exist_ok=True)
CSS_TARGET.write_text(CSS_SOURCE.read_text(encoding="utf-8"), encoding="utf-8")
HTML.write_text(document, encoding="utf-8")

# Build-time invariants: verify the link and tokens exist in the exact APK entrypoint.
verified = HTML.read_text(encoding="utf-8")
stylesheet = CSS_TARGET.read_text(encoding="utf-8")
assert 'data-design="nocturne"' in verified
assert 'data-theme="light"' in verified
assert 'data-spider-net-design="nocturne-light"' in verified
assert "--sn-primary:#7665A8" in stylesheet
assert "Premium document previews" in stylesheet
print("PASS: Nocturne Light Dense stylesheet injected into the SPIDER NET 3.0 APK entrypoint.")
print(f"PASS: stylesheet copied to {CSS_TARGET.relative_to(ROOT)} ({CSS_TARGET.stat().st_size} bytes).")
