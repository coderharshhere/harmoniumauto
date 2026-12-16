import { pc, ornament } from '../studio/music.js'

export function pulse(times) {
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((g) => g > 0.14 && g < 1.8)
  if (gaps.length < 3) return null
  const beats = gaps.map((g) => (g < 0.34 ? g * 2 : g > 1 ? g / 2 : g))
  const beat = beats.slice().sort((a, b) => a - b)[beats.length >> 1]
  const support = beats.filter((g) => Math.abs(g - beat) < beat * 0.16).length / beats.length
  return support >= 0.72 ? { bpm: Math.round(60 / beat), support, at: times.at(-1) } : null
}
export function tonic(notes) {
  if (notes.length < 4) return null
  const weights = Array(12).fill(0)
  for (const x of notes) {
    const w = Math.min(1.2, x.d) * x.confidence
    weights[pc(x.n)] += w
    weights[pc(x.n - 7)] += w * 0.45
    weights[pc(x.n - 5)] += w * 0.22
  }
  const best = Math.max(...weights),
    rank = weights.indexOf(best)
  if (best < 0.35 || best < weights.sort((a, b) => b - a)[1] * 1.15) return null
  const mean = notes.reduce((s, x) => s + x.n, 0) / notes.length
  return Math.min(72, Math.max(36, rank + 12 * Math.round((mean - 3 - rank) / 12)))
}
export function segment(notes, part) {
  if (part === 'ending') return notes.slice(-3)
  if (part !== 'half') return notes
  const mid = (notes[0].t + notes.at(-1).t + notes.at(-1).d) / 2
  let split = 1
  for (let i = 2; i < notes.length; i++)
    if (Math.abs(notes[i].t - mid) < Math.abs(notes[split].t - mid)) split = i
  return notes.slice(Math.min(split, notes.length - 1))
}
export class Phrases {
  constructor() {
    this.reset()
    this.recent = []
    this.times = []
    this.beat = null
    this.breaths = []
  }
  reset() {
    this.notes = []
    this.curve = []
    this.current = null
    this.last = -Infinity
    this.style = ''
  }
  finish(at) {
    const x = this.current
    if (!x) return
    x.d = Math.max(0.025, Math.min(at, this.last + 0.012) - x.t)
    for (const p of x.dynamics) p[0] = Math.min(1, Math.round((1000 * p[0]) / x.d) / 1000)
    this.current = null
    this.notes.push(x)
    this.recent.push(x)
    if (this.recent.length > 64) this.recent.shift()
  }
  // Times use the Web Audio clock, including silence. No timers per note.
  step(sample, time, config) {
    const out = {}
    const gap = time - this.last
    if (sample) {
      if (gap > 0.095 && gap < config.pause) {
        this.breaths.push(gap)
        if (this.breaths.length > 16) this.breaths.shift()
      }
      if (!this.current || sample.n !== this.current.n || gap > 0.16) {
        // A short unpitched consonant can leave the live reed sounding.
        // Preserve that connection when the line is played back.
        if (this.current && gap <= 0.16 && config.correct) this.last = time
        this.finish(time)
        this.times.push(time)
        if (this.times.length > 12) this.times.shift()
        this.beat = pulse(this.times)
        this.current = {
          n: sample.n,
          t: time,
          d: 0,
          v: sample.v,
          cents: 0,
          confidence: 0,
          count: 0,
          dynamics: [],
        }
        out.onset = true
      }
      const x = this.current
      this.last = time
      const k = ++x.count
      x.cents += ((sample.pitch - x.n) * 100 - x.cents) / k
      x.confidence += (sample.confidence - x.confidence) / k
      x.v += (sample.v - x.v) / k
      // Bounded expression samples, normalized to note length on release.
      const lastPoint = x.dynamics.at(-1)
      if (!lastPoint || time - x.t - lastPoint[0] >= 0.055) {
        if (x.dynamics.length >= 24) x.dynamics.splice(1, 1)
        x.dynamics.push([time - x.t, Math.round(sample.v * 100) / 100])
      }
      this.curve.push(sample.pitch)
      if (this.curve.length > 65) this.curve.shift()
      if (k % 6 === 1) this.style = ornament(this.notes, this.curve)
      if (this.style) x.style = this.style
    } else if (!config.bridge && gap > 0.085) this.finish(time)
    const beat = this.beat
    const pause = Math.max(
      config.pause,
      Math.min(config.pause + 0.08, beat ? 18 / beat.bpm : 0),
      Math.min(config.pause + 0.12, config.breath || 0),
    )
    this.pause = pause
    if ((!sample && gap >= pause && this.notes.length) || this.notes.length >= 96) {
      const phrase = this.notes
      out.line = {
        notes: phrase,
        bpm: beat?.bpm || 0,
        sa: tonic(this.recent),
        breaths: this.breaths.slice(),
        mode: config.mode,
      }
      out.respond =
        !sample &&
        phrase.length >= config.minNotes &&
        phrase.filter((x) => x.confidence >= config.threshold).length >= config.minNotes
      this.reset()
    }
    return out
  }
}

export function answer(line, config, learned) {
  const notes = segment(line.notes, config.part)
  const source = learned?.answer || notes
  const offset = learned ? line.notes[0].n - learned.notes[0].n : 0
  const length = (a) => a.at(-1).t + a.at(-1).d - a[0].t
  const rate = learned ? Math.min(2, Math.max(0.5, length(line.notes) / length(learned.notes))) : 1
  const playback = source.map((x) => ({
    ...x,
    n: config.group ? config.sa + pc(x.n + offset - config.sa) : x.n + offset,
    t: (x.t - source[0].t) * rate,
    d: x.d * rate,
  }))
  if (config.level === 3 && !learned && config.mode !== 'ramayan') {
    // Resolve only to a nearby tonic or fifth the singer actually used.
    const end = playback.at(-1)
    const cadence = line.notes.findLast(
      (x) => [0, 7].includes(pc(x.n - config.sa)) && Math.abs(end.n - x.n) <= 3 && end.n !== x.n,
    )
    if (cadence)
      playback.push({ ...cadence, t: end.t + end.d, d: Math.min(0.6, cadence.d), v: 0.5 })
  }
  return playback
}
