import {fetchCaptcha,renewCaptcha} from './captcha.js'
import { icon } from './icons.js'

const titles = {
  wheel: '心动转盘', cards: '心动卡牌', dice: '浪漫骰子', 'truth-or-dare': '真心话大冒险',
  board: '心动棋盘', bingo: '默契宾果', keywords: '关键词剧场', never: '我从来没有',
  'position-wheel': '姿势转盘', sm:'随机 SM 任务', swap:'角色互换夜'
}
const profileIcon = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4.5"/><path d="M3 21c.6-4 3.9-6 9-6s8.4 2 9 6"/></svg>'
const escape = value => String(value).replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]))
const unavailable = '账号服务暂时不可用，请稍后重试。'
const action = (id, text, cls = 'acc-link') =>
  `<button type="button" data-acc="${id}" class="${cls}">${text}</button>`
const nicknameField = `<label for="acc-nickname">昵称</label>
  <input id="acc-nickname" name="nickname" type="text" autocomplete="nickname" required
    spellcheck="false" autocapitalize="none" aria-describedby="acc-name-tip" placeholder="取一个喜欢的昵称">
  <p id="acc-name-tip" class="acc-small">1 至 16 个字，支持汉字、字母、数字和 _ - ·，设置后不可修改。</p>
  <p class="acc-name-error" role="alert"></p>`

async function request(route, body, player) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const options = {
      credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error',
      signal: controller.signal, headers: { Accept: 'application/json' }
    }
    if (body !== undefined) {
      options.method = 'POST'
      options.headers['Content-Type'] = 'application/json'
      if (player) options.headers['X-Player'] = player
      options.body = JSON.stringify(body)
    }
    const response = await fetch('/api/' + route, options)
    const data = await response.json()
    if (!response.ok) {
      const error = new Error(typeof data?.error === 'string' ? data.error : unavailable)
      error.status = response.status
      throw error
    }
    if (!data || typeof data !== 'object') throw new Error(unavailable)
    if (['me', 'login', 'register', 'pair', 'set_nickname'].includes(route) && data.user !== null && !data.user?.qq) {
      throw new Error(unavailable)
    }
    return data
  } catch (error) {
    if (error.status) throw error
    throw new Error(controller.signal.aborted ? '请求超时，请检查网络后重试。' : unavailable)
  } finally {
    clearTimeout(timer)
  }
}

function records(stats) {
  const played = Object.entries(titles).filter(([id]) => stats?.[id]?.rounds > 0)
    .map(([id, title]) => ({ title, ...stats[id] }))
    .sort((a, b) => b.last - a.last)
  const sum = key => played.reduce((n, item) => n + (Number(item[key]) || 0), 0)
  const date = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
  })
  const rows = played.map(({ title, rounds, wins, last }) => {
    const when = new Date(last)
    const valid = last && Number.isFinite(when.getTime())
    return `<li>
      <div><b>${escape(title)}</b>${valid ? `<time datetime="${when.toISOString()}">${date.format(when)}</time>` : ''}</div>
      <span>${Number(rounds)} 轮${wins > 0 ? ' · ' + Number(wins) + ' 胜' : ''}</span>
    </li>`
  })
  return `<dl class="acc-stats">
    <div><dt>玩过游戏</dt><dd>${played.length}</dd></div>
    <div><dt>累计轮数</dt><dd>${sum('rounds')}</dd></div>
    <div><dt>获胜次数</dt><dd>${sum('wins')}</dd></div>
  </dl>
  <h3 class="acc-subtitle">游戏记录</h3>
  ${rows.length ? '<ul class="acc-rows">' + rows.join('') + '</ul>' :
    '<p class="acc-small">还没有记录，完成一轮游戏后再来看看吧。</p>'}`
}

