#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Euclid Math Lab · reproducible build script.

Assembles the frozen base shell (Three.js + math.js + KaTeX inline), the v2
enhancement layer and the v3 dual-engine runtime into:

    site/index.html              -> online site entry (lazy engines under site/assets/engine)
    site/courses/*.json          -> course packages served statically
    dist/euclid-mathlab.html     -> optional single-file desktop build (--desktop)

Usage:
    python3 src/build/build.py                 # build site/ only
    python3 src/build/build.py --desktop dist/euclid-mathlab.html
"""
import argparse
import glob
import io
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

ENGINE_FILES = [
    "src/engine/linalg.js",
    "src/engine/workerpool.js",
    "src/engine/perf.js",
    "src/engine/labscript.js",
    "src/engine/symbolic.js",
    "src/engine/py.js",
    "src/engine/anim.js",
    "src/engine/scenes_anim.js",
    "src/engine/gpu_pde.js",
    "src/gpu/gpu_scenes.js",
]


def read(rel):
    with io.open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


def write(rel, text):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with io.open(p, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    return p


def patch_once(s, old, new, tag):
    n = s.count(old)
    if n != 1:
        raise SystemExit("[%s] anchor count = %d (expect 1) — base shell changed?" % (tag, n))
    print("patch ok :", tag)
    return s.replace(old, new, 1)


def build(desktop_path=None):
    html = read("base/euclid-lab.base.html")
    orig = len(html)

    # ---- 1. frozen-kernel micro patches (behaviour of 25 legacy scenes untouched) ----
    html = patch_once(html, '<title>欧氏实验室 · 3D 数学实验室</title>',
                      '<title>欧氏实验室 · 3D 数学实验室</title>\n'
                      '<script>window.__LABV3_INITIAL_HASH=location.hash;</script>',
                      "capture-initial-hash")
    html = patch_once(html, "JP=n,lO(e)", "JP=n,lO(e*(window.__labSpeed||1))", "speed")
    html = patch_once(html, "window.__lab.ready=!0}",
                      'window.__lab.ready=!0,window.__labGroup=Je,'
                      'window.dispatchEvent(new Event("lab:rebuild"))}',
                      "rebuild-hook")
    html = patch_once(html, "let r=_r?Ai[_r].runtime:null;try{",
                      'let r=_r?Ai[_r].runtime:null;try{if(r&&r.update&&!r.__uxErr)'
                      'try{r.update(n,t)}catch(_uxe){r.__uxErr=1,'
                      'window.__lab.errors.push("["+_r+"] update: "+_uxe.message)}',
                      "runtime-update")

    # ---- 2. inject v2 scenes + expose host helpers for out-of-band GPU scenes ----
    anchor = 'var une=[["\\u5FAE\\u79EF\\u5206"'
    v2scenes = read("src/v2/labx_scenes.js").strip()
    host_boot = (
        "/* v3 host helpers: GPU-PDE scenes are registered after engines load */\n"
        "window.__labV3Host={rn:rn,Je:Je,nt:nt,vr:vr,en:en,Ke:Ke,MM:MM,bl:bl,"
        "St:St,An:An,dr:dr,on:on,_a:_a,ci:ci,qf:qf,wl:wl,fi:fi,Le:Le};\n"
    )
    html = patch_once(html, anchor, v2scenes + "\n" + host_boot + anchor, "scenes-inject")

    # ---- 3. course packages: embed for offline single-file + copy for static hosting ----
    courses = {}
    for cf in sorted(glob.glob(os.path.join(ROOT, "src", "courses", "*.json"))):
        name = os.path.basename(cf)[:-5]
        if name == "index":
            continue
        with io.open(cf, "r", encoding="utf-8") as f:
            courses[name] = json.load(f)
        write("site/courses/" + os.path.basename(cf), read("src/courses/" + os.path.basename(cf)))
    print("courses loaded:", len(courses), sorted(courses))

    # ---- 4. styles + scripts ----
    parts = []
    parts.append('\n<style id="labx-style">\n' + read("src/v2/labx_style.css").strip() + '\n</style>')
    parts.append('\n<style id="labv3-style">\n' + read("src/ui/labx_v3.css").strip() + '\n</style>')
    parts.append('\n<script id="labx-ext">\n' + read("src/v2/labx_ext.js").strip() + '\n</script>')
    for ef in ENGINE_FILES:
        if not os.path.isfile(os.path.join(ROOT, ef)):
            raise SystemExit("missing engine: " + ef)
        parts.append('\n<script id="v3-' + os.path.basename(ef).replace(".", "-") + '">\n'
                     + read(ef).strip() + '\n</script>')
    parts.append('\n<script id="labv3-courses">window.LABV3_COURSES='
                 + json.dumps(courses, ensure_ascii=False, separators=(",", ":")) + ';</script>')
    # UI glue must load AFTER the course data script is defined
    parts.append('\n<script id="v3-labx_v3-js">\n' + read("src/ui/labx_v3.js").strip() + '\n</script>')

    if html.count("</body>") != 1:
        raise SystemExit("body close count != 1")
    html = html.replace("</body>", "".join(parts) + "</body>", 1)

    out = write("site/index.html", html)
    print("site  : %s (%.2f MB, +%d bytes)" % (out, len(html.encode("utf-8")) / 1048576.0, len(html) - orig))
    if desktop_path:
        dp = os.path.abspath(desktop_path)
        os.makedirs(os.path.dirname(dp), exist_ok=True)
        with io.open(dp, "w", encoding="utf-8", newline="") as f:
            f.write(html)
        print("single: %s" % dp)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Build Euclid Math Lab (v3)")
    ap.add_argument("--desktop", help="also write a single-file HTML build to this path")
    args = ap.parse_args()
    build(args.desktop)
