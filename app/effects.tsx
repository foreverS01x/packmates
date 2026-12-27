import { play, setVolume } from "cuelume";

export function cue(kind:"tap"|"success"|"toggle") {
  try {setVolume(0.25);play(kind)} catch { /* Keep the checklist usable without audio support. */ }
}
