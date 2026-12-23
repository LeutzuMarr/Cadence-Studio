// Run in a Premiere version supporting ExtendScript. Activate a sequence first.
(function () {
    var seq = app.project.activeSequence;
    if (!seq) { alert("Open the conformed sequence first."); return; }
    var file = File.openDialog("Select cadence.tsv from the extracted Cadence package");
    if (!file) return;
    if (file.name !== "cadence.tsv") { alert("Select cadence.tsv"); return; }
    try {
        file.encoding = "UTF-8";
        if (!file.open("r")) throw Error("Cannot read cadence.tsv");
        var lines = file.read().split(/\r?\n/);
        file.close();
        var count = 0, captions = 0, rows = [], i, row;
        for (i=0; i<lines.length; i++) {
            row = lines[i].split("\t");
            if (row[0] === "WORD") captions++;
            if (row[0] === "MARK") rows.push([Number(row[1]), decodeURIComponent(row[2])]);
        }
        // FCP XML imports can already contain markers.
        if (confirm("Add "+rows.length+" markers? Choose No if they already came through with the XML.")) {
            for (i=0; i<rows.length; i++) {
                var m = seq.markers.createMarker(rows[i][0]);
                m.name = rows[i][1];
                m.comments = "Cadence Link";
                count++;
            }
        }
        var result = count+" markers added.";
        if (captions) {
            var srt = new File(file.parent.fsName+"/captions.srt");
            var bin = app.project.rootItem.createBin("Cadence " + new Date().getTime());
            if (!srt.exists || !bin || !app.project.importFiles([srt.fsName], true, bin, false))
                throw Error("Could not import captions.srt. Place it manually at the start.");
            if (!bin.children.numItems || !seq.createCaptionTrack(bin.children[0], 0))
                throw Error("Place the SRT from the Cadence bin at the sequence start.");
            result += " Subtitle track created.";
        }
        alert(result);
    } catch (e) { alert("Cadence Link: "+e.toString()); }
}());
