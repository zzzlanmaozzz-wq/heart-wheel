import { labels, shuffle } from '../game.js'

// Opening lines leave room for both players to steer the scene.
const scenes = [
  ['末班车', '你是刚下班的乘客，{p} 是常在同一站等车的人。你先问：“今天怎么没坐上一班？”'],
  ['旧书店', '你在旧书里翻出一封没寄出的信。{p} 扮演信的主人，正好推门进来。你会读出哪一句？'],
  ['晴雨伞', '你和 {p} 是躲雨的陌生人。雨刚停，你却撑开了伞，说：“要不要再躲一会儿？”'],
  ['点歌台', '你是深夜电台的主持人，{p} 是匿名听众。你认出了声音，试着用一句暗号确认。'],
  ['初雪', '你和 {p} 分别从两座城市赶来，在下雪的车站重逢。你第一句话是：“我有件事瞒着你。”'],
  ['月亮', '你在天文台值夜班，{p} 带着两杯热茶来找你。你指着一盏路灯，故意说那是月亮。'],
  ['邻桌', '你和 {p} 在咖啡馆拿错了饮料。你去换回来，却发现杯子上写着你的名字。'],
  ['双人票', '你是剧院最后一位观众，{p} 是刚卸妆的演员。你拿着两张明晚的票，会怎么开口？'],
  ['失物招领', '你在车站的失物招领处值班，{p} 来认领一份丢失的勇气。请你先问它长什么样。'],
  ['留声机', '你是唱片店主，{p} 想找一首记不得旋律的歌。你问：“那次听歌，你和谁在一起？”'],
  ['流星', '你和 {p} 在山顶同时许愿。你先承认：“我刚才没闭眼，因为我在看你。”'],
  ['最后一支舞', '你是晚宴的乐手，{p} 是迟到的舞伴。音乐停了，你走过去问：“没音乐也可以吗？”'],
  ['一封回信', '你从十年后回来，{p} 还是今天的模样。你只能透露一件未来的事，先给一点线索。'],
  ['错过一站', '你是民宿老板，{p} 是坐过站的旅人。你拿出一张手绘地图，推荐一个只有你知道的地方。'],
  ['彩排', '你和 {p} 是排练重逢戏的搭档。忘了台词的你只好说：“要不，我们从第一次见面演起？”'],
  ['日落', '你在海边替人画肖像，{p} 来问价钱。你说：“今天不收钱，讲个故事就好。”'],
  ['甜品师', '你是甜品师，{p} 想订一份告白甜点。你问要送给谁，听到的却是自己的名字。'],
  ['倒计时', '你和 {p} 是在天台等新年的老朋友。倒计时还剩十秒，你鼓起勇气说：“明年我想换个称呼。”']
]
const endings = [
  '一人接一句，合演一个意想不到的结尾。',
  '轮流接两句，把一个小惊喜藏进对白里。',
  '各说两句，试着让对方听出悄悄心动的意思。',
  '两人接着演下去，直到其中一人发出浪漫的邀约。',
  '轮流接戏，最后用一句大胆的告白收场。'
]
const circleScenes = [
  ['领舞权', '你是只接待两位客人的舞厅主人，{p}带着你的请柬赴约。你问：“今晚第一支舞，愿意听我的口令吗？”请对方选一个能交换领舞权的暗号，再一起试一次。'],
  ['试音间', '你为一出双人广播剧挑选搭档，{p}来试音。你递出唯一一句台词：“过来，我想听你亲口说。”请对方分别用指令和请求的语气念一遍，你接演更心动的版本。'],
  ['夜间管家', '你扮演私人管家。向今晚的主人{p}报上三项服务：“整理衣领、耳边读信，或一个吻。”让对方点单，再由你提出一项特别的回礼。'],
  ['黑桃王牌', '你和{p}都自称拿到了今晚唯一的王牌。你提议：“一人说一句最拿手的口令，谁先笑，谁就把王牌交出来。”赢家用它邀请一次拥抱。'],
  ['深夜电梯', '假装你和{p}从舞会退场，共乘一部直达顶层的电梯。你低声说：“出门前还有十秒，想听我的请求吗？”对方负责倒数，你来揭晓最后一层的约会。'],
  ['红丝绒', '你是私人剧院的领座员，{p}想看一场特别演出。你在掌心铺开想象中的红丝绒：“手放上来，你就是今晚的导演。”等对方为你安排第一句台词。'],
  ['午夜菜单', '你经营一间只在午夜营业的餐厅。{p}点了“主厨做主”，你俯身问：“第一道是耳语，还是让你猜我会吻哪里？”请对方点一道同样大胆的甜品。'],
  ['定制礼服', '你是量身定制礼服的裁缝，{p}预约了今晚的试衣。你说：“请转身，让我看看你走向我的样子。”对方走近后，交换身份，再试一遍。'],
  ['银色面具', '你戴着想象中的银色面具，{p}是唯一认出你的人。你问：“你想叫我的真名，还是今晚那个称呼？”让对方选好称呼，再用它向你讨一份奖励。'],
  ['签收人', '你扮演午夜信使，递给{p}一封看不见的信：“读完第一句，今晚就由你带领我。”请对方即兴念出信里的心愿，你决定怎样回应。'],
  ['排练厅', '你是导演，{p}是你的对手戏演员。你说：“这次，把想吻我的那句话换成眼神。”演到最心动的一刻，请对方喊停，交换导演和演员的角色。'],
  ['第二把钥匙', '你是秘密俱乐部的主人，{p}来领取一把象征主导权的钥匙。你问：“拿到它，你会给我什么指令？”听完后，告诉对方你打算怎样交出钥匙。'],
  ['私人展览', '你是策展人，{p}是今晚唯一的观众。你介绍最后一件作品：“它叫《等待》，要由你说开始。”对方开口后，你慢慢靠近，送上一句只展出一次的告白。'],
  ['礼仪课', '你们报名参加了成年伴侣的礼仪沙龙。你先示范如何郑重地请求一个吻，{p}演一位难掩心动的贵宾。第二回合，请贵宾亲自示范怎样邀请你靠近。'],
  ['角色租赁', '你经营一家奇妙的衣帽店。你对{p}说：“戴上礼帽，你来发号施令。换成丝巾，就轮到我。”请对方挑一件想象中的配饰，演出试戴后的第一幕。'],
  ['破例一次', '你扮演一位总是循规蹈矩的私人助理，{p}问你今晚想提什么特别请求。你说：“我想破例一次，换我来安排我们的约会。”用三句指令揭晓行程。'],
  ['密语拍卖', '你主持一场双人拍卖，压轴拍品是决定下一个吻的权利。你宣布：“只收耳语，不收现金。”请{p}喊出第一份报价，再由你开出回价。'],
  ['散场以后', '你是刚卸下戏服的领舞，{p}还在等你最后一道口令。你轻声说：“现在，请用我真正的名字叫我。”让对方用一个温柔的动作替今晚谢幕。'],
]
const regularScenes = endings.flatMap((end, tier) => scenes.map(([word, start], index) => ({
  id: 'scene-' + tier + '-' + index, topic: 'keywords', tier, word,
  text: '《' + word + '》' + start + end
})))
export const sceneCards = regularScenes.concat(circleScenes.map(([word, text], index) => ({
  id: 'scene-5-' + index, topic: 'keywords', tier: 5, word, text: '《' + word + '》' + text
})))

