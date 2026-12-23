"""Simulate the documented subset of the Resolve API against a generated Link archive."""
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock
from tempfile import TemporaryDirectory
import zipfile
import re
import sys
import CadenceResolve


def exercise(path):
    with TemporaryDirectory() as tmp, zipfile.ZipFile(path) as z:
        root = Path(tmp)
        for name in ("conform.json", "plan.json", "captions.srt"):
            (root/name).write_bytes(z.read(name))
        c = CadenceResolve.validate(root)
        (root / "Media").mkdir()
        for reel in c["reels"]:
            (root/"Media"/reel["filename"]).touch()
        for name in ("mix.wav", "music.wav", "voice.wav", "sfx.wav"):
            (root/name).touch()

        app = MagicMock()
        project = app.GetProjectManager().GetCurrentProject()
        project.GetSetting.return_value = "30"
        pool = project.GetMediaPool()
        timeline = pool.CreateEmptyTimeline.return_value
        base = 108000  # 01:00:00:00
        timeline.GetStartFrame.return_value = base
        timeline.GetTrackCount.return_value = 1
        pool.ImportMedia.side_effect = lambda paths: [
            SimpleNamespace(path=Path(p), GetClipProperty=lambda k: "30") for p in paths]
        picture, audio, subtitles = [], [], []

        def cue_frame(stamp):
            h, m, s, ms = map(int, re.split("[:,]", stamp))
            return base + round((h*3600 + m*60 + s + ms/1000)*30)

        def append(items):
            clip = items[0]
            if not isinstance(clip, dict):
                assert clip.path.suffix == ".srt" and not picture and not audio
                lines = clip.path.read_text(encoding="utf-8").splitlines()
                for line in lines:
                    if re.match(r"^\d+:\d+:\d+,\d+ -->", line):
                        a,b = map(cue_frame, line.split(" --> "))
                        subtitles.append(SimpleNamespace(GetStart=lambda a=a:a, GetEnd=lambda b=b:b))
                return subtitles
            start = clip["recordFrame"]
            end = start + clip["endFrame"] - clip["startFrame"] + 1
            (picture if clip["mediaType"] == 1 else audio).append(clip)
            return [SimpleNamespace(GetStart=lambda:start, GetEnd=lambda:end)]

        pool.AppendToTimeline.side_effect = append
        timeline.GetItemListInTrack.return_value = subtitles
        CadenceResolve.build(app, root)
        assert len(picture) == len(c["edits"])
        for src, edit in zip(picture, c["edits"]):
            assert src["mediaPoolItem"].path.stem == edit["reel"]
            assert src["recordFrame"] - base == edit["start"]
            assert src["startFrame"] == edit["inFrame"]
            assert src["endFrame"] + 1 == edit["outFrame"]
        assert [x["trackIndex"] for x in audio] == [1,2,3,4]
        assert all(x["recordFrame"] == base for x in audio)
        assert [x.args for x in timeline.SetTrackEnable.call_args_list] == [
            ("audio", 2, False), ("audio", 3, False), ("audio", 4, False)]
        assert {x.args[0] for x in timeline.AddMarker.call_args_list} == {
            m["frame"] for m in c["markers"]}
        assert len(subtitles) == sum(line.startswith("WORD\t") for line in z.read("cadence.tsv").decode().splitlines())
        print("Resolve mock OK •",len(audio),"mock audio tracks •",len(subtitles),"subtitle cues")


if __name__ == "__main__":
    exercise(sys.argv[1])
