'use strict'

const base = location.pathname.replace(/\/$/, '')
const $ = id => document.getElementById(id)
const topics = new Map(Object.entries({
  kiss:'亲吻', hug:'拥抱', whisper:'耳语', massage:'按摩', gaze:'对视', dance:'双人舞',
  touch:'轻抚', tease:'撩拨', role:'角色扮演', music:'音乐', snack:'美食', senses:'感官',
  memory:'回忆', confession:'告白', sync:'默契', date:'约会', wish:'心愿', lead:'主导游戏',
  tantra:'双人冥想', feet:'足部', lipstick:'唇印', cinema:'私密观影', drinks:'微醺',
  photo:'私房摄影', toys:'情趣玩具', oral:'口唇亲密', back:'后庭话题', positions:'亲密体位',
  solo:'自我探索', truth:'真心话', custom:'私房题', dice:'浪漫骰子', keywords:'关键词剧场',
  never:'我从来没有', bdsm:'BDSM', spank:'Spank', sm:'随机 SM 任务', pose:'姿势转盘'
}))
const tiers = ['初遇', '心动', '暧昧', '热恋', '炽热', '字母圈']
const filters = [...document.querySelectorAll('[data-filter]')]
const sections = [...document.querySelectorAll('[data-section]')]
const emptyText = { pending:'暂时没有待审核的题目', approved:'还没有已发布的题目', rejected:'还没有已驳回的题目' }
const groveEmpty = { pending:'没有待审核的信件', approved:'暂无已发布的信件', rejected:'暂无已驳回的信件', reported:'没有待处理的举报' }
const groveHints = {
  pending:'审核通过后公开。请勿放行包含真实身份、联系方式、骚扰或广告的内容。',
  approved:'撤回原信时，其回信也会暂时隐藏。重新发布原信后，已通过的回信会恢复展示。',
  rejected:'退回待审后可以重新评估。',
  reported:'核对举报原因后，可选择下架或保留。操作会处理这条内容的所有当前举报。'
}
const hints = {
  pending:'通过后，题目将向玩家公开。',
  approved:'撤回后，题目将停止展示并回到待审核列表。',
  rejected:'将题目退回待审核列表后，可以重新评估。'
}
const date = new Intl.DateTimeFormat('zh-CN', {
  year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
})
const size = 20
let section = 'posts', filter = 'pending', page = 1, pages = 1, busy = false, undo = null

async function api(route, payload) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const options = {
      mode:'same-origin', credentials:'same-origin', cache:'no-store', redirect:'error',
      headers:{ Accept:'application/json' }, signal:controller.signal
    }
    if (payload !== undefined) {
      options.method = 'POST'
      options.headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(payload)
    }
    const response = await fetch(base + '/api/' + route, options)
    const data = await response.json()
    if (!response.ok) {
      const error = new Error(typeof data?.error === 'string' ? data.error : '操作失败，请重试。')
      error.status = response.status
      throw error
    }
    return data
  } catch (error) {
    if (error.status) throw error
    throw new Error(controller.signal.aborted ? '连接超时，请重试。' : '暂时无法连接审核服务，请稍后重试。')
  } finally {
    clearTimeout(timer)
  }
}

function status(message, error = false) {
  $('status').textContent = message
  $('status').classList.toggle('error', error)
  $('undo').hidden = !undo
}

function clearList() {
  $('items').replaceChildren()
  $('empty').hidden = true
  $('pages').hidden = true
}

function highlightSection() {
  $('dashboard').classList.toggle('grove', section === 'grove')
  sections.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.section === section)))
  document.querySelector('[data-filter="reported"]').hidden = section !== 'grove'
}

function showLogin(message = '') {
  clearList()
  section = 'posts'
  highlightSection()
  filter = 'pending'
  page = pages = 1
  undo = null
  filters.forEach(button => { button.querySelector('span').textContent = '—' })
  status('')
  $('dashboard').hidden = $('logout').hidden = $('initial').hidden = true
  $('signin').hidden = false
  $('auth-error').textContent = message
  $('password').value = ''
  $('username').focus()
}

function lock(locked) {
  busy = locked
  $('queue').setAttribute('aria-busy', String(locked))
  document.querySelectorAll('button').forEach(button => { button.disabled = locked })
  $('previous').disabled = locked || page <= 1
  $('next').disabled = locked || page >= pages
}

// Serialize mutations and reads so an older response cannot overwrite a newer queue.
async function run(task) {
  if (busy) return
  lock(true)
  try {
    await task()
  } catch (error) {
    if (!$('signin').hidden) {
      $('auth-error').textContent = error.message
      $('password').select()
    } else if (error.status === 401 || !$('initial').hidden) {
      showLogin(error.message)
    } else {
      status(error.message, true)
      $('status').scrollIntoView({ block:'nearest' })
    }
  } finally {
    lock(false)
  }
}

