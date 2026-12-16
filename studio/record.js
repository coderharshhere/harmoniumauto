export function wav(parts, rate, track) {
  const size = parts.reduce((n, x) => n + x[2], 0) * 2
  const data = new DataView(new ArrayBuffer(size + 44))
  const tag = (i, str) => [...str].forEach((s, j) => data.setUint8(i + j, s.charCodeAt(0)))
  const u32 = (i, n) => data.setUint32(i, n, true)
  const u16 = (i, n) => data.setUint16(i, n, true)
  tag(0, 'RIFF')
  u32(4, size + 36)
  tag(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, 1)
  u32(24, rate)
  u32(28, rate * 2)
  u16(32, 2)
  u16(34, 16)
  tag(36, 'data')
  u32(40, size)
  let offset = 44
  for (const p of parts)
    for (let i = 0; i < p[2]; i++, offset += 2)
      data.setInt16(offset, Math.max(-1, Math.min(1, p[track][i])) * 32767, true)
  return new Blob([data], { type: 'audio/wav' })
}
export async function record(ctx, bus, mic, done) {
  await (ctx.captureModule ??= ctx.audioWorklet.addModule('audio/capture.js'))
  const node = new AudioWorkletNode(ctx, 'capture', {
    numberOfInputs: 2,
    channelCount: 1,
    channelCountMode: 'explicit',
  })
  const chunks = []
  bus.connect(node, 0, 0)
  mic?.connect(node, 0, 1)
  node.connect(ctx.destination)
  node.port.onmessage = ({ data }) => {
    if (data) return chunks.push(data)
    bus.disconnect(node)
    mic?.disconnect(node)
    node.disconnect()
    node.port.close()
    done(wav(chunks, ctx.sampleRate, 0), mic && wav(chunks, ctx.sampleRate, 1))
    chunks.length = 0
  }
  return () => node.port.postMessage('stop')
}
export function midiFile(notes) {
  const out = [],
    events = []
  const word = (x) => [(x >> 8) & 255, x & 255]
  const vlq = (n) => {
    const a = [n & 127]
    while ((n >>= 7)) a.unshift(128 | (n & 127))
    return a
  }
  for (const x of notes) {
    events.push(
      [Math.round(x.t * 960), 144, x.n, Math.max(1, Math.round(x.v * 127))],
      [Math.round((x.t + x.d) * 960), 128, x.n, 0],
    )
  }
  let last = 0
  for (const [time, ...event] of events.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    out.push(...vlq(time - last), ...event)
    last = time
  }
  out.push(0, 255, 47, 0)
  return new Blob(
    [
      new Uint8Array([
        77,
        84,
        104,
        100,
        0,
        0,
        0,
        6,
        0,
        0,
        0,
        1,
        ...word(480),
        77,
        84,
        114,
        107,
        ...word(out.length >> 16),
        ...word(out.length),
        ...out,
      ]),
    ],
    { type: 'audio/midi' },
  )
}
export function download(blob, file) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
