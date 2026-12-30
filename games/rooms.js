import { icon, avatar } from '../icons.js'
import { roomArt } from './room-art.js'

const library = {
  auction:['欲望拍卖行','密封出价，竞拍一场表演','每人 100 枚心币，5 枚起拍，每次加 5 枚。价高者成交，同价抽签。完成得 2 分，每满 20 枚再加 1 分。每轮补 10 枚，最多 100 枚。','date',3],
  secret:['秘密指令','悄悄接一张只有你知道的任务','每人领取一条私密任务，融入现场聊天，完成后自己报到得 1 分。任务不会公开。','custom',1],
  forbidden:['禁词挑战','边聊边躲开最容易脱口而出的词','每人一个禁词。自报或被半数其他玩家指出会抽到额外挑战，可以跳过。参与且没触发得 1 分。','sound',7],
  masquerade:['假面俱乐部','用即兴表演让别人猜出你的身份','轮值演员只看自己的身份，自由表演。其他人从四张面具里投票，猜对得 1 分，有人猜中演员得 2 分。','role',6],
  king:['国王游戏','先挑王令，再点神秘号码','除国王外每人私下领取一个号码。国王从三道王令中挑一条，再点一个号码执行。完成后该玩家得 2 分，国王得 1 分。','lead',4],
  spy:['谁是老司机','描述自己的词，找出拿到异词的人','有一人的词与其他人不同。轮流描述后匿名投票。异词者独得最高票时，投对的人各得 1 分。否则，参与投票的异词者得 2 分。','gaze',2],
  trial:['匿名审判庭','匿名出题，全场票选，再一起表态','每人自拟或选一道问题。匿名打乱后投票选题，平票抽签。入选题交给全场表态，参与表态得 1 分。不公开出题人和个人选择。','truth',7],
  bomb:['心动炸弹','在引线燃尽前把挑战传出去','拿到炸弹就完成提示并传给下一位。限时为设定时长的一半至全长。成功传过且最后没拿着的玩家各得 1 分。持有者可直接熄火。','speed',8],
  likely:['谁最有可能','全员提名，找出派对的隐藏主角','读完问题，每人匿名投给另一位玩家。票数最高的人得 2 分，平票共同得分。','wish',0],
  bottle:['欲望漂流瓶','匿名寄出一句话，等一封回音','至少两人投瓶才能交换，每人只读到一封别人的信。选择一句回音得 1 分，内容只发给寄信人。','solo',5],
  signal:['暗号猎人','谁先发出了秘密暗号？','猎人与发令者私下获得同一个暗号。发令者悄悄做两次动作，其他人模仿。猎人猜对得 2 分，否则发令者得 2 分。','gaze',9],
  captain:['今晚听谁的','猜数争队长，赢了你发令','30 秒猜数赛。每人猜一次，最接近目标数的人当队长，并列时抽签。队长从两条指令里挑一条，全场挑战，完成得 1 分。','sync',4]
}
const heats = ['轻松','心动','大胆']
const packs = {mix:'随机场景',friends:'朋友聚会',date:'约会情境',stage:'即兴剧场'}
const teams = {solo:'个人积分',random:'随机分两队',pairs:'按入座顺序配对'}
const steps = {lobby:'等待加入',bid:'秘密竞价',play:'任务进行中',ask:'匿名出题',poll:'票选问题',guess:'猜数赛',decree:'选择王令',vote:'投票中',hunt:'寻找暗号',write:'写一封信',read:'收取回音',choose:'等待选择',perform:'表演时间',result:'本轮结算',done:'本局回顾'}
const minimum = game=>['spy','signal','trial','likely'].includes(game)?3:2
const maximum = game=>game==='trial'?15:20
const opt = (value,text,selected)=>'<option value="'+value+'"'+(selected?' selected':'')+'>'+text+'</option>'
const options = (records,chosen)=>Object.entries(records).map(([k,t])=>opt(k,t,k===chosen)).join('')
const btn = (action,text,cls='rm-link',extra='')=>'<button type="button" data-room="'+action+'" class="'+cls+'" '+extra+'>'+text+'</button>'
const hot = 'btn primary', light='btn secondary'
const numbers = (start,end,def,suffix)=>Array.from({length:end-start+1},(_,i)=>opt(i+start,(i+start)+suffix,i+start===def)).join('')
const teamName = (settings,n)=>settings.teams==='random'?['','樱桃队','蜜桃队'][n]:'第 '+n+' 组'
const deckInfo = cfg=>[heats[cfg.heat]||'热度开局揭晓',packs[cfg.deck],teams[cfg.teams],cfg.anonymous?'匿名':'昵称'].join(' · ')
const heatField = key=>'<fieldset><legend>我的热度上限 <small>仅自己可见</small></legend><div class="rm-heat">'+heats.map((h,i)=>'<label><input type="radio" value="'+i+'" name="'+key+'" '+(!i?'checked':'')+'><span>'+icon(['wish','love','speed'][i])+h+'</span></label>').join('')+'</div></fieldset>'

