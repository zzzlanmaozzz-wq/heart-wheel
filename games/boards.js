import { labels, shuffle } from '../game.js'
import { avatar } from '../icons.js'

const range = count => Array.from({ length: count }, (_, i) => i)
const finish = 30
const offsets = {4: 2, 9: -1, 13: 2, 17: -1, 24: 2, 27: -1}
const five = range(5)
const lines = [
  ...five.map(row => five.map(col => row * 5 + col)),
  ...five.map(col => five.map(row => row * 5 + col)),
  five.map(i => i * 6), five.map(i => 4 + i * 4)
]

// Keep each tile's topic stable when the heat changes, but only draw eligible cards.
function topicsFor(api, size) {
  const available = [...new Set(api.deck.map(card => card.topic))]
  const saved = api.state.topics || []
  const bag = []
  return range(size).map(index => {
    if (available.includes(saved[index])) return saved[index]
    if (!bag.length) bag.push(...shuffle(available))
    return bag.pop()
  })
}

export function mount(id, root, api) {
  if (!api.deck.length) {
    root.innerHTML = '<p class="bg-note">当前没有可用的题目，请调整主题或热度。</p>'
    return
  }
  if (id === 'board') board(root, api)
  else bingo(root, api)
}

function choose(api, topic) {
  return api.pick(api.deck.filter(card => card.topic === topic))
}

const dots = [[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]]
function die(n) {
  return '<span class="bg-die" aria-hidden="true">' + dots[n].map(i =>
    `<i style="grid-area:${Math.ceil(i/3)}/${(i-1)%3+1}"></i>`
  ).join('') + '</span>'
}

function board(root, api) {
  const {state: s, turn, icon, escape} = api
  s.positions ??= [1, 1]
  s.topics = topicsFor(api, finish)
  const names = api.names.map((name, i) => name || ['玩家一','玩家二'][i])
  const topic = n => s.topics[n - 1]
  const cell = n => {
    const row = Math.floor((n - 1) / 6)
    const col = (n - 1) % 6
    const dir = col === 5 ? 'up' : row % 2 ? 'left' : 'right'
    const start = n === 1, goal = n === finish, jump = offsets[n]
    const type = start ? 'home' : goal ? 'goal' : jump > 0 ? 'bonus' : jump ? 'back' : 'plain'
    const text = start ? '起点' : goal ? '终点' : jump ? (jump > 0 ? '+2' : '−1') : labels[topic(n)]
    const symbol = start ? 'love' : goal ? 'lead' : topic(n)
    return `<div class="bg-step bg-${type} bg-${dir}" style="grid-area:${5-row}/${row%2 ? 6-col : 1+col}"
        aria-label="第 ${n} 格，${text}" title="${n} · ${text}">
      <small>${n}</small>
      <span class="bg-face">${jump ? '' : icon(symbol)}<b>${text}</b></span>
      <span class="bg-pieces"></span>
    </div>`
  }
  const score = names.map((name, i) => `<div class="bg-score">${avatar(i)}
    <span>${escape(name)}</span><b>${s.positions[i]}</b><small>/ 30</small></div>`).join('')
  root.innerHTML = `<div class="bg-game bg-board">
    <div class="bg-stats">${score}</div>
    <div class="bg-track">${range(finish).map(i => cell(i+1)).join('')}</div>
    <p class="bg-note" role="status"></p>
    <button type="button" class="btn primary bg-roll"></button>
  </div>`
  const button = root.querySelector('.bg-roll')
  const cells = root.querySelectorAll('.bg-step')
  const note = root.querySelector('.bg-note')
  const scoreEl = root.querySelectorAll('.bg-score b')[turn]
  const exists = () => button.isConnected && root.contains(button)
  function move(pos) {
    cells.forEach((cell, i) => {
      const players = [0,1].filter(p => (p === turn ? pos : s.positions[p]) === i+1)
      const pieces = cell.querySelector('.bg-pieces')
      if (!players.length && !pieces.childElementCount) return
      pieces.innerHTML = players.map(avatar).join('')
      cell.classList.toggle('bg-occupied', !!players.length)
      cell.classList.toggle('bg-here', players.includes(turn))
    })
    scoreEl.textContent = pos
  }
  function status() {
    note.textContent = s.message || '先到终点获胜。+2 前进两格，−1 后退一格。'
    button.disabled = false
    button.innerHTML = die(s.die || 5) + (s.winner ? '查看结果' : s.pending ? '查看本格题目' : '掷骰子')
  }
  function reveal() {
    const card = api.deck.find(c => c.id === s.pending) || choose(api, topic(s.positions[turn]))
    s.pending = card.id
    api.save()
    const next = () => {
      delete s.pending
      api.advance()
    }
    api.prompt(card, {done: next, skip: next})
  }
  move(s.positions[turn])
  status()
  api.save()
  button.onclick = async () => {
    if (button.disabled) return
    if (s.winner) return api.win(s.winner)
    if (s.pending) return reveal()
    button.disabled = true
    const from = s.positions[turn]
    const roll = Math.floor(Math.random() * 6) + 1
    const stop = Math.min(from + roll, finish)
    const jump = offsets[stop] || 0
    const to = stop + jump
    const effect = jump > 0 ? '奖励前进 2 格，' : jump ? '后退 1 格，' : ''
    s.die = roll
    s.positions[turn] = to
    s.message = `${names[turn]}掷出 ${roll} 点，${effect}到达第 ${to} 格`
    // Save the outcome before the first frame so a reload never rolls twice.
    if (to === finish) s.winner = names[turn] + '率先抵达终点，赢得本局！'
    else s.pending = choose(api, topic(to)).id
    api.save()
    api.sound()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      note.textContent = '骰子转动中…'
      button.innerHTML = die(roll) + '掷骰中…'
      button.classList.add('bg-rolling')
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
      await wait(390)
      if (!exists()) return
      button.classList.remove('bg-rolling')
      button.innerHTML = die(roll) + `掷出 ${roll} 点`
      note.textContent = '向前走 ' + (stop - from) + ' 格'
      for (let n = from+1; n <= stop; n++) {
        move(n)
        api.sound()
        await wait(115)
        if (!exists()) return
      }
      if (jump) {
        note.textContent = jump > 0 ? '奖励前进 2 格' : '后退 1 格'
        await wait(340)
        if (!exists()) return
        api.sound()
      }
    }
    move(to)
    status()
    if (root.ownerDocument.querySelector('dialog[open]')) return
    if (s.winner) api.win(s.winner)
    else reveal()
  }
}

