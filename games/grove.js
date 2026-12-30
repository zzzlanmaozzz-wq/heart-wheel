import { icon } from '../icons.js'

const categories = ['心事','恋爱','亲密','生活','好消息']
const reasons = ['隐私或联系方式','骚扰或攻击','不当内容','广告或刷屏','其他']
const signs = [['抱抱','hug'],['懂你','heart'],['加油','wish']]
const states = {pending:'待审核',approved:'已公开',rejected:'未通过'}
const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
})
const art = `<svg class="gv-art" viewBox="0 0 340 190" aria-hidden="true">
  <circle cx="206" cy="98" r="87" fill="#ffdcbb"/>
  <ellipse cx="185" cy="175" rx="139" ry="10" fill="#efd4b4"/>
  <g stroke="#35624d" stroke-width="2" fill="none" stroke-linecap="round">
    <path d="M212 172Q279 156 299 64M244 158Q295 151 314 116M125 173Q69 142 68 83"/>
    <path fill="#578969" d="M283 109Q261 93 278 75Q293 82 283 109M268 132Q299 131 299 109Q277 110 268 132M292 87Q290 53 317 50Q317 72 292 87M258 139Q233 128 246 105Q264 112 258 139M289 141Q319 157 330 128Q302 124 289 141"/>
    <path fill="#8bb081" d="M75 120Q53 111 46 76Q72 78 75 120M86 138Q89 106 110 110Q105 130 86 138M105 160Q64 135 47 155Q65 175 105 160"/>
  </g>
  <path d="M171 107h25v67h-25z" fill="#84553d"/><path d="M177 122h4v51h-4z" fill="#b48056"/>
  <path d="M97 121V85a47 47 0 0 1 47-47h59q49 0 49 49v34z" fill="#40715a"/>
  <path d="M97 121V85a47 47 0 0 1 94 0v36Z" fill="#205140"/>
  <path d="M104 116V86a40 40 0 0 1 80 0v30z" stroke="#8bb78f" stroke-width="3" fill="none"/>
  <path d="M118 78h53" stroke="#132f26" stroke-width="10" stroke-linecap="round"/>
  <circle cx="218" cy="85" r="10" fill="#214b38"/>
  <path d="M218 85V23" fill="none" stroke="#e67355" stroke-width="6" stroke-linecap="round"/>
  <path d="M216 22h40l-9 13 9 13h-40z" fill="#eb7755"/>
  <circle cx="218" cy="85" r="4" fill="#fce3ad"/>
  <g transform="rotate(-13 132 109)" stroke="#bd805c" stroke-width="1.8" stroke-linejoin="round">
    <rect x="77" y="84" width="105" height="64" rx="6" fill="#fffcee"/>
    <path d="M79 145l51-37 50 37M78 87l52 35 50-35" fill="#fff3cf"/>
    <path d="M130 130c-25-15-7-28 0-17 9-11 25 2 0 17Z" fill="#dd5e55" stroke="#dd5e55"/>
  </g>
  <path d="M6 98C34 94 7 42 55 38c27-3 32 28 13 28-29 0 2-47 72-46" fill="none" stroke="#ca8369" stroke-width="1.7" stroke-dasharray="5 5"/>
  <path d="M155 5l4 11 12 4-12 4-4 11-4-11-12-4 12-4zM275 36l3 6 6 3-6 2-3 7-2-7-7-2 7-3Z" fill="#dc7754"/>
</svg>`
const button = (key, text, cls='gv-link') => `<button type="button" class="${cls}" data-gv="${key}">${text}</button>`
const opts = list => list.map(v=>'<option>'+v+'</option>').join('')
const write = button('write',icon('custom')+'写封信','gv-primary')
const mine = button('mine',icon('memory')+'我的信件','gv-secondary')
const back = button('home',icon('left')+'全部来信')

