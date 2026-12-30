import {fetchCaptcha,renewCaptcha} from './captcha.js'
import {levels,labels,romantic,intimate} from './game.js'
import {icon,badge} from './icons.js'

const dailyTopics=['sm','bdsm','spank']
const topics=['truth',...dailyTopics,'pose',...romantic,...intimate.filter(k=>!dailyTopics.includes(k))]
const menu=topics.map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join('')
const mine='<a class="community-mine" href="/sm#mine">'+icon('memory')+'我的投稿</a>'
const sameOrigin={cache:'no-store',mode:'same-origin',credentials:'same-origin',redirect:'error'}

// Observe the actual text, not the header or favorite button. A dialog or a
// background tab suspends counting until the reader can see the list again.
function trackViews(list) {
  if (!('IntersectionObserver' in window)) return ()=>{}
  const sent=new Set()
  const visible=new Map()
  const blocked=()=>document.visibilityState!=='visible'||!!document.querySelector('dialog[open]')
  let timer
  function schedule(){
    clearTimeout(timer)
    if(visible.size&&!blocked()) timer=setTimeout(flush,350)
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries) {
      const element=entry.target
      if(entry.isIntersecting&&entry.intersectionRatio>=.25&&list.contains(element)) {
        visible.set(element,element.dataset.postId)
      } else visible.delete(element)
    }
    schedule()
  },{threshold:.25})
  function flush(){
    if(blocked()) return
    const ids=[]
    for(const [element,id] of visible) {
      if(!element.isConnected||!list.contains(element)) continue
      const rect=element.getBoundingClientRect()
      const width=Math.min(rect.right,innerWidth)-Math.max(0,rect.left)
      const height=Math.min(rect.bottom,innerHeight)-Math.max(0,rect.top)
      if(width<=0||height<=0||width*height<rect.width*rect.height*.25) continue
      if(element.checkVisibility&&!element.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
      observer.unobserve(element)
      visible.delete(element)
      if(sent.has(id)) continue
      sent.add(id)
      ids.push(id)
    }
    for(let i=0;i<ids.length;i+=50){
      fetch('/api/daily/views',{...sameOrigin,method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ids:ids.slice(i,i+50)})}).catch(()=>{})
    }
  }
  document.addEventListener('visibilitychange',schedule)
  const overlay=new MutationObserver(schedule)
  document.querySelectorAll('dialog').forEach(dialog=>overlay.observe(dialog,{attributeFilter:['open']}))
  window.addEventListener('pagehide',()=>{
    clearTimeout(timer)
    observer.disconnect()
    overlay.disconnect()
    document.removeEventListener('visibilitychange',schedule)
  },{once:true})
  return rows=>{
    clearTimeout(timer)
    observer.disconnect()
    visible.clear()
    list.querySelectorAll('article p').forEach((element,i)=>{
      const id=rows[i]?.id
      if(!id||sent.has(id)) return
      element.dataset.postId=id
      observer.observe(element)
    })
  }
}

export function communityView(root,host) {
  const {escape,starButton,items,available}=host
  const signedIn=!!host.session?.user
  root.innerHTML='<div class="arc-top community-top"><h1>投稿广场</h1>'+
    '<button class="btn primary contribute">'+icon('custom')+'我要投稿</button></div>'+
    '<p class="community-lead">审核通过后，题目会匿名展示，并加入对应的游戏。</p>'+
    '<div class="community-eligibility">'+icon('shield')+'<p>'+
      (signedIn?'随机 SM 任务、BDSM、Spank 和字母圈真心话 每天共可投稿 3 道。':'普通题目游客也能投稿。随机 SM 任务、BDSM、Spank 和字母圈真心话 需登录，每天共 3 道。')+
    '</p>'+mine+'</div>'+
    '<div class="post-filter"><label>浏览主题<select id="browse"><option value="all">全部主题</option>'+menu+'</select></label>'+
    '<a href="/community">'+icon('reset')+'刷新</a></div><div class="public-list"></div>'
  const list=root.querySelector('.public-list')
  const browse=root.querySelector('#browse')
  const track=trackViews(list)
  const draw=()=>{
    const key=browse.value
    const rows=items.filter(item=>topics.includes(item.topic)&&levels[item.tier]&&(key==='all'||item.topic===key))
    const empty=!available?'暂时无法获取投稿，请稍后刷新。':key==='all'?
      '还没有已发布的题目，来分享一个你们的玩法吧。':'这个主题还没有已发布的题目，换个主题看看吧。'
    list.innerHTML=rows.length?rows.map(p=>'<article><div><b>'+badge(p.tier)+labels[p.topic]+' · '+levels[p.tier]+
      '</b>'+starButton(p.id)+'</div><p>'+escape(p.text)+'</p></article>').join(''):
      '<div class="empty-state"><img width="82" height="82" alt="" src="/assets/item-1.webp"><p>'+empty+'</p></div>'
    track(rows)
  }
  const topic=new URLSearchParams(location.search).get('topic')
  if(topics.includes(topic)) browse.value=topic
  draw()
  browse.onchange=draw
  const compose=()=>composer(host,browse.value==='all'?'truth':browse.value)
  root.querySelector('.contribute').onclick=compose
  if(dailyTopics.includes(topic)) compose()
}

