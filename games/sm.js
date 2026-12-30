import {levels,labels} from '../game.js'
import {badge,icon} from '../icons.js'
import {enableSound,tick} from '../wheel.js'

const tabs={today:'今日任务',partner:'搭档动态',mine:'我的投稿',history:'任务记录'}
const choice={mix:'全部',bdsm:'BDSM',spank:'Spank',community:'玩家投稿'}
const reactions=['加油','抱抱','好棒','慢慢来']
const status={approved:'已通过',rejected:'未通过',pending:'待审核'}
const stamp=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'})
const time=t=>stamp.format(new Date(t))
const pct=v=>'<span class="sd-meter"><i style="width:'+Number(v)+'%"></i></span><b>'+Number(v)+'%</b>'
const btn=(id,text,cls='')=>'<button type="button" class="'+cls+'" data-task="'+id+'">'+text+'</button>'
const postLink='<a class="btn primary" href="/community?topic=sm">'+icon('custom')+'发布任务</a>'
const submitSmall='<a class="sd-post" href="/community?topic=sm">'+icon('plus')+'投稿</a>'
const getTab=()=>Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'today'
const label=(item)=>'<span class="sd-label">'+badge(item.tier)+labels[item.topic]+' · '+levels[item.tier]+'</span>'
const artwork='<img class="sd-mask" alt="" width="178" height="134" src="/assets/item-9.webp">'
const signIn=btn('login','登录 / 注册','btn primary')
const sub=(name,body,aside='')=>'<div class="sd-head"><h2>'+name+'</h2>'+aside+'</div><p class="sd-sub">'+body+'</p>'
const cheerText=(task)=>task.reaction?'<span class="sd-signal">'+icon('love')+' 搭档说「'+task.reaction+'」</span>':''

