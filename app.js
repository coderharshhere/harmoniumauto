import { HarmoniumSynth } from './audio/synth.js'
import { Input } from './audio/input.js'
import { Rhythm } from './audio/rhythm.js'
import { Accompanist } from './ai/accompanist.js'
import { cue, openGuide } from './studio/help.js'
import { pulse, tonic, answer } from './ai/phrases.js'
import { KEY_MAP, fold, name, freq, midi, contour, RAAG_NOTES, pc } from './studio/music.js'
import {
  setup,
  $,
  tr,
  val,
  num,
  pressed,
  set,
  toggle,
  swara,
  labels,
  language,
  tracks,
  scope,
  el,
  key,
  panel,
  notice,
} from './studio/ui.js'
import { Practice } from './studio/practice.js'
import { Profile, apply, snapshot } from './studio/profile.js'
import { record, download, midiFile } from './studio/record.js'

setup()
let ctx,
  synth,
  rhythm,
  input,
  beat,
  calibration,
  noiseFloor = 0,
  retry,
  manualTimer
let trans = 0,
  autoKey,
  playing,
  manual = [],
  history = [],
  overrideUntil = 0,
  lastPaint = 0
let stopRecording, recordTimer, recordStart, reason
const down = new Map(),
  sustained = new Set(),
  drones = ['Sa', 'Pa', 'Ma']