function pairing(user, invite, confirm) {
  const primary = 'btn primary', secondary = 'btn secondary'
  const masked = user.partner || user.requestIn || user.requestOut
  const person = masked
    ? `${user.partnerName ? '<bdi>' + escape(user.partnerName) + '</bdi> ' : ''}<span class="acc-mask">QQ ${escape(masked)}</span>`
    : ''
  if (user.partner) {
    return confirm
      ? `<p>确定解除与 ${person} 的绑定吗？</p>
        <div class="acc-together">${action('back', '取消', secondary)}${action('unlink', '确认解除', primary)}</div>`
      : `<div class="acc-bar"><p class="acc-paired">${icon('love')}<span>已绑定 ${person}</span></p>${action('confirm', '解除绑定')}</div>`
  }
  if (user.requestIn) {
    return `<p>收到 ${person} 的绑定请求，确认是你的搭档吗？</p>
      <div class="acc-together">${action('reject', '拒绝', secondary)}${action('accept', '确认绑定', primary)}</div>`
  }
  if (user.requestOut) {
    return `<p>已向 ${person} 发送请求，等待对方确认。</p>${action('cancel', '撤回请求')}`
  }
  if (invite?.expires > Date.now()) {
    return `<p class="acc-small">请私下将邀请码发给搭档，15 分钟内有效。对方输入后，刷新并确认绑定。</p>
      <div class="acc-bar acc-code"><code>${escape(invite.code)}</code>${action('copy', '复制')}</div>`
  }
  return `<p class="acc-small">一人生成邀请码，另一人输入，邀请方确认后即可绑定。</p>
    ${action('invite', '生成邀请码', secondary)}
    <form class="acc-join" method="post" novalidate>
      <input aria-label="搭档的邀请码" name="code" placeholder="输入 8 位邀请码" maxlength="8" spellcheck="false" autocomplete="off">
      <button class="btn primary" type="submit">加入</button>
    </form>`
}

