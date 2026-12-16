import { $, key, num, swara, tr } from './ui.js'
import { fold, pc } from './music.js'
const lessons = [
  [0, 2, 4, 5, 7, 9, 11, 12],
  [0, 2, 4, 2, 4, 5, 4, 5, 7, 5, 7, 9],
  [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0],
  [-1, 2, 4, 6, 9, 11, 12, 11, 9, 7, 6, 4, 2, 0],
]
const interval = () => 60 / num('speed')
export class Practice {
  constructor(play, mode) {
    $('demo').onclick = () => {
      this.stop()
      play(
        this.notes().map((n, i) => ({ n, v: 0.65, t: i * interval(), d: interval() * 0.82 })),
        1,
      )
    }
    $('begin').onclick = () => {
      if (this.active) return this.stop()
      mode()
      this.active = true
      this.i = 0
      this.points = 0
      this.last = null
      this.attempts = 0
      $('begin').textContent = tr('Stop practice', 'रोकें')
      this.show()
    }
    $('lesson').onchange = () => this.stop()
    this.show()
  }
  notes() {
    return lessons[$('lesson').selectedIndex].map((n) => fold(60 + pc(num('sa')) + n))
  }
  stop() {
    this.active = false
    $('begin').textContent = tr('Start practice', 'अभ्यास शुरू करें')
    this.show()
  }
  show(feedback = '') {
    document.querySelectorAll('.target').forEach((k) => k.classList.remove('target'))
    const notes = this.notes()
    if (this.active) {
      const target = key(notes[this.i])
      target.classList.add('target')
      const scroll = $('keyScroll')
      const box = target.getBoundingClientRect(),
        view = scroll.getBoundingClientRect()
      if (box.left < view.left || box.right > view.right)
        scroll.scrollLeft += box.left - view.left - view.width / 2
    }
    $('score').textContent =
      feedback +
      '  ' +
      notes
        .map((n, i) => (this.active && i === this.i ? '【' + swara(n) + '】' : swara(n)))
        .join('  ')
    try {
      $('progress').textContent =
        tr('Recent scores', 'हाल के अंक') +
        ' · ' +
        JSON.parse(localStorage.practice || '[]').join(' · ')
    } catch {}
  }
  input({ n, pitch, time }) {
    if (!this.active) return
    const notes = this.notes()
    this.attempts++
    if (pc(notes[this.i]) !== pc(n)) return this.show(tr('Try ', 'फिर गाएँ ') + swara(notes[this.i]))
    const delta = this.last == null ? 0 : time - this.last - interval()
    this.last = time
    const cents = Math.round(100 * (pitch - n))
    const rhythm = Math.abs(delta) < interval() * 0.22
    this.points += 0.5 + (rhythm ? 0.25 : 0) + (Math.abs(cents) < 25 ? 0.25 : 0)
    const feedback =
      (rhythm ? tr('On time', 'सही समय') : delta > 0 ? tr('Late', 'देर से') : tr('Early', 'जल्दी')) +
      ' · ' +
      cents +
      '¢'
    if (++this.i < notes.length) return this.show(feedback)
    const score = Math.round((100 * this.points) / this.attempts) + '%'
    try {
      localStorage.practice = JSON.stringify(
        [score, ...JSON.parse(localStorage.practice || '[]')].slice(0, 10),
      )
    } catch {}
    this.stop()
    this.show(tr('Score ', 'अंक ') + score)
  }
}
