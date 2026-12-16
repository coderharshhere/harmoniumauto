export function tone(hz, rate = 48000, seconds = 0.05, noise = 0.012, weak = false, seed = 827) {
  return Float32Array.from({ length: Math.floor(seconds * rate) }, (_, i) => {
    const x = (2 * Math.PI * hz * i) / rate
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return (
      (weak ? 0.028 : 0.16) * Math.sin(x) +
      0.1 * Math.sin(2 * x) +
      0.05 * Math.sin(3 * x) +
      noise * (seed / 2147483648 - 1)
    )
  })
}