// Clues are attached to a real card before it is turned over. A private
// prompt never contributes free-form user text to the face of a ticket.
const clues = (
  '初吻 额头 嘴角 指尖 相遇 耳边 气味 眼神 心跳 声音 天气 肩膀 甜点 旅人 微笑 ' +
  '晚安 昵称 电影 明天 未来 第一次 好奇 自信 安心 夸奖 真诚 照片 镜头 旅行 舞伴 ' +
  '外套 早晨 日落 失眠 周末 清晨 香气 雨天 约会 对视 暗号 口型 温度 暗示 爱好 生日 ' +
  '节奏 慢舞 手掌 晚餐 歌声 新年 害羞 月亮 问候 角色 笑话 默契 画面 告别 心里话 ' +
  '故事 耳语 偏好 动作 背影 光线 悄悄话 独处 放松 邀请 感受 节日 童年 提醒 想象 ' +
  '告白 耳朵 表情 礼物 笑容 温柔 印象 想念 机会 亲吻 手心 牵手 拥抱 亲密 期待 ' +
  '惊喜 秘密 选择 回忆 愿望 现在 瞬间 今晚 喜欢 浪漫'
).split(' ')
const circleClues = [
  '主导权', '指令', '口令', '发号施令', '请示', '领舞', '倒数', '奖励', '主人', '管家', '服从',
  '丝绒', '面具', '晚宴', '丝巾', '丝带', '衣领', '化名', '印章', '指挥', '轻拍', '拍臀',
  '信号', '称呼', '主导', '许可', '请求', '节拍', '命令', '听令', '接戏', '口吻', '私语', ...clues
]

