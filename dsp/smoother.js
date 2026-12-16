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
    const holding = time - this.last < 0.075
    if (
      frame.echo ||
      !hz ||
      confidence < config.threshold ||
      rms < config.gate * (holding ? 0.68 : 1)
    ) {
      this.pending = null
      return null
    }
    const pitch = midi(hz, config.tuning)
    const prior = time - this.last < 0.065 ? this.note : null
    const n =
      prior != null && Math.abs(pitch - prior) < (config.correct ? 0.76 : 0.53)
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
          : Math.abs(n - prior) === 1 && config.correct && Math.abs(pitch - prior) < 0.92
            ? 0.028
            : [0.005, 0.009, 0.014, 0.012, 0.009][config.level]
    if (n !== prior && time - this.since < wait) return null
    // Envelope follower in log amplitude. Relax slowly through consonants.
    const v = Math.min(1, Math.max(0.1, 0.16 + (0.84 * Math.log1p(35 * rms)) / Math.log(8)))
    const dt = time - this.last
    if (!holding) this.v = v
    else this.v += (v - this.v) * (1 - Math.exp(-dt / (v > this.v ? 0.025 : 0.075)))
    this.note = n
    this.last = time
    return { n, pitch, confidence, v: this.v, time }
  }
}