function composer({show,close,action,session},initial){
  show('投稿新题目','<form method="post" class="post-form"><div>'+
    '<label>主题<select name="topic">'+menu+'</select></label>'+
    '<label>热度<select name="tier">'+levels.map((l,i)=>'<option value="'+i+'">'+l+'</option>').join('')+'</select></label></div>'+
    '<p class="post-eligibility" role="status"></p>'+
    '<button type="button" hidden class="btn primary post-login">登录后投稿</button>'+
    '<div class="post-fields"><label>题目内容<textarea name="text" rows="4" minlength="8" maxlength="160" required placeholder="写下一道双方自愿的挑战、一句真心话或一种体位变化。"></textarea></label>'+
    '<p class="muted">限 8 至 160 字，仅面向成年人。请勿包含个人信息、联系方式或链接。</p>'+
    '<label for="challenge">图形验证码</label><div class="post-code"><input id="challenge" name="captcha" autocomplete="off" maxlength="5" required placeholder="输入右图字符"><button type="button" title="换一张验证码" aria-label="换一张验证码">加载中</button></div></div>'+
    '<p class="post-status" role="alert"></p><button type="submit" disabled class="btn primary">提交审核</button>'+
    (session?.user?mine:'')+'</form>','community-modal')
  const form=document.querySelector('.post-form')
  const topic=form.elements.topic
  topic.value=initial
  const restricted=()=>dailyTopics.includes(topic.value)||form.elements.tier.value==='5'
  const code=form.querySelector('.post-code button')
  const notice=form.querySelector('.post-eligibility')
  const status=form.querySelector('.post-status')
  const send=form.querySelector('[type=submit]')
  const login=form.querySelector('.post-login')
  const fields=form.querySelector('.post-fields')
  const player=session?.user?{'X-Player':session.user.qq}:{}
  let guest=!session?.user, posted=null, captchaId='', submitting=false, checking=false, loadingCode=false
  let quotaTimer,cancelRenewal
  function update(){
    const daily=restricted()
    const needsLogin=daily&&guest
    const exhausted=daily&&posted>=3
    const loading=daily&&checking
    const allowed=!needsLogin&&!exhausted
    const limit='随机 SM 任务、BDSM、Spank 和字母圈真心话 每天共 3 道。待审和驳回也计入额度，北京时间零点重置。'
    if(!daily) notice.textContent=guest?'游客可直接投稿，审核通过后匿名展示。':'投稿会匿名展示，不占用每日 SM 投稿额度。'
    else if(needsLogin) notice.textContent='这个主题需要登录。'+limit+'也可以换个普通主题直接投稿。'
    else notice.textContent=(loading?'正在查询今日额度。':posted===null?'':exhausted?'今天的额度已用完。':'今天还可投稿 '+(3-posted)+' 道。')+limit
    login.hidden=!needsLogin
    fields.hidden=!allowed
    form.elements.text.disabled=form.elements.captcha.disabled=!allowed
    send.hidden=needsLogin
    send.disabled=submitting||loading||!allowed||!captchaId
    send.textContent=submitting?'提交中…':exhausted?'今日额度已用完':loading?'正在查询额度…':'提交审核'
    code.disabled=submitting||loadingCode
    topic.disabled=form.elements.tier.disabled=submitting
  }
  async function refresh(){
    if(loadingCode||submitting||fields.hidden) return
    cancelRenewal?.()
    loadingCode=true
    captchaId=''
    form.elements.captcha.value=''
    code.textContent='加载中'
    update()
    try{
      const data=await fetchCaptcha(()=>form.isConnected)
      if(!data) return
      code.replaceChildren(data.image)
      captchaId=data.id
      cancelRenewal=renewCaptcha(form,form.elements.captcha,()=>{
        if(!submitting && !fields.hidden){
          if(form.elements.captcha.value) status.textContent='验证码已更新，请输入新图片中的字符。'
          refresh()
        }else if(fields.hidden) captchaId=''
      })
    }catch(error){
      code.textContent='换一张'
      status.textContent=error.message
    }finally{
      loadingCode=false
      update()
    }
  }
  async function allowance(){
    if(checking||guest||!restricted()) return
    checking=true
    update()
    try{
      const response=await fetch('/api/daily',{...sameOrigin,headers:player,
        signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(6000):undefined})
      if(response.status===401) guest=true
      else if(response.ok) {
        const data=await response.json()
        if(Number.isInteger(data.posted)) posted=data.posted
        const untilReset=Date.parse(data.day+'T00:00:00+08:00')+86400000-Date.now()
        if(untilReset>0&&untilReset<=86400000&&form.isConnected){
          clearTimeout(quotaTimer)
          quotaTimer=setTimeout(()=>{
            if(form.isConnected&&restricted()){
              posted=null
              captchaId=''
              selectTopic()
            }
          },untilReset+250)
        }
      }
    }catch{
      // The submission endpoint still enforces the limit if the advisory count is unavailable.
    }finally{
      const wasHidden=fields.hidden
      checking=false
      update()
      if(wasHidden&&!fields.hidden&&!captchaId&&form.isConnected) refresh()
    }
  }
  function selectTopic(){
    status.textContent=''
    const allowCircle=topic.value==='truth'||dailyTopics.includes(topic.value)
    const circle=form.elements.tier.querySelector('[value="5"]')
    if(circle) {
      circle.disabled=circle.hidden=!allowCircle
      if(!allowCircle&&form.elements.tier.value==='5') form.elements.tier.value='4'
    }
    update()
    allowance()
    if(!captchaId) refresh()
  }
  topic.onchange=selectTopic
  form.elements.tier.onchange=selectTopic
  form.closest('dialog')?.addEventListener('close',()=>clearTimeout(quotaTimer),{once:true})
  login.onclick=()=>{
    // After authentication the account dialog reloads this URL. Only the selected
    // topic is retained, never an unpublished submission or captcha.
    const url=new URL(location.href)
    url.searchParams.set('topic',topic.value)
    history.replaceState(history.state,'',url)
    close()
    document.querySelector('#account').click()
  }
  code.onclick=()=>{ status.textContent=''; refresh() }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(send.disabled||send.hidden||submitting) return
    const payload=Object.fromEntries(new FormData(form))
    payload.captchaId=captchaId
    payload.tier=Number(payload.tier)
    const daily=restricted()
    submitting=true
    captchaId=''
    status.textContent=''
    update()
    try{
      const response=await fetch('/api/submissions',{...sameOrigin,method:'POST',
        headers:{...player,'Content-Type':'application/json'},body:JSON.stringify(payload)})
      const result=await response.json()
      if(!form.isConnected) return
      if(response.ok&&result.ok) {
        show('投稿已收到','<p class="question">题目正在等待审核。通过后，其他玩家就可以在投稿广场看到它。</p>'+
          action('close','知道了')+(session?.user?mine:''),'community-modal')
        return
      }
      if(response.status===401&&daily) guest=true
      if(response.status===429&&daily) allowance()
      status.textContent=result.error||'提交失败，请稍后重试。'
    }catch{
      status.textContent='网络异常，请重试。'
    }finally{
      submitting=false
      if(form.isConnected){update();refresh()}
    }
  }
  selectTopic()
}