export async function initAccount() {
  const header = document.getElementById('account')
  if (!header) return null
  const dialog = document.createElement('dialog')
  dialog.className = 'acc-dialog'
  dialog.setAttribute('aria-labelledby', 'acc-title')
  dialog.innerHTML = `<div class="acc-head">
    <img src="/assets/mark.svg" alt="" width="35" height="33">
    <h2 id="acc-title">游戏账号</h2>
    <button type="button" class="round" data-acc="close" aria-label="关闭">${icon('x')}</button>
  </div><div class="acc-body"><div class="acc-view"></div><p class="acc-status" role="status" aria-live="polite"></p></div>`
  document.body.append(dialog)
  const $ = selector => dialog.querySelector(selector)
  const view = $('.acc-view')
  let cancelRenewal
  let account = null, busy = false, captchaId = '', invite = null, expireTimer, generation = 0
  const secure = window.isSecureContext || location.protocol === 'https:'

  function identify(data) {
    if (account?.user?.qq !== data?.user?.qq) invite = null
    account = data
    const label = data?.user ? '我的账号' : '登录/注册'
    header.innerHTML = profileIcon + '<span>' + label + '</span>'
    header.setAttribute('aria-label', label)
    header.setAttribute('aria-haspopup', 'dialog')
    header.classList.toggle('acc-member', !!data?.user)
  }
  function status(message = '', error = false) {
    const el = $('.acc-status')
    el.textContent = message
    el.classList.toggle('acc-error', error)
    if (message && dialog.open) el.scrollIntoView({ block: 'nearest' })
  }
  function render(title, html) {
    cancelRenewal?.()
    generation++
    clearTimeout(expireTimer)
    status()
    captchaId = ''
    $('#acc-title').textContent = title
    view.innerHTML = html
    $('.acc-body').scrollTop = 0
  }
  function guest(reason) {
    render('游戏账号', `<p class="acc-small">${escape(reason)}</p>
      ${secure ? action('refresh', '重新连接', 'btn secondary') : ''}
      ${action('close', '继续免费玩', 'btn primary')}`)
  }
  function profile(confirm = false) {
    const { user, stats } = account
    if (user.partner || user.requestIn || user.requestOut) invite = null
    const identity = user.nickname
      ? `<div class="acc-identity"><strong><bdi>${escape(user.nickname)}</bdi></strong><span class="acc-small">QQ ${escape(user.qq)}</span></div>`
      : `<strong>QQ ${escape(user.qq)}</strong>`
    render('我的账号', `<div class="acc-bar">${identity}${action('logout', '退出登录')}</div>
      ${user.nickname ? '' : `<form class="acc-name-form" method="post" novalidate>
        ${nicknameField}<button type="submit" class="btn secondary">设置昵称</button>
      </form>`}
      <div class="acc-jumps">
        <a href="/space">${icon('heart')}双人空间</a>
        <a href="/grove">${icon('whisper')}匿名树洞</a>
        <a href="/sm#partner">${icon('sync')}搭档任务</a>
        <a href="/sm#mine">${icon('custom')}我的投稿</a>
      </div>
      <div class="acc-pair">
        <div class="acc-bar"><h3 class="acc-subtitle">我的搭档</h3>${action('refresh', icon('reset') + '刷新状态')}</div>
        <p class="acc-small acc-privacy">双方可以查看本次绑定后当天新抽的任务和完成度，互送鼓励。个人文字复盘仅自己可见。</p>
        ${pairing(user, invite, confirm)}
      </div>${records(stats)}`)
    if (invite) {
      expireTimer = setTimeout(() => {
        invite = null
        if (dialog.open && !busy) {
          profile()
          status('邀请码已过期，可以重新生成。')
        }
      }, Math.max(0, invite.expires - Date.now()))
    }
  }
  async function captcha() {
    cancelRenewal?.()
    const id = ++generation
    const field = $('#acc-captcha'), button = $('[data-acc="captcha"]')
    const submit = $('.acc-auth [type="submit"]')
    captchaId = ''
    field.value = ''
    submit.disabled = true
    button.disabled = true
    button.textContent = '加载中…'
    try {
      const data=await fetchCaptcha(()=>generation===id && button.isConnected && dialog.open)
      if(!data) return
      button.replaceChildren(data.image)
      cancelRenewal=renewCaptcha(field.form,field,()=>{
        if(busy||generation!==id) return
        if(field.value) status('验证码已更新，请输入新图片中的字符。')
        captcha()
      })
      captchaId = data.id
      submit.disabled = false
    } catch (error) {
      if (generation !== id) return
      button.textContent = '换一张'
      status(error.message, true)
    } finally {
      button.disabled = false
    }
  }
  function auth(register = false) {
    const previous = $('#acc-qq')?.value || ''
    render('游戏账号', `<div class="acc-switch" role="group" aria-label="账号操作">
        <button type="button" data-acc="login" aria-pressed="${!register}">登录</button>
        <button type="button" data-acc="register" aria-pressed="${register}">注册</button>
      </div>
      <form class="acc-auth" method="post" novalidate>
        <label for="acc-qq">QQ 号</label>
        <input id="acc-qq" name="qq" type="text" inputmode="numeric" autocomplete="username" required maxlength="12" placeholder="请输入 QQ 号">
        ${register ? nicknameField : ''}
        <label for="acc-password">${register ? '设置游戏密码' : '游戏密码'}</label>
        <div class="acc-password">
          <input id="acc-password" name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required placeholder="${register ? '请输入 8 至 72 位密码' : '请输入游戏密码'}">
          <button type="button" data-acc="reveal" aria-label="显示密码" aria-pressed="false">${icon('gaze')}</button>
        </div>
        <p class="acc-small">QQ 号仅用作游戏账号，请勿使用 QQ 密码。</p>
        ${register ? `<label for="acc-captcha">图形验证码</label>
          <div class="acc-captcha">
            <input id="acc-captcha" name="captcha" autocomplete="off" maxlength="5" autocapitalize="characters" spellcheck="false" required placeholder="输入图中字符">
            <button type="button" data-acc="captcha" aria-label="换一张验证码" title="点击换一张"></button>
          </div>` : ''}
        <button type="submit" class="btn primary" ${register ? 'disabled' : ''}>${register ? '注册并登录' : '登录'}</button>
      </form>
      ${action('close', '暂不登录，继续免费玩', 'acc-link acc-guest')}`)
    $('#acc-qq').value = previous
    if (register) captcha()
  }
  async function refresh() {
    const id = generation
    try {
      const data = await request('me')
      if (generation !== id) return
      identify(data)
      if (data.user) profile()
      else auth()
    } catch (error) {
      if (generation === id) guest(error.message)
    }
  }

  // No browser form navigation or storage of submitted credentials.
  async function run(work) {
    if (busy || !secure) return
    busy = true
    view.setAttribute('aria-busy', 'true')
    const buttons = [...view.querySelectorAll('button:enabled')]
    buttons.forEach(button => { button.disabled = true })
    status()
    try {
      await work()
    } catch (error) {
      if (error.status === 401 && account?.user) {
        identify(null)
        auth()
      }
      status(error.message, true)
    } finally {
      busy = false
      view.removeAttribute('aria-busy')
      buttons.forEach(button => { button.disabled = false })
      if ($('#acc-captcha') && !captchaId) $('.acc-auth [type="submit"]').disabled = true
    }
  }
  async function pair(action, code) {
    const next = await request('pair', { action, code }, account.user.qq)
    if (!next.user) { identify(next); auth(); return }
    identify(next)
    invite = action === 'invite' && next.code ? { code: next.code, expires: Date.now() + 900000 } : null
    profile()
  }
  function invalid(field, message) {
    field.focus()
    if (field.name === 'nickname') {
      field.setAttribute('aria-invalid', 'true')
      $('.acc-name-error').textContent = message
      field.oninput = () => {
        field.removeAttribute('aria-invalid')
        $('.acc-name-error').textContent = ''
      }
    } else status(message, true)
  }
  dialog.addEventListener('submit', event => {
    event.preventDefault()
    const fields = event.target.elements
    if (fields.code) {
      const code = fields.code.value.trim()
      if (code.length !== 8) return invalid(fields.code, '请输入完整的 8 位邀请码。')
      run(() => pair('join', code))
      return
    }
    const nickname = fields.nickname?.value.normalize('NFKC').trim()
    if (fields.nickname) {
      fields.nickname.value = nickname
      if (!/^[\p{L}\p{N}_·-]{1,16}$/u.test(nickname)) {
        return invalid(fields.nickname, '昵称限 1 至 16 个字，可用汉字、字母、数字、下划线、短横线或间隔号。')
      }
      if (!fields.qq) {
        run(async () => {
          try {
            const data = await request('set_nickname', { nickname }, account.user.qq)
            identify(data)
            if (data.user) profile()
            else auth()
          } catch (error) {
            if (error.status === 409 && error.message.includes('昵称')) return invalid(fields.nickname, error.message)
            throw error
          }
        })
        return
      }
    }
    const qq = fields.qq.value.trim(), password = fields.password.value
    if (!/^[1-9]\d{4,11}$/.test(qq)) return invalid(fields.qq, '请输入 5 至 12 位数字的 QQ 号，首位不能为 0。')
    if ([...password].length < 8 || [...password].length > 72) return invalid(fields.password, '游戏密码长度为 8 至 72 位。')
    const register = !!fields.captcha
    const body = { qq, password }
    if (register) {
      if (!captchaId || !fields.captcha.value.trim()) return invalid(fields.captcha, '请填写图形验证码。')
      Object.assign(body, { nickname, captchaId, captcha: fields.captcha.value.trim() })
    }
    run(async () => {
      try {
        const data = await request(register ? 'register' : 'login', body)
        if (!data.user) throw new Error('登录未完成，请重试。')
        location.reload()
      } catch (error) {
        if (register) captcha()
        throw error
      }
    })
  })
  async function copyCode() {
    if (!invite || invite.expires <= Date.now()) return
    try {
      await navigator.clipboard.writeText(invite.code)
      status('已复制，请只发给你的搭档。')
    } catch {
      const range = document.createRange()
      range.selectNodeContents($('.acc-code code'))
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      status('已选中邀请码，请手动复制。')
    }
  }
  dialog.addEventListener('click', event => {
    if (event.target.closest('.acc-jumps a')) {
      if (busy) event.preventDefault()
      else dialog.close()
      return
    }
    const button = event.target.closest('button[data-acc]')
    if (!button || busy) return
    const what = button.dataset.acc
    if (what === 'close') dialog.close()
    if (what === 'login' || what === 'register') {
      if (button.getAttribute('aria-pressed') !== 'true') {
        auth(what === 'register')
        $('.acc-switch [aria-pressed="true"]').focus()
      }
    }
    if (what === 'captcha') { status(); captcha() }
    if (what === 'reveal') {
      const password = $('#acc-password')
      const visible = password.type === 'password'
      password.type = visible ? 'text' : 'password'
      button.setAttribute('aria-pressed', String(visible))
    }
    if (what === 'refresh') run(refresh)
    if (what === 'logout') run(async () => { await request('logout', {}); location.reload() })
    if (what === 'confirm' || what === 'back') profile(what === 'confirm')
    if (what === 'copy') run(copyCode)
    if (['invite', 'accept', 'reject', 'cancel', 'unlink'].includes(what)) run(() => pair(what))
  })
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault() })
  dialog.addEventListener('close', () => render('游戏账号', ''))
  identify(null)
  header.addEventListener('click', () => {
    if (dialog.open) return
    render('游戏账号', '<p class="acc-small">正在加载账号…</p>')
    dialog.showModal()
    if (!secure) guest('登录需要安全连接，请使用 HTTPS 访问。')
    else run(refresh)
  })
  if (!secure) return null
  try {
    const data = await (window.heartSession || request('me'))
    if (!dialog.open) identify(data)
    return data
  } catch {
    return null
  }
}