async function request(route,body) {
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),10000)
  try{
    const opts={mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal}
    if(body) Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const res=await fetch('/api/rooms/'+route,opts)
    const payload=await res.json()
    if(!res.ok) throw Object.assign(new Error(payload.error||'暂时无法连接房间'),{status:res.status})
    return payload
  } catch(error) {
    if(error.status) throw error
    throw new Error('网络连接不稳定，请稍后再试。')
  } finally {clearTimeout(timeout)}
}

export function mountRooms(root,host) {
  root.classList.add('rm-center')
  const esc=host.escape
  const params=new URLSearchParams(location.search)
  const requested=params.get('game')
  let game=Object.prototype.hasOwnProperty.call(library,requested)?requested:'auction'
  let code=/^[0-9]{6}$/.test(params.get('code'))?params.get('code'):''
  let tab=code||params.get('join')==='1'?'join':'create', nickname=''
  let room=null, showSecret=false, inviteOpen=false, confirmAction=null, pending=false
  let timer, pollTimer, epoch=0, offset=0, draft='', warning=''
  const $=sel=>root.querySelector(sel)
  const gameSelect=Object.fromEntries(Object.entries(library).map(([key,v])=>[key,v[0]]))
  const url=()=>location.origin+'/rooms?code='+code
  const own=()=>room.me===room.host
  const me=()=>room.players.find(p=>p.id===room.me)

  function notice(text='',failed=true){
    const node=$('.rm-status')
    if(!node) return
    node.textContent=text
    node.classList.toggle('rm-err',failed)
    if(text) node.scrollIntoView({block:'nearest'})
  }
  const statusBox='<p role="status" aria-live="polite" class="rm-status"></p>'
  function entry(){
    const create=tab==='create'
    root.innerHTML='<div class="rm-layout rm-entry">'+
      '<aside class="rm-cover"></aside><div class="rm-paper">'+
      '<div class="rm-tabs">'+['create','join'].map((key,i)=>btn(key,i?'加入房间':'创建房间','', 'aria-pressed="'+(key===tab)+'"')).join('')+'</div>'+
      '<form class="rm-form" autocomplete="off">'+
      '<label>房间昵称<input name="nickname" value="'+esc(nickname)+'" placeholder="大家怎么称呼你" required></label>'+
      (create?'<label>本局玩法<select name="game">'+options(gameSelect,game)+'</select></label>'+
      '<div class="rm-fields"><label>人数上限<select name="capacity"></select></label>'+
      '<label>总轮数<select name="rounds">'+numbers(1,12,5,' 轮')+'</select></label>'+
      '<label>每步限时<select name="seconds">'+[30,45,60,90,120].map(s=>opt(s,s+' 秒',s===60)).join('')+'</select></label></div>'+
      heatField('heat')+
      '<div class="rm-fields rm-two"><label>场景题库<select name="deck">'+options(packs,'mix')+'</select></label>'+
      '<label>分组方式<select name="teams">'+options(teams,'solo')+'</select></label></div>'+
      '<p class="rm-small rm-team-tip" hidden>按两人一组入座，人数为单数时最后一组三人。</p>'+
      '<label class="rm-toggle"><input type="checkbox" name="anonymous"><span>匿名入座<small>所有人只显示玩家编号</small></span><i></i></label>'
      :'<label>六位房间号<input class="rm-code-field" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" value="'+code+'" required></label>'+heatField('ceiling'))+
      '<p class="rm-small rm-agree">'+icon('shield')+'仅限成年人。开局按全员最低上限出题，不公开个人选择。可随时跳过或退出。</p>'+
      statusBox+'<button type="submit" class="btn primary">'+(create?'创建私人房间':'加入房间')+icon('next')+'</button></form></div></div>'
    $('form.rm-form').onsubmit=submit
    if(create){
      $('[name="game"]').onchange=e=>{game=e.target.value;updateEntry()}
      $('[name="teams"]').onchange=e=>$('.rm-team-tip').hidden=e.target.value!=='pairs'
    }
    updateEntry()
  }
  function updateEntry(){
    const [title,hint,description,symbol]=library[game]
    const create=tab==='create'
    if(create){
      const cap=$('[name=capacity]')
      cap.innerHTML=numbers(minimum(game),maximum(game),Math.min(maximum(game),Math.max(minimum(game),Number(cap.value)||8)),' 人')
    }
    $('.rm-cover').innerHTML='<div class="rm-emblem">'+roomArt(create?game:'secret')+'</div><div>'+
      '<span class="rm-kicker">'+icon(create?symbol:'sync')+(create?'多人游戏 · '+minimum(game)+'–'+maximum(game)+' 人':'好友邀请')+'</span>'+
      '<h1>'+(create?title:'一起入座')+'</h1><strong>'+(create?hint:'输入朋友分享的六位房间号')+'</strong>'+
      '<p>'+(create?description:'不用注册，用一个房间昵称就能和朋友一起玩。已经开局的房间要等下一局才能加入。')+'</p></div>'
  }
  async function submit(event){
    event.preventDefault()
    if(pending) return
    const form=event.currentTarget
    const data=Object.fromEntries(new FormData(form))
    nickname=data.nickname.normalize('NFKC').trim()
    if(!/^[\p{L}\p{N}·_-]{1,16}$/u.test(nickname)) return notice('昵称限 1 至 16 个字，可用汉字、字母、数字和 _ - ·')
    if(tab==='create'){
      for(const k of ['rounds','seconds','heat','capacity']) data[k]=Number(data[k])
      data.anonymous=!!data.anonymous
    }else data.ceiling=Number(data.ceiling)
    pending=true
    const button=form.querySelector('[type=submit]')
    button.disabled=true
    try{
      const response=await request(tab,data)
      code=response.code
      history.replaceState(null,'','/rooms?code='+code)
      apply(response)
    }catch(err){notice(err.message)}
    finally{pending=false;button.disabled=false;schedule()}
  }

  function roomTop(){
    const cfg=room.settings, item=library[cfg.game]
    return '<div class="rm-top"><div><span class="rm-kicker">'+icon(item[3])+'私人房间 · '+code+'</span><h1>'+item[0]+'</h1></div>'+
      '<div class="rm-tools">'+btn('invite',icon('plus')+'邀请')+btn('leave','退出')+'</div></div>'
  }
  function invitation(){
    return '<div class="rm-invite"><div><span>'+(room.phase==='lobby'?'房间号':'下局可加入')+'</span><strong>'+code+'</strong>'+
      '<div class="rm-inline">'+btn('copy',icon('custom')+'复制链接')+
      (navigator.share?btn('share',icon('next')+'分享'):'')+'</div></div>'+
      '<div class="rm-qr"><img width="110" height="110" src="/api/rooms/qr?code='+code+'" alt="邀请好友进房二维码"></div></div>'
  }
  function roster(){
    const cfg=room.settings
    const scoreboard=room.phase==='done'||room.phase==='result'
    const players=room.players.slice()
    if(scoreboard) players.sort((a,b)=>b.score-a.score)
    const totals={}
    for(const p of players) if(p.team) totals[p.team]=(totals[p.team]||0)+p.score
    const ranking=Object.entries(totals).sort((a,b)=>b[1]-a[1])
    return '<aside class="rm-paper rm-roster"><div class="rm-row"><h2>'+icon('sync')+'在座玩家</h2><span>'+players.length+' / '+cfg.capacity+'</span></div>'+
      (ranking.length?'<div class="rm-totals">'+ranking.map(([t,n])=>'<span>'+teamName(cfg,t)+' <b>'+n+' 分</b></span>').join('')+'</div>':'')+
      '<ul>'+players.map(p=>{
        const names=esc(p.label)
        const hostTag=p.id===room.host?'<span class="rm-host">'+icon('lead')+'房主</span>':''
        return '<li class="'+(p.id===room.me?'rm-self':'')+'">'+avatar(parseInt(p.id[0],16)%2)+
          '<div><bdi>'+names+'</bdi>'+(p.id===room.me?' <em>我</em>':'')+hostTag+
          (p.team?'<small>'+teamName(cfg,p.team)+'</small>':'')+'</div>'+
          (room.phase!=='lobby'?'<strong>'+p.score+' 分</strong>':own()&&p.id!==room.me?
            btn('kick',icon('x'),'rm-remove','data-player="'+p.id+'" aria-label="请 '+names+' 离开"'):'')+'</li>'
      }).join('')+'</ul><p class="rm-small">房间只对持有房间号的人开放。连续两小时无人操作后失效。</p></aside>'
  }
  function lobby(){
    const cfg=room.settings, left=minimum(cfg.game)-room.players.length
    return invitation()+'<div class="rm-summary"><h2>'+library[cfg.game][1]+'</h2><p>'+library[cfg.game][2]+'</p>'+
      '<strong>'+cfg.rounds+' 轮 · 每步 '+cfg.seconds+' 秒 · '+deckInfo(cfg)+'</strong>'+
      '<p class="rm-small">开局后按全员最低上限锁定热度。有人离开或再来一局，房间热度也不会升高。</p></div>'+
      (own()?btn('start',icon('play')+(left>0?'还差 '+left+' 人':'开始游戏'),hot,left>0?'disabled':''):
       '<p class="rm-wait">已入座，等房主开始游戏</p>')
  }
  function recap(row){
    return '<article class="rm-result"><span class="rm-kicker">'+icon('wish')+'第 '+row.round+' 轮</span><p>'+esc(row.title)+'</p>'+
      '<strong>'+esc(row.message)+'</strong><div class="rm-gains">'+row.awards.map(([name,gain])=>'<span>'+esc(name)+' +'+gain+'</span>').join('')+'</div></article>'
  }
  function finish(){
    const done=room.phase==='done', last=room.round>=room.settings.rounds
    const totals=new Map()
    for(const p of room.players){
      const key=p.team?teamName(room.settings,p.team):p.label
      totals.set(key,(totals.get(key)||0)+p.score)
    }
    const best=Math.max(...totals.values())
    const winners=[...totals.keys()].filter(k=>totals.get(k)===best)
    const title=best?esc(winners.join('、'))+(winners.length>1?' 并列第一':' 获胜')+' · '+best+' 分':'本局没有计分'
    return (done?'<h2 class="rm-final">'+icon('lead')+'本局回顾</h2><p class="rm-wait rm-champion">'+title+'</p>':'')+
      (done?room.history:[room.history[0]]).map(recap).join('')+
      (room.receipt?'<p class="rm-letter">你的回音 · '+esc(room.receipt)+'</p>':'')+
      (own()?btn(done?'again':'next',done?'再来一局':last?'查看本局回顾':'下一轮'+icon('next'),hot):
      '<p class="rm-wait">'+(done?'本局结束，可以等待新局或退出。':'等房主继续')+'</p>')
  }
  function answers(){
    const left=room.choices
    if(room.responded) return '<p class="rm-wait">'+icon('check')+'已提交，等待其他人</p>'
    if(!left.length) return '<p class="rm-wait">等待其他玩家行动…</p>'
    const first=left[0][0]
    if(first==='send') return '<form class="rm-letter-form"><label>仅一位随机玩家能读到这封信<textarea name="letter" required minlength="2" maxlength="60" placeholder="写一两句，别留下真实姓名或联系方式"></textarea></label><button class="btn primary" type="submit">匿名投瓶</button></form>'
    if(first==='bid') return '<form class="rm-bid-form"><label>剩余 '+me().chips+' 枚心币<select name="bid">'+left.map(([,v])=>opt(v,v+' 枚',false)).join('')+'</select></label><button class="btn primary" type="submit">确认出价</button></form><p class="rm-small rm-cost"></p>'
    if(first==='guess') return '<form class="rm-guess-form"><label>我的数字<input type="text" inputmode="numeric" pattern="[1-9][0-9]?" name="guess" autocomplete="off" maxlength="2" placeholder="1–99" required></label><button type="submit" class="btn primary">提交猜测</button></form>'
    const ask=room.phase==='ask'
    const form=ask?'<form class="rm-letter-form rm-question"><label>我的匿名问题<textarea name="question" minlength="4" maxlength="60" required placeholder="4 至 60 字，遵守本轮热度，不含人名或联系方式"></textarea></label><button type="submit" class="btn primary">匿名提交</button></form><p class="rm-small rm-prepared">也可以直接选择一道预设题</p>':''
    return form+'<div class="rm-choices '+(left.length===1||ask||room.phase==='poll'||room.phase==='decree'?'rm-single':'')+'">'+left.map(([a,v,label],i)=>
      a==='ask'?'':btn('choose',esc(label),left.length===1?hot:light,'data-i="'+i+'" data-move="'+a+'"')).join('')+'</div>'
  }
  function stage(){
    const cfg=room.settings
    return '<div class="rm-row rm-round"><b>第 '+room.round+' / '+cfg.rounds+' 轮 · '+steps[room.phase]+'</b><span class="rm-clock"></span></div>'+
      '<div class="rm-track"><i></i></div><div class="rm-task"><span class="rm-kicker">'+esc(room.scene)+' · '+heats[cfg.heat]+'</span>'+
      '<h2>'+esc(room.prompt)+'</h2>'+
      (room.private?'<div class="rm-secret">'+btn('secret',icon(showSecret?'gaze':'shield')+(showSecret?'收起私密卡':'查看我的私密卡'))+
        (showSecret?'<p>'+esc(room.private)+'</p>':'')+'</div>':'')+
      '<p class="rm-small rm-progress">'+(cfg.game==='bomb'?'完成提示后再传递':'已回应 '+room.replied+' / '+room.expected)+'</p></div>'+
      answers()+(room.canSkip?btn('skip',cfg.game==='bomb'?'熄火并跳过本轮':'跳过，不计分','rm-link rm-skip'):'')+
      '<details class="rm-help"><summary>本轮规则</summary><p>'+library[cfg.game][2]+'</p></details>'+
      (own()?'<div class="rm-controls">'+(cfg.game==='bomb'?'':btn('settle','提前结算'))+btn('end','结束本局')+'</div>':'')
  }
  function drawRoom(){
    const previous=$('.rm-letter-form textarea')
    if(previous) draft=previous.value
    const rulesOpen=$('.rm-help')?.open
    const confirm=confirmAction?'<div class="rm-confirm"><p>'+esc(confirmAction.text)+'</p>'+btn('cancel','取消')+btn('confirm','确定','rm-link rm-danger')+'</div>':''
    const body=room.phase==='lobby'?lobby():['result','done'].includes(room.phase)?finish():stage()
    root.innerHTML=roomTop()+'<div class="rm-layout"><div class="rm-paper rm-main">'+
      confirm+statusBox+(inviteOpen&&room.phase!=='lobby'?invitation():'')+body+'</div>'+roster()+'</div>'
    const form=$('.rm-letter-form,.rm-bid-form,.rm-guess-form')
    if(form){
      const compose=form.querySelector('textarea')
      if(compose) compose.value=draft
      if(form.elements.bid){
        const update=()=>{
          const bid=Number(form.elements.bid.value)
          $('.rm-cost').textContent='若成交，剩 '+(me().chips-bid)+' 枚心币。完成挑战可得 '+(2+Math.floor(bid/20))+' 分。'
        }
        form.elements.bid.onchange=update
        update()
      }
      form.onsubmit=e=>{
        e.preventDefault()
        const [name,value]=[...new FormData(form)][0]
        perform(({letter:'send',question:'ask'})[name]||name,value)
      }
    }
    if(rulesOpen&&$('.rm-help')) $('.rm-help').open=true
    if(confirmAction) $('.rm-confirm').scrollIntoView({block:'nearest'})
    const qr=$('.rm-qr img')
    if(qr) qr.onerror=()=>{qr.parentElement.textContent='请复制邀请链接'}
    clock()
  }
  function clock(){
    const clockEl=$('.rm-clock')
    if(!clockEl||!room?.deadline) return
    const seconds=Math.max(0,Math.ceil(room.deadline-Date.now()/1000-offset))
    clockEl.textContent=seconds+' 秒'
    clockEl.classList.toggle('rm-last',seconds<=10)
    const length=room.phase==='guess'?30:room.settings.seconds
    $('.rm-track i').style.width=Math.min(100,seconds/length*100)+'%'
  }
  function apply(next){
    if(room&&next.rev<room.rev) return
    const reset=room?.turn!==next.turn
    if(reset){
      showSecret=false;draft='';confirmAction=null;inviteOpen=false
      const old=$('.rm-letter-form textarea')
      if(old) old.value=''
    }
    offset=next.now-Date.now()/1000
    if(room&&room.rev===next.rev&&!warning) return
    if(room&&!reset&&room.phase===next.phase&&room.deadline&&room.players.length===next.players.length&&room.responded===next.responded){
      room=next
      const status=$('.rm-progress')
      if(status&&room.settings.game!=='bomb') status.textContent='已回应 '+room.replied+' / '+room.expected
      if(warning) notice('')
      warning=''
      return
    }
    room=next
    warning=''
    if(room.responded) showSecret=false
    drawRoom()
  }
  function reset(message=''){
    epoch++
    clearTimeout(pollTimer)
    room=null
    tab='join'
    nickname=''
    draft=''
    showSecret=false
    confirmAction=null
    inviteOpen=false
    history.replaceState(null,'','/rooms')
    entry()
    if(message) notice(message)
  }
  function schedule(){
    clearTimeout(pollTimer)
    if(!room||!root.isConnected||document.hidden) return
    pollTimer=setTimeout(poll,room.phase==='done'?3500:room.settings.game==='bomb'&&room.deadline?950:1700)
  }
  async function poll(){
    if(!room||!root.isConnected||document.hidden) return
    if(pending) return schedule()
    const sequence=epoch
    try{
      const data=await request('state?code='+code)
      if(sequence===epoch&&!pending) apply(data)
    }catch(err){
      if(sequence!==epoch) return
      if([403,404].includes(err.status)) reset(err.message)
      else if(!warning){warning='连接中断，正在重连…';notice(warning)}
    }finally{schedule()}
  }
  async function perform(action,value=''){
    if(pending||!room) return
    pending=true
    epoch++
    clearTimeout(pollTimer)
    confirmAction=null
    root.setAttribute('aria-busy','true')
    try{
      const next=await request('act',{action,code,round:room.round,turn:room.turn,value})
      if(next.left) return reset('你已离开房间。')
      apply(next)
    }catch(err){
      if([403,404].includes(err.status)&&!['start','end','settle','kick','again','next'].includes(action)){
        reset(err.message)
      } else {
        drawRoom()
        notice(err.message)
      }
    }finally{
      pending=false
      root.removeAttribute('aria-busy')
      schedule()
    }
  }
  async function share(native){
    const cfg=room.settings
    const text='一起来玩《'+library[cfg.game][0]+'》 · 房间号 '+code+'\n'+deckInfo(cfg)+' · '+cfg.rounds+' 轮'
    try{
      if(native) return await navigator.share({title:library[cfg.game][0],text,url:url()})
      await navigator.clipboard.writeText(text+'\n'+url())
      notice('已复制房间号、玩法和邀请链接。',false)
    } catch(err){
      if(err.name==='AbortError') return
      notice('长按复制邀请链接',false)
      const input=document.createElement('input')
      input.readOnly=true
      input.value=url()
      input.setAttribute('aria-label','邀请链接')
      $('.rm-status').append(input)
      input.select()
    }
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-room]')
    if(!b||pending) return
    const action=b.dataset.room
    if(!room){
      nickname=$('[name=nickname]')?.value||''
      if($('[name=code]')) code=$('[name=code]').value.replace(/\D/g,'').slice(0,6)
      if(action!==tab){tab=action;entry()}
      return
    }
    if(action==='copy'||action==='share') return share(action==='share')
    if(action==='invite'){
      if(room.phase!=='lobby'){inviteOpen=!inviteOpen;drawRoom()}
      else $('.rm-invite').scrollIntoView({block:'nearest'})
    } else if(action==='secret'){
      showSecret=!showSecret
      drawRoom()
    } else if(action==='confirm'&&confirmAction) {
      perform(confirmAction.action,confirmAction.value)
    } else if(action==='cancel'){
      confirmAction=null
      drawRoom()
    } else if(['leave','end','settle','kick'].includes(action)){
      const messages={leave:'确定离开？游戏中退出会取消本轮，房主离开后自动交接。',end:'提前结束本局？当前未结算的一轮不计分。',settle:'现在结算这一步？没有提交的玩家视为跳过。',kick:'确定请这位玩家离开房间吗？'}
      confirmAction={action,value:b.dataset.player||'',text:messages[action]}
      drawRoom()
    } else if(action==='choose'){
      const choice=room.choices[Number(b.dataset.i)]
      if(choice) perform(choice[0],choice[1])
    } else perform(action)
  })

  timer=setInterval(clock,500)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      clearTimeout(pollTimer)
      if(room&&showSecret){showSecret=false;drawRoom()}
    }else if(room) poll()
  })
  window.addEventListener('pagehide',()=>{clearInterval(timer);clearTimeout(pollTimer)})
  window.addEventListener('pageshow',e=>{
    if(e.persisted){timer=setInterval(clock,500);poll()}
  })
  if(code){
    root.innerHTML='<p class="rm-wait">正在连接房间…</p>'
    request('state?code='+code).then(data=>{apply(data);schedule()}).catch(()=>entry())
  }else entry()
}