export function mountGrove(root,host) {
  const {escape:e,show,close}=host
  let user=host.session?.user
  let category='',sort='latest',page=1,mode='',sequence=0
  let rows=new Map()
  root.classList.add('grove')
  root.innerHTML=`<div class="gv-cover">${art}
    <div class="gv-intro"><h1>匿名树洞</h1>
    <p>把没说出口的话，写成一封不署名的信。</p>
    <div class="gv-choices">${write}${mine}</div></div></div>
    <div class="gv-tools"><div class="gv-tabs" role="group" aria-label="来信分类">
      ${['全部',...categories].map((key,i)=>`<button type="button" data-category="${i?key:''}" aria-pressed="${!i}">${key}</button>`).join('')}
    </div><select aria-label="来信排序"><option value="latest">最新来信</option><option value="popular">热门来信</option><option value="unanswered">等回信</option></select></div>
    <div class="gv-local" hidden></div>
    <div class="gv-message" role="status" hidden></div>
    <div class="gv-stream"></div>
    <p class="gv-privacy">${icon('shield')} 登录后可写信、回信和互动。审核通过后公开展示，请勿透露自己或他人的身份与联系方式。</p>`
  const $=s=>root.querySelector(s)
  const stream=$('.gv-stream'), note=$('.gv-message')
  const tell=(text,error=false)=>{
    note.hidden=!text
    note.textContent=text
    note.classList.toggle('gv-error',error)
    if(text&&note.getBoundingClientRect().top<0) note.scrollIntoView({block:'nearest'})
  }
  async function request(path,body){
    const params={cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',
      headers:user?{'X-Player':user.qq}:{}}
    if(body) {
      params.headers['Content-Type']='application/json'
      params.method='POST'
      params.body=JSON.stringify(body)
    }
    if(AbortSignal.timeout) params.signal=AbortSignal.timeout(12000)
    let response,data
    try {
      response=await fetch('/api/grove'+path,params)
      data=await response.json()
    } catch { throw new Error('信箱暂时连不上，请稍后重试。') }
    if(!response.ok) {
      if(response.status===401) user=null
      throw new Error(data.error||'操作没有完成，请再试一次。')
    }
    return data
  }
  function login(){
    document.querySelector('#account').click()
  }
  function feedback(item){
    return signs.map(([kind,symbol])=>
      `<button type="button" data-gv="react" data-sign="${kind}" aria-pressed="${kind===item.reaction}">${icon(symbol)}${kind}<span>${Number(item.reactions[kind])||''}</span></button>`
    ).join('')
  }
  function card(item,detail=false) {
    const personal=mode==='mine',reply=!!item.parent
    const flag=item.mine?button('withdraw','撤回','gv-mini'):item.reported?'<small>已举报</small>':button('report','举报','gv-mini')
    const status=personal?`<span class="gv-state">${item.status==='approved'&&!item.visible?'原信已隐藏':states[item.status]}</span>`:''
    const view=personal?item.visible:!detail
    const end=view?button('open',personal?'查看原信'+icon('right'):icon('truth')+'回信 '+item.replies,'gv-open'):
      (detail&&!reply?button('reply',icon('custom')+'写回信','gv-open'):'')
    return `<article class="gv-letter ${reply?'gv-reply':''}" data-letter="${e(item.id)}">
      <div class="gv-info">
        <b>${e(item.category)}</b><span>${personal?(reply?'回信':'来信'):e(item.alias)+(item.mine?'（我）':'')}</span>
        <time>${format.format(new Date(item.created))}</time>${flag}
      </div>
      ${view&&!personal?`<button class="gv-read" data-gv="open" type="button"><span>${e(item.text)}</span></button>`:`<p class="gv-text">${e(item.text)}</p>`}
      <div class="gv-bottom">${status}${personal?'':`<div class="gv-react">${feedback(item)}</div>`}${end}</div>
    </article>`
  }
  function empty(){
    if(mode==='mine') return '<div class="gv-empty"><h2>还没有寄出的信</h2><p>来信和回信的审核状态都会显示在这里。</p></div>'
    if(mode) return '<div class="gv-empty"><p>写下第一封回信，给对方一点回应。</p></div>'
    return `<div class="gv-empty">${icon('wish')}<h2>${category||sort==='unanswered'?'暂时没有这类来信':'信箱还在等第一封信'}</h2>
      <p>最近哪一刻，你特别想有人听你说说话？</p>${button('first','写下我的心事'+icon('next'))}</div>`
  }
  function render(data) {
    const pages=Math.ceil(data.total/data.size)
    const detail=!!data.entry
    const entries=detail?[data.entry,...data.items]:data.items
    rows=new Map(entries.map(item=>[item.id,item]))
    const pager=pages>1?`<div class="gv-pages">${page>1?button('prev','上一页'):''}<span>${page} / ${pages}</span>${page<pages?button('next','下一页'):''}</div>`:''
    stream.innerHTML=(detail?card(data.entry,true)+'<h2>回信 · '+data.total+'</h2>':'')+
      (data.items.length?`<div class="gv-list ${detail?'gv-replies':''}">${data.items.map(p=>card(p,detail)).join('')}</div>`:empty())+pager
  }
  async function load(scroll=false,notice=''){
    const n=++sequence
    tell('')
    $('.gv-tools').hidden=!!mode
    $('.gv-local').hidden=!mode
    $('.gv-local').innerHTML=back+'<b>'+(mode==='mine'?'我的信件':'信件详情')+'</b>'+button('refresh',icon('reset')+'刷新')
    root.querySelectorAll('[data-category]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.category===category)))
    $('.gv-choices [data-gv="mine"]').classList.toggle('gv-current',mode==='mine')
    if(scroll) root.scrollIntoView({block:'start'})
    if(mode==='mine'&&!user){
      stream.innerHTML='<div class="gv-empty"><h2>登录后查看我的信件</h2>'+button('login','登录 / 注册','gv-primary')+'</div>'
      return
    }
    stream.innerHTML='<div class="gv-empty" role="status">正在打开信箱…</div>'
    const query=new URLSearchParams(mode?{page}:{page,category,sort})
    try{
      const data=await request((mode?'/'+mode:'')+'?'+query)
      if(n!==sequence) return
      const last=Math.max(1,Math.ceil(data.total/data.size))
      if(page>last){page=last;return load(false,notice)}
      render(data)
      tell(notice)
    }catch(error){
      if(n!==sequence) return
      tell(error.message,true)
      stream.innerHTML='<div class="gv-empty">'+button('refresh','再试一次')+'</div>'
    }
  }
  function navigate(next,message=''){
    const hash=next?'#'+next:''
    if(location.hash!==hash) history.pushState(null,'',location.pathname+location.search+hash)
    page=1
    mode=next
    load(true,message)
  }
  function restore(){
    const hash=location.hash.slice(1)
    mode=hash==='mine'||/^g-[0-9a-f]{28}$/.test(hash)?hash:''
    page=1
    load()
  }
  function dialog(title,html,label,submit){
    show(title,`<form class="gv-form" method="post">${html}
      <p class="gv-alert" role="alert"></p><button type="submit" class="gv-primary">${label}</button></form>`,'gv-dialog')
    const form=document.querySelector('.gv-form')
    const button=form.querySelector('[type=submit]')
    const error=form.querySelector('.gv-alert')
    form.onsubmit=async event=>{
      event.preventDefault()
      if(button.disabled) return
      button.disabled=true
      error.textContent=''
      try {
        const done=await submit(Object.fromEntries(new FormData(form)))
        if(form.isConnected){ close(); done() }
      }catch(err){
        error.textContent=err.message
        button.disabled=false
      }
    }
    return form
  }
  function compose(reply) {
    const parent=mode
    const limit=reply?300:800,min=reply?2:8
    const question=reply?'写一封友善的回信':'有些话，想说给路过这里的人听…'
    const info=reply?'同一封信下，你的回信使用相同的匿名署名。原信撤回时，回信会一起删除。':'收信人和审核员都看不到你的账号或昵称。'
    const html=`<p class="gv-notice">审核通过后，所有人都能阅读。${info}请勿透露身份、联系方式和外链。</p>
      ${reply?'':`<label>信件分类<select name="category">${opts(categories)}</select></label>`}
      <label>${reply?'回信内容':'信件内容'}<textarea name="text" rows="6" placeholder="${question}" minlength="${min}" maxlength="${limit}" required></textarea></label>
      <div class="gv-count"><small>至少 ${min} 字</small><output>0 / ${limit}</output></div>`
    const form=dialog(reply?'写回信':'写封匿名信',html,'匿名提交审核',async values=>{
      if(reply) values.id=parent
      await request(reply?'/reply':'/entry',values)
      return ()=>navigate('mine','已收到，审核通过后才会公开。')
    })
    if(category&&!reply) form.elements.category.value=category
    form.elements.text.oninput=()=>{form.querySelector('output').textContent=[...form.elements.text.value].length+' / '+limit}
  }
  function withdraw(item){
    const detail=item.parent?'这封回信将被永久删除。':'这封信及其全部回信都会永久删除。'
    dialog('确认撤回？','<p>'+detail+'撤回后无法恢复。</p>','确认撤回并删除',async ()=>{
      await request('/withdraw',{id:item.id})
      return ()=>item.id===mode?navigate('','已撤回信件。'):load(false,'已撤回。')
    })
  }
  function report(item){
    dialog('举报不当内容','<p class="gv-notice">举报只交给审核员处理，不会公开你的身份。</p>'+
      '<label>举报原因<select name="reason">'+opts(reasons)+'</select></label>','提交举报',async ({reason})=>{
        await request('/report',{id:item.id,reason})
        return ()=>load(false,'已提交举报，感谢你的提醒。')
      })
  }
  async function react(btn,item){
    const bar=btn.closest('.gv-react')
    if(bar.inert) return
    bar.inert=true
    const sign=btn.dataset.sign
    try{
      const next=await request('/react',{id:item.id,reaction:item.reaction===sign?'':sign})
      if(!bar.isConnected) return
      rows.set(item.id,next)
      bar.innerHTML=feedback(next)
      bar.inert=false
      bar.querySelector(`[data-sign="${sign}"]`)?.focus({preventScroll:true})
    }catch(error){tell(error.message,true)}
    finally{bar.inert=false}
  }
  root.addEventListener('click',event=>{
    const btn=event.target.closest('button')
    if(!btn) return
    const {gv,category:filter}=btn.dataset
    const item=rows.get(btn.closest('[data-letter]')?.dataset.letter)
    if(filter!==undefined){category=filter;page=1;load();return}
    if(gv==='home') return navigate('')
    if(gv==='refresh') return load()
    if(gv==='open') return navigate(item.parent||item.id)
    if(gv==='prev'||gv==='next'){page+=gv==='next'?1:-1;load(true);return}
    if(!user||gv==='login') return login()
    if(gv==='mine') return navigate('mine')
    if(gv==='write'||gv==='first'||gv==='reply') return compose(gv==='reply')
    if(gv==='react') return react(btn,item)
    if(gv==='withdraw') return withdraw(item)
    if(gv==='report') return report(item)
  })
  $('.gv-tools select').onchange=event=>{sort=event.target.value;page=1;load()}
  window.addEventListener('hashchange',restore)
  restore()
}
