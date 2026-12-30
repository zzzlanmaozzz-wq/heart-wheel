import {mountCatalog} from './games/catalog.js'
import {avatar,icon,badge} from './icons.js'
import {levels,remember} from './game.js'
import {communityView} from './community.js'
import {enableSound,tick} from './wheel.js'

const games=[
  ['wheel','心动转盘','转出下一次心动','转盘停下时，一起揭晓指针指向的真心话或挑战。'],
  ['cards','心动卡牌','四张牌，选一张','从四张牌中挑一张，轮流完成卡片上的挑战。想保留惊喜，可以先隐藏主题。','cards'],
  ['dice','浪漫骰子','摇出动作和位置','掷出两颗骰子，把动作和位置组合起来。点小锁可以保留喜欢的那一颗。','chance'],
  ['truth-or-dare','真心话大冒险','回答问题，或接受挑战','选真心话回答一个问题，或选大冒险完成一项挑战。也可以让系统随机决定。','cards'],
  ['board','心动棋盘','掷骰前进，向终点出发','两人轮流掷骰前进，停在哪一格就做对应的题。特殊格会让你前进或后退，先到第 30 格获胜。','boards'],
  ['bingo','默契宾果','一起点亮一条线','两人交替挑一个格子，完成后点亮它。横排、竖排或对角线连成五格，就一起获胜。','boards'],
  ['keywords','关键词剧场','挑个词，演一段故事','先从线索里选一个词，揭晓对应的任务。也可以切到双人即兴，按场景分配角色。','cards'],
  ['never','我从来没有','猜猜谁有过这些经历','看同一道题，两人轮流回答。选「我有」加一分，回答完一起揭晓。','chance'],
  ['position-wheel','姿势转盘','探索十种性爱体位','从十种性爱体位里保留双方同意的选项，至少保留两种。转动指针查看体位说明，点「换个变化」查看其他调整建议。所有体位在每档热度都可选。','chance'],
  ['sm','随机 SM 任务','每日抽取，和搭档互动','每个账号每天可抽一项任务，并且最多更换三次。绑定后，可以互相查看当天的任务与完成度，也可以发出鼓励。每天按北京时间零点重置。','sm']
]
const page=document.documentElement.dataset.page
const path=location.pathname.split('/')[1]
export const id=(!path||path==='index.html')?new URLSearchParams(location.search).get('game')||'':path
const modules=new Map([
  ['rooms',['多人派对','mountRooms','房主设置人数、热度和回合，用房间号、链接或二维码邀请朋友。每个人用自己的手机查看身份和任务，可以随时跳过或离开。']],
  ['grove',['树洞','mountGrove','读一封匿名来信，或登录后写下想说的话。公开前会经过审核，请勿包含姓名、联系方式或其他隐私。']],
  ['space',['双人空间','mountSpace','两个人分别登录，在账号页面生成和输入邀请码，确认绑定后就能使用你们的双人空间。']],
  ['swap',['角色互换夜','mountSwap','一起选择想玩的内容，确认后开始计时。铃响时交换主导权，也可以随时暂停、跳过或结束。']],
  ['quiz',['心理测试','mountQuiz','根据此刻的真实想法作答。结果只用于娱乐和交流，未经分享不会发给其他人。']]
])
const entry=modules.get(id)
const info=entry?[id,entry[0],'',entry[2],id]:id==='community'?['community','投稿广场']:games.find(g=>g[0]===id)
const root=document.getElementById('arcade')
const lobby=document.getElementById('lobby')
if(page==='home'||!info){
  document.documentElement.dataset.page='home'
  mountCatalog(lobby,games)
} else document.title=info[1]+' · 心动时刻'
if(info?.[4]){
  const sheet=document.createElement('link')
  sheet.rel='stylesheet'
  sheet.href='/games/'+info[4]+'.css'
  document.head.append(sheet)
}
export function websiteStorage(account,notify) {
  const local='heartwheel-v1'
  const logged=!!account?.user
  const data=logged?account.data||{}:{}
  function read(k) {
    if(logged) return data[k]
    try {return JSON.parse(localStorage.getItem(k==='preferences'?local:local+'-'+k))}catch{return null}
  }
  let warned=false
  const queues=new Map()
  function send(url,body,queue) {
    const payload=JSON.stringify(body)
    const run=async()=>{
      try{
        const res=await fetch('/api/'+url,{method:'POST',credentials:'same-origin',keepalive:payload.length<20000,
          headers:{'Content-Type':'application/json','X-Player':account.user.qq},body:payload})
        if(!res.ok) throw Error((await res.json()).error)
      } catch(e){notify(e.message.includes('Failed')?'暂时无法同步，请检查网络':e.message||'同步失败，请刷新重试')}
    }
    const pending=(queues.get(queue)||Promise.resolve()).then(run)
    queues.set(queue,pending)
    pending.finally(()=>{if(queues.get(queue)===pending) queues.delete(queue)})
  }
  const cached=new Map(Object.entries(data).map(([k,v])=>[k,JSON.stringify(v)]))
  function store(key,value) {
    const text=JSON.stringify(value)
    if(cached.get(key)===text) return
    cached.set(key,text)
    if(logged) {
      data[key]=value
      send('data',{key,value},key)
    } else {
      try {localStorage.setItem(key==='preferences'?local:local+'-'+key,text)}
      catch {if(!warned) notify('浏览器无法保存本次进度');warned=true}
    }
  }
  function record(win=false){
    if(logged) send('record',{game:id,win,eventId:crypto.randomUUID()},'records')
  }
  return {read,store,record,logged}
}
export function makeArcade(host){
  const {escape,show,close,action,store,read,record,options,pool,atLevel}=host
  if(entry){
    root.classList.add('app-'+id)
    document.documentElement.dataset.module=id
    import('./games/'+id+'.js').then(mod=>mod[entry[1]](root,{...host,sound:()=>{enableSound();tick()}})).catch(err=>{
      console.error(err)
      root.innerHTML='<div class="empty-state"><p>暂时无法加载，请刷新重试。</p><a href="/">返回全部游戏</a></div>'
    })
    return {rules:()=>show(info[1],'<p class="question">'+info[3]+'</p>'+action('close','知道了')),
      handle(){},dismiss(){},changeTier(){},view(){}}
  }
  if(id==='sm') {
    root.classList.add('daily-center')
    import('./games/sm.js').then(mod=>mod.mountDaily(root,host)).catch(err=>{
      console.error(err)
      root.innerHTML='<p>无法载入今日任务，请刷新页面重试。</p>'
    })
    return {
      rules:()=>show('每日任务怎么玩','<p class="question">'+info[3]+'</p><p class="question">三类任务合计每天最多投稿 3 次，审核通过后才会进入社区。任何时候都可以停止，记录真正的感受就好。</p>'+action('close','知道了')),
      handle(){},dismiss(){},changeTier(){},view(){}
    }
  }
  if(id==='community') communityView(root,host)
  const isExtra=info?.[4]
  const usingDeck=['cards','truth-or-dare','board','bingo','keywords'].includes(id)
  const fresh=()=>({state:{},tier:options().tier,turn:0,round:1,progress:0,seen:[]})
  let round=isExtra?read(id)||fresh():null
  let active, mount, revision=0
  const names=()=>[0,1].map(i=>options().names[i].trim()||['玩家一','玩家二'][i])
  function save(){if(isExtra) store(id,round)}
  function reset(){
    close()
    round=fresh()
    save()
    view()
  }
  function advance() {
    const pace=options().pace
    round.turn=1-round.turn
    round.round++
    if(pace&&++round.progress>=pace&&round.tier<4) {
      round.tier++
      round.progress=0
    }
    record()
    save()
    view()
  }
  function win(message) {
    if(!round.counted) {
      round.counted=true
      record(true)
      save()
    }
    show('本局完成','<div class="answer"><div class="answer-icon">'+icon('lead')+'</div><p>'+escape(message)+'</p></div>'+action('arc-reset-now','再来一局','primary','reset'),'arc-win')
  }
  function prompt(card,callbacks) {
    if(!card) return
    active=callbacks
    round.seen=remember(round.seen,card.id)
    save()
    host.showCard(card,round.turn,round.round)
  }
  function dismiss(){
    if(active) {active=null;view()}
  }
  function view() {
    if(!mount) return
    const n=++revision
    const {state,turn,tier}=round
    const deck=atLevel(pool(tier),tier,turn)
    const players=names()
    root.classList.toggle('circle-on',tier===5)
    root.innerHTML='<div class="arc-top"><button class="arc-link" data-do="how">'+icon('help')+'玩法</button><h1>'+info[1]+'</h1><button data-do="arc-reset" class="arc-link">'+icon('reset')+'重开</button></div>'+
      '<div class="game-bar"><span class="round-number">第 '+round.round+' 轮</span><strong>'+avatar(turn)+escape(players[turn])+'</strong><button data-do="arc-heat">'+badge(tier)+levels[tier]+icon('right')+'</button></div>'+
      '<div class="play-space"></div>'
    const space=root.querySelector('.play-space')
    if(!deck.length&&usingDeck) {
      space.innerHTML='<div class="empty-state"><p>当前筛选下没有可用题目，请调整热度或主题。</p>'+action('arc-settings','调整设置')+'</div>'
      return
    }
    const chosen=arr=>{
      const set=arr||deck
      const fresh=set.filter(p=>!round.seen.includes(p.id))
      const choices=fresh.length?fresh:set
      return choices[Math.floor(Math.random()*choices.length)]
    }
    const current=fn=>(...args)=>{if(n===revision) return fn(...args)}
    const community=host.items.filter(p=>id==='position-wheel'?p.topic==='pose':['sm','bdsm','spank'].includes(p.topic)&&p.tier===tier)
    mount(id,space,{turn,tier,names:players,deck,state,community,escape,icon,save:current(save),rerender:current(view),
      advance:current(advance),win:current(win),prompt:current(prompt),pick:chosen,sound:()=>{enableSound();tick()}})
    if(state.winner&&!document.querySelector('dialog[open]')) win(state.winner)
  }
  if(isExtra) import('./games/'+info[4]+'.js').then(mod=>{mount=mod.mount;view()}).catch(err=>{
    console.error(err)
    root.innerHTML='<div class="empty-state"><p>加载失败，请刷新页面重试。</p></div>'
  })
  function rules() {
    if(isExtra) show(info[1]+'怎么玩','<p class="question">'+info[3]+'</p><p class="question">上方可以切换热度。任何一方不想继续都可以跳过，或点「全部游戏」换个玩法。</p>'+action('close','知道了'))
    else show('玩法说明','<ol class="rules"><li><h3>选一个双人游戏</h3><p>打开任意游戏即可开始。昵称可留空，所有玩法都免费。</p></li><li><h3>设置热度和主题</h3><p>选择双方都愿意尝试的内容。每款游戏内都有对应的玩法说明。</p></li><li><h3>记住上次玩到哪儿</h3><p>游客进度保存在本机。登录后可跨设备继续，个人记录与搭档分开保存。</p></li></ol>'+action('close','知道了'))
  }
  function handle(act,n){
    if(act==='arc-reset') show('重新开始？','<p class="question">将清空这局的进度，已保存的个人记录会保留。</p><div class="duo">'+action('close','继续玩','secondary')+action('arc-reset-now','重新开局')+'</div>')
    if(act==='arc-reset-now') reset()
    if(act==='arc-heat') show('本局热度','<div class="levels">'+host.heatControls(round.tier,'arc-tier')+'</div><p class="muted bottom-tip">仅调整当前游戏，不影响其他游戏的起始热度。</p>')
    if(act==='arc-tier') {round.tier=n;round.progress=0;close();save();view()}
    if(act==='arc-done'||act==='arc-skip'){
      const fn=act==='arc-done'?active?.done:active?.skip
      active=null
      close()
      fn?.()
    }
  }
  return {rules,handle,view,dismiss,changeTier:n=>{if(round){round.tier=n;round.progress=0;save()}}}
}
