"""Conform original clips to silent 30 fps ProRes proxies for relinking."""
import json
import re
import subprocess
import sys
from pathlib import Path

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python prepare_media.py ORIGINALS_DIRECTORY")
    base = Path(__file__).resolve().parent
    original = Path(sys.argv[1]).resolve()
    output = base / "Media"
    output.mkdir(exist_ok=True)
    reels = json.loads((base / "conform.json").read_text(encoding="utf-8"))["reels"]
    for r in reels:
        if not re.fullmatch(r"CS\d{6}\.mov", r["filename"]):
            sys.exit("Invalid output name")
        src = (original / r["original"]).resolve()
        alias = original / (r["reel"] + Path(r["original"]).suffix)
        if alias.is_file():
            src = alias.resolve()
        elif sum(x["original"] == r["original"] for x in reels) > 1:
            sys.exit("Duplicate source. Provide a copy named " + alias.name)
        if src.parent != original or not src.is_file():
            sys.exit("Missing source " + r["original"] + ". Provide " + alias.name)
        dst = output / r["filename"]
        print(src, "->", dst)
        subprocess.run(["ffmpeg", "-v", "error", "-n", "-i", str(src), "-map", "0:v:0",
                        "-an", "-vf", "fps=30,scale=ceil(iw/2)*2:ceil(ih/2)*2,tpad=stop_mode=clone:stop=2",
                        "-c:v", "prores_ks", "-profile:v", "0", "-pix_fmt", "yuv422p10le",
                        "-timecode", "00:00:00:00", str(dst)], check=True)
