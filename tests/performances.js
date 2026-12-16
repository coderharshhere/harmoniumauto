import { Pitch } from '../ai/pitch.js'
import { Accompanist } from '../ai/accompanist.js'
import { freq } from '../studio/music.js'
import { tone } from './tones.js'
import assert from 'node:assert/strict'

// Original test contours. The mode names describe the controller policy under test.
const fixtures = [
  ['ramayan', 48, 0.48, [0, 4, 5, 7, 5, 4, 2, 0]],
  ['ramayan', 59, 0.32, [0, 2, 4, 7, 9, 7, 5, 4, 2, 0]],
  ['bhajan', 60, 0.23, [0, 4, 7, 12, 9, 7, 4, 0]],
  ['classical', 65, 0.6, [-1, 2, 4, 6, 7, 9, 11, 12]],
  ['live', 63, 0.105, [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0]],
  ['pro', 40, 0.36, [0, 12, 0, 12, 2, 0]],
  ['bhajan', 71, 0.15, [0, 3, 5, 7, 10, 7, 5, 3, 0]],
  ['live', 44, 0.85, [0, 1, 4, 5, 7, 8, 11, 12]],
]
const start = process.cpuUsage()
let lines = 0,
  exact = 0,
  responses = 0,
  repeats = 0,
  interruptions = 0,
  noiseHits = 0,
  expected = 0
for (const [mode, root, length, steps] of fixtures)
  for (const sr of [44100, 48000])
    for (const noise of [0.005, 0.025]) {
      const p = new Pitch(sr),
        notes = steps.map((n) => n + root),
        received = [],
        fills = []
      const c = {
        mode,
        level: { ramayan: 4, bhajan: 1, classical: 1, live: 0, pro: 2 }[mode],
        gate: 0.008,
        threshold: 0.83,
        correct: true,
        tuning: 440,
        part: 'full',
        pause: 0.62,
        minNotes: 3,
        repeats: 1,
      }
      let clock = 0
      const player = new Accompanist({
        play() {},
        off() {},
        expression() {},
        cancel() {},
        onset() {},
        line: (x) => received.push(x.notes.map((n) => n.n)),
        reply: (a) => fills.push(a.map((n) => n.n)),
      })
      function send(data) {
        const hop = Math.ceil((sr * 0.005) / 128) * 128
        for (let i = 0; i < data.length; i += hop) {
          const block = data.subarray(i, i + hop)
          p.feed(block)
          clock += block.length / sr
          player.frame({ ...p.read(), time: clock }, c)
        }
      }
      send(tone(0, sr, 0.5, 0.075))
      if (player.memory.current || player.memory.notes.length) noiseHits++
      notes.forEach((n, i) => {
        if (i === Math.floor(notes.length / 2)) {
          send(tone(0, sr, 0.18, 0.02))
          interruptions += fills.length
        }
        const samples = tone(freq(n), sr, length, noise, i % 4 === 1, i + 17)
        for (let j = 0; j < samples.length; j++)
          samples[j] *= Math.min(1, j / (sr * 0.01), (samples.length - j) / (sr * 0.01))
        send(samples)
      })
      send(tone(0, sr, 0.9, 0.01))
      lines++
      exact += +(JSON.stringify(received) === JSON.stringify([notes]))
      const respond = ['ramayan', 'bhajan'].includes(mode)
      if (respond) {
        expected++
        repeats += +(JSON.stringify(fills) === JSON.stringify([notes]))
      }
      responses += +(fills.length === +respond)
    }
const cpu = process.cpuUsage(start)
console.log({
  lines,
  exact,
  responses,
  expected,
  repeats,
  interruptions,
  noiseHits,
  cpuMs: (cpu.user + cpu.system) / 1000,
  rssMB: process.memoryUsage().rss / 1e6,
})
assert.equal(interruptions, 0)
assert.equal(noiseHits, 0)
assert.equal(responses, lines)
assert.equal(exact, lines)
assert.equal(repeats, expected)
