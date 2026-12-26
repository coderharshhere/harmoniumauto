import test from 'node:test'
import assert from 'node:assert/strict'
import { Pitch } from '../ai/pitch.js'
import { Tracker } from '../dsp/smoother.js'
import { pulse, tonic, answer, segment } from '../ai/phrases.js'
import { Accompanist } from '../ai/accompanist.js'
import { add, compare, distance, predict, recall, train } from '../ai/model.js'
import { freq, midi, ornament, contour, KEY_MAP } from '../studio/music.js'
import { wav, midiFile } from '../studio/record.js'
import { tone } from './tones.js'

const config = {
  gate: 0.007,
  mode: 'ramayan',
  tuning: 440,
  level: 4,
  threshold: 0.83,
  pause: 0.55,
  minNotes: 3,
  repeats: 1,
  part: 'full',
  correct: true,
}
const sequence = [60, 64, 67, 62, 65, 60]
const notes = (seq = sequence, scale = 1) =>
  seq.map((n, i) => ({
    n,
    t: i * 0.4 * scale,
    d: 0.35 * scale,
    v: 0.6,
    confidence: 0.98,
    cents: 4,
  }))
const line = { notes: notes(), mode: 'ramayan', sa: 60, bpm: 150 }
test('all mapped keys, low and high voices, common sample rates and broadband noise', () => {
  assert.equal(new Set(Object.values(KEY_MAP)).size, 37)
  for (const rate of [44100, 48000, 96000]) {
    for (let n = 36; n <= 86; n++) {
      const detector = new Pitch(rate)
      detector.feed(tone(freq(n), rate, 0.05, 0.018, n % 2 === 0))
      const result = detector.read()
      assert.equal(Math.round(midi(result.hz)), n)
      assert.ok(result.confidence > 0.85)
    }
    const p = new Pitch(rate)
    p.feed(tone(0, rate, 0.05, 0.08))
    assert.equal(p.read().hz, 0)
    p.feed(new Float32Array(rate / 10))
    assert.equal(p.read().hz, 0)
  }
})
test('boundary hysteresis, spike suppression and genuine octave change', () => {
  const tracker = new Tracker()
  const frame = (n, time) =>
    tracker.track({ time, rms: 0.1, hz: freq(n), confidence: 0.99 }, config)
  assert.equal(frame(60, 0), null)
  assert.equal(frame(60, 0.01).n, 60)
  assert.equal(frame(60.6, 0.02).n, 60)
  assert.equal(frame(72, 0.025), null)
  assert.equal(frame(60, 0.035).n, 60)
  assert.equal(frame(72, 0.04), null)
  assert.equal(frame(72, 0.07).n, 72)
})
test('pulse requires support, tonic ambiguity and contour cues', () => {
  assert.equal(pulse([0, 0.5, 1, 1.5]).bpm, 120)
  assert.equal(pulse([0, 0.35, 1, 1.9]), null)
  assert.equal(tonic(notes([60, 64, 67, 60, 67, 60])), 60)
  assert.equal(tonic(notes([60, 62])), null)
  assert.equal(contour(notes([59, 62, 64, 62, 60]), 60, 'yaman'), 'Pakad')
  assert.equal(
    ornament(
      [],
      Array.from({ length: 60 }, (_, i) => 60 + 0.38 * Math.sin(i * 0.26)),
    ),
    'Vibrato',
  )
  assert.equal(
    ornament(
      [],
      Array.from({ length: 25 }, (_, i) => 60 + i / 12),
    ),
    'Meend',
  )
})
function harness() {
  const events = [],
    lines = [],
    replies = []
  let playing = false
  const player = new Accompanist({
    play: (n) => events.push(n),
    off() {},
    expression() {},
    onset() {},
    line: (x, match) => lines.push({ x, match }),
    reply: (a) => {
      playing = true
      replies.push(a)
    },
    cancel: () => {
      if (playing) events.push('interrupt')
      playing = false
    },
  })
  let time = 0
  return {
    player,
    events,
    lines,
    replies,
    feed(n, d, c = config, model) {
      for (let j = 0; j < d * 200; j++) {
        time += 0.005
        player.frame(
          { time, hz: n ? freq(n) : 0, rms: n ? 0.1 : 0, confidence: n ? 0.97 : 0 },
          c,
          model,
        )
      }
    },
  }
}
test('short breath, long break, duration preservation and singer priority', () => {
  const h = harness()
  for (const n of sequence.slice(0, 3)) h.feed(n, 0.3)
  h.feed(0, 0.23)
  assert.equal(h.replies.length, 0)
  for (const n of sequence.slice(3)) h.feed(n, 0.29)
  h.feed(0, 0.7)
  assert.deepEqual(
    h.replies[0].map((x) => x.n),
    sequence,
  )
  assert.ok(Math.abs(h.replies[0][3].t - 1.13) < 0.04)
  h.feed(66, 0.16)
  assert.deepEqual(h.events.slice(-2), ['interrupt', 66])
  assert.equal(segment(line.notes, 'ending').length, 3)
  assert.equal(segment(line.notes, 'half').length, 3)
})
test('live, classical, learning and professional modes do not fill by default', () => {
  for (const mode of ['live', 'classical', 'learn', 'pro']) {
    const h = harness(),
      c = { ...config, level: 1, mode }
    for (const n of sequence) h.feed(n, 0.12, c)
    h.feed(0, 1, c)
    assert.equal(h.replies.length, 0)
    assert.equal(h.events.length, mode === 'learn' ? 0 : 6)
  }
})
test('learn unseen call, evaluate, reload, recognize at another speed and pitch, apply teacher response', () => {
  const baseline = train([], 0)
  const taught = { ...line, answer: notes([60, 67, 64, 60]), verified: true }
  const candidate = train(add([], taught), 1)
  const report = compare(baseline, candidate, [taught])
  assert.equal(report.before.matches, 0)
  assert.equal(report.after.matches, 1)
  assert.ok(report.promote)
  const reload = JSON.parse(JSON.stringify(candidate))
  const h = harness()
  for (const n of sequence) h.feed(n + 4, 0.25, config, reload)
  h.feed(0, 0.75, config, reload)
  assert.ok(h.lines[0].match)
  assert.deepEqual(
    h.replies[0].map((x) => x.n),
    [64, 71, 68, 64],
  )
  assert.ok(h.replies[0][1].t < 0.32)
  assert.equal(recall(reload, { ...line, mode: 'bhajan' }), null)
  assert.ok(distance(line.notes, notes(sequence, 0.6)) < 1e-6)
  const rejected = { ...line, reject: true, verified: true }
  const corrected = train(add(candidate.examples, rejected), 2)
  assert.equal(corrected.examples.length, 1)
  assert.ok(compare(candidate, corrected, [rejected]).promote)
  assert.equal(add(corrected.examples, line).length, 1)
  const quiet = harness()
  for (const n of sequence) quiet.feed(n, 0.4, config, corrected)
  quiet.feed(0, 0.8, config, corrected)
  assert.equal(quiet.replies.length, 0)
  assert.equal(compare(corrected, baseline, [rejected]).promote, false)
  assert.deepEqual(answer(line, config, null), line.notes)
})
test('interval model predicts transposed continuations and endings only with evidence', () => {
  const model = train([line, line, line, line], 4)
  assert.equal(predict(model, [63, 67, 70]).next, 65)
  assert.equal(predict(model, sequence).next, 'end')
  assert.equal(predict(model, [41, 57]), undefined)
})
test('long continuous logical session keeps memory bounded', () => {
  const h = harness()
  for (let i = 0; i < 3600; i++) h.feed(sequence[i % 6], 0.5)
  assert.ok(h.player.memory.notes.length <= 96)
  assert.ok(h.player.memory.recent.length <= 64)
  assert.ok(h.player.memory.times.length <= 12)
})
test('PCM header, signed samples and format 0 MIDI', async () => {
  const bytes = new DataView(await wav([[[0.5, -1], [0, 0], 2]], 48000, 0).arrayBuffer())
  assert.equal(bytes.getUint32(24, true), 48000)
  assert.equal(bytes.getUint32(40, true), 4)
  assert.equal(bytes.getInt16(46, true), -32767)
  const data = new DataView(await midiFile(line.notes).arrayBuffer())
  assert.equal(data.getUint32(0), 0x4d546864)
  assert.equal(data.byteLength - 22, data.getUint32(18))
})

