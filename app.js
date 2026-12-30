import {labels, levels, hints, paces, romantic, intimate, categories, prompts, defaults, newGame,
  makePool, atLevel, sectors, draw, finishTurn, remember, localDay} from './game.js'
import {icon,avatar,badge} from './icons.js'
import {drawWheel, setSound, enableSound, tick, roll} from './wheel.js'
import {roleName,countdown} from './wheeldeck.js'
import {circleDeck,circleTopics,circlePool} from './game.js'

const $=id=>document.getElementById(id)
import {id as routeId,makeArcade,websiteStorage} from './arcade.js'
import {initAccount} from './account.js'
const modal=$('modal')
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const isWheel=routeId==='wheel'
const [session,publicItems]=await Promise.all([initAccount(),fetch('/api/submissions',{cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(4500):undefined}).then(r=>r.ok?r.json():null).then(d=>d?.items??null).catch(()=>null)])
const items=publicItems||[]
const {store,read,record}=websiteStorage(session,notify)
const saved=read('preferences')||{}
const promptById=new Map([...prompts,...circleDeck].map(card=>[card.id,card]))
let setup={...defaults(),...saved.setup}, game=isWheel?(read('wheel')||saved.game||null):null
let stopCountdown=null, previewTurn=0, enableAll=false
let extras=saved.extras||{}, recentCard, arcade
let custom=saved.custom||[], stars=saved.stars||[], sound=saved.sound??true
let week=saved.week||null
let spinning=false, wheel=[], eligible=[], sample=null, tried=[], selected=[]
let noticeTimer
const name=i=>setup.names[i].trim()||['玩家一','玩家二'][i]
const player=i=>safe(name(i))
const formatted=(card,turn)=>safe(card.text.replaceAll('{p}',()=>turn==null?'对方':name(1-turn)))
const findCard=id=>promptById.get(id)||custom.find(p=>p.id===id)||items.find(p=>p.id===id)||extras[id]
function save() {
  store('preferences',{setup,custom,stars,sound,week,extras})
  if(isWheel) store('wheel',game)
}
function notify(message) {
  const box=$('toast')
  clearTimeout(noticeTimer)
  box.textContent=message
  box.hidden=false
  noticeTimer=setTimeout(()=>box.hidden=true,2400)
}
function close() {
  stopCountdown?.()
  stopCountdown=null
  if(modal.open) modal.close()
  modal.replaceChildren()
  modal.className=''
  document.body.classList.remove('locked')
  arcade?.dismiss()
}
function show(title, content, cls='', back='') {
  stopCountdown?.()
  stopCountdown=null
  modal.className=cls
  modal.innerHTML='<div class="modal-head">'+(back?'<button class="round" data-do="'+back+'" aria-label="返回">'+icon('left')+'</button>':'')+
    '<h2 id="modalTitle">'+title+'</h2><button class="round" data-do="close" aria-label="关闭">'+icon('x')+'</button></div><div class="modal-body">'+content+'</div>'
  if(!modal.open) modal.showModal()
  document.body.classList.add('locked')
  modal.scrollTop=0
  modal.querySelector('.modal-body').scrollTop=0
  modal.querySelector('.modal-head button:last-child').focus({preventScroll:true})
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()})
modal.addEventListener('click',e=>{
  if (e.target!==modal) return
  const rect=modal.getBoundingClientRect()
  if (e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) close()
})
function action(id,text,sty='primary',symbol='') {
  return '<button class="btn '+sty+'" data-do="'+id+'">'+(symbol?icon(symbol):'')+text+'</button>'
}
function row(id,text,info,symbol,check) {
  return '<button data-do="'+id+'"'+(check===undefined?'':' role="switch" aria-checked="'+check+'"')+'>'+icon(symbol)+text+'<span>'+info+'</span>'+
    (check===undefined?icon('right'):'<i class="toggle"></i>')+'</button>'
}
function heatControls(active,act) {
  return levels.map((title,i)=>'<button data-do="'+act+'" data-num="'+i+'" aria-pressed="'+(active===i)+'">'+badge(i)+title+'</button>').join('')
}
function updateSound(){
  setSound(sound)
  const el=document.querySelector('[data-do="sound"]')
  el.innerHTML=icon(sound?'sound':'muted')
  el.setAttribute('aria-pressed',sound)
  el.title=sound?'关闭音效':'打开音效'
}
const deckExtras=()=>[...custom,...items.filter(p=>categories.includes(p.topic)||p.topic==='truth')]
const pool=(tier=game?.tier??setup.tier)=>tier===5?circlePool(setup,stars,items):makePool(setup,stars,deckExtras())
const scope=()=>atLevel(pool(),game?.tier??setup.tier)
function invalidateOnlyFav() {
  if(setup.onlyFav && !scope().length) {
    setup.onlyFav=false
    return true
  }
  return false
}
function render(first=false) {
  if(!isWheel) {arcade?.view();return}
  const all=pool()
  previewTurn=!game&&!atLevel(all,setup.tier,0).length ? 1 : 0
  eligible=atLevel(all,game?.tier??setup.tier,game?.turn??previewTurn)
  wheel=sectors(eligible,first)
  if (game?.result && wheel.length) {
    const hit=wheel.indexOf(game.result.topic)
    if (hit>0) [wheel[hit],wheel[0]]=[wheel[0],wheel[hit]]
    if (hit<0) wheel[0]=game.result.topic
  }
  drawWheel(wheel,game?'live':'preview')
  $('setup').hidden=!!game
  $('live').hidden=!game
  document.body.classList.toggle('playing',!!game)
  const circle=(game?.tier??setup.tier)===5
  document.body.classList.toggle('wheel-circle',circle)
  if(game) {
    renderLive()
    return
  }
  $('name0').value=setup.names[0]
  $('name1').value=setup.names[1]
  $('tiers').innerHTML=heatControls(setup.tier,'tier')
  $('levelHint').textContent=hints[setup.tier]
  $('topicCount').textContent=circle?'圈内 '+(setup.circleTopics||circleTopics).length+' / 8 项':'已选 '+setup.topics.length+' / '+categories.length+' 项'
  $('truth').setAttribute('aria-checked',circle?(setup.circleTopics||circleTopics).includes('truth'):setup.truth)
  $('paceLabel').closest('button').hidden=circle
  const pace=paces.find(p=>p[0]===setup.pace)
  $('paceLabel').textContent=pace[1]+(setup.pace?' · 每 '+setup.pace+' 轮':'升温')
  $('moreLabel').textContent=setup.onlyFav?'只玩收藏':setup.useCustom&&custom.length?custom.length+' 道自定义题':''
  $('start').disabled=!eligible.length
  const count=all.filter(c=>promptById.has(c.id)).length
  const extra=all.length-count
  const extraText=extra?'，另加 '+extra+' 道':''
  const total=circle?circleDeck.length:prompts.length
  $('deckStatus').innerHTML=icon('heart')+'<span>'+(circle?'圈内专属 ':'已选 ')+'<b>'+count.toLocaleString('zh-CN')+'</b> / '+
    total.toLocaleString('zh-CN')+' 道'+extraText+'</span>'+
    (count<total?'<button type="button" data-do="allTopics">全选主题</button>':'')+
    (eligible.length?'':'<span class="error">'+(all.length?'当前热度没有题目，请调整热度':'请至少选择一个主题或开启真心话')+'</span>')
}
function renderLive() {
  const {turn,tier,completed,progress,result}=game
  const n=completed+1
  const goal=setup.pace
  const progressText=tier===5?'圈内专属 · 点击面具调整玩法':tier===4?'常规最高档 · 字母圈需手选':goal?'再完成 '+(goal-progress)+' 轮升温':'可以随时手动调节热度'
  const msg=spinning?'转盘转动中…':result?'挑战已揭晓':!eligible.length?'暂无合适题目，请换人或调节热度':'轮到你转动转盘'
  $('live').innerHTML='<div class="panel-head"><h2>'+icon('tiles')+'第 '+n+' 轮</h2><button class="reset" data-do="end">'+icon('settings')+'重新设置</button></div>'+
    '<div class="turn">'+avatar(turn)+'<h3>'+player(turn)+'</h3><p>'+roleName(turn)+' · '+msg+'</p></div>'+
    '<div class="field-title"><h3>当前热度</h3><span>'+progressText+'</span></div>'+
    '<div class="levels" role="group" aria-label="当前热度">'+heatControls(tier,'liveTier')+'</div>'+
    '<div class="play-actions">'+action(result?'reveal':'spin',result?'查看本轮题目':spinning?'正在转动':'转动转盘','primary',result?'heart':'play')+
    '<div class="duo">'+action('history','本局记录','text','memory')+action('pass','换人','text','sync')+'</div></div>'
  for(const b of $('live').querySelectorAll('button')) b.disabled=spinning||(b.dataset.do==='spin'&&!eligible.length)
}
function start() {
  if(!scope().length) return
  close()
  game={...newGame(setup.tier),turn:previewTurn}
  sample=null
  save()
  render()
  window.scrollTo(0,0)
}
async function spin() {
  if(spinning||!wheel.length) return
  if(game?.result) return resultSheet()
  close()
  enableSound()
  const {card,index}=draw(eligible,wheel,game?.seen??tried)
  spinning=true
  $('panel').inert=true
  $('wheel').setAttribute('aria-busy','true')
  if(game) renderLive()
  try {await roll(index)} finally {
    $('panel').inert=false
    $('wheel').removeAttribute('aria-busy')
    spinning=false
  }
  if(game) {
    game.result={...card,turn:game.turn}
    game.seen=remember(game.seen,card.id)
    save()
    renderLive()
  } else {
    tried=remember(tried,card.id)
    sample={...card,turn:previewTurn}
  }
  resultSheet()
}
function starButton(id) {
  const on=stars.includes(id)
  return '<button class="star-btn" data-do="star" data-id="'+safe(id)+'" aria-pressed="'+on+'" aria-label="'+(on?'取消收藏':'收藏题目')+'">'+icon('heart',on)+'</button>'
}
function resultSheet() {
  const card=game?.result||sample
  if(!card) return
  const title=game?'第 '+(game.completed+1)+' 轮 · '+player(game.turn):'试玩一轮'
  const sub=card.topic==='truth'?'真心话':labels[card.topic]+'挑战'
  const who=card.role==null?'':roleName(card.role)+' · '
  const long=card.text.length>65?' wd-detail':''
  show(title,'<div class="answer'+long+'"><div class="answer-icon">'+icon(card.topic)+'</div><b>'+who+sub+' · '+levels[card.tier===-1?(game?.tier??setup.tier):card.tier]+'</b>'+
    '<p>'+formatted(card,card.turn??card.role)+'</p>'+starButton(card.id)+'</div>'+
    '<div class="duo">'+(game?action('skip','跳过重抽','secondary','reset')+action('done','完成，换人','primary','check')
      :action('retry','再试一次','secondary','reset')+action('start','开始游戏','primary','play'))+'</div>','result-modal')
  stopCountdown=countdown(modal.querySelector('.answer'),card,save,enableSound,()=>tick(true))
  if(card.tier===5) signals()
}
function finish(skip) {
  if(!skip) record()
  close()
  const tier=game.tier
  game=finishTurn(game,setup.pace,skip)
  if(tier!==game.tier) notify('热度升至「'+levels[game.tier]+'」')
  invalidateOnlyFav()
  save()
  render()
  if(skip) spin()
}
function switchLevel(tier,live) {
  if(live&&game.result) return resultSheet()
  if(live) {
    if(game.tier===tier) return
    if(!atLevel(pool(tier),tier).length) return notify('当前筛选下没有这个热度的题目')
    game.tier=tier
    game.progress=0
  } else {
    setup.tier=tier
    if(invalidateOnlyFav()) notify('这个热度还没有收藏，已切回全部题目')
  }
  save()
  render(true)
  $(live?'live':'tiers').querySelector('button[aria-pressed=true]').focus({preventScroll:true})
}
let pendingCircle
function openCircle(act,all=false){
  if(act==='liveTier'&&game.result) return resultSheet()
  const selected=new Set(all?circleTopics:(setup.circleTopics||circleTopics))
  const deckMode=!['position-wheel','dice','never','sm'].includes(routeId)
  const picker=deckMode?'<div class="topic-grid circle-grid">'+circleTopics.map(k=>
    '<button data-circle="'+k+'" aria-pressed="'+selected.has(k)+'">'+icon(k)+labels[k]+'</button>').join('')+'</div>':''
  show('字母圈约定','<div class="circle-banner">'+badge(5)+'<div><b>今晚，谁来主导？</b><p>成年人专属 · 明确同意后再开始</p></div></div>'+
    (deckMode?'<p class="muted">一起挑选想玩的主题。没有选中的主题不会加入本档转盘。</p>':'')+
    picker+'<div class="circle-line"><i></i>绿灯继续<i></i>黄灯暂停<i></i>红灯结束</div>'+
    '<p class="muted">任何一方说停就立即停止，不用解释。可以随时调回普通热度。</p>'+
    action('circle-confirm','双方同意，进入字母圈'),'circle-modal')
  const enter=modal.querySelector('[data-do="circle-confirm"]')
  modal.querySelectorAll('[data-circle]').forEach(el=>el.onclick=()=>{
    const key=el.dataset.circle
    if(selected.has(key)) selected.delete(key)
    else selected.add(key)
    el.setAttribute('aria-pressed',selected.has(key))
    enter.disabled=!selected.size
  })
  pendingCircle=()=>{
    setup.circleTopics=[...selected]
    if(all||!pool(5).length) setup.onlyFav=false
    save()
    close()
    if(act==='arc-tier') arcade.handle(act,5)
    else if(act==='pref-tier'){setup.tier=5;arcade.changeTier(5);applyMode();socialSettings()}
    else if(act==='liveTier'&&game.tier===5) render(true)
    else switchLevel(5,act==='liveTier')
  }
}
function signals(){
  const box=modal.querySelector('.modal-body')
  modal.classList.add('circle-result')
  const bar=document.createElement('div')
  bar.className='signal-bar'
  bar.innerHTML='<button class="signal-slow">黄灯 · 暂停</button><button class="signal-stop">红灯 · 结束</button>'
  const rest=document.createElement('div')
  rest.className='signal-rest'
  rest.hidden=true
  rest.innerHTML=badge(5)+'<h3>先暂停，听听彼此的感受</h3><p>只有双方都说可以，才继续刚才的任务。</p>'
  box.append(rest,bar)
  const slow=bar.firstElementChild
  slow.onclick=()=>{
    const pause=rest.hidden
    rest.hidden=!pause
    for(const node of box.children) if(node!==bar&&node!==rest) node.hidden=pause
    slow.classList.toggle('signal-go',pause)
    slow.textContent=pause?'绿灯 · 继续':'黄灯 · 暂停'
    if(pause) stopCountdown?.()
  }
  bar.lastElementChild.onclick=()=>{
    close()
    if(isWheel){
      if(game) Object.assign(game,{tier:0,result:null,progress:0})
      setup.tier=0
      sample=null
      invalidateOnlyFav()
      save();render(true)
    } else arcade.changeTier(0)
    show('本次互动已停止','<p class="question">现在先退出角色，照顾彼此。已经调回「初遇」，这次不计入完成记录。</p>'+action('close','知道了'))
  }
}
function chooseTopics(all=false){
  enableAll=all
  selected=[...(all?categories:setup.topics)]
  const group=(keys,title,no)=>'<div class="group-head"><h3>'+title+'</h3><button data-do="group" data-num="'+no+'"></button></div>'+
    '<div class="topic-grid">'+keys.map(k=>'<button data-do="choose" data-id="'+k+'">'+icon(k)+labels[k]+'</button>').join('')+'</div>'
  show('挑战主题','<p class="muted">'+(all?'已勾选全部主题。确认后将开启真心话，并退出「只玩收藏」。':'只留下两个人都愿意尝试的主题。')+
    '取消某个主题，带有该标签的挑战和真心话也会一起排除。</p>'+
    group(romantic,'浪漫互动',0)+group(intimate,'亲密探索',1)+
    '<div class="sticky">'+action('applyTopics','确定')+'</div>','topics-modal')
  paintTopics()
}
function paintTopics() {
  modal.querySelectorAll('[data-do="choose"]').forEach(b=>b.setAttribute('aria-pressed',selected.includes(b.dataset.id)))
  modal.querySelectorAll('[data-do="group"]').forEach((b,i)=>b.textContent=[romantic,intimate][i].every(k=>selected.includes(k))?'清空':'全选')
  modal.querySelector('[data-do="applyTopics"]').textContent='确定选择（'+selected.length+' 项）'
}
function paceSheet(){
  show('升温节奏','<p class="muted">每完成一道题算一轮。跳过不计入升温进度。</p><div class="options modal-rows">'+
    paces.map(([n,title])=>'<button data-do="paceSet" data-num="'+n+'" aria-pressed="'+(setup.pace===n)+'">'+title+'<span>'+(n?'每 '+n+' 轮升一档':'保持当前热度')+'</span>'+icon('check')+'</button>').join('')+'</div>')
}
function moreSheet(){
  const favorites=new Set(stars)
  const count=[...prompts,...circleDeck,...deckExtras()].filter(c=>favorites.has(c.id)).length
  show('更多玩法','<div class="options modal-rows">'+row('favOnly','只玩收藏',count+' 道','heart',setup.onlyFav)+
    row('custom','自定义题目',custom.length+' 道','custom')+
    row('week','七日约会',week?week.done.length+' / 7':'每天一题','calendar')+
    '</div><p class="muted bottom-tip">只玩收藏时，仍会遵循主题、热度和题目的角色设置。</p>')
}
function cardsList(history=false){
  const list=history?game.history:stars.map(findCard).filter(Boolean)
  const html=list.map((c,i)=>'<article><div><b>'+(history?'第 '+(game.completed-i)+' 轮 · '+player(c.turn)+' · ':'')+
    (c.role==null?'':roleName(c.role)+' · ')+labels[c.topic]+
    (c.tier>=0?' · '+levels[c.tier]:'')+(c.seconds?' · '+c.seconds+' 秒':'')+
    '</b><p>'+formatted(c,c.turn??c.role)+'</p></div>'+starButton(c.id)+'</article>').join('')
  const empty=history?'完成第一轮后，题目会出现在这里。':'在题目下点亮爱心，就能把它收藏到这里。'
  show(history?'本局记录':'我的收藏',html?'<div class="card-list">'+html+'</div>'+(history&&game.completed>60?'<p class="muted">保留最近 60 轮</p>':'')
    :'<div class="empty-state"><i class="candy right-heart"></i><p>'+empty+'</p></div>',history?'history-modal':'favorites-modal')
}
function editCustom() {
  const html=custom.map(c=>'<article><p>'+safe(c.text)+'</p><button data-do="remove" data-id="'+safe(c.id)+'" aria-label="删除题目">'+icon('trash')+'</button></article>').join('')
  show('自定义题目','<label for="entry">写一道你们自己的题目</label><textarea rows="3" id="entry" maxlength="180" placeholder="例如，重演第一次见面时的开场白。"></textarea>'+
    action('add','添加题目','primary','plus')+
    '<div class="options modal-rows">'+row('useCustom','加入本局','所有热度','custom',setup.useCustom)+'</div>'+
    '<div class="card-list">'+html+'</div>','custom-modal','more')
}
function weekSheet() {
  const days=['一起散步十分钟，轮流指出今天最喜欢的风景。','交换一首能让自己想起对方的歌，讲讲原因。','轮流为彼此安排一场五分钟的迷你约会。','挑一张合照，说说照片之外的回忆。','给对方写一张只有三行字的情书，当面读出来。','把手机放下，面对面抱一会儿，再聊聊这周最开心的事。','一起决定下次约会的地点，把它记在日历上。']
  if(!week) return show('七日约会','<div class="empty-state">'+icon('calendar')+'<p>每天一个小约定，连续七天。当天的题目在这里查看，错过了也能回来补上。</p></div>'+action('weekStart','开启七日约会'),'week-modal','more')
  const today=Math.max(0,Math.min(localDay()-week.start,6))
  const rows=days.map((text,i)=>'<article class="daily"><div><b>第 '+(i+1)+' 天</b><p>'+(today>=i?text:'当天揭晓')+'</p></div>'+
    (today>=i?'<button data-do="day" data-num="'+i+'" aria-pressed="'+week.done.includes(i)+'" aria-label="第 '+(i+1)+' 天打卡">'+icon('check')+'</button>':'')+'</article>').join('')
  show('七日约会','<p class="muted">完成后点右侧打卡，已完成 '+week.done.length+' / 7 天</p><div class="card-list">'+rows+'</div>'+
    (today===6?action('weekStart','重新开始七天','secondary') : ''),'week-modal','more')
}
function rules(){
  if(!isWheel) return arcade.rules()
  const steps=[
    ['一起选主题','昵称可以留空。先选双方都接受的热度、主题和升温节奏。点击转盘中央可以试玩，带计时器的挑战可手动开始、暂停或重置。'],
    ['两个人轮流转','指针停在哪个主题，就抽取对应的挑战或真心话。部分题目区分角色，玩家一对应男方，玩家二对应女方。通用题两人都能抽到。'],
    ['不想做就跳过','点「完成，换人」后轮到对方。跳过会重新抽题，不换人也不计轮数。双方都愿意才继续。'],
    ['按你们的节奏升温','默认每完成 7 轮升一档，到「炽热」为止。第六档「字母圈」需手动选择并确认，黄灯暂停、红灯结束。']
  ]
  show('玩法说明','<ol class="rules">'+steps.map(([label,text])=>'<li><h3>'+label+'</h3><p>'+text+'</p></li>').join('')+
    '</ol><p class="muted">仅限成年人。题库共 '+prompts.length.toLocaleString('zh-CN')+' 道题，免费游玩，无需注册。</p>'+
    action('close','知道了'))
}
function toggle(list,value){
  return list.includes(value)?list.filter(x=>x!==value):[value,...list]
}
function applyMode() {
  if(invalidateOnlyFav()) notify('筛选后没有可玩的收藏，已关闭「只玩收藏」')
  save()
  render(true)
}
function sideCard(card,turn,round) {
  recentCard=card
  const who=card.role==null?'':roleName(card.role)+' · '
  const long=card.text.length>65?' wd-detail':''
  show('第 '+round+' 轮 · '+player(turn),'<div class="answer'+long+'"><div class="answer-icon">'+icon(card.topic)+'</div><b>'+who+safe(labels[card.topic]||'心动挑战')+(card.tier===5?' · 字母圈':'')+
    '</b><p>'+formatted(card,turn)+'</p>'+starButton(card.id)+'</div><div class="duo">'+action('arc-skip','跳过','secondary','reset')+action('arc-done','完成','primary','check')+'</div>','result-modal')
  // Other modes reference shared cards. Keep transient timer state on a copy.
  stopCountdown=countdown(modal.querySelector('.answer'),{...card},()=>{},enableSound,()=>tick(true))
  if(card.tier===5) signals()
}
function socialSettings(){
  show('游戏设置','<div class="names">'+[0,1].map(i=>'<label>玩家'+['一','二'][i]+'昵称<span class="name-box">'+avatar(i)+'<input data-nick="'+i+'" maxlength="12" autocomplete="off" placeholder="选填" value="'+safe(setup.names[i])+'"></span></label>').join(icon('love'))+
    '</div><div class="field-title heat"><h3>起始热度</h3><span>新游戏默认使用</span></div><div class="levels">'+heatControls(setup.tier,'pref-tier')+'</div>'+
    '<div class="options">'+row('topics',setup.tier===5?'圈内玩法':'挑战主题','已选 '+(setup.tier===5?(setup.circleTopics||circleTopics).length:setup.topics.length)+' 项','tiles')+row('pref-truth','加入真心话','','truth',setup.tier===5?(setup.circleTopics||circleTopics).includes('truth'):setup.truth)+
    (setup.tier===5?'':row('pace','升温节奏',setup.pace?'每 '+setup.pace+' 轮':'手动','speed'))+row('more','更多玩法','收藏和自定义','more')+'</div>'+
    '<p class="muted bottom-tip">主题和真心话筛选适用于从题库抽题的游戏。个人记录和情侣绑定在右上角账号里。</p>'+action('close','完成'))
  modal.querySelectorAll('[data-nick]').forEach(el=>el.addEventListener('change',()=>{setup.names[+el.dataset.nick]=el.value;save();arcade.view()}))
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]')
  if(!b||b.disabled) return
  const {do:act,id}=b.dataset
  if(spinning&&act!=='sound') return
  const n=Number(b.dataset.num)
  if(n===5&&['tier','liveTier','pref-tier','arc-tier'].includes(act)) return openCircle(act)
  if(setup.tier===5&&(act==='topics'||act==='allTopics')) return openCircle(isWheel?'tier':'pref-tier',act==='allTopics')
  if(setup.tier===5&&(act==='truth'||act==='pref-truth')){
    const next=toggle(setup.circleTopics||circleTopics,'truth')
    if(!next.length) return openCircle(isWheel?'tier':'pref-tier')
    setup.circleTopics=next
    applyMode()
    if(act==='pref-truth') socialSettings()
    return
  }
  if(act.startsWith('arc-')&&act!=='arc-settings') return arcade.handle(act,n)
  switch(act){
    case 'circle-confirm':pendingCircle?.();pendingCircle=null;break
    case 'arc-settings':socialSettings();break
    case 'pref-truth':setup.truth=!setup.truth;applyMode();socialSettings();break
    case 'pref-tier':setup.tier=n;arcade.changeTier(n);applyMode();socialSettings();break
    case 'how': rules();break
    case 'sound': sound=!sound;updateSound();enableSound();tick();save();break
    case 'close':close();break
    case 'start':start();break
    case 'spin':spin();break
    case 'reveal':resultSheet();break
    case 'retry':close();render();spin();break
    case 'skip':finish(true);break
    case 'done':finish(false);break
    case 'pass':
      if(game.result) return resultSheet()
      game.turn=1-game.turn;save();render();break
    case 'history':cardsList(true);break
    case 'end':
      show('返回游戏设置？','<p class="question">本局已完成 '+game.completed+' 轮。返回后会结束本局，保留昵称、收藏和自定义题目。</p><div class="duo">'+
        action('close','继续游戏','secondary')+action('confirmEnd','结束本局')+'</div>');break
    case 'confirmEnd':close();game=null;save();render(true);window.scrollTo(0,0);break
    case 'reset':setup=defaults();save();render(true);notify('已恢复默认设置');break
    case 'tier':switchLevel(n,false);break
    case 'liveTier':switchLevel(n,true);break
    case 'topics':chooseTopics();break
    case 'allTopics':chooseTopics(true);break
    case 'choose':selected=toggle(selected,id);paintTopics();break
    case 'group': {
      const group=n?intimate:romantic
      selected=group.every(k=>selected.includes(k))?selected.filter(k=>!group.includes(k)):[...new Set([...selected,...group])]
      paintTopics();break
    }
    case 'applyTopics':
      setup.topics=selected
      if(enableAll) {setup.truth=true;setup.onlyFav=false}
      close();applyMode();break
    case 'truth':setup.truth=!setup.truth;applyMode();break
    case 'pace':paceSheet();break
    case 'paceSet':setup.pace=n;close();save();render(true);break
    case 'more':moreSheet();break
    case 'favOnly':
      setup.onlyFav=!setup.onlyFav
      if(setup.onlyFav&&!scope().length) {
        setup.onlyFav=false
        show('只玩收藏','<p class="question">'+(stars.length?'当前主题或热度下没有收藏的题，请调整设置。':'先在试玩或游戏中点亮题目下方的爱心，就能只玩收藏。')+'</p>'+action('more','知道了'),'','more')
        return
      }
      applyMode();moreSheet();break
    case 'stars':cardsList();break
    case 'star':
      stars=toggle(stars,id)
      if(stars.includes(id)&&recentCard?.id===id&&!findCard(id)) extras[id]=recentCard
      if(!stars.includes(id)) delete extras[id]
      if(invalidateOnlyFav()||setup.onlyFav) {
        if(game?.result) renderLive()
        else render(true)
      }
      save()
      if(modal.classList.contains('favorites-modal')) {
        b.closest('article').remove()
        if(!modal.querySelector('article')) cardsList()
      } else b.outerHTML=starButton(id)
      break
    case 'custom':editCustom();break
    case 'add': {
      const input=$('entry'),text=input.value.trim()
      if(!text||custom.some(c=>c.text===text)) {
        input.setCustomValidity(text?'已经有这道题了':'请写下题目')
        input.reportValidity();input.oninput=()=>input.setCustomValidity('')
        return
      }
      custom.unshift({id:'c'+Date.now(),tier:-1,text,topic:'custom'})
      setup.useCustom=true
      setup.onlyFav=false
      applyMode();editCustom();break
    }
    case 'remove':
      custom=custom.filter(c=>c.id!==id)
      stars=stars.filter(s=>s!==id)
      applyMode();b.closest('article').remove();break
    case 'useCustom':setup.useCustom=!setup.useCustom;applyMode();b.setAttribute('aria-checked',setup.useCustom);break
    case 'week':weekSheet();break
    case 'weekStart':week={start:localDay(),done:[]};save();weekSheet();break
    case 'day':week.done=toggle(week.done,n);save();weekSheet();break
  }
})
for(const el of document.querySelectorAll('[data-icon]')) el.outerHTML=icon(el.dataset.icon)
for(const i of [0,1]){
  if(isWheel) $('name'+i).closest('.name-box').insertAdjacentHTML('beforebegin','<small class="wd-role">'+roleName(i)+'</small>')
  $('avatar'+i).innerHTML=avatar(i)
  $('name'+i).addEventListener('input',e=>{setup.names[i]=e.target.value;save()})
}
updateSound()
arcade=makeArcade({session,escape:safe,show,close,action,store,read,record,options:()=>setup,pool,atLevel,showCard:sideCard,heatControls,starButton,items,available:publicItems!==null})
if(isWheel) render(true)
document.querySelector('header').inert=false
document.querySelector('.hero').inert=false
if(game?.result) resultSheet()
if(isWheel && !game && new URLSearchParams(location.search).get('circle')==='1'){
  history.replaceState(null,'','/wheel')
  openCircle('tier')
}
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})