function postRow(post) {
  const row = $('post').content.firstElementChild.cloneNode(true)
  const field = selector => row.querySelector(selector)
  const grove = section === 'grove'
  if (grove) {
    field('.topic').textContent = post.original ? '回信' : '来信'
    field('.tier').textContent = post.category
    if (post.original) {
      field('.original').hidden = false
      field('.original').textContent = (post.parentState === 'approved' ? '原信 · ' : '原信暂不可见 · ') + post.original
    }
    const reasons = Object.entries(post.reports).map(([reason, count]) => reason + ' × ' + count)
    if (reasons.length) {
      field('.flags').hidden = false
      field('.flags').textContent = '举报 · ' + reasons.join('，')
    }
  } else {
    field('.topic').textContent = topics.get(post.topic) || post.topic || '未分类'
    field('.tier').textContent = Number.isInteger(post.tier) ? (tiers[post.tier] || '不限热度') : '不限热度'
  }
  field('.author').textContent = post.author || '游客'
  field('.text').textContent = post.text
  const created = new Date(post.created)
  if (Number.isFinite(created.getTime())) {
    field('time').dateTime = created.toISOString()
    field('time').textContent = date.format(created)
  }
  function addAction(to, label, style) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = style
    button.textContent = label
    button.addEventListener('click', () => review({ id:post.id, from:post.status, status:to, version:post.version }))
    field('.actions').append(button)
  }
  if (grove && filter === 'reported') {
    addAction('dismiss', '保留内容', 'outline')
    addAction('rejected', '下架并驳回', 'primary')
  } else if (post.status === 'pending') {
    addAction('rejected', '驳回', 'outline reject')
    if (!grove || !post.original || post.parentState === 'approved') {
      addAction('approved', '通过并发布', 'primary')
    } else {
      field('.actions').append('等待原信发布')
    }
  } else {
    addAction('pending', post.status === 'approved' ? '撤回至待审' : '重新送审', 'outline')
  }
  return row
}

async function load(nextFilter = filter, nextPage = page, message = '', nextSection = section) {
  const grove = nextSection === 'grove'
  const query = new URLSearchParams({ status:nextFilter, page:String(nextPage) })
  const data = await api((grove ? 'grove/posts?' : 'posts?') + query)
  const max = Math.max(1, Math.ceil(data.total / size))
  if (nextPage > max) return load(nextFilter, max, message, nextSection)
  if (nextSection !== section) undo = null
  section = nextSection
  highlightSection()
  if (filter !== nextFilter || page !== nextPage) window.scrollTo(0, 0)
  filter = nextFilter
  page = nextPage
  pages = max
  filters.forEach(button => {
    const key = button.dataset.filter
    button.setAttribute('aria-pressed', String(key === filter))
    button.querySelector('span').textContent = data.countByStatus[key] ?? 0
  })
  $('items').replaceChildren(...data.items.map(postRow))
  $('empty').hidden = data.items.length !== 0
  $('empty-text').textContent = (grove ? groveEmpty : emptyText)[filter]
  $('pages').hidden = pages <= 1
  $('page-info').textContent = page + ' / ' + pages
  status(message || (grove ? groveHints : hints)[filter])
}

function review(change, reversing = false) {
  run(async () => {
    const grove = section === 'grove'
    let result
    try {
      result = await api(grove ? 'grove/moderate' : 'moderate', change)
    } catch (error) {
      if ([404, 409].includes(error.status)) {
        undo = null
        await load()
      }
      throw error
    }
    undo = reversing || change.status === 'dismiss' ? null :
      { id:change.id, status:change.from, from:change.status, version:result.version }
    const kind = grove ? '信件' : '题目'
    const feedback = reversing ? '已撤销上次操作。' : {
      approved:kind+'已发布。', rejected:kind+'已驳回。', pending:'已退回待审核列表。', dismiss:'已处理举报并保留内容。'
    }[change.status]
    try {
      await load(filter, page, feedback)
    } catch (error) {
      if (error.status === 401) throw error
      clearList()
      status(feedback + '列表加载失败，请刷新。', true)
    }
  })
}

async function showDashboard() {
  $('initial').hidden = $('signin').hidden = true
  $('login').reset()
  $('dashboard').hidden = $('logout').hidden = false
  status('正在加载投稿…')
  await load()
}

$('login').addEventListener('submit', event => {
  event.preventDefault()
  const username = $('username').value.trim()
  if (!username) {
    $('auth-error').textContent = '请输入管理员账号。'
    $('username').focus()
    return
  }
  run(async () => {
    $('auth-error').textContent = ''
    $('submit').textContent = '正在登录…'
    try {
      await api('login', { username, password:$('password').value })
      await showDashboard()
    } finally {
      $('submit').textContent = '登录'
    }
  })
})
$('logout').addEventListener('click', () => run(async () => {
  await api('logout', {})
  showLogin()
}))
filters.forEach(button => button.addEventListener('click', () => run(() => load(button.dataset.filter, 1))))
sections.forEach(button => button.addEventListener('click', () => run(() => load('pending', 1, '', button.dataset.section))))
$('refresh').addEventListener('click', () => run(() => load()))
$('previous').addEventListener('click', () => run(() => load(filter, page - 1)))
$('next').addEventListener('click', () => run(() => load(filter, page + 1)))
$('undo').addEventListener('click', () => { if (undo) review(undo, true) })
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

run(async () => {
  const session = await api('me')
  if (session.admin) await showDashboard()
  else showLogin()
})