test('intermittent harmonics and consonants do not cut a sung line into taps', () => {
  const events = [],
    lines = []
  let time = 0
  const player = new Accompanist({
    play(n) {
      events.push(n)
    },
    off() {
      events.push('off')
    },
    expression() {},
    onset() {},
    cancel() {},
    reply() {},
    line(x) {
      lines.push(x)
    },
  })
  const send = (n, frames, rms = 0.034, confidence = 0.91) => {
    for (let k = 0; k < frames; k++) {
      time += 0.005
      player.frame(
        { time, hz: n ? freq(n) : 0, rms, confidence },
        { ...config, mode: 'live', level: 0 },
      )
    }
  }
  send(52, 32)
  for (let i = 0; i < 6; i++) {
    send(76, 7)
    send(52, 5)
  }
  send(0, 18, 0.015, 0)
  send(54, 50)
  send(0, 150, 0, 0)
  assert.deepEqual(events, [52, 54, 'off'])
  assert.deepEqual(
    lines[0].notes.map((x) => x.n),
    [52, 54],
  )
  const [a, b] = lines[0].notes
  assert.ok(Math.abs(a.t + a.d - b.t) < 0.001)
})

test('group singing follows the swara across registers and answers in the selected octave', () => {
  const h = harness()
  const group = { ...config, group: true, sa: 57 }
  for (const n of [57, 61, 64, 59]) {
    for (let j = 0; j < 16; j++) h.feed(n + ((j % 3) - 1) * 12, 0.015, group)
  }
  h.feed(0, 0.8, group)
  const expected = [57, 61, 64, 59]
  assert.deepEqual(h.events, expected)
  assert.deepEqual(
    h.replies[0].map((x) => x.n),
    expected,
  )
  const taught = { notes: notes(), answer: notes([48, 76, 79]) }
  assert.deepEqual(
    answer(line, group, taught).map((x) => x.n),
    [60, 64, 67],
  )
})

