"""Cadence Link • standalone validation or DaVinci Resolve Python 3 import."""
import json
import re
import sys
import time
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(root):
    root = Path(root)
    c = json.loads((root / "conform.json").read_text(encoding="utf-8"))
    p = json.loads((root / "plan.json").read_text(encoding="utf-8"))
    require(c["fps"] == 30 and c["frames"] > 0, "Expected 30 fps duration")
    require(abs(c["frames"] - p["duration"] * 30) <= .501, "Duration mismatch")
    sources = {r["reel"]: r for r in c["reels"]}
    require(len(sources) == len(c["reels"]), "Duplicate reel")
    for key, r in sources.items():
        require(re.fullmatch("CS[0-9]{6}", key) and r["filename"] == key + ".mov", "Bad reel")
    require(len(p["shots"]) == len(c["edits"]) > 0, "Shot count mismatch")
    cursor = 0
    for shot, e in zip(p["shots"], c["edits"]):
        src = sources[e["reel"]]
        require(abs(e["start"] - shot["start"] * 30) <= .501, "Shot start mismatch")
        require(shot["clipId"] == src["id"], "Source mismatch")
        require(abs(e["inFrame"] - shot["offset"] * 30) <= .501, "Source in mismatch")
        require(e["start"] == cursor and e["end"] > cursor, "Timeline gap or overlap")
        require(abs(e["end"] - shot["end"] * 30) <= .501, "Cut mismatch")
        require(0 <= e["inFrame"] < e["outFrame"] <= src["frames"], "Source bounds")
        require(e["outFrame"] - e["inFrame"] == e["end"] - cursor, "Duration mismatch")
        cursor = e["end"]
    require(cursor == c["frames"], "End mismatch")
    for marker in c["markers"]:
        require(abs(marker["frame"] - marker["time"] * 30) <= .501, "Marker time mismatch")
        require(0 <= marker["frame"] < cursor and marker["label"], "Invalid marker")
    return c


def load(pool, path):
    items = pool.ImportMedia([str(path)])
    require(items, "Could not import " + str(path))
    return items[0]


def build(resolve, root):
    root = Path(root).resolve()
    c = validate(root)
    project = resolve.GetProjectManager().GetCurrentProject()
    require(project, "Open a 30 fps project first.")
    require(float(project.GetSetting("timelineFrameRate")) == c["fps"], "Use a 30 fps project.")
    pool = project.GetMediaPool()
    paths = {r["reel"]: root / "Media" / r["filename"] for r in c["reels"]}
    require(all(p.is_file() for p in paths.values()), "Run prepare_media.py first.")
    sources = {key: load(pool, p) for key, p in paths.items()}
    for key, src in sources.items():
        require(float(src.GetClipProperty("FPS")) == c["fps"], key + " should be 30 fps")
    tl = pool.CreateEmptyTimeline("Cadence " + time.strftime("%Y%m%d %H%M%S"))
    require(tl and project.SetCurrentTimeline(tl), "Could not activate new timeline")
    base = int(tl.GetStartFrame())
    if tl.SetSetting("useCustomSettings", "1"):
        tl.SetSetting("timelineResolutionWidth", str(c["width"]))
        tl.SetSetting("timelineResolutionHeight", str(c["height"]))
    # Place SRT first. Some builds append subtitles after existing media or
    # ignore recordFrame. Avoid passing frame bounds on subtitle pool items.
    srt = root / "captions.srt"
    if srt.stat().st_size:
        try:
            item = load(pool, srt)
            pool.AppendToTimeline([item])
            subs = tl.GetItemListInTrack("subtitle", 1) or []
            cues = srt.read_text(encoding="utf-8").strip().split("\n\n")
            require(len(subs) == len(cues), "Subtitle count differs")
            for cue, sub in zip(cues, subs):
                stamps = cue.splitlines()[1].split(" --> ")
                for actual, stamp in zip((sub.GetStart(), sub.GetEnd()), stamps):
                    h, m, s, ms = map(int, re.split("[:,]", stamp))
                    target = (h * 3600 + m * 60 + s + ms / 1000) * 30
                    require(abs(actual - base - target) <= 1, "Subtitle timing differs")
        except Exception as exc:
            print("Check subtitle track. Replace manually at timeline start if needed:", exc)
    for e in c["edits"]:
        result = pool.AppendToTimeline([{
            "mediaPoolItem": sources[e["reel"]], "mediaType": 1,
            "startFrame": e["inFrame"], "endFrame": e["outFrame"] - 1,
            "trackIndex": 1, "recordFrame": base + e["start"]}])
        require(result, "Failed cut at frame " + str(e["start"]))
        shot = result[0]
        require(shot.GetStart() == base + e["start"] and shot.GetEnd() == base + e["end"],
                "Unexpected frame convention. Check cut at " + str(e["start"]))
    # One marker per frame in Resolve. Preserve coincident labels.
    markers = {}
    for m in c["markers"]:
        markers.setdefault(m["frame"], []).append(m["label"])
    for frame, labels in markers.items():
        label = " / ".join(labels)
        color = "Purple" if "Section" in label else "Yellow" if "Downbeat" in label else "Blue"
        require(tl.AddMarker(frame, color, label, label, 1), "Marker rejected at " + str(frame))
    track = 0
    for name in ("mix.wav", "music.wav", "voice.wav", "sfx.wav"):
        path = root / name
        if not path.is_file():
            continue
        track += 1
        if track > tl.GetTrackCount("audio"):
            require(tl.AddTrack("audio", "stereo"), "Cannot create audio track")
        if track > 1 and (root / "mix.wav").exists():
            require(tl.SetTrackEnable("audio", track, False), "Could not mute stem")
        require(pool.AppendToTimeline([{"mediaPoolItem": load(pool, path), "mediaType": 2,
                                        "startFrame": 0, "endFrame": c["frames"] - 1,
                                        "trackIndex": track, "recordFrame": base}]), "Missing " + name)
        tl.SetTrackName("audio", track, name)
    print("Cadence Link imported", len(c["edits"]), "cuts and", len(markers), "marker frames")


def run():
    # The Resolve console exposes resolve, the Workspace menu exposes bmd.
    resolve = globals().get("resolve")
    if not resolve and globals().get("bmd"):
        resolve = globals()["bmd"].scriptapp("Resolve")
    if resolve:
        from tkinter import Tk, filedialog
        ui = Tk()
        ui.withdraw()
        selected = filedialog.askdirectory(title="Choose the extracted Cadence package")
        ui.destroy()
        if selected:
            build(resolve, selected)
    elif len(sys.argv) == 3 and sys.argv[1] == "--dry-run":
        c = validate(Path(sys.argv[2]))
        print("Resolve dry run OK:", len(c["edits"]), "cuts,", len(c["markers"]), "markers,", c["frames"], "frames")
    else:
        print("Usage: python CadenceResolve.py --dry-run DIRECTORY")


if __name__ == "__main__" or globals().get("bmd"):
    run()
