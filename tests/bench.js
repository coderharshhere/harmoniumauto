import { execFileSync } from 'node:child_process'
import { Pitch } from '../ai/pitch.js'
import { freq, midi } from '../studio/music.js'
import { Tracker } from '../dsp/smoother.js'
import { tone } from './tones.js'
const cases = []
for (const rate of [44100, 48000, 96000]) {
  for (let n = 36; n <= 86; n++)
    for (const noise of [0, 0.025, 0.065])
      for (const weak of [true, false]) {
        const target = n + ((n % 5) - 2) * 0.12
        cases.push({ rate, n, target, x: tone(freq(target), rate, 0.05, noise, weak, n) })
      }
  for (let i = 1; i <= 100; i++) cases.push({ rate, x: tone(0, rate, 0.05, 0.001 * i, false, i) })
}
let old
try {
  const src = execFileSync('git', ['show', '286bce1:ai/pitch.js'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  old = Function(src + ';return AIPitchDetector.prototype._detectPitchYIN')().bind({
    rmsThreshold: 0.0085,
    sensitivityThreshold: 0.18,
  })
} catch {}
for (const method of [...(old ? ['old'] : []), 'ac', 'yin']) {
  let total = 0,
    hit = 0,
    exact = 0,
    octave = 0,
    falseNotes = 0
  const times = [],
    latency = []
  const start = process.cpuUsage()
  for (const { x, rate, n, target } of cases) {
    const p = new Pitch(rate)
    const t = performance.now()
    let hz
    if (method === 'old') hz = old(x.subarray(-2048), rate)
    else {
      p.feed(x)
      hz = p.read(method).hz
    }
    times.push(performance.now() - t)
    if (!n) {
      falseNotes += +(hz > 0)
      continue
    }
    total++
    const err = Math.abs(midi(hz) - target)
    hit += +(Math.round(midi(hz)) === n)
    exact += +(err < 0.1)
    octave += +(Math.abs(err - 12) < 0.5)
    if (method !== 'old') {
      const q = new Pitch(rate),
        tracker = new Tracker()
      for (let i = 0; i + 128 <= x.length; i += 128) {
        q.feed(x.subarray(i, i + 128))
        if (i % (128 * Math.ceil((rate * 0.005) / 128))) continue
        const f = tracker.track(
          { ...q.read(method), time: (i + 128) / rate },
          { level: 0, threshold: 0.8, tuning: 440, gate: 0.006, correct: true },
        )
        if (f?.n === n) {
          latency.push(f.time * 1000)
          break
        }
      }
    }
  }
  const cpu = process.cpuUsage(start)
  const percentiles = (a) =>
    [0.5, 0.95, 0.99].map((p) => a.sort((a, b) => a - b)[Math.floor(p * a.length)]?.toFixed(4))
  console.log({
    method,
    total,
    hit,
    exact,
    octave,
    falseNotes,
    noise: cases.length - total,
    ms: percentiles(times),
    onsets: latency.length,
    latency: percentiles(latency),
    cpuMs: (cpu.user + cpu.system) / 1e3,
    rssMB: process.memoryUsage().rss / 1e6,
  })
}
