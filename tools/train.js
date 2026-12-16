// Offline, explicit training from user-owned profile exports. No microphone or network.
import { readFileSync, writeFileSync } from 'node:fs'
import { train, renderProbe, evaluate, add } from '../ai/model.js'
const [training, validation, output, augment] = process.argv.slice(2)
if (!output || training === validation) {
  console.error('Usage: node tools/train.js train.json holdout.json candidate.json [--augment]')
  process.exit(1)
}
const read = (path) => {
  const { examples } = JSON.parse(readFileSync(path, 'utf8'))
  if (
    !Array.isArray(examples) ||
    !examples.length ||
    examples.some((x) => !Array.isArray(x.notes) || x.notes.length < 2 || x.notes.length > 96)
  )
    throw Error('Expected a nonempty singer export')
  return examples
}
const source = read(training),
  held = read(validation)
const examples = source.reduce(add, [])
const baseline = train([], 0)
const probes = held.map(renderProbe)
const measure = (items) => {
  const start = process.cpuUsage()
  const model = train(items, 1)
  const metrics = evaluate(model, probes)
  const cpu = process.cpuUsage(start)
  return {
    ...metrics,
    cpuMs: (cpu.user + cpu.system) / 1000,
    rssMB: process.memoryUsage().rss / 1e6,
  }
}
const before = evaluate(baseline, probes)
if (augment === '--augment') {
  for (const [i, line] of source.entries()) {
    if (!line.verified || line.answer || line.reject || examples.length >= 128) continue
    const probe = renderProbe(line, i + 1)
    if (probe.octave || probe.line.notes.some((x, k) => x.n !== line.notes[k].n + probe.shift))
      continue
    examples.push({ ...probe.line, synthetic: true, verified: false })
  }
}
const after = measure(examples)
console.table({ before, after })
if (
  after.matches <= before.matches ||
  after.wrong > before.wrong ||
  after.paused < before.paused ||
  after.perLine >= 5 ||
  after.octaves ||
  after.correct !== after.total
) {
  console.error('Candidate failed holdout gate. No export.')
  process.exitCode = 1
} else {
  writeFileSync(output, JSON.stringify({ examples }), { flag: 'wx' })
}