test('new attacks after silence need confirmation, then react to the singer’s volume', () => {
  const tracker = new Tracker()
  const send = (time, rms, hz = freq(60)) =>
    tracker.track({ time, rms, hz, confidence: 0.98 }, config)
  assert.equal(send(0, 0.009), null)
  const quiet = send(0.01, 0.009)
  assert.ok(quiet.v > 0.3)
  let louder
  for (let i = 2; i <= 15; i++) louder = send(i * 0.01, 0.095)
  const soft = send(0.16, 0.009)
  assert.ok(louder.v > quiet.v * 1.6 && soft.v < louder.v && soft.v > quiet.v)
  send(0.28, 0, 0)
  assert.equal(send(0.3, 0.02), null)
  assert.equal(send(0.31, 0.02).n, 60)
})

test('robot listens silently, preserves octave, rests and dynamics, and yields to singing', () => {
  const h = harness()
  const c = { ...config, mode: 'robot', group: true, sa: 60, part: 'half' }
  h.feed(52, 0.3, c)
  h.feed(0, 0.2, c)
  h.feed(64, 0.45, c)
  h.feed(0, 0.4, c)
  assert.deepEqual(h.events, [])
  assert.equal(h.replies.length, 0)
  h.feed(0, 0.25, c)
  const [a, b] = h.replies[0]
  assert.deepEqual(h.replies[0].map(x => x.n), [52, 64])
  assert.ok(Math.abs(b.t - a.t - 0.5) < 0.03)
  assert.ok(Math.abs(a.d - 0.3) < 0.03 && Math.abs(b.d - 0.45) < 0.03)
  assert.deepEqual(h.replies[0], h.lines[0].x.notes)
  h.feed(62, 0.25, c)
  assert.deepEqual(h.events, ['interrupt'])
  h.feed(0, 0.7, c)
  assert.deepEqual(h.replies[1].map(x => x.n), [62])
})

test('live sangat follows quick steps without waiting for a phrase or answering twice', () => {
  const h = harness()
  const c = { ...config, mode: 'sangat' }
  h.feed(60, 0.08, c)
  h.feed(62, 0.015, c)
  assert.deepEqual(h.events, [60, 62])
  h.feed(62, 0.07, c)
  h.feed(64, 0.08, c)
  h.feed(65, 0.08, c)
  h.feed(0, 0.8, c)
  assert.deepEqual(h.events, [60, 62, 64, 65])
  assert.equal(h.replies.length, 0)
})