// Each miniature illustration uses a shared enamel palette.
const jewel = '<path d="M50 69C37 60 24 51 24 40a14 14 0 0 1 26-7 14 14 0 0 1 26 7c0 11-13 20-26 29Z" fill="#ff5577"/><path d="M31 41q0-8 8-8" stroke="white" stroke-width="4" fill="none"/>'
const drawings = {
  mail: '<g transform="rotate(-9 50 50)"><path d="M13 38 44 16Q50 11 56 16L87 38V75Q87 80 81 80H19Q13 80 13 75Z" fill="#ffbd88"/><rect x="24" y="24" width="52" height="42" rx="5" fill="#fffef4"/><path d="M13 38 50 60 87 38V75Q87 80 81 80H19Q13 80 13 75Z" fill="#ffe7b3"/><path d="M14 77 43 56M86 77 57 56" fill="none"/><g transform="translate(23 28) scale(.54)">' + jewel + '</g></g>',
  moon: '<path d="M65 14A38 38 0 1 0 87 63 34 34 0 0 1 65 14Z" fill="#ffce65"/><path d="M22 44Q25 30 39 24" stroke="#fff5bf" stroke-width="5" fill="none"/><g transform="translate(38 9) scale(.65) rotate(15 50 50)">' + jewel + '</g><path d="M27 60Q32 67 36 58M43 71Q46 71 48 68" fill="none"/>',
  lock: '<g transform="rotate(9 50 50)"><path d="M30 43V31a20 20 0 0 1 40 0v12H60V31a10 10 0 0 0-20 0v12Z" fill="#ffcf69"/><g transform="translate(-22 -3) scale(1.44)">' + jewel + '</g><path d="M48 64a6 6 0 1 1 4 0l3 9H45Z" fill="#923049"/></g>',
  star: '<g transform="rotate(-12 50 50)"><path d="M50 14C55 14 58 33 65 36 71 38 89 35 89 42S72 56 72 62L75 82Q73 88 65 83L50 74 31 84Q24 86 25 78L28 62C28 55 10 49 11 42S32 38 36 35 44 14 50 14Z" fill="#ffcf64"/><path d="M46 36 50 27" stroke="#fffde3" stroke-width="5"/><path d="M37 49v4m26-4v4M45 56Q50 62 55 56" fill="none" stroke-width="3"/><path d="M31 56h5m28 0h5" stroke="#ff8365" stroke-width="4"/></g>',
  talk: '<path d="M21 72C-1 52 13 15 50 15S98 51 80 70Q67 83 45 81L20 89Z" fill="#fff8ec"/><g transform="translate(6 7) scale(.88)">' + jewel + '</g>',
  flame: '<path d="M50 8C54 28 28 30 30 49Q22 47 19 36C1 76 38 99 65 88C88 78 93 52 77 31Q76 44 68 47 76 27 50 8Z" fill="#ff8d4d"/><path d="M47 89C19 74 53 53 50 40Q65 49 59 65 66 64 68 59C81 81 60 93 47 89Z" fill="#ffda6e"/><path d="M47 84Q40 79 52 67 63 82 52 85Z" fill="#fff7df" stroke="none"/>'
}
const art = key => `<svg class="cg-art" viewBox="0 0 100 100" aria-hidden="true">
  <path fill="#fff9cc" d="M13 10q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M90 71q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M83 9q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6"/>
  <g stroke="#a94748" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawings[key]}</g>
</svg>`
const shuffleIcon = '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 6h2c7 0 6 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-3m4-6q1-3 4-3h3m-3-3 3 3-3 3"/></svg>'
const shuffleButton = (label, disabled = false) =>
  `<button type="button" class="cg-shuffle" ${disabled ? 'disabled' : ''}>${shuffleIcon}${label}</button>`
