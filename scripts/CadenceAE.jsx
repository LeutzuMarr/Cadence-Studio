// Run via File > Scripts > Run Script File in After Effects.
(function () {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) { alert("Activate your film composition."); return; }
    var file = File.openDialog("Select cadence.tsv from the extracted Cadence package");
    if (!file) return;
    if (file.name !== "cadence.tsv") { alert("Select cadence.tsv"); return; }
    file.encoding = "UTF-8";
    if (!file.open("r")) { alert("Cannot read cadence.tsv"); return; }
    var lines=file.read().split(/\r?\n/);
    file.close();
    var style=lines[0].split("\t"), hex=style[3];
    if (style[0] !== "STYLE" || comp.duration + comp.frameDuration < Number(style[4])/Number(style[5])) {
        alert("Check the package and composition length."); return;
    }
    var y=({top:0.16,center:0.5,bottom:0.84})[style[1]];
    var color=[parseInt(hex.substr(1,2),16)/255, parseInt(hex.substr(3,2),16)/255, parseInt(hex.substr(5,2),16)/255];
    var font=decodeURIComponent(style[2]).split(",")[0].replace(/[ '"-]/g,"").replace(/Variable$/,"");
    var marks={},keys=[],i,n=0;
    app.beginUndoGroup("Cadence word captions and markers");
    try {
        for (i=1; i<lines.length; i++) {
            var r=lines[i].split("\t"), a=Number(r[1]);
            if (r[0] === "MARK") {
                var key=Math.round(a/comp.frameDuration);
                if (marks[key] === undefined) {marks[key]=""; keys.push(key);}
                marks[key]+=(marks[key]?" / ":"")+decodeURIComponent(r[2]);
            } else if (r[0] === "WORD") {
                var b=Number(r[2]), layer=comp.layers.addText(decodeURIComponent(r[3]));
                layer.inPoint=a;
                layer.outPoint=Math.min(comp.duration, Math.max(a+comp.frameDuration,b));
                var text=layer.property("ADBE Text Properties").property("ADBE Text Document");
                var doc=text.value;
                doc.justification=ParagraphJustification.CENTER_JUSTIFY;
                doc.fontSize=Math.min(comp.width,comp.height)*0.073;
                try {doc.font=font+"-Bold";} catch (_) {}
                doc.applyFill=true;
                doc.fillColor=color;
                doc.applyStroke=true;
                doc.strokeColor=[0.06,0.06,0.06];
                doc.strokeWidth=3;
                doc.strokeOverFill=false;
                text.setValue(doc);
                var t=layer.property("ADBE Transform Group");
                t.property("ADBE Position").setValue([comp.width/2,comp.height*y]);
                var scale=t.property("ADBE Scale");
                scale.setValueAtTime(a,[86,86]);
                scale.setValueAtTime(a+Math.min(0.09,(b-a)*0.45),[100,100]);
                n++;
            }
        }
        // Use a dedicated layer so existing composition markers are preserved.
        var beatLayer=comp.layers.addNull(comp.duration);
        beatLayer.name="Cadence • music map";
        beatLayer.startTime=0;
        for (i=0; i<keys.length; i++)
            beatLayer.property("ADBE Marker").setValueAtTime(keys[i]*comp.frameDuration,new MarkerValue(marks[keys[i]]));
        alert(n+" animated words and "+keys.length+" marker frames added.");
    } catch(e) {alert("Cadence Link: "+e.toString());}
    finally {app.endUndoGroup();}
}());
