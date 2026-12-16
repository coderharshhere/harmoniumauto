// Offline alternatives only. Test whether synthetic nearest neighbours or a
// causal probabilistic filter justify replacing the continuous live detector.
import { freq, midi } from '../studio/music.js'
import { Pitch } from '../ai/pitch.js'
import { Tracker } from '../dsp/smoother.js'
import { tone } from './tones.js'

const labels = Array.from({ length: 51 }, (_, i) => 36 + i)
function features(samples, rate) {
  const x = new Float32Array(400)
  for (let i = 0; i < x.length; i++) x[i] = samples[Math.floor((i * rate) / 16000)]
  const f = new Float32Array(65)
  for (let k = 0; k < f.length; k++) {
    let xx = 0,
      yy = 0,
      xy = 0
    const lag = 4 * k
    for (let i = 0; i < 144; i++) {
      const a = x[i],
        b = x[i + lag]
      xx += a * a
      yy += b * b
      xy += a * b
    }
    f[k] = xy / Math.sqrt(xx * yy || 1)
  }
  return f
}
const bank = labels.flatMap((n) =>
  [true, false].map((weak) => ({
    n,
    f: features(tone(freq(n), 48000, 0.04, 0.01, weak, 93), 48000),
  })),
)
function classify(x, rate) {
  const f = features(x, rate)
  let d = 12,
    result = null
  for (const example of bank) {
    let cost = 0
    for (let i = 0; i < f.length; i++) cost += (f[i] - example.f[i]) ** 2
    if (cost < d) {
      result = example.n
      d = cost
    }
  }
  return result
}
let hits = 0,
  count = 0,
  octaves = 0,
  falseNotes = 0
const times = []
for (const rate of [44100, 48000, 96000]) {
  for (const n of labels)
    for (const weak of [true, false])
      for (const noise of [0, 0.025, 0.065]) {
        const x = tone(freq(n + ((n % 5) - 2) * 0.12), rate, 0.05, noise, weak, n)
        const start = performance.now(),
          note = classify(x, rate)
        times.push(performance.now() - start)
        hits += +(note === n)
        octaves += +(Math.abs(note - n) === 12)
        count++
      }
  for (let i = 1; i <= 100; i++)
    falseNotes += +(classify(tone(0, rate, 0.05, i * 0.001, false, i), rate) !== null)
}
console.log('Nearest neighbour', {
  hits,
  count,
  octaves,
  falseNotes,
  medianMs: times.sort((a, b) => a - b)[times.length >> 1],
})

// Gaussian likelihood and self-transition prior. Only compare frames with
// known sustained ground truth. Measure change delay from sample boundaries.
const sr = 48000,
  step = 256,
  frames = []
const pitch = new Pitch(sr)
for (let i = 0; i < 125; i++) {
  const n = 40 + ((i * 7) % 43)
  const x = tone(freq(n), sr, (step * 30) / sr, 0.038, !!(i % 2), i + 1)
  for (let j = 0; j < 30; j++) {
    pitch.feed(x.subarray(j * step, (j + 1) * step))
    frames.push({ frame: { ...pitch.read(), time: (frames.length * step) / sr }, n, j })
  }
}
for (const glitches of [false, true]) {
  for (const method of ['Bayes', 'Tracker']) {
    let octaveGlitches = 0

    const tracker = new Tracker()
    let prob = labels.map(() => 1 / labels.length),
      hits = 0,
      changes = [],
      matched = false
    const start = performance.now()
    for (const { frame: original, n, j } of frames) {
      // One high-confidence octave outlier per held note.
      const frame =
        glitches && j === 15 ? { ...original, hz: freq(n - 12), confidence: 0.99 } : original
      if (!j) matched = false
      let got
      if (method === 'Bayes') {
        if (frame.hz) {
          const p = midi(frame.hz)
          const weights = labels.map(
            (v, i) =>
              (prob[i] * 0.96 + 0.04 / labels.length) *
              (0.0001 + Math.exp(-0.5 * ((p - v) / 0.35) ** 2)),
          )
          const sum = weights.reduce((a, b) => a + b)
          prob = weights.map((x) => x / sum)
          if (Math.max(...prob) > 0.8) got = labels[prob.indexOf(Math.max(...prob))]
        }
      } else
        got = tracker.track(frame, {
          tuning: 440,
          level: 0,
          gate: 0.008,
          threshold: 0.83,
          correct: true,
        })?.n
      if (glitches && j === 15 && got === n - 12) octaveGlitches++
      if (got === n) {
        hits++
        if (!matched) changes.push(((j + 1) * step * 1000) / sr)
        matched = true
      }
    }
    console.log(method, {
      glitches,
      octaveGlitches,
      hits,
      frames: frames.length,
      changes: changes.length,
      medianMs: changes.sort((a, b) => a - b)[changes.length >> 1],
      postProcessingMs: performance.now() - start,
    })
  }
}
