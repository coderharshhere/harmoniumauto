import { add, compare, train, distance } from './model.js'
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open('harmonium-singers', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('profiles')
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
async function transaction(method, ...args) {
  const store = await db
  return new Promise((resolve, reject) => {
    const tx = store.transaction('profiles', 'readwrite')
    const request = tx.objectStore('profiles')[method](...args)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
const validNotes = (a) =>
  Array.isArray(a) &&
  a.length >= 1 &&
  a.length <= 96 &&
  a.every(
    (x, i) =>
      Number.isInteger(x.n) &&
      x.n >= 36 &&
      x.n <= 86 &&
      Number.isFinite(x.t) &&
      x.t >= 0 &&
      (!i || x.t >= a[i - 1].t) &&
      Number.isFinite(x.d) &&
      x.d > 0 &&
      x.d <= 120 &&
      Number.isFinite(x.v) &&
      x.v >= 0 &&
      x.v <= 1,
  )
function check(line) {
  if (
    !validNotes(line.notes) ||
    line.notes.length < 2 ||
    (line.answer && !validNotes(line.answer)) ||
    !['live', 'pro', 'ramayan', 'bhajan', 'classical', 'learn', 'manual'].includes(line.mode) ||
    (line.breaths &&
      (!Array.isArray(line.breaths) ||
        line.breaths.length > 16 ||
        line.breaths.some((v) => !Number.isFinite(v) || v < 0 || v > 3))) ||
    (line.sa != null && (!Number.isInteger(line.sa) || line.sa < 36 || line.sa > 72)) ||
    (line.bpm != null && (!Number.isFinite(line.bpm) || line.bpm < 0 || line.bpm > 300))
  )
    throw Error('Invalid melody or timing')
  return line
}
function blank() {
  return { model: train([], 0), examples: [], sessions: 0 }
}
async function run({ op, id, line, session, data, prefs }) {
  if (op === 'list') return postMessage({ names: await transaction('getAllKeys') })
  if (op === 'delete') {
    await transaction('delete', id)
    return postMessage({ id, state: blank() })
  }
  let state = op === 'reset' ? blank() : (await transaction('get', id)) || blank()
  if (op === 'start' && state.session !== session) {
    state.sessions++
    state.session = session
  }
  if (op === 'prefs') state.prefs = prefs
  if (op === 'rollback' && state.previous) {
    state.model = state.previous
    state.previous = null
    state.examples = state.model.examples
    state.report = null
    state.updated = state.previousUpdated
  }
  if (op === 'import') {
    if (!Array.isArray(data.examples) || data.examples.length > 128 || !data.examples.length)
      throw Error('Invalid profile')
    const examples = data.examples.map(check)
    const imported = train(examples, (state.serial || 0) + 1)
    const report = compare(train([], 0), imported, examples)
    if (!report.promote) throw Error('Profile did not meet the quality gate')
    state.examples = examples
    state.previous = state.model
    state.previousUpdated = state.updated
    state.model = imported
    state.serial = imported.version
    state.report = report
    state.updated = Date.now()
  }
  if (op === 'learn') {
    check(line)
    if (line.verified && validNotes(line.replaces)) {
      state.examples = state.examples.filter(
        (x) => x.mode !== line.mode || distance(line.replaces, x.notes) > 0.32,
      )
    }
    delete line.replaces
    if (state.examples.length >= 128 && !add(state.examples, line).includes(line))
      throw Error('Training archive full or protected by a correction')
    state.examples = add(state.examples, line)
  }
  if (op === 'learn') {
    const candidate = train(state.examples, (state.serial || 0) + 1)
    state.report = compare(state.model, candidate, state.examples)
    if (state.report.promote) {
      state.previous = state.model
      state.previousUpdated = state.updated
      state.serial = candidate.version
      state.model = candidate
      state.updated = Date.now()
    }
  }
  if (op !== 'load') await transaction('put', state, id)
  postMessage({ id, state })
}
let queue = Promise.resolve()
onmessage = ({ data }) => {
  queue = queue.then(() => run(data)).catch((e) => postMessage({ id: data.id, error: e.message }))
}
