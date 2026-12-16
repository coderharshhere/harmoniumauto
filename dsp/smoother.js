import { midi } from '../studio/music.js'
// Hysteresis around the current semitone, with extra evidence for octave jumps.
export class Tracker {
  constructor() {
    this.reset()
  }
  reset() {
    this.note = this.pending = null
    this.last = -Infinity
  }
  track(frame, config) {
    const { hz, rms, confidence, time } = frame
    if (!hz || confidence < config.threshold || rms < config.gate) {
      this.pending = null
      return null
    }
    const pitch = midi(hz, config.tuning)
    const prior = time - this.last < 0.065 ? this.note : null
    const n =
      prior != null && Math.abs(pitch - prior) < (config.correct ? 0.68 : 0.53)
        ? prior
        : Math.round(pitch)
    if (this.pending !== n) {
      this.pending = n
      this.since = time
    }
    const wait =
      prior === null
        ? 0.005
        : Math.abs(n - prior) === 12
          ? 0.023
          : [0.005, 0.012, 0.022, 0.017, 0.014][config.level]
    if (n !== prior && time - this.since < wait) return null
    this.note = n
    this.last = time
    return { n, pitch, confidence, v: Math.min(1, 0.24 + Math.sqrt(rms) * 1.65), time }
  }
}
