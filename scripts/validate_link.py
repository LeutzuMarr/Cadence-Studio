"""Validate the exported data using our local code, never execute archive scripts."""
import csv
import io
import json
import re
import sys
import tempfile
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from CadenceResolve import validate, require

def check(archive):
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory() as temp:
        names = z.namelist()
        require(z.testzip() is None, "ZIP CRC error")
        require(len(set(names)) == len(names), "Repeated file")
        required = """conform.json plan.json style.json timeline.xml timeline.edl
        markers.csv cuts.csv words.csv captions.srt captions.ass captions-beats.srt
        cadence.tsv CadenceResolve.py CadencePremiere.jsx CadenceAE.jsx README.md
        how-it-was-made.txt social.txt prepare_media.py""".split()
        for name in required:
            require(name in names, "Missing " + name)
            require(z.getinfo(name).file_size < 64 * 1024**2, "Unexpected file size")
        for name in ["plan.json", "conform.json"]:
            Path(temp, name).write_bytes(z.read(name))
        c = validate(temp)
        def read(name):
            return z.read(name).decode("utf-8")
        def table(name):
            return list(csv.reader(io.StringIO(read(name))))[1:]
        plan = json.loads(read("plan.json"))
        recipe = dict(plan["style"])
        if "grade" in plan:
            recipe["grade"] = plan["grade"]
        require(json.loads(read("style.json")) == recipe, "Style differs")
        if "shot-attributes.json" in names:
            attributes = json.loads(read("shot-attributes.json"))
            shots = plan["shots"]
            require(attributes["version"] == 1 and len(attributes["shots"]) == len(shots), "Shot attributes count")
            for a, shot in zip(attributes["shots"], shots):
                require(all(a[k] == shot[k] for k in ("id", "clipId", "start", "end")), "Shot attribute identity")
                if "framing" in shot: require(a["framing"] == shot["framing"], "Framing differs")
                if "mask" in shot: require(a.get("mask") == shot["mask"], "Mask differs")
                if "tone" in shot: require(a["tone"] == shot["tone"], "Shot tone differs")
        xml = ET.fromstring(read("timeline.xml"))
        clips = xml.findall(".//clipitem")
        edl = [line for line in read("timeline.edl").splitlines() if re.match(r"^\d+\s", line)]
        require(len(edl) == len(c["edits"]) == len(clips) == len(table("cuts.csv")), "Edit count")
        for e, item, line in zip(c["edits"], clips, edl):
            fields = line.split()
            require(fields[1] == item.find("file").get("id") == e["reel"], "EDL reel mismatch")
            for code, attr, key in zip(fields[4:], ("in", "out", "start", "end"),
                                       ("inFrame", "outFrame", "start", "end")):
                h,m,s,f = map(int, code.split(":"))
                require(((h*60+m)*60+s)*30+f == int(item.findtext(attr)) == e[key], "Cut mismatch")
        if "timeline-mix.xml" in names:
            require("mix.wav" in names,"Missing stereo mix")
            mixed = ET.fromstring(read("timeline-mix.xml"))
            video = mixed.findall("./sequence/media/video/track/clipitem")
            require([v.get("id") for v in video] == [v.get("id") for v in clips],"Mixed picture differs")
            audio = mixed.findall("./sequence/media/audio/track/clipitem")
            require(len(audio) == 2, "Expected stereo audio")
            for n,ch in enumerate(audio,start=1):
                require(ch.findtext("name")=="mix.wav" and int(ch.findtext("end"))==c["frames"], "Audio duration")
                require(int(ch.findtext("sourcetrack/trackindex"))==n,"Audio channel order")
        tsv = read("cadence.tsv").splitlines()
        marks = [line for line in tsv if line.startswith("MARK\t")]
        require(len(marks) == len(c["markers"]) == len(xml.findall(".//marker")) == len(table("markers.csv")), "Marker count")
        words = table("words.csv")
        require(len(words) == sum(line.startswith("WORD\t") for line in tsv), "Adobe timing count")
        require(len(words) == read("captions.ass").count("\nDialogue:"), "ASS timing count")
        for name in ["captions.srt", "captions-beats.srt"]:
            cues = read(name).strip().split("\r\n\r\n") if read(name).strip() else []
            require(len(words) == len(cues), "SRT count")
            for row, cue in zip(words, cues):
                for t, stamp in zip(row[:2], cue.splitlines()[1].split(" --> ")):
                    h,m,s,ms = map(int,re.split("[:,]",stamp))
                    delta = abs(float(t) - (h*3600 + m*60 + s + ms/1000))
                    require(delta <= (.081 if "beats" in name else .00051), "Caption drift")
        if "captions.vtt" in names:
            text=read("captions-readable.srt")
            require(read("captions.vtt").startswith("WEBVTT"), "VTT header")
            require(text.count(" --> ")==read("captions.vtt").count(" --> "),"Reading cue count")
            transcript=" ".join(" ".join(cue.splitlines()[2:]) for cue in text.strip().split("\r\n\r\n"))
            require(transcript==" ".join(w[2] for w in words),"Reading caption words")
        for name in names:
            if name.endswith(".wav"):
                with z.open(name) as stream:
                    header = stream.read(44)
                    require(header[:4] == b"RIFF" and header[8:12] == b"WAVE" and z.getinfo(name).file_size>44, "Invalid WAV")
        print("Cadence Link OK •",len(names),"files •",len(clips),"cuts •",len(marks),"markers •",len(words),"words •",c["frames"],"frames • Resolve dry run passed")

if __name__ == "__main__":
    check(sys.argv[1])
