import { midi, pc } from '../studio/music.js'

// Keep brief consonants and competing overtones from retriggering the reed.
export class Tracker {
  constructor() {
    this.reset()
  }
  reset() {
    this.note = this.pending = null
    this.last = this.seen = this.signal = this.echo = -Infinity
    this.support = 0
  }
  track(frame, config) {
    const { hz, rms, confidence, time } = frame
    const dt = time - this.last
    if (frame.echo) this.echo = time
    const holding = dt < 0.16
    const step = time - this.seen
    this.seen = time
    if (step > 0.035) this.pending = null
    if (time - this.signal > 0.085) this.note = null
    if (!frame.echo && rms >= config.gate * 0.68) this.signal = time
    if (
      frame.echo ||
      !hz ||
      confidence < config.threshold ||
      rms < config.gate * (holding ? 0.68 : 1)
    ) {
      if (frame.echo || rms < config.gate * 0.68) this.pending = null
      else this.support = Math.max(0, this.support - step * 0.4)
      return null
    }
    const detected = midi(hz, config.tuning)
    // A chorus can alternate between several singers on the same swara.
    // In group mode, collect evidence for that swara across octaves.
    const shift = config.group
      ? config.sa + pc(Math.round(detected) - config.sa) - Math.round(detected)
      : 0
    const pitch = detected + shift
    const prior = dt < 0.62 ? this.note : null
    const distance = prior == null ? Infinity : Math.abs(pitch - prior)
    const n = distance < (config.correct ? 0.76 : 0.53) ? prior : Math.round(pitch)
    if (n !== prior || dt > 0.075) {
      // Track one contender. Interleaved spurious pitches cost evidence
      // without discarding the entire run, even on a slower analysis hop.
      if (this.pending !== n && this.pending != null && this.support > 0) {
        this.support -= step
        return null
      }
      if (this.pending !== n) {
        this.pending = n
        this.support = 0
        this.quality = confidence
      } else {
        this.support += step
        this.quality += 0.25 * (confidence - this.quality)
      }
      const clean = this.quality >= 0.92
      let wait = 0.005
      if (config.group) {
        wait = prior == null || n === prior ? 0.016 : distance > 5 ? 0.065 : 0.048
      } else if (config.correct) {
        if (prior == null || n === prior) {
          if (!clean) wait = n >= 74 ? 0.03 : 0.01
        } else if (distance > 12.5) wait = this.quality >= 0.985 ? 0.035 : 0.145
        else if (distance > 7.5) wait = this.quality >= 0.97 ? 0.028 : 0.068
        else if (distance < 0.94) wait = 0.035
        else wait = clean ? 0.012 : 0.025
      }
      if (config.mode === 'sangat' && !config.group && clean &&
          Math.abs(pitch - n) < 0.24 && (prior == null || distance < 5.3))
        wait = 0.005
      if (time - this.echo < 0.12) wait = Math.max(wait, 0.024)
      if (this.support + 1e-6 < wait) return null
    }
    this.pending = null
    // Envelope follower in log amplitude. Relax slowly through consonants.
    const v = Math.min(1, 0.23 + (0.77 * Math.log1p(78 * rms)) / Math.log(13))
    if (!holding) this.v = v
    else this.v += (v - this.v) * (1 - Math.exp(-dt / (v > this.v ? 0.025 : 0.075)))
    this.note = n
    this.last = time
    return { n, pitch, confidence, v: this.v, time }
  }
}
