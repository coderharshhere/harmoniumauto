import { $, el, val, num, pressed, set, notice, tr } from './ui.js'
import { name } from './music.js'
import { download } from './record.js'
const session = crypto.randomUUID?.() || String(Math.random())
const id = () => val('singer').trim() || 'Guest'
const options = [
  'level',
  'part',
  'repeats',
  'pause',
  'minimum',
  'tone',
  'spread',
  'tune',
  'room',
  'flow',
  'air',
  'vol',
]
export function snapshot() {
  return Object.fromEntries(options.map((k) => [k, val(k)]))
}
export function apply(values) {
  for (const k of options)
    if (typeof values?.[k] === 'string') {
      const node = $(k),
        old = node.value
      node.value = values[k]
      if (!node.value || !node.validity.valid) node.value = old
    }
}
export class Profile {
  constructor(refresh) {
    this.refresh = refresh
    this.worker = new Worker('ai/learner.js', { type: 'module' })
    this.worker.onmessage = ({ data }) => {
      if (data.names) {
        $('singers').replaceChildren(...data.names.map((s) => new Option(s)))
        return
      }
      if (data.id !== id()) return
      if (data.error) {
        if (this.loading) {
          this.loading = false
          set('learn', false)
          this.render()
        }
        notice(data.error)
        return
      }
      this.state = data.state
      this.render()
      if (this.loading && pressed('learn')) {
        this.loading = false
        apply(this.state.prefs)
        this.refresh(this.model.stats)
      }
    }
    this.worker.onerror = () => {
      set('learn', false)
      this.render()
      notice('Learning worker unavailable')
    }
    $('singer').oninput = () => {
      set('learn', false)
      this.cancel()
      this.state = null
      this.render()
    }
    $('singer').onchange = () => this.send('load')
    $('learn').onclick = () => {
      if (pressed('learn')) {
        set('learn', false)
        this.cancel()
        this.render()
        return
      }
      this.loading = true
      set('learn', true)
      this.send('start')
      this.send('list')
    }
    for (const op of ['delete', 'reset', 'rollback'])
      $(op).onclick = () => {
        if (!confirm(op + ' · ' + id() + '?')) return
        this.cancel()
        if (op !== 'rollback') set('learn', false)
        this.send(op)
        this.send('list')
      }
    $('export').onclick = () =>
      download(
        new Blob([JSON.stringify({ examples: this.state.examples })], { type: 'application/json' }),
        'singer.json',
      )
    $('import').onclick = () => $('profileFile').click()
    $('profileFile').onchange = async (e) => {
      const file = e.target.files[0]
      e.target.value = ''
      if (!file || !pressed('learn')) return
      try {
        if (file.size > 3000000) throw Error('Profile too large')
        const singer = id(),
          data = JSON.parse(await file.text())
        if (
          pressed('learn') &&
          singer === id() &&
          confirm('Replace training examples for ' + id() + '?')
        )
          this.send('import', { data })
      } catch (err) {
        notice(err.message)
      }
    }
    $('teach').onclick = () => this.teach()
    $('abort').onclick = () => this.cancel()
    this.cancel()
    this.render()
    this.send('list')
    this.send('load')
  }
  get model() {
    return pressed('learn') ? this.state?.model : null
  }
  send(op, payload = {}) {
    this.worker.postMessage({ id: id(), session, op, ...payload })
  }
  savePrefs() {
    if (pressed('learn')) this.send('prefs', { prefs: snapshot() })
  }
  learn(line) {
    if (!pressed('learn') || line.notes.length < 2 || this.stage) return
    if (
      !line.verified &&
      line.notes.some((x) => x.confidence < 0.9 || x.d < 0.045 || x.n < 36 || x.n > 84)
    )
      return
    this.send('learn', { line })
  }
  cancel() {
    this.stage = 0
    this.take = []
    this.example = null
    $('take').textContent = ''
    $('teach').textContent = tr('Start example', 'उदाहरण शुरू करें')
    $('abort').disabled = true
  }
  add(x, manual) {
    if (!this.stage || (!manual && this.stage === 2) || this.take.length >= 96) return
    if (this.take.length && x.t < this.take.at(-1).t) return
    this.take.push({ ...x })
    $('take').textContent = this.take.map((x) => name(x.n)).join(' ')
  }
  teach() {
    if (!pressed('learn')) return notice('Enable local learning first')
    if (!this.stage) {
      this.stage = 1
      $('abort').disabled = false
      $('teach').textContent = 'Next · play response'
    } else if (this.stage === 1) {
      if (this.take.length < 2) return notice('Complete two or more notes first')
      this.stage = 2
      this.example = this.take
      this.take = []
      $('take').textContent = ''
      $('teach').textContent = 'Save pair'
    } else {
      if (!this.take.length) return notice('Play the response first')
      const normalize = (a) => a.map((x) => ({ ...x, t: x.t - a[0].t }))
      const line = {
        mode: val('mode'),
        notes: normalize(this.example),
        answer: normalize(this.take),
        verified: true,
        sa: num('sa'),
      }
      this.cancel()
      this.learn(line)
    }
  }
  render() {
    const s = this.state,
      m = s?.model,
      d = $('dashboard')
    d.replaceChildren()
    $('export').disabled = !s?.examples.length
    $('import').disabled = !pressed('learn')
    $('rollback').disabled = !s?.previous
    el(
      'p',
      [
        pressed('learn') ? tr('Learning', 'सक्रिय') : tr('Paused', 'रुका हुआ'),
        (s?.sessions || 0) + ' sessions',
        (s?.examples.filter((x) => x.verified).length || 0) + ' verified examples',
        (m?.examples.length || 0) + ' active phrases',
        'v' + (m?.version || 0),
        s?.updated ? new Date(s.updated).toLocaleString() : 'No promotions',
      ].join(' · '),
      d,
    )
    if (m?.examples.length) {
      const a = m.stats
      el(
        'p',
        'Range ' +
          a.range.map(name).join(' – ') +
          ' · Sa ' +
          (Number.isFinite(a.sa) ? name(a.sa) : '—') +
          ' · ' +
          (a.tempo || '—') +
          ' BPM · ' +
          Object.keys(a.style).join(', '),
        d,
      )
    }
    if (!s?.report) return
    el(
      'p',
      'Generated renditions of stored examples · ' +
        (s.report.promote ? 'Promoted' : 'Retained previous model'),
      d,
    )
    const table = el('table', null, d)
    for (const [label, r] of [
      ['Model'],
      ['Before', s.report.before],
      ['Candidate', s.report.after],
    ]) {
      const row = el('tr', null, table)
      for (const value of r
        ? [
            label,
            r.correct + '/' + r.total,
            r.octaves,
            r.matches + '/' + r.answers,
            r.paused + '/' + r.answers,
            r.wrong + '/' + r.predictions,
            r.ms.toFixed(2),
          ]
        : [
            label,
            'Pitch notes',
            'Octave errors',
            'Matches',
            'Reply labels',
            'Wrong / predicted',
            'Eval ms',
          ])
        el(r ? 'td' : 'th', value, row)
    }
  }
}