const profile = new Profile((stats) => {
  if (!$('group').checked && $('autoSa').checked && Number.isFinite(stats.sa)) changeSa(stats.sa)
  if (stats.tempo) $('bpm').value = stats.tempo
  sync()
})
const practice = new Practice(replay, () => {
  $('mode').value = 'learn'
  changeMode()
})
const player = new Accompanist({
  cancel: () => {
    if (playing?.reply) cancel()
  },
  play(n, v) {
    const connected = autoKey != null
    if (connected) key(autoKey).classList.remove('ai')
    autoKey = fold(n)
    if (!down.size) reveal(autoKey)
    // Fold the visual key only. A melody crossing B2–C3 must not drop an octave.
    if (!connected || !synth.join('live', pitch(n + 12 * num('oct')), v)) {
      if (connected) release('live', 0.06 + 0.115 * synth.flow)
      sound(n, 'live', v, connected)
    }
    key(autoKey).classList.add('ai')
  },
  off: autoOff,
  bend: (offset) => synth.bendLive(offset),
  expression: (v) => synth.express('live', v),
  onset(x, p) {
    practice.input(x)
    if (!p && beat && $('sync').checked && x.time - beat.at < 3) return
    if (p && $('sync').checked) rhythm?.align(p.at, p.bpm)
    if (p?.bpm !== beat?.bpm) {
      beat = p
      updateRhythm()
    } else beat = p
    if (
      val('mode') === 'bhajan' &&
      $('bhajanSa').checked &&
      !profile.stage &&
      !synth.activeDrones.has('bhajan')
    )
      synth.toggleDrone('bhajan', pitch(num('sa') + trans))
  },
  line(line, match, playback) {
    if (synth.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
    if (!$('group').checked && $('autoSa').checked && line.sa != null) {
      changeSa(line.sa)
      $('autoSa').checked = false
      notice('Sa · ' + name(line.sa))
    }
    if (profile.stage) {
      for (const x of line.notes) profile.add(x, false)
      return
    }
    reason = match?.reject
      ? tr(
          'Reply muted by your profile. Pause local learning to hear it.',
          'प्रोफ़ाइल में जवाब बंद है। सुनने के लिए सीखना रोकें।',
        )
      : !playback && ['ramayan', 'bhajan'].includes(line.mode) && line.notes.length < num('minimum')
        ? tr(
            'Line too short. Sing ' + num('minimum') + ' notes before pausing.',
            'विराम से पहले ' + num('minimum') + ' स्वर गाएँ।',
          )
        : null
    remember({ ...line, known: !!match, playback })
    const corrections = line.notes.some((x) => x.override != null)
    if (corrections) {
      const notes = line.notes.map((x) => ({ ...x, n: x.override ?? x.n }))
      profile.learn({ ...line, notes, verified: true, replaces: line.notes })
    } else profile.learn(line)
  },
  reply: (notes, times) => {
    if (!profile.stage) replay(notes, times, true)
  },
})
const gate = () => Math.max(noiseFloor, 0.024 * 10 ** (-num('sens') / 67))
const now = () => ctx?.currentTime || 0
const pitch = (n) => freq(n, num('tune'))
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })
    synth = new HarmoniumSynth(ctx)
    rhythm = new Rhythm(ctx, synth.mix, (i, bol, t, count) => {
      if (pressed('tan') && count % 2 === 0) synth.tanBeat(count / 2, t)
      setTimeout(
        () => {
          if (pressed('run')) $('beat').textContent = i + 1 + ' · ' + bol
        },
        Math.max(0, (t - now()) * 1000),
      )
    })
    sync()
  }
  if (ctx.state === 'suspended') ctx.resume().catch((e) => notice(e.message))
}
function reveal(n) {
  const el = key(n),
    scroll = $('keyScroll')
  if (scroll.scrollWidth <= scroll.clientWidth) return
  const r = el.getBoundingClientRect(),
    b = scroll.getBoundingClientRect()
  if (r.left < b.left || r.right > b.right) scroll.scrollLeft += r.left - b.left - b.width / 2
}
function sound(n, id, v, connected = false) {
  synth.noteOn(pitch(n + 12 * num('oct')), id, v, false, connected)
  $('folds').parentElement.classList.add('playing')
}
function release(id, seconds = 0.05) {
  synth?.noteOff(id, seconds)
  if (!synth?.activeNotes.size) $('folds').parentElement.classList.remove('playing')
}
function autoOff() {
  if (autoKey != null) key(autoKey).classList.remove('ai')
  autoKey = null
  release(
    'live',
    0.065 + (['live', 'sangat'].includes(val('mode')) && !$('group').checked ? 0.072 : 0.255) * (synth?.flow || 0),
  )
}
function cancel() {
  if (!playing) return
  clearTimeout(playing.timer)
  for (const [id, n] of playing.keys) {
    release(id, 0.028)
    key(n).classList.remove('ai')
  }
  playing = null
  status()
}
function replay(notes, times = 1, reply = false) {
  if (!notes.length) return
  audio()
  cancel()
  if (reply) player.release()
  else player.stop()
  const events = []
  const start = notes[0].t
  const duration = Math.max(...notes.map((x) => x.t + x.d)) - start + 0.24
  // Keep a single reed sounding across short neighboring steps. Chords
  // and rests still receive independent note-on and note-off events.
  for (let r = 0; r < times; r++) {
    let previousId
    notes.forEach((x, i) => {
      const t = x.t - start + r * duration,
        id = 'play-' + r + '-' + i
      const next = notes[i + 1],
        previous = notes[i - 1]
      const connected = previous && Math.abs(x.t - previous.t - previous.d) < 0.08
      const gap = next ? next.t - x.t - x.d : Infinity
      const tail = gap < 0.085 ? 0.065 + 0.115 * synth.flow : 0.095 + 0.27 * synth.flow
      const joinNext =
        next && gap >= -0.003 && gap < 0.07 && Math.abs(next.n - x.n) <= 3 && next.n !== x.n
      const voiceId = previousId || id
      events.push({ t, x, id: voiceId, connected, join: !!previousId })
      if (!joinNext) events.push({ t: t + x.d, id: voiceId, x, off: true, tail })
      previousId = joinNext ? voiceId : null
    })
  }
  events.sort((a, b) => a.t - b.t)
  const run = (playing = { reply, keys: new Map() })
  const origin = now()
  function tick() {
    if (playing !== run) return
    const elapsed = now() - origin
    while (events.length && events[0].t <= elapsed + 0.003) {
      const { x, id, off, tail, connected, join } = events.shift(),
        n = fold(x.n)
      if (off) {
        release(id, tail)
        run.keys.delete(id)
        key(n).classList.remove('ai')
      } else if (!reply || !down.size) {
        const scale = reply ? 0.76 : 1
        const curve = Array.isArray(x.dynamics)
          ? x.dynamics
              .slice(0, 24)
              .filter(
                (p) =>
                  Array.isArray(p) &&
                  p.length === 2 &&
                  p.every((y) => Number.isFinite(y) && y >= 0 && y <= 1),
              )
          : []
        const velocity = (curve[0]?.[1] ?? x.v) * scale
        if (join && run.keys.has(id)) key(run.keys.get(id)).classList.remove('ai')
        if (!join || !synth.join(id, pitch(x.n + 12 * num('oct')), velocity)) {
          if (join) release(id, 0.08)
          sound(x.n, id, velocity, connected)
        }
        for (const [fraction, v] of curve) synth.express(id, v * scale, x.d * fraction)
        reveal(n)
        run.keys.set(id, n)
        key(n).classList.add('ai')
      }
    }
    if (events.length) run.timer = setTimeout(tick, Math.max(4, (events[0].t - elapsed) * 1000))
    else cancel()
  }
  status()
  tick()
}
function config() {
  return {
    mode: val('mode'),
    tuning: num('tune'),
    threshold: num('threshold') / 100,
    correct: $('correct').checked,
    group: $('group').checked && !['manual', 'learn', 'robot'].includes(val('mode')),
    gate: gate(),
    level: $('level').selectedIndex,
    sa: num('sa'),
    pause: num('pause') / 1000,
    part: val('part'),
    repeats: num('repeats'),
    minNotes: num('minimum'),
    override: !!(
      down.size ||
      sustained.size ||
      now() < overrideUntil ||
      (playing && !playing.reply) ||
      profile.stage
    ),
  }
}
function updateCue(frame, c) {
  cue({
    player,
    input,
    playing,
    frame,
    gate: c?.gate,
    calibration,
    override: c?.override,
    reason,
    teaching: profile.stage,
    practicing: practice.active,
  })
  const robot = ['robot', 'sangat'].includes(val('mode'))
  $('robot').setAttribute('aria-pressed', String(val('mode') === 'sangat'))
  for (const id of ['level', 'part', 'minimum']) $(id).disabled = robot
  $('groupControl').hidden = ['manual', 'learn', 'robot'].includes(val('mode'))
  $('example').hidden = !!input || !!profile.stage
  if (!input)
    $('example').textContent = playing ? tr('Stop playback', 'रोकें') : tr('Hear example', 'धुन सुनें')
}
function status() {
  updateCue()
  const live = !!input?.source
  $('status').classList.toggle('live', live)
  $('status').textContent = playing
    ? tr('Playing phrase', 'धुन जारी')
    : live
      ? tr('Listening', 'सुन रहा है')
      : input
        ? tr('Connecting…', 'जुड़ रहा है')
        : tr('Mic off', 'माइक बंद')
  $('micText').textContent = input
    ? tr('Stop mic', 'माइक बंद करें')
    : val('mode') === 'manual'
      ? tr('Stop sound', 'ध्वनि रोकें')
      : tr('Enable mic', 'माइक चालू करें')
  $('mic').classList.toggle('active', !!input)
}
function clearMeters() {
  for (const id of ['note', 'pitch', 'confidence', 'tempo', 'delay']) $(id).textContent = '—'
  $('swara').textContent = ''
  $('meter').value = 0
}
function frame(f) {
  if (!input || f.queue > 150) {
    player.release()
    if (playing?.reply) cancel()
    return
  }
  if (calibration) {
    calibrate(f)
    return
  }
  if (playing && !playing.reply) {
    // Never label the app's own manual playback as a singer example.
    return
  }
  const c = config()
  if (c.mode !== 'robot' && !c.override && player.next?.next === 'end' && player.next.confidence >= 0.8)
    c.pause = Math.max(0.28, c.pause * 0.88)
  const x = player.frame(f, c, profile.model)
  if (x) reason = null
  if (
    !c.group &&
    x &&
    x.confidence > 0.92 &&
    $('autoSa').checked &&
    player.memory.recent.length >= 8
  ) {
    const root = tonic(player.memory.recent)
    if (root != null) {
      changeSa(root)
      $('autoSa').checked = false
      notice('Sa · ' + name(root))
    }
  }
  if (beat && f.time - beat.at > 3) {
    beat = null
    updateRhythm()
  }
  if (f.time - lastPaint < 0.055) return
  lastPaint = f.time
  updateCue(f, c)
  const m = player.memory
  const detected = !f.echo && f.hz ? midi(f.hz, c.tuning) : null,
    n = c.group ? player.live : (x?.n ?? (detected ? Math.round(detected) : null))
  $('note').textContent = n == null ? '—' : name(n)
  $('swara').textContent = n == null ? '' : swara(n)
  $('pitch').textContent = detected ? f.hz.toFixed(1) : '—'
  $('confidence').textContent = f.echo ? '—' : Math.round(f.confidence * 100) + '%'
  $('meter').value = f.echo ? 0 : f.confidence
  $('tempo').textContent = beat?.bpm ?? '—'
  const buffers = (ctx.baseLatency || 0) + (ctx.outputLatency || 0) + (input.settings.latency || 0)
  $('delay').textContent = Math.round(f.window + (f.queue || 0) + 1000 * buffers)
  const cents =
    detected == null || n == null
      ? '—'
      : Math.round((detected - (c.group ? Math.round(detected) : n)) * 100) + '¢'
  $('diag').textContent = [
    input.node ? 'AudioWorklet' : 'Analyser fallback',
    'Tuner ' + cents,
    'Window ' + f.window.toFixed(1) + ' ms',
    'Queue ' + (f.queue == null ? 'unavailable' : f.queue.toFixed(1) + ' ms'),
    'Reported buffers ' + Math.round(buffers * 1000) + ' ms',
    'AEC ' + (input.settings.echoCancellation ?? 'unknown'),
    f.echo ? tr('Speaker echo filtered', 'गूँज हटाई गई') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const next = player.next
  const allowed = RAAG_NOTES[val('raag')]
  const compatible = !allowed || next?.next === 'end' || allowed.includes(pc(next?.next - c.sa))
  const hint =
    compatible && next?.confidence >= 0.75
      ? (next.next === 'end' ? 'End' : swara(next.next)) +
        ' ' +
        Math.round(next.confidence * 100) +
        '% model confidence'
      : ''
  $('guide').textContent = [
    m.style,
    contour(m.notes, c.sa, val('raag')),
    hint,
    m.notes
      .slice(-14)
      .map((x) => swara(x.n))
      .join(' '),
  ]
    .filter(Boolean)
    .join(' · ')
}
async function devices() {
  if (!navigator.mediaDevices?.enumerateDevices) return
  const all = await navigator.mediaDevices.enumerateDevices()
  const prev = val('device')
  $('device').length = 1
  for (const d of all)
    if (d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
      $('device').add(new Option(d.label || 'Input ' + $('device').length, d.deviceId))
  if (Array.from($('device').options).some((o) => o.value === prev)) $('device').value = prev
}
async function start(attempt = 0) {
  audio()
  clearTimeout(retry)
  const source = (input = new Input(ctx, frame, () => {
    if (input !== source) return
    stop()
    notice('Input disconnected · reconnecting')
    $('device').value = ''
    retry = setTimeout(() => start(1), 750)
  }))
  status()
  try {
    await source.start({
      reference: synth.limiter,
      device: val('device'),
      phones: $('phones').checked,
      noise: $('noise').checked,
      gate: gate(),
      eco: $('eco').checked,
    })
    if (source !== input) return
    status()
    devices().catch(() => {})
  } catch (e) {
    if (source !== input) return
    stop()
    if (attempt && attempt < 4 && e.name !== 'NotAllowedError')
      retry = setTimeout(() => start(attempt + 1), 1500)
    else notice('Microphone · ' + e.message, 7000)
  }
}
function stop() {
  reason = null
  clearTimeout(retry)
  if (stopRecording && $('voice').checked) finishRecording()
  input?.stop()
  input = null
  beat = calibration = null
  if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  player.stop()
  clearMeters()
  updateRhythm()
  status()
  $('diag').textContent = ''
  $('guide').textContent = ''
}
function calibrate(f) {
  const s = calibration,
    t = f.time - s.start
  if (t < 1.5) s.noise.push(f.rms)
  else if (t < 4.8) {
    if (!s.prompted) {
      s.prompted = true
      notice(tr('Sing a steady Sa', 'सा गाएँ'), 3200)
    }
    if (t > 2 && f.confidence > 0.9) s.notes.push(midi(f.hz, num('tune')))
  } else {
    noiseFloor = Math.min(
      0.018,
      2.5 * (s.noise.sort((a, b) => a - b)[Math.floor(0.9 * s.noise.length)] || 0),
    )
    input.configure(gate(), $('eco').checked)
    const median = s.notes.sort((a, b) => a - b)[s.notes.length >> 1]
    const ok =
      s.notes.length > 18 &&
      s.notes.filter((x) => Math.abs(x - median) < 0.4).length > s.notes.length * 0.7
    if (ok) {
      changeSa(Math.round(median))
      $('autoSa').checked = false
    }
    notice(ok ? 'Calibrated · Sa ' + name(num('sa')) : 'Noise set · no stable Sa, try again')
    calibration = null
  }
}
function changeSa(n) {
  while (n > 72) n -= 12
  while (n < 36) n += 12
  $('sa').value = n
  labels()
  tuneDrones()
  renderHistory()
  practice.show()
}
function tuneDrones() {
  if (!synth) return
  for (const [i, id] of [...drones, 'bhajan'].entries()) {
    const on = id === 'bhajan' ? synth.activeDrones.has(id) : pressed(id)
    if (synth.activeDrones.has(id)) synth.toggleDrone(id)
    if (on) synth.toggleDrone(id, pitch(num('sa') + [0, 7, 5, 0][i] + trans))
  }
  if (pressed('tan')) tanpura()
}
function tanpura() {
  if (!pressed('tan')) return synth?.stopTanpura()
  const n = val('root') === 'sa' ? 60 + pc(num('sa') + trans) : num('root')
  synth.startTanpura(pitch(n), val('pair'), num('tanVol') / 100, pressed('run'))
}
function updateRhythm() {
  const bpm = $('sync').checked ? beat?.bpm : num('bpm')
  $('beat').textContent = pressed('run') && !bpm ? 'Waiting for pulse' : ''
  rhythm?.update({
    running: pressed('run'),
    taal: val('taal'),
    bpm,
    tracks: Object.fromEntries(
      tracks.map((id) => [
        id,
        { on: pressed(id), volume: num(id + 'Vol') / 100, speed: num(id + 'Speed') },
      ]),
    ),
  })
}
function sync() {
  $('volVal').textContent = val('vol') + '%'
  $('trans').textContent = (trans > 0 ? '+' : '') + trans
  input?.configure(gate(), $('eco').checked)
  if (!synth) return
  if (val('tone') === 'acoustic' && !synth.ready)
    synth.loadSamples().then((ok) => {
      if (!ok) {
        $('tone').value = 'studio'
        synth.profile = 'studio'
        notice('Sample unavailable · using modeled reeds')
      }
    })
  synth.flow = num('flow') / 100
  synth.profile = val('tone')
  synth.spread = num('spread')
  synth.setVolume(num('vol') / 100)
  synth.setTranspose(trans)
  synth.setBellowsPressure(num('air') / 100)
  synth.setCoupler(pressed('coupler'))
  for (const id of ['bass', 'male', 'female']) synth.setStop(id, pressed(id))
  synth.reverbGain.gain.setTargetAtTime(num('room') / 100, now(), 0.03)
  synth.setTanpuraVolume(num('tanVol') / 100)
}
let rhythmBeforeSangat
function changeMode() {
  reason = null
  const mode = val('mode')
  if (mode === 'sangat' && !rhythmBeforeSangat) {
    rhythmBeforeSangat = { run: pressed('run'), sync: $('sync').checked }
    set('run', true)
    $('sync').checked = true
  } else if (mode !== 'sangat' && rhythmBeforeSangat) {
    set('run', rhythmBeforeSangat.run)
    $('sync').checked = rhythmBeforeSangat.sync
    rhythmBeforeSangat = null
  }
  if (pressed('tan')) tanpura()
  beat = null
  updateRhythm()
  player.stop()
  practice.stop()
  profile.cancel()
  if (mode === 'manual') stop()
  if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  $('level').selectedIndex = {
    live: 0,
    robot: 0,
    sangat: 0,
    pro: 2,
    ramayan: 4,
    bhajan: 1,
    classical: 1,
    learn: 0,
    manual: 0,
  }[mode]
  $('part').value = mode === 'bhajan' ? 'half' : 'full'
  if (mode === 'learn') panel('practice')
  if (mode !== 'classical' && val('raag') !== 'none') $('raag').value = 'none'
  if (mode === 'classical') {
    panel('sound')
    if (val('raag') === 'none') $('raag').value = 'yaman'
  }
  labels()
  status()
}
function manualOn(id, n, v = 0.82) {
  if (down.has(id) || n < 48 || n > 84) return
  audio()
  cancel()
  player.release()
  clearTimeout(manualTimer)
  if (sustained.has(id)) {
    release(id)
    sustained.delete(id)
  }
  const x = { n, t: now(), v, confidence: 1 }
  down.set(id, x)
  sound(n, id, v)
  key(n).classList.add('on')
  practice.input({ n, pitch: n, time: x.t })
  if (!input) {
    $('note').textContent = name(n)
    $('swara').textContent = swara(n)
    $('pitch').textContent = pitch(n + trans + 12 * num('oct')).toFixed(1)
  }
  // Only an intentional single-key override of a voiced note is a correction.
  if (input && profile.model && !profile.stage && player.memory.current && down.size === 1) {
    const current = player.memory.current
    if (current.confidence >= 0.9 && Math.abs(n - current.n) <= 12) current.override = n
  }
}
function manualOff(id) {
  const x = down.get(id)
  if (!x) return
  x.d = Math.max(0.035, now() - x.t)
  down.delete(id)
  if (pressed('sustain')) sustained.add(id)
  else release(id, 0.075 + 0.22 * synth.flow)
  if (!Array.from(down.values()).some((y) => y.n === x.n)) key(x.n).classList.remove('on')
  overrideUntil = now() + 0.095
  if (!profile.stage) {
    manual.push(x)
    if (manual.length >= 96) flushManual()
  }
  profile.add(x, true)
  if (!down.size) {
    if (!input) clearMeters()
    manualTimer = setTimeout(flushManual, num('pause'))
  }
}
function flushManual() {
  clearTimeout(manualTimer)
  if (!manual.length) return
  const notes = manual.sort((a, b) => a.t - b.t).slice(-96)
  remember({ mode: 'manual', notes, sa: num('sa'), bpm: pulse(notes.map((x) => x.t))?.bpm })
  manual = []
}
function lift() {
  for (const id of sustained) release(id, 0.1)
  sustained.clear()
  set('sustain', false)
}
function panic() {
  if (rhythmBeforeSangat) rhythmBeforeSangat.run = false
  stop()
  for (const id of down.keys()) manualOff(id)
  lift()
  flushManual()
  synth?.allNotesOff()
  synth?.stopAllDrones()
  synth?.stopTanpura()
  for (const id of [...drones, 'run', 'tan']) set(id, false)
  updateRhythm()
  practice.stop()
  profile.cancel()
  if (stopRecording) finishRecording()
  for (const a of document.querySelectorAll('audio')) a.pause()
}
function remember(line) {
  const t = line.notes[0].t
  line.notes = line.notes.map((x) => ({ ...x, t: x.t - t }))
  history.unshift(line)
  history.length = Math.min(32, history.length)
  renderHistory()
}
function renderHistory() {
  const box = $('history')
  box.replaceChildren()
  if (!history.length)
    el(
      'p',
      tr(
        'Sing or play a line, then pause to see its Sargam here.',
        'गाएँ या बजाएँ और कुछ देर रुकें। यहाँ सरगम दिखाई देगी।',
      ),
      box,
    )
  for (const line of history) {
    const row = el('div', null, box)
    row.className = 'row'
    const caption = el('div', null, row)
    caption.className = 'line'
    caption.textContent = line.notes.map((x) => swara(x.n)).join('  ')
    el(
      'small',
      [
        line.mode,
        line.known ? 'Recognized' : '',
        line.bpm ? line.bpm + ' BPM' : '',
        line.sa != null ? 'Sa ' + name(line.sa) : '',
      ]
        .filter(Boolean)
        .join(' · '),
      caption,
    )
    const btn = (text, fn) => {
      el('button', text, row).onclick = fn
    }
    btn(tr('Replay', 'सुनें'), () => replay(line.notes))
    btn('MIDI', () => download(midiFile(line.notes), 'phrase.mid'))
    if (pressed('learn') && line.notes.length >= 2) {
      btn('Correct', () => {
        const s = prompt(
          'Correct MIDI notes (C4 = 60), separated by spaces',
          line.notes.map((x) => x.n).join(' '),
        )
        if (!s) return
        const notes = s.trim().split(/\s+/).map(Number)
        if (
          notes.length !== line.notes.length ||
          notes.some((n) => !Number.isInteger(n) || n < 38 || n > 81)
        )
          return notice('Check length and range (38–81)')
        const corrected = line.notes.map((x, i) => ({ ...x, n: notes[i] }))
        profile.learn({
          mode: line.mode,
          sa: line.sa,
          notes: corrected,
          verified: true,
          replaces: line.notes,
        })
        line.notes = corrected
        line.playback = null
        renderHistory()
      })
      if (line.playback)
        for (const reject of [false, true])
          btn(reject ? 'Reject fill' : 'Accept fill', () => {
            profile.learn({
              notes: line.notes,
              mode: line.mode,
              sa: line.sa,
              reject,
              answer: reject ? null : line.playback,
              verified: true,
            })
            line.playback = null
            renderHistory()
          })
    }
  }
}
function finishRecording() {
  if (typeof stopRecording !== 'function') return
  stopRecording()
  stopRecording = null
  clearInterval(recordTimer)
  $('record').textContent = tr('Record', 'रिकॉर्ड करें')
  $('voice').disabled = false
  for (const id of ['recordTab', 'record']) $(id).classList.remove('hot')
}
async function startRecording() {
  if (stopRecording) return finishRecording()
  if ($('voice').checked && !input?.source) return notice('Enable the microphone first')
  audio()
  const mic = $('voice').checked ? input.source : null
  $('record').disabled = true
  try {
    stopRecording = await record(ctx, synth.limiter, mic, (instrument, vocal) => {
      const box = $('takes')
      for (const a of box.querySelectorAll('audio')) URL.revokeObjectURL(a.src)
      box.replaceChildren()
      for (const [label, blob] of [
        ['Instrument', instrument],
        ['Voice', vocal],
      ])
        if (blob) {
          const row = el('div', null, box)
          row.className = 'row'
          const a = el('audio', null, row)
          a.controls = true
          a.src = URL.createObjectURL(blob)
          const link = el('a', label + ' WAV', row)
          link.href = a.src
          link.download = label + '.wav'
        }
    })
    recordStart = now()
    $('voice').disabled = true
    $('record').textContent = tr('Stop', 'रोकें')
    for (const id of ['recordTab', 'record']) $(id).classList.add('hot')
    recordTimer = setInterval(() => {
      $('elapsed').textContent = Math.floor(now() - recordStart) + ' s'
      if (now() - recordStart >= 600) finishRecording()
    }, 250)
  } catch (e) {
    notice('Recording requires AudioWorklet · ' + e.message)
  } finally {
    $('record').disabled = false
  }
}
$('record').onclick = startRecording
$('midi').onclick = async () => {
  audio()
  try {
    const access = await navigator.requestMIDIAccess()
    const connect = () => {
      $('midi').classList.toggle('connected', access.inputs.size > 0)
      for (const port of access.inputs.values())
        port.onmidimessage = ({ data: [cmd, n, v] }) => {
          const id = 'midi-' + port.id + '-' + (cmd & 15) + '-' + n
          if ((cmd & 240) === 144 && v) manualOn(id, n, v / 127)
          if ((cmd & 240) === 128 || ((cmd & 240) === 144 && !v)) manualOff(id)
          if ((cmd & 240) === 176 && n === 64) {
            if (v >= 64) set('sustain', true)
            else lift()
          }
        }
    }
    access.onstatechange = (e) => {
      if (e.port.state === 'disconnected')
        for (const id of down.keys()) if (id.startsWith('midi-' + e.port.id + '-')) manualOff(id)
      connect()
    }
    connect()
    notice(access.inputs.size + ' MIDI inputs')
  } catch (e) {
    notice('MIDI unavailable · ' + e.message)
  }
}
const pointers = new Set()
function pointer(e) {
  const id = 'point' + e.pointerId
  const n = Number(document.elementFromPoint(e.clientX, e.clientY)?.closest('.key')?.dataset.n)
  if (down.get(id)?.n !== n) {
    manualOff(id)
    if (n) manualOn(id, n)
  }
}
$('keyboard').onpointerdown = (e) => {
  e.preventDefault()
  pointers.add(e.pointerId)
  $('keyboard').setPointerCapture(e.pointerId)
  pointer(e)
}
$('keyboard').onpointermove = (e) => {
  if (pointers.has(e.pointerId)) pointer(e)
}
$('keyboard').onlostpointercapture = (e) => {
  pointers.delete(e.pointerId)
  manualOff('point' + e.pointerId)
}
$('keyboard').onclick = (e) => {
  const n = Number(e.target.closest('.key')?.dataset.n)
  if (e.detail === 0 && n) {
    manualOn('access' + n, n)
    setTimeout(() => manualOff('access' + n), 400)
  }
}
window.addEventListener('keydown', (e) => {
  if ($('help').open) return
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'Escape') return panic()
  if (e.target.matches('input,select,textarea,audio')) return
  const k = e.key.toLowerCase()
  if (k === ' ' && !e.target.matches('button')) {
    e.preventDefault()
    $('mic').click()
  }
  if (k.charCodeAt(0) === 96) $('coupler').click()
  if (Object.hasOwn(KEY_MAP, k)) {
    e.preventDefault()
    manualOn(e.code, 60 + KEY_MAP[k])
  }
})
window.addEventListener('keyup', (e) => manualOff(e.code))
window.addEventListener('blur', () => {
  for (const id of down.keys()) manualOff(id)
  lift()
})
window.addEventListener('pagehide', panic)
$('mic').onclick = () => {
  if (val('mode') === 'manual') return panic()
  if (input) return stop()
  cancel()
  start()
}
$('how').onclick = openGuide
$('closeHelp').onclick = () => $('help').close()
$('example').onclick = () => {
  if (playing) return cancel()
  if (input) return
  const c = config(),
    root = c.sa
  // Let the air rise and fall across a whole line. Give the turn
  // near Pa a little space and let the final Sa settle.
  let t = 0
  const notes = [
    [0, 0.43, 0.38, 0.66],
    [2, 0.19, 0.66, 0.73],
    [4, 0.39, 0.73, 0.69],
    [5, 0.15, 0.69, 0.8],
    [7, 0.53, 0.8, 0.61],
    [4, 0.27, 0.61, 0.59],
    [2, 0.19, 0.59, 0.55],
    [0, 0.71, 0.55, 0.19],
  ].map(([step, d, start, end]) => {
    const note = {
      n: root + step,
      t,
      d,
      v: start,
      dynamics: [
        [0, start],
        [0.25, (start + end) / 2],
        [0.65, end],
      ],
    }
    t += d
    return note
  })
  if (['ramayan', 'bhajan', 'robot'].includes(c.mode)) {
    const offset = notes.at(-1).t + notes.at(-1).d + c.pause
    const reply = c.mode === 'robot' ? notes.slice() : answer({ notes }, c, null)
    const stride = reply.at(-1).t + reply.at(-1).d + 0.24
    for (let i = 0; i < c.repeats; i++)
      notes.push(...reply.map((x) => ({ ...x, t: x.t + offset + i * stride })))
    notice(tr('Example · Listen for the pause and reply.', 'उदाहरण · विराम के बाद संगत सुनें।'))
  }
  replay(notes)
}

let previousMode = 'live'
$('robot').onclick = () => {
  const active = val('mode') === 'sangat'
  if (!active) previousMode = val('mode')
  $('mode').value = active ? previousMode : 'sangat'
  changeMode()
}
$('mode').onchange = changeMode
$('autoSa').onchange = () => {
  if ($('autoSa').checked && $('group').checked) {
    $('group').checked = false
    resetPhrase()
    if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  }
}
$('group').onchange = () => {
  resetPhrase()
  if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  if ($('group').checked) {
    $('autoSa').checked = false
    notice(
      tr(
        'Group singing · Choose Sa to set the lowest note.',
        'समूह गायन · सबसे नीचे का स्वर चुनने के लिए सा सेट करें।',
      ),
    )
  }
  updateCue()
}
$('sa').onchange = () => {
  if ($('group').checked) {
    resetPhrase()
    if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  }
  $('autoSa').checked = false
  changeSa(num('sa'))
}
$('labels').onchange = labels
$('raag').onchange = () => {
  labels()
  const a = RAAG_NOTES[val('raag')]
  $('guide').textContent = a ? a.map((x) => swara(x + num('sa'))).join(' · ') : ''
}
$('lang').onclick = () => {
  language()
  status()
  renderHistory()
  profile.render()
  practice.show()
}
$('recordTab').onclick = () => panel('recording', true)
$('settings').onclick = () => {
  panel('prefs', true)
  devices().catch(() => {})
}
for (const id of [
  'sustain',
  'coupler',
  'bass',
  'male',
  'female',
  ...drones,
  'tan',
  'run',
  ...tracks,
])
  $(id).onclick = () => {
    audio()
    if (id === 'sustain' && pressed(id)) return lift()
    toggle(id)
    updateCue()
    if (drones.includes(id)) tuneDrones()
    else if (id === 'tan') tanpura()
    else if (id === 'run') {
      if (pressed('tan')) tanpura()
      updateRhythm()
    }
    else if (tracks.includes(id)) updateRhythm()
    else sync()
  }
for (const id of ['plus', 'minus'])
  $(id).onclick = () => {
    trans = Math.max(-12, Math.min(12, trans + (id === 'plus' ? 1 : -1)))
    sync()
    tuneDrones()
  }
for (const id of ['pair', 'root']) $(id).onchange = tanpura
for (const id of ['device', 'phones', 'noise'])
  $(id).onchange = () => {
    noiseFloor = 0
    if (input) {
      stop()
      start()
    }
  }
$('bhajanSa').onchange = () => {
  if (synth?.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
}
$('calibrate').onclick = () => {
  if (!input?.source) return notice('Enable the microphone first')
  if (synth.activeDrones.has('bhajan')) synth.toggleDrone('bhajan')
  player.stop()
  calibration = { start: now(), noise: [], notes: [] }
  updateCue()
  notice(tr('Stay quiet for 1.5 seconds', 'डेढ़ सेकंड शांत रहें'), 1500)
}
$('rhythm').oninput = updateRhythm
$('storePreset').onclick = () => {
  try {
    localStorage.harmoniumTone = JSON.stringify(snapshot())
    notice('Preset saved')
  } catch {
    notice('Storage unavailable')
  }
}
$('recallPreset').onclick = () => {
  try {
    apply(JSON.parse(localStorage.harmoniumTone))
    sync()
    tuneDrones()
    notice('Preset applied')
  } catch {
    notice('No preset saved')
  }
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'sens') noiseFloor = 0
  if (e.target.matches('input,select') && e.target.id !== 'scrollKeys') sync()
})
document.addEventListener('change', (e) => {
  if (e.target.matches('input[type=number]')) e.target.value = num(e.target.id)
  if (e.target.matches('#tone,#tune')) tuneDrones()
  if (e.target.closest('#sound,.extras,.controls')) {
    reason = null
    updateCue()
    profile.savePrefs()
  }
})
// A profile boundary must not collect notes from before consent.
function resetPhrase() {
  player.stop()
  beat = null
  updateRhythm()
  renderHistory()
}
for (const id of ['teach', 'abort', 'begin', 'lesson'])
  $(id).addEventListener(id === 'lesson' ? 'change' : 'click', () => updateCue())
