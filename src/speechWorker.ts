import {
  WASI,
  File,
  OpenFile,
  PreopenDirectory,
} from "@bjorn3/browser_wasi_shim";
import fliteURL from "@echogarden/flite-wasi/flite.wasm?url";

// CMU Flite runs in a short-lived worker with an in-memory filesystem and no
// direct access to local paths. Supplying text through a file keeps arbitrary
// user input out of the argument list.
self.onmessage = async ({ data }: { data: string }) => {
  try {
    const file = new File([]);
    const script = new File(
      new TextEncoder().encode(
        data
          .normalize("NFKD")
          .replace(/\p{Mark}/gu, "")
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/[^\x20-\x7e]/g, " "),
      ),
    );
    const wasi = new WASI(
      ["flite", "-voice", "slt", "-f", "text.txt", "-o", "voice.wav"],
      [],
      [
        new OpenFile(new File([])),
        new OpenFile(new File([])),
        new OpenFile(new File([])),
        new PreopenDirectory(
          ".",
          new Map([
            ["voice.wav", file],
            ["text.txt", script],
          ]),
        ),
      ],
      { debug: false },
    );
    const res = await fetch(fliteURL);
    if (!res.ok) throw new Error("Voice asset unavailable");
    const { instance } = await WebAssembly.instantiate(
      await res.arrayBuffer(),
      { wasi_snapshot_preview1: wasi.wasiImport },
    );
    const status = wasi.start(instance as Parameters<WASI["start"]>[0]);
    if (status !== 0 || file.data.length <= 44) throw new Error("No speech");
    self.postMessage({ result: file.data });
  } catch {
    self.postMessage({
      error:
        "English synthesis failed. Try a short sentence or import a recording.",
    });
  }
};