const empty = '<p class="cg-note">当前没有可抽的题目，请在设置中多选一个主题。</p>'

function deal(api, pool, size, keywords) {
  const count = Math.min(size, pool.length)
  const previous = new Set(api.state.previous)
  const used = new Set()
  const result = []
  let remaining = pool.slice()
  while (result.length < count) {
    const fresh = remaining.filter(card => !previous.has(card.id))
    const options = fresh.length ? fresh : remaining
    const varied = options.filter(card => !used.has(card.topic))
    const card = api.pick(varied.length ? varied : options)
    let word = card.word || labels[card.topic] || '心动'
    if (keywords && !card.word) {
      const hints = api.tier === 5 ? circleClues : clues
      word = hints.find(key => card.text.includes(key) && !result.some(row => row.word === key)) || word
    }
    used.add(card.topic)
    result.push({ id: card.id, word })
    remaining = remaining.filter(item => item.id !== card.id)
  }
  // Even a tiny deck should visually shuffle when every card was already shown.
  if (result.length > 1 && result.every((row, i) => api.state.previous?.[i] === row.id)) {
    result.push(result.shift())
  }
  return result
}

function choose(api, card, redraw) {
  api.sound()
  function finish(skipped) {
    if (redraw) redraw()
    if (skipped) {
      api.save()
      api.rerender()
    } else api.advance()
  }
  api.prompt(card, { done: () => finish(false), skip: () => finish(true) })
}

