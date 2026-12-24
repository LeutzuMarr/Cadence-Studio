import { alphaAt, side, type SubjectMask } from "./mask";
import type { cropRect } from "./shot";
function surface(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d")!;
}
let tile: CanvasRenderingContext2D, layer: CanvasRenderingContext2D;
export function paintMask(
  g: CanvasRenderingContext2D,
  m: SubjectMask,
  at: number,
  crop: ReturnType<typeof cropRect>,
  v: HTMLVideoElement,
) {
  const { width: w, height: h } = g.canvas;
  tile ??= surface(side, side);
  if (!layer || layer.canvas.width !== w || layer.canvas.height !== h)
    layer = surface(w, h);
  const data = tile.createImageData(side, side);
  alphaAt(m, at, data.data);
  tile.putImageData(data, 0, 0);
  layer.clearRect(0, 0, w, h);
  layer.save();
  if (crop.flip) {
    layer.translate(w, 0);
    layer.scale(-1, 1);
  }
  if (m.feather) layer.filter = "blur(" + m.feather + "px)";
  layer.drawImage(
    tile.canvas,
    (crop.x * side) / v.videoWidth,
    (crop.y * side) / v.videoHeight,
    (crop.sw * side) / v.videoWidth,
    (crop.sh * side) / v.videoHeight,
    0,
    0,
    w,
    h,
  );
  layer.restore();
  if (m.effect === "matte") {
    g.save();
    g.fillStyle = "black";
    g.fillRect(0, 0, w, h);
    g.drawImage(layer.canvas, 0, 0);
    g.restore();
    return;
  }
  layer.save();
  layer.globalCompositeOperation = "source-in";
  if (m.effect === "black" || m.effect === "dark") {
    layer.fillStyle = "black";
    layer.fillRect(0, 0, w, h);
  } else {
    layer.filter =
      m.effect === "mono"
        ? "grayscale(1)"
        : "blur(" + Math.max(1, m.amount * 0.25) + "px)";
    layer.drawImage(g.canvas, 0, 0);
  }
  layer.restore();
  g.save();
  g.globalAlpha =
    m.effect === "blur" ? Math.min(1, m.amount / 10) : m.amount / 100;
  g.drawImage(layer.canvas, 0, 0);
  g.restore();
}