function bingo(root, api) {
  const {state: s, icon} = api
  s.marked ??= []
  s.topics = topicsFor(api, 25)
  const counts = lines.map(line => line.filter(index => s.marked.includes(index)).length)
  const best = Math.max(...counts)
  const close = new Set(lines.filter((_, i) => counts[i] === 4).flat())
  const winning = new Set(lines.filter((_, i) => counts[i] === 5).flat())
  const tile = (topic, i) => {
    const checked = s.marked.includes(i)
    const near = !checked && close.has(i)
    const style = winning.has(i) ? 'bg-win' : checked ? 'bg-checked' : near ? 'bg-near' : ''
    const label = labels[topic]
    const status = checked ? '已完成' : near ? '完成即可连线' : '可选择'
    return `<button type="button" class="bg-cell ${style}" data-tile="${i}"
      aria-label="第 ${Math.floor(i/5)+1} 行第 ${i%5+1} 列，${label}，${status}"
      ${checked || s.winner ? 'disabled' : ''}>
      ${icon(checked ? 'check' : topic)}<b>${label}</b>
    </button>`
  }
  root.innerHTML = `<div class="bg-game bg-bingo">
    <div class="bg-stats"><span>已点亮 <b>${s.marked.length}</b> 格</span>
      <div class="bg-meter" aria-label="最接近连线的一组已完成 ${best} 格">
        ${five.map(i => icon(i < best ? 'love' : 'heart')).join('')}
      </div>
    </div>
    <div class="bg-grid">${s.topics.map(tile).join('')}</div>
    <p class="bg-note" role="status">${best === 5 ? '连线成功！' : best === 4
      ? '还差一格！完成金色格子就能连成一线。'
      : '轮流选格，横、竖或斜着连成五格就赢了。'}</p>
  </div>`
  api.save()
  const grid = root.querySelector('.bg-grid')
  grid.onclick = e => {
    const cell = e.target.closest('button[data-tile]')
    if (!cell || cell.disabled || s.winner) return
    const index = Number(cell.dataset.tile)
    const topic = s.topics[index]
    const card = choose(api, topic)
    api.sound()
    api.prompt(card, {
      done() {
        if (s.marked.includes(index)) return
        s.marked.push(index)
        if (lines.some(line => line.every(i => s.marked.includes(i)))) {
          s.winner = `默契满分！你们点亮了 ${s.marked.length} 格，连成一线！`
          bingo(root, api)
          api.win(s.winner)
        } else api.advance()
      },
      skip() { api.advance() }
    })
  }
}