export function mountDaily(root,host) {
  const {escape:e,options}=host
  let user=host.session?.user, data=null, pages=null, page=1, type='mix',tier=options().tier
  let busy=false, requestNo=0, editing=null, star=null, agreed=false, changing=false, tab=getTab()
  const url='/api/daily'
  const login=()=>document.querySelector('#account').click()
  root.innerHTML='<div class="arc-top"><button class="arc-link" data-do="how">'+icon('help')+'玩法</button><h1>随机 SM 任务</h1>'+submitSmall+'</div>'+
    '<nav class="sd-tabs" aria-label="每日任务菜单">'+Object.entries(tabs).map(([key,title])=>'<a href="#'+key+'">'+title+'</a>').join('')+'</nav>'+
    '<div class="sd-alert" role="status" hidden></div><div class="sd-content"></div>'
  const area=root.querySelector('.sd-content'), alert=root.querySelector('.sd-alert')
  const words=(text)=>e(text.replaceAll('{p}',()=>'对方'))
  function message(text,warning=false) {
    alert.hidden=!text
    alert.classList.toggle('error',warning)
    alert.textContent=text
    if(text&&warning&&alert.getBoundingClientRect().top<0) alert.scrollIntoView({block:'center'})
  }
  async function request(path='',body){
    const params={headers:{'X-Player':user.qq},credentials:'same-origin',cache:'no-store'}
    if(body) {
      params.method='POST'
      params.headers['Content-Type']='application/json'
      params.body=JSON.stringify(body)
    }
    if(AbortSignal.timeout) params.signal=AbortSignal.timeout(12000)
    const result=await fetch(url+path,params)
    const json=await result.json()
    if(!result.ok) {
      if(result.status===401) {user=null;data=null;pages=null;render()}
      const err=new Error(json.error||'无法更新，请刷新重试')
      err.status=result.status
      throw err
    }
    return json
  }
  function head(){
    root.querySelectorAll('.sd-tabs a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+tab?'page':'false'))
  }
  function guest(){
    const lines={
      today:['今天的任务，等你来抽','每天抽取 1 次，可更换 3 次。登录后即可保存进度、评价任务。'],
      partner:['和搭档一起玩','登录并绑定后，即可查看彼此今天的任务、完成度，还能送出鼓励。'],
      mine:['分享你的任务','每天可投稿 3 次。登录后能查看审核进度、浏览人数和完成数。'],
      history:['你的任务记录','登录后即可按日期回顾抽取的题目、完成度和个人评价。']
    }
    const [title,text]=lines[tab]
    area.innerHTML='<div class="sd-grid"><div class="sd-cover">'+artwork+'<h2>'+title+'</h2><p>'+text+'</p></div>'+
      '<div class="sd-box sd-guest">'+sub('每天一个新约定','从角色主导、轻拍或玩家投稿中选择。只尝试你们都同意的内容。')+
      '<div class="sd-features"><span>'+icon('calendar')+'北京时间零点重置</span><span>'+icon('shield')+'仅限成年人，随时可以停下</span></div>'+signIn+'<small>账号免费，其他双人游戏可以直接玩</small></div></div>'
  }
  function menu() {
    return '<div class="sd-choice">'+Object.entries(choice).map(([v,title])=>'<button data-kind="'+v+'" aria-pressed="'+(v===type)+'">'+title+'</button>').join('')+'</div>'+
      '<h3>任务热度</h3><div class="levels">'+levels.map((s,i)=>'<button data-tier="'+i+'" aria-pressed="'+(i===tier)+'">'+badge(i)+s+'</button>').join('')+'</div>'+
      (tier===5?'<div class="circle-line sd-circle"><i></i>绿灯继续<i></i>黄灯暂停<i></i>红灯结束</div>':'')+
      '<label class="sd-opt"><input type="checkbox" '+(agreed?'checked':'')+'><span>我们均已满 18 岁，同意本轮主题并约好暂停信号。</span></label>'+
      '<button type="button" class="btn primary sm-draw" data-task="draw" '+(!agreed?'disabled':'')+'>'+icon('wish')+
      (changing?'确认更换 · 使用 1 次':'抽取今日任务')+'</button>'+
      (changing?btn('back','保留当前任务','sd-cancel'):'')
  }
  function cover(task) {
    if(!task) return '<div class="sd-cover">'+artwork+'<h2>今天还没有抽取</h2><p>每天可抽取一次，最多更换三次。<br>已绑定的搭档能看到当天所有任务和完成度。</p></div>'
    return '<div class="sd-cover filled"><div class="sd-line">'+label(task)+'<small>'+(task.community?'玩家投稿':'今日任务')+'</small></div><h2>'+words(task.text)+'</h2>'+
      '<div class="sd-line sd-progress">'+pct(task.progress)+'</div>'+cheerText(task)+'</div>'
  }
  function reviewForm(task) {
    const val=task.progress
    return sub('记录完成度','完成度会同步给搭档。评分匿名计入投稿均分，文字评价仅自己可见。')+
      '<div class="sd-line"><label for="sd-range">完成度</label><output for="sd-range">'+val+'%</output></div>'+
      '<input type="range" min="0" max="100" step="1" value="'+val+'" id="sd-range">'+
      '<div class="sd-marks">'+[0,25,50,75,100].map(v=>'<button data-pct="'+v+'">'+v+'%</button>').join('')+'</div>'+
      '<div class="sd-line"><span>任务评分</span><div class="sd-stars">'+[1,2,3,4,5].map(v=>'<button data-star="'+v+'" aria-label="'+v+' 星" aria-pressed="'+(v<=star)+'">★</button>').join('')+'</div></div>'+
      '<label for="sd-note" class="sd-note-label">我的评价</label><textarea maxlength="300" id="sd-note" rows="3" placeholder="写下感受，或留给下次的提醒（选填）">'+e(task.note)+'</textarea>'+
      btn('save','保存完成度和评价','btn primary')+(editing?btn('back','返回记录','sd-cancel'):'')
  }
  function today(){
    const task=data.tasks.at(-1)
    if(!task || changing) {
      area.innerHTML='<div class="sd-grid">'+cover(task)+'<div class="sd-box">'+
        (task?sub('更换任务','更换后原任务会保留在记录里，完成度和评价将锁定。还可换 '+data.replacements+' 次。'):
          sub('选择任务主题','你好，'+e(data.nickname||'心友')+'。从彼此都感兴趣的玩法开始。'))+
        menu()+'</div></div>'
      return
    }
    star=task.rating
    area.innerHTML='<div class="sd-grid"><div class="sd-stack">'+cover(task)+
      '<div class="sd-line sd-switch"><span>今日还可更换 <b>'+data.replacements+'</b> 次</span>'+
      (data.replacements?btn('change',icon('reset')+'换个任务','sd-link'):'<span>明天再来</span>')+'</div>'+
      '<a class="sd-connect" href="#partner">'+icon('heart')+(data.partner?e(data.partner.name)+' · '+(data.partner.tasks.length?'已抽取，看看进度':'今天还没抽任务'):'绑定搭档，互相鼓励')+icon('right')+'</a></div>'+
      '<div class="sd-box">'+reviewForm(task)+'</div></div>'
  }
  const refreshBtn=()=>btn('refresh',icon('reset')+'刷新','sd-link')
  function partner(){
    const p=data.partner
    if(!p) {
      area.innerHTML='<div class="sd-box sd-empty"><img src="/assets/item-1.webp" alt="" width="104" height="104">'+sub('邀请你的搭档','在「我的账号」里生成邀请码或输入对方的码。确认绑定后，双方可以看到彼此今天的抽取记录和进度。')+
        btn('login','去绑定搭档','btn primary')+refreshBtn()+'</div>'
      return
    }
    area.innerHTML='<div class="sd-box">'+sub(e(p.name)+'的今日任务',p.tasks.length?'已抽取，已更换 '+(p.tasks.length-1)+' 次。只有你们两个人可以看到。':'今天还没有抽取，等对方准备好吧。',refreshBtn())+
    '<div class="sd-list">'+p.tasks.slice().reverse().map((task,i)=>'<article><div class="sd-line">'+label(task)+'<small>'+(i?'已换掉':'当前任务')+' · '+time(task.drawn)+'</small></div><p>'+words(task.text)+'</p><div class="sd-line sd-progress">'+pct(task.progress)+'</div>'+
    '<div class="sd-cheers"><span>给搭档鼓励</span>'+reactions.map(r=>'<button data-cheer="'+task.id+'" data-signal="'+r+'" aria-pressed="'+(task.reaction===r)+'">'+r+'</button>').join('')+'</div></article>').join('')+'</div></div>'
  }
  function pagination(){
    const count=Math.ceil(pages.total/pages.size)
    return count<=1?'':'<div class="sd-pages">'+(page>1?btn('prev','上一页'):'')+'<span>'+page+' / '+count+'</span>'+(page<count?btn('next','下一页'):'')+'</div>'
  }
  function myPosts(){
    area.innerHTML='<div class="sd-box">'+sub('我的投稿','SM、BDSM 与 Spank 共用额度，今天已提交 '+pages.posted+' / 3 次。未通过的投稿也计入次数。',refreshBtn())+
      '<div class="sd-buttons">'+(pages.posted<3?postLink:'<b>今日 SM 投稿次数已用完</b>')+'<a class="sd-link" href="/community">浏览投稿广场 '+icon('right')+'</a></div>'+
      (pages.total?'<div class="sd-list">'+pages.items.map(p=>'<article><div class="sd-line">'+label(p)+'<strong class="sd-'+p.status+'">'+status[p.status]+'</strong></div><p>'+e(p.text)+'</p>'+
      '<div class="sd-facts"><small>'+time(p.created)+'</small><span>'+p.views+' 人查看</span><span>完成 '+p.completions+' 次</span>'+(p.ratings?'<span>★ '+p.stars+'（'+p.ratings+' 人）</span>':'')+'</div></article>').join('')+
      '</div>'+pagination()+'<small class="sd-caption">浏览按账号去重，游客按同一 IP 和浏览器标识估算，不计本人登录后的查看。每日任务记录到 100% 算完成。</small>':'<div class="sd-empty">还没有投稿，提交之后可以在这里查看进度。</div>')+'</div>'
  }
  function historyView(){
    if(editing) {
      star=editing.rating
      area.innerHTML='<div class="sd-grid">'+cover(editing)+'<div class="sd-box">'+reviewForm(editing)+'</div></div>'
      return
    }
    area.innerHTML='<div class="sd-box">'+sub('任务记录','按时间从新到旧排列。每一天最后保留的任务可以补填进度和评价。',refreshBtn())+
      (pages.total?'<div class="sd-list">'+pages.items.map(p=>'<article><div class="sd-line">'+label(p)+'<small>'+p.day+' · '+(p.seq?'第 '+p.seq+' 次更换':'首次抽取')+'</small></div><p>'+words(p.text)+'</p>'+
        '<div class="sd-line sd-progress">'+pct(p.progress)+'</div>'+
        (p.note?'<p class="sd-private">'+e(p.note)+'</p>':'')+
        '<div class="sd-line"><span>'+(p.rating?'★ '+p.rating+' 星':'未评分')+'</span>'+(p.replaced?'<small>已换掉</small>':'<button class="sd-link" data-edit="'+p.id+'">更新记录</button>')+'</div></article>').join('')+'</div>'+pagination():'<div class="sd-empty">还没有抽取记录。<a href="#today">领取今日任务</a></div>')+'</div>'
  }
  function render(){
    head()
    root.classList.toggle('circle-on',tier===5)
    if(!user) return guest()
    if(tab==='partner') return partner()
    if(tab==='mine') return myPosts()
    if(tab==='history') return historyView()
    today()
  }
  function error(err){
    message(err.status?err.message:'网络暂时不可用，请刷新重试。',true)
  }
  async function load(quiet=false){
    head()
    if(!user) return guest()
    const n=++requestNo
    const list=tab==='history'||tab==='mine'
    if(!quiet) {
      message('')
      area.innerHTML='<div class="sd-box sd-empty" aria-busy="true">正在查询…</div>'
    }
    try{
      const next=await request(list?'/'+tab+'?page='+page:'')
      if(n!==requestNo) return
      if(quiet){
        if(tab==='partner'&&JSON.stringify(next.partner)===JSON.stringify(data?.partner)) return
        if(tab==='today'&&data&&data.day===next.day){
          const old=data.tasks.at(-1), updated=next.tasks.at(-1)
          if(old?.id!==updated?.id||old?.version!==updated?.version) {
            message('另一台设备更新了任务，请点右下方刷新后再操作。')
            return
          }
          if(!changing&&old&&old.reaction!==updated.reaction){
            area.querySelector('.sd-signal')?.remove()
            area.querySelector('.sd-cover')?.insertAdjacentHTML('beforeend',cheerText(updated))
          }
          data=next
          return
        }
      }
      if(list) pages=next
      else data=next
      if(!quiet||tab==='today') {agreed=false;changing=false}
      render()
    }catch(err){
      if(n!==requestNo) return
      if(!quiet||err.status===401) error(err)
      if(!quiet&&user) area.innerHTML='<div class="sd-empty">'+refreshBtn()+'</div>'
    }
  }
  async function change(path,payload,success){
    if(busy) return
    const n=++requestNo
    busy=true
    area.inert=true
    message('')
    try{
      const result=await request(path,payload)
      if(n!==requestNo) return
      data=result
      changing=false
      agreed=false
      editing=null
      if(path==='/draw') {enableSound();tick(true)}
      if(tab==='history') await load()
      else render()
      message(success)
      if(path==='/draw'||path==='/review') {
        alert.tabIndex=-1
        alert.focus({preventScroll:true})
        root.scrollIntoView({block:'start'})
      }
    }catch(err){
      if(n!==requestNo) return
      if(err.status===409) await load()
      error(err)
    }finally{
      busy=false
      area.inert=false
    }
  }
  root.addEventListener('change',ev=>{
    if(ev.target.matches('.sd-opt input')){
      agreed=ev.target.checked
      area.querySelector('.sm-draw').disabled=!agreed
    }
  })
  root.addEventListener('input',ev=>{
    if(ev.target.id==='sd-range') area.querySelector('output').value=ev.target.value+'%'
  })
  root.addEventListener('click',ev=>{
    const b=ev.target.closest('button')
    if(!b||busy) return
    const {task,kind,tier:heat,star:rate,pct:percent,cheer,signal,edit}=b.dataset
    if(task==='login') return login()
    if(task==='refresh') return load()
    if(!user) return
    if(kind||heat!=null) {
      if(kind) type=kind
      else tier=Number(heat)
      agreed=false
      render();return
    }
    if(task==='draw'&&agreed){
      return change('/draw',{kind:type,tier,day:data.day,previous:data.tasks.at(-1)?.id||null,agreed},changing?'已更换，上一条已保存到任务记录。':'抽取成功，按你们的节奏完成就好。')
    }
    if(task==='change'){changing=true;agreed=false;tier=data.tasks.at(-1).tier;render();return}
    if(task==='back'){changing=false;agreed=false;editing=null;return render()}
    if(rate) {
      star=+rate===star?null:+rate
      for(const el of area.querySelectorAll('[data-star]')) el.setAttribute('aria-pressed',Number(el.dataset.star)<=star)
    }
    if(percent!=null){
      const range=area.querySelector('#sd-range')
      range.value=percent
      range.dispatchEvent(new Event('input',{bubbles:true}))
    }
    if(task==='save'){
      const current=editing||data.tasks.at(-1)
      return change('/review',{id:current.id,version:current.version,progress:Number(area.querySelector('#sd-range').value),rating:star,note:area.querySelector('#sd-note').value.trim()},'记录已保存。')
    }
    if(cheer) return change('/cheer',{id:cheer,reaction:signal},'已送出鼓励。')
    if(edit){editing=pages.items.find(t=>t.id===edit);render();root.scrollIntoView({block:'start'})}
    if(task==='next'||task==='prev'){page+=task==='next'?1:-1;load()}
  })
  if(user) root.insertAdjacentHTML('beforeend','<div class="sd-meta"><span>北京时间 00:00 重置 · 随时可以停下</span>'+refreshBtn()+'</div>')
  window.addEventListener('hashchange',()=>{
    tab=getTab();page=1;changing=false;editing=null;agreed=false
    load()
  })
  document.querySelector('.acc-dialog')?.addEventListener('close',()=>{if(tab==='partner') load()})
  const poll=()=>{if(user&&!document.hidden&&!busy&&!document.querySelector('dialog[open]')&&['today','partner'].includes(tab)) load(true)}
  setInterval(poll,15000)
  document.addEventListener('visibilitychange',poll)
  load()
}
