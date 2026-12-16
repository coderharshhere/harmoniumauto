import {
  BLACK_KEY_INDICES,
  KEY_LABELS_MAP,
  RAAG_NOTES,
  NOTE_NAMES,
  name,
  pc,
  SARGAM_NAMES,
  SARGAM_HINDI,
} from './music.js'
import { taals } from '../audio/rhythm.js'
export const $ = (id) => document.getElementById(id)
export const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true'
export const set = (id, on) => $(id).setAttribute('aria-pressed', String(!!on))
export const toggle = (id) => {
  set(id, !pressed(id))
  return pressed(id)
}
export const val = (id) => $(id).value
export const num = (id) =>
  Math.max(+($(id).min || -Infinity), Math.min(+($(id).max || Infinity), Number(val(id))))
export const tr = (en, hi) => (document.documentElement.lang === 'hi' ? hi : en)
export const swara = (n) => tr(SARGAM_NAMES, SARGAM_HINDI)[pc(n - num('sa'))]
export const key = (n) => $('key' + n)
export function el(tag, text, parent) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (parent) parent.append(node)
  return node
}
let timer
export function notice(text, ms = 3500) {
  clearTimeout(timer)
  $('notice').textContent = text
  $('notice').hidden = false
  timer = setTimeout(() => ($('notice').hidden = true), ms)
}
const icons = {
  piano: 'M2 5h20v14H2zM7 5v8m5-8v8m5-8v8M9 13v6m6-6v6',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  record: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  phrases: 'M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4',
  rhythm: 'M3 8a9 4 0 1 0 18 0 9 4 0 1 0-18 0v8c0 5 18 5 18 0V8M6 12l3 7 3-7 3 7 3-7',
  practice: 'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10-1-5-1-10 1zM12 6v13',
  learning: 'M3 10l9-5 9 5-9 5zM6 12v5q6 4 12 0v-5M21 10v7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
}
export const tracks = ['tabla', 'dholak', 'manjira', 'click']
export function setup() {
  for (let n = 36; n <= 72; n++) $('sa').add(new Option(name(n), n, false, n === 60))
  NOTE_NAMES.forEach((s, i) => $('root').add(new Option(s, 60 + i)))
  for (const r in RAAG_NOTES)
    $('raag').add(new Option(r === 'none' ? 'All notes' : r[0].toUpperCase() + r.slice(1), r))
  for (const t in taals) $('taal').add(new Option(t))
  for (const [id, en, hi, icon] of [
    ['phrases', 'Phrases', 'स्वर लिपि'],
    ['sound', 'Accompaniment', 'संगत', 'settings'],
    ['rhythm', 'Rhythm', 'ताल'],
    ['practice', 'Practice', 'रियाज़'],
    ['learning', 'Self-learning', 'प्रशिक्षण'],
    ['recording', 'Recorder', 'रिकॉर्डिंग', 'record'],
    ['prefs', 'Settings', 'सेटिंग', 'settings'],
  ]) {
    const btn = el('button', null, $('tabs'))
    btn.dataset.panel = id
    btn.dataset.icon = icon || id
    el('span', en, btn).dataset.hi = hi
    btn.onclick = () => panel(id)
  }
  for (const node of document.querySelectorAll('[data-icon]')) {
    node.insertAdjacentHTML(
      'afterbegin',
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
        icons[node.dataset.icon] +
        '"/></svg>',
    )
  }
  for (const [id, label, hi] of [
    ['bass', 'Bass', 'मंद्र'],
    ['male', 'Male', 'मध्य'],
    ['female', 'Female', 'तार'],
    ['Sa', 'Sa', 'सा'],
    ['Pa', 'Pa', 'प'],
    ['Ma', 'Ma', 'म'],
  ]) {
    const btn = el('button', label, $(id === label ? 'drones' : 'reeds'))
    btn.id = id
    btn.className = 'pull'
    btn.dataset.hi = hi
    set(id, id === 'male' || id === 'female')
  }
  let white = 0
  for (let n = 48; n <= 84; n++) {
    const btn = el('button', null, $('keyboard'))
    btn.id = 'key' + n
    btn.dataset.n = n
    btn.setAttribute('aria-label', name(n))
    const black = BLACK_KEY_INDICES.includes(n % 12)
    btn.className = 'key ' + (black ? 'black' : 'white')
    if (black) btn.style.left = (100 * white) / 22 + '%'
    else white++
  }
  for (const id of tracks) {
    const row = el('div', null, $('tracks'))
    row.className = 'track'
    row.innerHTML =
      '<button class="switch" id="' +
      id +
      '" aria-pressed="' +
      (id === 'tabla') +
      '">' +
      (id === 'click' ? 'Metronome' : id[0].toUpperCase() + id.slice(1)) +
      '</button><label>Volume<input id="' +
      id +
      'Vol" type="range" value="38"></label><label>Rate<select id="' +
      id +
      'Speed"><option value="0.5">½×</option><option selected value="1">1×</option><option value="2">2×</option></select></label>'
    $(id).dataset.hi = { tabla: 'तबला', dholak: 'ढोलक', manjira: 'मंजीरा', click: 'मेट्रोनोम' }[id]
    row.querySelector('label').dataset.hi = 'आवाज़'
    row.querySelector('label:last-child').dataset.hi = 'गति'
  }
  panel('phrases')
  labels()
  const scroll = $('keyScroll')
  function pan() {
    const length = scroll.scrollWidth - scroll.clientWidth
    $('scrollKeys').hidden = length <= 0
    scroll.scrollLeft = (length * num('scrollKeys')) / 100
  }
  $('scrollKeys').oninput = pan
  scroll.onscroll = () => {
    const length = scroll.scrollWidth - scroll.clientWidth
    if (length > 0) $('scrollKeys').value = (100 * scroll.scrollLeft) / length
  }
  window.addEventListener('resize', pan)
  pan()
}
export function panel(id, scroll = false) {
  for (const node of document.querySelectorAll('.panel')) node.hidden = node.id !== id
  for (const btn of $('tabs').children) btn.setAttribute('aria-pressed', btn.dataset.panel === id)
  if (scroll) $('tabs').scrollIntoView({ block: 'start', behavior: 'smooth' })
}
export function labels() {
  for (let n = 48; n <= 84; n++) {
    const s = pc(n - num('sa')),
      k = key(n),
      shortcut = KEY_LABELS_MAP[n - 60]
    const i = $('labels').selectedIndex
    k.replaceChildren()
    if (i < 3) el('span', shortcut, k)
    k.append([SARGAM_NAMES[s], SARGAM_HINDI[s], name(n), shortcut, ''][i])
    k.classList.toggle('dim', !!RAAG_NOTES[val('raag')] && !RAAG_NOTES[val('raag')].includes(s))
  }
}
export function language() {
  const lang = tr('hi', 'en')
  document.documentElement.lang = lang
  for (const n of document.querySelectorAll('[data-hi]')) {
    const target = Array.from(n.childNodes).find((x) => x.nodeType === 3 && x.textContent.trim())
    if (!target) continue
    n.dataset.en ??= target.textContent
    target.textContent = tr(n.dataset.en, n.dataset.hi)
  }
  $('lang').textContent = tr('हिंदी', 'EN')
  $('labels').selectedIndex = tr(0, 1)
  labels()
}
export function scope(analyser) {
  const canvas = $('wave'),
    g = canvas.getContext('2d')
  const data = new Uint8Array(512)
  let prev = 0
  function draw(t) {
    requestAnimationFrame(draw)
    if (t - prev < ($('eco').checked ? 75 : 30)) return
    prev = t
    const a = analyser(),
      spectrum = $('spectrum').checked
    if (a) spectrum ? a.getByteFrequencyData(data) : a.getByteTimeDomainData(data)
    else data.fill(spectrum ? 0 : 128)
    g.clearRect(0, 0, 700, 140)
    g.strokeStyle = '#71d3b3'
    g.lineWidth = 3
    g.beginPath()
    for (let i = 0; i < 512; i++) {
      const x = (i * 700) / 512
      if (spectrum) {
        g.moveTo(x, 140)
        g.lineTo(x, 140 - data[i] / 2)
      } else g.lineTo(x, 70 + (data[i] - 128) * 0.85)
    }
    g.stroke()
  }
  draw(100)
}
