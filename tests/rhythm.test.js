import test from 'node:test'
import assert from 'node:assert/strict'
import { Rhythm } from '../audio/rhythm.js'

test('all tracks share phase across late joins, tempo changes and a stalled tab', () => {
  const ctx = { currentTime: 0, createGain: () => ({connect() {}, gain: {setTargetAtTime() {}}}) }
  const hits = []
  const r = new Rhythm(ctx, null, () => {})
  r.strike = (_, t, name, bol, i) => hits.push([name, Number(t.toFixed(3)), i])
  const c = { running: true, bpm: 120, taal: 'Dadra', tracks: {
    tabla: {on:true, speed:1}, dholak: {on:false, speed:1},
    manjira: {on:true, speed:2}, click: {on:true, speed:0.5},
  }}
  try {
    r.update(c)
    ctx.currentTime = 0.21
    c.tracks.dholak.on = true
    r.update(c)
    assert.equal(hits.at(-1)[0], 'manjira')
    ctx.currentTime = 0.45
    c.bpm = 100
    r.update(c)
    assert.deepEqual(hits.slice(-3), [['tabla',0.51,1],['dholak',0.51,1],['manjira',0.51,2]])
    ctx.currentTime = 3.46
    r.tick()
    assert.deepEqual(hits.slice(-4).map(x => x[1]), [3.51,3.51,3.51,3.51])
    assert.equal(hits.at(-4)[2], 0)
  } finally {
    r.update({...c, running:false})
  }
})
