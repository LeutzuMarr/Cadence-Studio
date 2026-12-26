export type Moment = {
  time: number;
  score: number;
  sharpness: number;
  shake: number;
  light: number;
  motion: number;
  direction: string;
  x: number;
  y: number;
};
export type Clip = {
  id: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  score: number;
  tags: string[];
  moments: Moment[];
  color: string;
};
export type Music = {
  name: string;
  duration: number;
  bpm: number;
  confidence?: number;
  timing?: "estimated" | "adaptive" | "steady";
  beats: number[];
  downbeats: number[];
  energy: number[];
  sections: { start: number; name: string }[];
  peak: number;
};
export type PhotoLook = { colors: string[]; mix: number };
export type Style = {
  photo?: PhotoLook;
  preset: string;
  contrast: number;
  warmth: number;
  grain: number;
  strength: number;
  pace: number;
  font: string;
  placement: "top" | "center" | "bottom";
  palette: string[];
  transition: "cut" | "fade" | "flash";
};
export type FramePose = { zoom: number; x: number; y: number };
export type Framing = {
  mode: "auto" | "manual";
  start: FramePose;
  end?: FramePose;
  // Cubic progress control values. Endpoints are always 0 and 1.
  curve?: [number, number];
  flip: boolean;
};
export type ShotTone = {
  exposure: number;
  saturation: number;
  temperature?: number;
  tint?: number;
};
export type Shot = {
  id: string;
  clipId: string;
  start: number;
  end: number;
  offset: number;
  reason: string;
  role: string;
  locked: boolean;
  dark?: boolean;
  framing?: Framing;
  tone?: ShotTone;
  mask?: import("./mask").SubjectMask;
};
export type Word = {
  cueStart?: boolean;
  text: string;
  start: number;
  end: number;
};
export type Plan = {
  ordered?: boolean;
  clips: Clip[];
  music: Music;
  shots: Shot[];
  style: Style;
  grade?: import("./grade").Grade;
  title: string;
  logline: string;
  suggestion: string;
  duration: number;
  format: "16:9" | "9:16" | "1:1";
  words: Word[];
  showTitle: boolean;
  voice: boolean;
  sfx: boolean;
  script: string;
  volume: number;
};
