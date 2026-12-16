import { Pitch } from './pitch.js'
import { midi, freq } from '../studio/music.js'

export const duration = (a) => a.at(-1).t + a.at(-1).d - a[0].t
export function distance(a, b) {
  if (!a.length || a.length !== b.length) return Infinity
  const shift = a[0].n - b[0].n,
    rate = duration(a) / duration(b)
  let cost = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i].n - b[i].n !== shift) return Infinity
    cost += Math.abs(Math.log(a[i].d / (b[i].d * rate)))
    cost += Math.abs(a[i].t - a[0].t - (b[i].t - b[0].t) * rate) / duration(a)
  }
  return cost / a.length
}
export function recall(model, line) {
  let match = null,
    best = 0.32
  for (const example of model.examples) {
    if (example.mode !== line.mode) continue
    const d = distance(example.notes, line.notes)
    if (d <= best) {
      best = d
      match = example
    }
  }
  return match
}
const contexts = (a) =>
  [1, 2, 3]
    .filter((k) => a.length > k)
    .map((k) =>
      a
        .slice(-k)
        .map((n, i) => n - a.at(i - k - 1))
        .join(','),
    )
export function train(examples, version) {
  const calibration = {},
    table = Object.create(null),
    stats = { sa: {}, tempo: [], range: [127, 0], cents: {}, style: {}, breath: [], modes: {} }
  for (const line of examples) {
    const seq = []
    if (line.sa != null) stats.sa[line.sa] = (stats.sa[line.sa] || 0) + 1
    if (line.bpm) stats.tempo.push(line.bpm)
    if (line.breaths) stats.breath.push(...line.breaths)
    stats.modes[line.mode] = (stats.modes[line.mode] || 0) + 1
    for (const x of [...line.notes, null]) {
      const target = x ? x.n - seq.at(-1) : 'end'
      // Prequential calibration: score the outcome before adding it.
      const prior = predict({ table }, seq)
      if (prior) {
        const bin = (calibration[Math.floor(prior.raw * 10)] ??= { hits: 0, count: 0 })
        bin.hits += +(prior.next === (x ? x.n : 'end'))
        bin.count++
      }
      for (const key of contexts(seq)) {
        const counts = (table[key] ??= {})
        counts[target] = (counts[target] || 0) + 1
      }
      if (!x) continue
      seq.push(x.n)
      stats.range = [Math.min(stats.range[0], x.n), Math.max(stats.range[1], x.n)]
      if (x.style) stats.style[x.style] = (stats.style[x.style] || 0) + 1
      if (x.cents != null) (stats.cents[x.n % 12] ??= []).push(x.cents)
    }
  }
  const median = (a) => a.sort((a, b) => a - b)[a.length >> 1] || 0
  stats.tempo = median(stats.tempo)
  stats.breath = median(stats.breath)
  stats.sa = Number(Object.keys(stats.sa).sort((a, b) => stats.sa[b] - stats.sa[a])[0])
  for (const k in stats.cents) stats.cents[k] = median(stats.cents[k])
  return { examples, table, stats, version, calibration }
}
export function predict(model, seq) {
  for (const key of contexts(seq).reverse()) {
    const counts = model.table[key]
    if (!counts) continue
    const [target, hits] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
    const total = Object.values(counts).reduce((a, b) => a + b)
    // Beta(1,1) posterior for winner vs all other outcomes. Never drives a key.
    const raw = (hits + 1) / (total + 2)
    const bin = model.calibration?.[Math.floor(raw * 10)]
    const confidence = bin ? (bin.hits + raw * 8) / (bin.count + 8) : raw
    return { next: target === 'end' ? 'end' : seq.at(-1) + Number(target), confidence, total, raw }
  }
}
export function add(examples, line) {
  const list = examples.slice()
  const match = recall({ examples: list }, line)
  if (match && (match.answer || match.reject) && !line.verified) return list
  if (line.verified)
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].mode === line.mode && distance(list[i].notes, line.notes) <= 0.32)
        list.splice(i, 1)
    }
  if (list.length >= 128) {
    const i = list.findIndex(
      (x) =>
        !x.verified &&
        list.some((y) => x !== y && x.mode === y.mode && distance(x.notes, y.notes) < 0.32),
    )
    if (i < 0) return list
    list.splice(i, 1)
  }
  list.push(line)
  return list
}
// Fresh labeled waveform probes: pitch-shifted, tempo-scaled, never added to training.
// These measure invariance to new renditions, not generalization to unseen songs.
const probeCache = new Map()
export function renderProbe(line, index) {
  let shift = index % 2 ? 3 : -2
  const speed = index % 3 ? 1.21 : 0.78
  if (line.notes.some((x) => x.n + shift < 36 || x.n + shift > 86)) shift = 0
  let octave = 0
  const notes = line.notes.map((x, i) => {
    const n = x.n + shift
    const cacheKey = n + '-' + (i % 4)
    if (probeCache.has(cacheKey)) {
      const got = probeCache.get(cacheKey)
      octave += +(Math.abs(got - n) === 12)
      return { ...x, n: got, t: x.t * speed, d: x.d * speed }
    }
    const p = new Pitch(48000)
    p.feed(
      Float32Array.from({ length: 1536 }, (_, j) => {
        const a = (2 * Math.PI * freq(n) * j) / 48000
        return 0.2 * Math.sin(a) + 0.07 * Math.sin(2 * a) + 0.005 * Math.sin(j * ((i % 4) + 1))
      }),
    )
    const hz = p.read().hz
    const got = hz ? Math.round(midi(hz)) : -1
    probeCache.set(cacheKey, got)
    octave += +(Math.abs(got - n) === 12)
    return { ...x, n: got, t: x.t * speed, d: x.d * speed }
  })
  return { line: { mode: line.mode, notes }, expected: line, octave, shift }
}
export function evaluate(model, probes) {
  let matches = 0,
    total = 0,
    correct = 0,
    octaves = 0,
    wrong = 0,
    predictions = 0,
    paused = 0,
    answers = 0,
    hits = 0,
    brier = 0,
    decisions = 0
  const started = performance.now()
  for (const { line, expected, shift, octave } of probes) {
    const found = recall(model, line)
    if (found && distance(found.notes, expected.notes) <= 0.32) matches++
    octaves += octave
    // Standard pause policy echoes the call when no teacher answer exists.
    const reply = found?.answer || line.notes
    const anchor = found?.answer ? found.notes[0].n : line.notes[0].n
    const target = expected.answer || expected.notes
    if (
      expected.reject
        ? found?.reject
        : !found?.reject &&
          distance(reply, target) < 0.32 &&
          reply[0].n - anchor === target[0].n - expected.notes[0].n
    )
      paused++
    const seq = []
    for (let i = 0; i <= line.notes.length; i++) {
      const pred = predict(model, seq)
      const goal = line.notes[i]?.n ?? 'end'
      if (i >= 2) decisions++
      if (pred && pred.confidence >= 0.75) {
        predictions++
        if (pred.next !== goal) wrong++
        else hits++
        brier += (Number(pred.next === goal) - pred.confidence) ** 2
      }
      if (goal === 'end') break
      seq.push(goal)
      total++
      correct += +(goal === expected.notes[i].n + shift)
    }
    answers++
  }
  const ms = performance.now() - started
  return {
    total,
    correct,
    octaves,
    matches,
    answers,
    paused,
    wrong,
    predictions,
    hits,
    decisions,
    brier: predictions ? brier / predictions : null,
    ms,
    perLine: ms / Math.max(1, answers),
  }
}
export function compare(base, candidate, examples) {
  const probes = examples.map(renderProbe)
  // A new candidate must retain every curated answer, not just the average.
  const protectedAnswers = examples
    .filter((x) => x.verified)
    .every((x) => {
      const found = recall(candidate, x)
      return (
        found &&
        !!found.reject === !!x.reject &&
        (!x.answer ||
          (found.answer &&
            distance(found.answer, x.answer) < 0.32 &&
            found.answer[0].n - found.notes[0].n === x.answer[0].n - x.notes[0].n))
      )
    })
  const before = evaluate(base, probes),
    after = evaluate(candidate, probes)
  const safe =
    protectedAnswers &&
    after.correct === after.total &&
    !after.octaves &&
    after.matches >= before.matches &&
    after.paused >= before.paused &&
    after.wrong <= before.wrong &&
    after.hits >= before.hits &&
    after.perLine < 5 &&
    after.ms < 250
  const improved =
    after.matches > before.matches ||
    after.paused > before.paused ||
    after.hits > before.hits ||
    after.wrong < before.wrong
  return { before, after, promote: !!(safe && improved) }
}