function handGame(root, api, keywords) {
  const state = api.state
  const improv = keywords && state.improv
  const pool = improv ? sceneCards.filter(card => card.tier === api.tier) : api.deck
  const cards = new Map(pool.map(card => [card.id, card]))
  const size = keywords ? 6 : 4
  if (!Array.isArray(state.hand) || state.hand.length !== Math.min(size, pool.length) ||
      state.hand.some(row => !cards.has(row.id))) {
    state.hand = deal(api, pool, size, keywords)
    api.save()
  }
  const hand = state.hand
  const discard = () => {
    state.previous = hand.map(row => row.id)
    delete state.hand
  }
  const menu = keywords ? `<div class="cg-tabs" role="group" aria-label="剧场模式">
      <button type="button" aria-pressed="${!improv}">选词抽题</button>
      <button type="button" aria-pressed="${!!improv}">双人即兴</button>
    </div>` : ''
  let row
  if (keywords) {
    row = `<p class="cg-note">${improv ? '选一张场景票，你先开场，对方接戏。' : '选一个心动的词，看看它藏着哪道题。'}</p>
      <div class="cg-tickets">${hand.map(({ word }, i) =>
        `<button type="button" class="cg-ticket cg-choice"><span class="cg-stub" aria-hidden="true">0${i + 1}</span>
          <span class="cg-word">${api.escape(word)}</span>${api.icon('wish')}</button>`).join('')}</div>`
  } else {
    row = `<p class="cg-note">选一张牌，翻开这一轮的心动任务。</p>
      <div class="cg-cards">${hand.map(({ id }, i) => {
        const topic = cards.get(id).topic
        const title = state.hidden ? '第' + (i + 1) + '张' : api.escape(labels[topic] || '心动')
        return `<button type="button" class="cg-card cg-choice cg-tone-${i}" aria-label="翻开${title}">
          <span class="cg-number">0${i + 1}</span>
          ${art(['mail', 'moon', 'lock', 'star'][i])}
          <span class="cg-topic">${state.hidden ? '' : api.icon(topic)}${title}</span>
        </button>`
      }).join('')}</div>`
  }
  root.innerHTML = `<div class="cg-game">${menu}${hand.length ? row : empty}
    <div class="cg-actions">
      ${keywords ? '' : `<button type="button" class="cg-hide" aria-pressed="${!!state.hidden}"><span aria-hidden="true">${api.icon('check')}</span>隐藏主题</button>`}
      ${shuffleButton('换一组', pool.length < 2)}
    </div></div>`
  root.querySelectorAll('.cg-choice').forEach((button, i) => {
    button.onclick = () => choose(api, cards.get(hand[i].id), discard)
  })
  const refresh = selector => {
    api.sound()
    api.save()
    api.rerender()
    root.querySelector(selector)?.focus({ preventScroll: true })
  }
  root.querySelector('.cg-shuffle').onclick = () => {
    discard()
    refresh('.cg-shuffle')
  }
  if (keywords) {
    root.querySelectorAll('.cg-tabs button').forEach((button, i) => {
      button.onclick = () => {
        if (!!state.improv === !!i) return
        discard()
        state.improv = !!i
        refresh('.cg-tabs [aria-pressed="true"]')
      }
    })
  } else {
    root.querySelector('.cg-hide').onclick = () => {
      state.hidden = !state.hidden
      refresh('.cg-hide')
    }
  }
}

function truthOrDare(root, api) {
  const truths = api.deck.filter(card => card.topic === 'truth')
  const dares = api.deck.filter(card => card.topic !== 'truth')
  const choices = [truths, dares]
  const note = !truths.length ? '在设置中开启真心话，即可抽取问题。' :
    !dares.length ? '在设置中多选一个挑战主题，即可抽取大冒险。' : '想说点真心话，还是来一场大冒险？'
  if (!api.deck.length) {
    root.innerHTML = empty
    return
  }
  root.innerHTML = `<div class="cg-game">
    <p class="cg-note">${note}</p>
    <div class="cg-duel">${choices.map((pool, i) => `
      <button type="button" class="cg-card cg-tone-${i ? 3 : 0}" ${pool.length ? '' : 'disabled'}>
        ${art(i ? 'flame' : 'talk')}
        <span class="cg-feat">${i ? '大冒险' : '真心话'}</span>
        <span class="cg-desc">${pool.length ? (i ? '完成一个挑战' : '回答一个问题') : '未开启'}</span>
      </button>`).join('')}</div>
    <div class="cg-actions">${shuffleButton('随机选一个')}</div></div>`
  const play = pool => choose(api, api.pick(pool))
  root.querySelectorAll('.cg-card').forEach((button, i) => {
    button.onclick = () => play(choices[i])
  })
  // Choose the type first so truth and dare have equal odds regardless of library sizes.
  root.querySelector('.cg-shuffle').onclick = () => play(shuffle(choices.filter(pool => pool.length))[0])
}

export function mount(id, root, api) {
  if (id === 'truth-or-dare') truthOrDare(root, api)
  else handGame(root, api, id === 'keywords')
}
