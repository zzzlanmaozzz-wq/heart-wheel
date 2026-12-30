import {icon} from '../icons.js'

const ranges = [['短局',20,40],['中局',45,75],['长局',90,150]]
// Keep each theme independent. Verbal and role-play cards require no contact.
const sets = [
  ['耳语口令','truth',[
    ['低声点名','主导者挑一个双方喜欢的称呼，压低声音叫出它。回应者每次都换一种语气答「我在」。'],
    ['再靠近一点','主导者说「近一点」或「停在这里」，回应者决定距离。停下时，主导者说出此刻最迷人的细节。'],
    ['对视指令','主导者轻声说「看着我」，等目光交会，再说一句只有今晚才敢说的情话。对方可以随时移开视线。'],
    ['声音的温度','主导者用哄人、调皮和郑重三种语气说「今晚听我的」。回应者选最心动的一种，再请对方说一遍。'],
    ['秘密接头','主导者定一句耳语暗号，回应者设计一句回令。试着把它们自然地藏进一段寻常的约会对话里。'],
    ['听我倒数','主导者从五开始慢慢倒数，每数一次就透露一点心意。数到一时，让对方猜最后的心愿。'],
    ['说给我听','主导者说「告诉我你现在最想要什么」，回应者用一句话回答。主导者用自己的方式复述，问一句「是这样吗？」'],
  ]],
  ['专属赞赏','wish',[
    ['只夸你一次','主导者请对方摆出最自信的神情，慢慢欣赏，再用一句具体的赞美让对方知道哪里最打动你。'],
    ['领奖台','主导者颁发今晚的「最会撩人奖」。回应者只靠一个眼神致谢，主导者再加一条藏着私心的颁奖词。'],
    ['多说一句','主导者轻声夸一处令自己着迷的细节。每当对方说「再来」，就换一个新细节，直到倒计时结束。'],
    ['称呼的秘密','主导者问对方想听什么称呼，把它嵌进三句逐渐大胆的赞美里。每次说完都等一个回应。'],
    ['你的奖励','主导者给出「微笑」「眨眼」「说想我」三个选项。对方挑一项完成后，主导者送上一句专属表扬。'],
    ['越说越轻','主导者每说一次「你刚才真迷人」，就把声音放轻一点。回应者可以喊停，指定最想再听一次的版本。'],
    ['认真一点','主导者挑一句藏了很久的夸奖，先用玩笑语气说，再看着对方的眼睛，认真说出那句心里话。'],
  ]],
  ['角色扮演','role',[
    ['假面舞会','主导者是舞会主人，回应者是压轴来宾。主人用三句话发出独处邀请，来宾可以加一条自己的条件。'],
    ['午夜电台','主导者主持深夜热线，请唯一的听众点播一句大胆告白。先确认彼此愿意，再低声念出那句台词。'],
    ['私人试镜','主导者扮演导演，给出「初次见面」和「藏不住心动」两幕戏。对方只用眼神和表情演完它们。'],
    ['管家的菜单','主导者是今晚的贵宾，向私人管家点一份浪漫服务。管家把愿意提供的内容编进菜单，今晚先过过戏瘾。'],
    ['特别通行证','主导者守着一座秘密花园，请对方用一句足够动人的邀请来换通行证。回应者也可以反过来索要一条线索。'],
    ['今晚的契约','主导者拟一条只在本轮有效的趣味称呼规则，回应者可以修改。两人说好后，按约定演一段晚安告别。'],
    ['舞台返场','主导者扮演台下唯一的观众，指定一句想听的谢幕词。回应者自由发挥，让它听起来像只对一个人的表白。'],
  ]],
  ['亲昵拥抱','hug',[
    ['等你说好','主导者张开手臂，问「现在可以抱你吗？」等对方答应并主动靠近，再按对方喜欢的力度慢慢相拥。'],
    ['慢舞一段','主导者邀请对方共舞。双方点头后，轻轻环住彼此，主导者带着两人原地摇摆，随时可以松开。'],
    ['留一点距离','主导者提议从牵手开始。回应者可以邀请一个拥抱，也可以只握着手。每一次靠近都跟着对方的选择。'],
    ['拥抱菜单','主导者提供两个选项，面对面拥抱或并肩依偎。对方选好后，问清想抱多久，按约定轻轻靠近。'],
    ['专属靠枕','主导者拍拍自己的肩膀，邀请对方靠一会儿。如果对方愿意，就侧身拥抱，轻声问一句「这样舒服吗？」'],
    ['从侧面来','主导者站在对方看得见的位置，问可不可以从侧面抱一下。回应者决定何时开始，也可以随时松开。'],
    ['手心里的邀请','主导者摊开手掌，请对方在手心写下「抱」或「等」。按照对方的选择，分享一个拥抱或安静相伴。'],
  ]],
  ['温柔亲吻','kiss',[
    ['选一个吻','主导者提出两个愿意亲吻的位置，比如手背和脸颊。对方可以另选，也可以拒绝。两人说好后，才轻轻一吻。'],
    ['唇边的倒数','主导者轻声数到三，每一拍都留给对方说停的机会。双方仍然期待的话，在最后一拍交换一个吻。'],
    ['慢镜头','主导者导演一场慢镜头吻戏，先请对方选好亲吻的位置和时长，再用一个缓慢的靠近演出期待。'],
    ['一句一吻','主导者说一句今晚的心愿，回应者可以答一句情话，或邀请一个吻。主导者确认后再行动。'],
    ['给你的印章','主导者把一个手背吻当成奖励，邀请对方伸出手。得到清楚的同意后再亲吻，让对方决定是否还要一次。'],
    ['偷心暗号','主导者设计一句求吻暗号，等对方给出明确的回应，再分享一个喜欢的吻。每次都可以换个答案。'],
    ['最后一幕','主导者用一句台词挽留准备告别的恋人。对方可以选择一个额头吻来为这场戏收尾，也可以挥手道别。'],
  ]],
  ['隔衣轻拍','love',[
    ['轻拍暗号','主导者先在软垫上演示轻拍节奏。两人都愿意时，由回应者发出暗号，主导者隔衣轻拍臀部一下。'],
    ['左边或右边','主导者请对方选左侧、右侧或只拍枕头。得到确认后，轻拍选定一侧的衣物或枕头一次。'],
    ['听你的节拍','回应者用指尖敲出一拍或两拍。主导者在软垫上重复，两人都同意后才照着这个节奏隔衣轻拍臀部。'],
    ['口头预约','主导者扮演私人礼宾员，邀请对方预约一次隔衣轻拍臀部。由对方选时机，开始前再问一次是否愿意。'],
    ['倒数和留白','主导者慢慢数到三，由对方决定最后一拍落在软枕上，还是经双方确认后隔衣轻拍臀部一下。'],
    ['默契谢幕','主导者请对方选个谢幕动作。可以只在软枕上拍两声，也可以约定在对方回眸后，隔衣轻拍臀部一下。'],
    ['听我回令','主导者说「准备好了吗」，回应者选择「等一下」「今天跳过」或「可以」。只有双方同意才隔衣轻拍臀部一次。'],
  ]],
]

