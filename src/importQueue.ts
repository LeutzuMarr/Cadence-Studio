export const maxClips = 60;

// MIME wins over the extension. Audio-only WebM must never become a shot too.
export function mediaKind(f: File) {
  const type = f.type.split("/")[0];
  if (["video", "audio", "image"].includes(type)) return type;
  if (/\.(mp3|wav|m4a|ogg|flac|aac|opus)$/i.test(f.name)) return "audio";
  if (/\.(mov|webm|mp4|m4v|mkv)$/i.test(f.name)) return "video";
  if (/\.(png|jpe?g|webp|avif)$/i.test(f.name)) return "image";
  return "unknown";
}

export function collectMedia(current: File[], batch: File[]) {
  const queue = new Map(current.map((f) => [f.name, f]));
  const songs: File[] = [],
    images: File[] = [],
    warnings: string[] = [];
  let duplicates = 0,
    unsupported = 0;
  for (const f of batch) {
    switch (mediaKind(f)) {
      case "audio":
        songs.push(f);
        break;
      case "image":
        images.push(f);
        break;
      case "video":
        if (queue.has(f.name)) duplicates++;
        else queue.set(f.name, f);
        break;
      default:
        unsupported++;
    }
  }
  if (queue.size > maxClips)
    throw Error(`Nothing added. Choose up to ${maxClips} clips in total.`);
  if (duplicates)
    warnings.push(
      `Duplicate names skipped: ${duplicates}. Rename files to keep both.`,
    );
  if (unsupported) warnings.push(`Unsupported files skipped: ${unsupported}.`);
  if (songs.length > 1) warnings.push("Using the first soundtrack.");
  if (images.length > 1) warnings.push("Using the first reference image.");
  return {
    files: [...queue.values()],
    song: songs[0],
    image: images[0],
    message: warnings.join(" "),
  };
}

export function replaceFile(files: File[], old: File, next: File) {
  if (!files.includes(old) || mediaKind(next) !== "video")
    throw Error("Choose a video to replace this clip.");
  if (files.some((f) => f !== old && f.name === next.name))
    throw Error("That name is already in use. Choose a different file.");
  return files.map((f) => (f === old ? next : f));
}

export function sortTakes(files: File[]) {
  const order = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  return [...files].sort((a, b) => order.compare(a.name, b.name));
}