$('learn').addEventListener('click', resetPhrase)
$('singer').addEventListener('input', resetPhrase)
$('delete').addEventListener('click', resetPhrase)
$('reset').addEventListener('click', resetPhrase)

$('save').onclick = () => {
  flushManual()
  download(
    new Blob(
      [JSON.stringify({ history, sa: num('sa'), mode: val('mode'), settings: snapshot() })],
      { type: 'application/json' },
    ),
    'harmonium-session.json',
  )
}
$('load').onclick = () => $('sessionFile').click()
$('sessionFile').onchange = async (e) => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    if (f.size > 3000000) throw Error()
    const data = JSON.parse(await f.text())
    if (
      !Number.isInteger(data.sa) ||
      data.sa < 36 ||
      data.sa > 72 ||
      !Array.from($('mode').options).some((o) => o.value === data.mode) ||
      !Array.isArray(data.history) ||
      data.history.length > 32
    )
      throw Error()
    for (const line of data.history) {
      if (
        !Array.isArray(line.notes) ||
        !line.notes.length ||
        line.notes.length > 96 ||
        line.notes.some(
          (x) =>
            !Number.isInteger(x.n) ||
            x.n < 24 ||
            x.n > 96 ||
            ![x.t, x.d, x.v].every(Number.isFinite) ||
            x.t < 0 ||
            x.t > 3600 ||
            x.d <= 0 ||
            x.d > 600 ||
            x.v < 0 ||
            x.v > 1,
        )
      )
        throw Error()
      line.playback = null
    }
    panic()
    history = data.history
    $('mode').value = data.mode
    changeMode()
    apply(data.settings)
    changeSa(data.sa)
    sync()
  } catch {
    notice('Invalid session')
  }
}
sync()
status()
renderHistory()
scope(() => input?.analyser || synth?.analyser)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn)