const pick = n=>Math.floor(Math.random()*n)
const pad = n=>String(n).padStart(2,'0')
const clock = seconds=>pad(Math.floor(seconds/60))+':'+pad(seconds%60)
const action=(key,txt,style='sw-secondary',symbol='')=>
  `<button type="button" class="sw-button ${style}" data-swap="${key}">${symbol?icon(symbol):''}${txt}</button>`
const ticks=Array.from({length:60},(_,i)=>`<line x1="160" x2="160" y1="16" y2="${i%5?21:27}" transform="rotate(${i*6} 160 160)" />`).join('')
const allCards=sets.flatMap(([theme,symbol,list],category)=>list.map(([title,body])=>({theme,symbol,category,title,body})))

export function mountSwap(root,host) {
  const esc=host.escape
  const names=[0,1].map(i=>host.options?.().names?.[i]?.trim()||['玩家一','玩家二'][i])
  const name=i=>esc(names[i])
  const settings={range:1,lead:0,allowed:[true,true,true,false,false,false],agreed:[false,false]}
  let lead=0, phase='setup', interval, ends=0, left=0, length=0, task, options=[], used=new Set()
  let scores=[0,0], previousLeader=null
  const done=()=>scores[0]+scores[1]
  const allowed=()=>allCards.filter(c=>settings.allowed[c.category])
  const sound=()=>host.sound?.()
  const valid=()=>settings.agreed.every(Boolean)&&settings.allowed.some(Boolean)
  const phaseTitle=()=>({setup:'准备开始',active:'计时中',paused:'已暂停',switch:'已交换角色',pick:'选择任务',rest:'本局结束'})[phase]
  const intervalText=()=>ranges[settings.range].slice(1).join('–')+' 秒'
  root.classList.add('swap-night')
  root.innerHTML=`<div class="sw-header"><span></span><h1>角色互换夜</h1><span></span></div>
    <div class="sw-layout"><section class="sw-stage" aria-label="计时与角色"></section><section class="sw-panel"></section></div>
    <div class="sw-announce" role="status" aria-live="polite"></div>`
  const stage=root.querySelector('.sw-stage'),panel=root.querySelector('.sw-panel')
  const say=s=>{root.querySelector('.sw-announce').textContent=s}
  const setTitle=(title,label='')=>`<div class="sw-line"><h2>${title}</h2>${label?'<small>'+label+'</small>':''}</div>`
  const footer=()=>`<p class="sw-safety">${icon('shield')}任何一方说停，就马上停止。换题不扣分。</p>`
  const countLabel=()=>done()+' 轮已完成'
  function stageContent(){
    const initial=phase==='setup', rest=phase==='rest'
    const paused=phase==='paused'
    const statement=rest?'好好照顾彼此':initial?'每轮随机计时':phase==='switch'?'轮到新的主导者':phase==='pick'?'由主导者选题':paused?'准备好再继续':'到点自动换人'
    const time=initial||phase==='pick'?intervalText():rest?done()+' 轮':phase==='switch'?'换你了':clock(Math.ceil(left/1000))
    const role=(i,first)=>`<div class="sw-identity ${first?'sw-lead':''}">
      <small>${icon(first?'lead':'wish')}${rest?'主导 '+scores[i]+' 轮':first?'主导者':'回应者'}</small>
      <b>${name(i)}</b></div>`
    stage.innerHTML=`<div class="sw-dial"><svg class="sw-ring" viewBox="0 0 320 320" aria-hidden="true">
      <defs><linearGradient id="sw-gild" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#ffeec3"/><stop offset=".6" stop-color="#ecb473"/><stop offset="1" stop-color="#d47969"/></linearGradient></defs>
      <circle cx="160" cy="160" r="153" class="sw-fine"/><g class="sw-ticks">${ticks}</g>
      <circle cx="160" cy="160" r="124" class="sw-track"/><circle cx="160" cy="160" r="124" class="sw-progress" pathLength="100" stroke-dasharray="100" transform="rotate(-90 160 160)"/>
      <circle cx="160" cy="160" r="114" class="sw-fine"/></svg>
      <div class="sw-face"><img width="130" height="130" src="/assets/item-9.webp" alt="">
        <output role="timer" aria-label="${initial?'每轮时长':'本轮倒计时'}">${time}</output>
        <small>${statement}</small></div></div>
      <div class="sw-roles">${role(lead,true)}
      ${initial?'<button type="button" class="sw-exchange" data-swap="flip" aria-label="交换初始角色">'+icon('reset')+'</button>':'<i class="sw-exchange">'+icon('reset')+'</i>'}
      ${role(1-lead,false)}</div>
      ${initial?'<button type="button" data-swap="flip" class="sw-flip">交换初始角色</button>':'<p class="sw-rounds">'+countLabel()+'</p>'}`
    if(phase==='active'||paused) paintClock()
  }
  function configuration() {
    const choices=ranges.map(([title,lo,hi],i)=>`<button type="button" data-swap="range" data-n="${i}" aria-pressed="${settings.range===i}"><b>${title}</b><span>${lo}–${hi} 秒</span></button>`).join('')
    const topics=sets.map(([title,symbol],i)=>`<button type="button" data-swap="theme" data-n="${i}" aria-pressed="${settings.allowed[i]}">${icon(symbol)}${title}</button>`).join('')
    const agrees=[0,1].map(i=>`<label><input type="checkbox" data-swap="agree" data-n="${i}" ${settings.agreed[i]?'checked':''}><span>${name(i)} · ${i===lead?'先主导':'先回应'}</span></label>`).join('')
    return setTitle('今晚的节奏','每轮随机倒计时')+
      `<div class="sw-ranges" role="group" aria-label="计时范围">${choices}</div>
      ${setTitle('双方愿意尝试的主题',allowed().length+' 道可抽')}
      <div class="sw-themes" role="group" aria-label="参与主题">${topics}</div>
      ${settings.allowed.some(Boolean)?'':'<p class="sw-alert">请至少选择一个双方愿意的主题。</p>'}
      <div class="sw-agreement"><p>双方均已满 18 岁，同意轮流主导和回应。请分别确认，任何时候都可以拒绝或退出。</p>
      <div class="sw-consent">${agrees}</div></div>
      <div class="sw-controls">${action('start','随机开局','sw-primary','play')}${action('pick','先挑任务')}</div>
      <p class="sw-hint">计时结束自动换人，确认后再开启下一轮。</p>`
  }
  function taskPanel(){
    return setTitle('第 '+(done()+1)+' 轮',phaseTitle())+
      `<article class="sw-task"><span class="sw-type">${icon(task.symbol)}${task.theme}</span>
       <h3>${task.title}</h3><p>${task.body}</p></article>
       <div class="sw-controls">${phase==='paused'?action('resume','继续计时','sw-primary','play'):action('pause','暂停计时','sw-primary')}
       ${action('skip','跳过换题','sw-secondary','reset')}</div>
       <div class="sw-links">${action('pick','自己选题','sw-link')}${action('stop','结束并照顾彼此','sw-stop')}</div>`+footer()
  }
  function choosePanel(){
    return setTitle('挑一项任务',intervalText())+
      `<div class="sw-options">${options.map((c,i)=>`<button type="button" data-swap="select" data-n="${i}"><b>${icon(c.symbol)}${c.title}</b><span>${c.body}</span></button>`).join('')}</div>
      <div class="sw-links">${action('pick','换一组','sw-link','reset')}${action('stop','结束游戏','sw-stop')}</div>`+
      '<p class="sw-hint">选中即开始随机倒计时。只做你们都愿意的部分。</p>'
  }
  function switchPanel(){
    return setTitle('交换角色',countLabel())+`<article class="sw-task sw-transfer">
      ${icon('reset')}<h3>轮到 ${name(lead)} 主导</h3><p>请先停下上一轮的动作。${name(previousLeader)}，现在由你回应。两人都准备好，再选下一项。</p></article>
      <div class="sw-controls">${action('start','随机下一轮','sw-primary','play')}${action('pick','自己选题')}</div>
      ${action('stop','结束并照顾彼此','sw-stop')}`
  }
  function restPanel(){
    return setTitle('回到彼此身边',countLabel())+`<div class="sw-after">
      <p>用平时的称呼叫一声对方，放下角色。留一点时间，听听彼此真正的感受。</p>
      <ol><li>现在想要一个拥抱、一杯水，还是一点独处时间？</li><li>哪一刻觉得被理解？有没有希望下次改变的地方？</li><li>如果还不想谈，就约好之后再聊。</li></ol>
      </div>${action('again','重新约定下一局','sw-primary','reset')}
      <a class="sw-home" href="/">返回游戏大厅</a>`
  }
  function updateReadiness(){
    for(const b of panel.querySelectorAll('[data-swap="start"],[data-swap="pick"]')) b.disabled=!valid()
  }
  function render(focus=''){
    root.dataset.phase=phase
    stageContent()
    panel.innerHTML=phase==='setup'?configuration():phase==='pick'?choosePanel():phase==='switch'?switchPanel():phase==='rest'?restPanel():taskPanel()
    updateReadiness()
    if(focus) root.querySelector(focus)?.focus({preventScroll:true})
    say(phase==='setup'?'请双方分别确认':phase==='rest'?'本局结束，完成 '+done()+' 轮':phaseTitle()+'，由 '+names[lead]+' 主导，'+names[1-lead]+' 回应。'+(phase==='active'?task.body:''))
  }
  function paintClock(){
    const dial=stage.querySelector('output')
    const value=clock(Math.ceil(left/1000))
    if(dial.textContent!==value) dial.textContent=value
    stage.querySelector('.sw-progress').style.strokeDashoffset=String(100*(1-left/length))
  }
  function offer(count) {
    const pool=allowed()
    const ready=pool.filter(c=>!used.has(c))
    if(ready.length<count) {
      used.clear()
      ready.push(...pool.filter(c=>!ready.includes(c)&&c!==task))
    }
    const chosen=[]
    while(chosen.length<count&&ready.length) chosen.push(...ready.splice(pick(ready.length),1))
    for (const c of chosen) used.add(c)
    return chosen
  }
  function tick(){
    if(!root.isConnected||phase!=='active') return clearInterval(interval)
    left=Math.max(0,ends-performance.now())
    if(left>0) return paintClock()
    clearInterval(interval)
    previousLeader=lead
    scores[lead]++
    lead=1-lead
    phase='switch'
    render('[data-swap="start"]')
    sound()
    host.record?.()
  }
  function begin(card){
    if(!valid()||!card) return
    clearInterval(interval)
    task=card
    const [,low,high]=ranges[settings.range]
    length=left=(low+pick(high-low+1))*1000
    resume()
  }
  function resume(){
    clearInterval(interval)
    phase='active'
    ends=performance.now()+left
    render('[data-swap="pause"]')
    interval=setInterval(tick,125)
    sound()
  }
  function pause(){
    if(phase!=='active')return
    tick()
    if(phase!=='active')return
    clearInterval(interval)
    phase='paused'
    render('[data-swap="resume"]')
  }
  function stop(){
    clearInterval(interval)
    phase='rest'
    task=null
    options=[]
    render('[data-swap="again"]')
  }
  function revoke(){
    settings.agreed.fill(false)
  }
  function handleClick(event) {
    const button=event.target.closest('button[data-swap]')
    if(!button||button.disabled) return
    const act=button.dataset.swap, n=Number(button.dataset.n)
    if(phase==='setup'&&['range','theme','flip'].includes(act)){
      if(act==='range'&&n===settings.range)return
      if(act==='range')settings.range=n
      if(act==='theme')settings.allowed[n]=!settings.allowed[n]
      if(act==='flip')settings.lead=lead=1-lead
      revoke()
      render('[data-swap="'+act+'"]'+(Number.isInteger(n)?'[data-n="'+n+'"]':''))
      return
    }
    if(act==='again'&&phase==='rest'){
      lead=settings.lead
      phase='setup'
      scores=[0,0]
      used.clear()
      revoke()
      render('[data-swap="range"][aria-pressed="true"]')
    }
    if(act==='stop')return stop()
    if(act==='pause')return pause()
    if(act==='resume'&&phase==='paused')return resume()
    if(!valid()) return
    if(act==='pick') {
      clearInterval(interval)
      phase='pick'
      options=offer(3)
      render('[data-swap="select"]')
    }
    if(act==='select'&&phase==='pick')begin(options[n])
    if(act==='start'||act==='skip')begin(offer(1)[0])
    if(phase!=='setup'&&root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'})
  }
  function handleConsent(event){
    const b=event.target
    if(!b.matches('input[data-swap="agree"]'))return
    settings.agreed[Number(b.dataset.n)]=b.checked
    updateReadiness()
  }
  root.addEventListener('change',handleConsent)
  root.addEventListener('click',handleClick)
  const onVisibility=()=>{if(document.hidden)pause()}
  const onKey=event=>{
    if(!root.isConnected||document.querySelector('dialog[open]'))return
    if(event.key==='Escape'&&(phase==='active'||phase==='paused'||phase==='pick'||phase==='switch'))stop()
  }
  const onOverlay=()=>{if(document.querySelector('dialog[open]'))pause()}
  const observer=new MutationObserver(onOverlay)
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  document.addEventListener('visibilitychange',onVisibility)
  document.addEventListener('keydown',onKey)
  render()
  return ()=>{
    observer.disconnect()
    clearInterval(interval)
    document.removeEventListener('visibilitychange',onVisibility)
    document.removeEventListener('keydown',onKey)
    root.removeEventListener('change',handleConsent)
    root.removeEventListener('click',handleClick)
  }
}
