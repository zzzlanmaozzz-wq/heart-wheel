import {avatar,icon} from '../icons.js'

const games={
  pact:['主从契约','lead','约好角色和界限'],
  remote:['心动遥控器','play','即时发送亲密邀请'],
  diary:['调教日记','custom','布置任务，记录感受'],
  rewards:['奖励盲盒','date','用心动币兑换惊喜'],
  match:['欲望匹配','love','只揭晓共同心愿'],
}
const tabs={
  home:['双人空间','sync'], profile:['资料与边界','shield'], wishes:['心愿清单','wish'],
  notes:['私密便笺','solo'], report:['亲密周报','calendar']
}
const routes={...games,...tabs}
const moods=['开心','想你','期待','平静','疲惫','低落','紧张','想独处']
const prompts=['靠近我，轻声说一句你今天最想听的情话。','发出一个只属于我们的求吻暗号。','替我选一个今晚的专属称呼。','邀请我和你交换一分钟的主导权。']
const gifts=['一次十分钟的肩颈按摩','一顿亲手准备的早餐','一张任选电影的约会券','一次由你安排的夜间散步']
const pageLink=tab=>tab==='home'?'/space':'/space?game='+tab
const days=timestamp=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeZone:'Asia/Shanghai'}).format(new Date(timestamp*1000))
const link=(tab,txt)=>`<a class="sp-inline" href="${pageLink(tab)}">${txt}${icon('right')}</a>`
const button=(act,txt,id='',style='soft')=>`<button type="button" class="sp-btn sp-${style}" data-ss="${act}" data-eid="${id}">${txt}</button>`
const submit=txt=>`<button class="sp-btn sp-primary" type="submit">${txt}</button>`
const none=txt=>`<div class="sp-empty">${icon('heart')}${txt}</div>`
const panel=(title,content,aside='',cls='')=>`<section class="sp-card ${cls}"><div class="sp-section"><h2>${title}</h2>${aside}</div>${content}</section>`
const helper=txt=>`<p class="sp-hint">${txt}</p>`
const area=(name,label,placeholder='',value='',max=140,required=true)=>`<label class="sp-field">${label}<textarea name="${name}" maxlength="${max}" rows="2" placeholder="${placeholder}" ${required?'required':''}>${value}</textarea></label>`
const input=(name,label,value='',placeholder='',max=16,required=true)=>`<label class="sp-field">${label}<input name="${name}" value="${value}" placeholder="${placeholder}" maxlength="${max}" ${required?'required':''}></label>`
const form=(action,html,id='',kind='')=>`<form class="sp-form" data-form="${action}" data-eid="${id}" data-kind="${kind}">${html}</form>`
const chips=list=>`<div class="sp-suggestions">${list.map((t,i)=>`<button type="button" data-suggest="${i}">${t}</button>`).join('')}</div>`
const actions=(...buttons)=>`<div class="sp-row">${buttons.join('')}</div>`
const text=txt=>`<p class="sp-text">${txt}</p>`
const pairGrid=(a,b)=>`<div class="sp-grid"><div class="sp-stack">${a}</div><div class="sp-stack">${b}</div></div>`
const gameGrid=(current='')=>`<div class="sp-games">${Object.entries(games).map(([k,[title,symbol,desc]])=>
  `<a href="${pageLink(k)}" class="sp-game sp-game-${k}" ${k===current?'aria-current="page"':''}><i>${icon(symbol)}</i><strong>${title}</strong><small>${desc}</small></a>`).join('')}</div>`

export function mountSpace(root,host) {
  const e=host.escape, user=host.session?.user
  const key=new URLSearchParams(location.search).get('game')
  const tab=Object.hasOwn(routes,key)?key:'home'
  const heading=routes[tab][0]
  document.title=heading+' · 心动时刻'
  root.classList.add('pair-space')
  root.innerHTML=`<div class="sp-top"><a href="${tab==='home'?'/':'/space'}">${icon('left')}${tab==='home'?'游戏大厅':'双人空间'}</a>
    <h1>${heading}</h1><button data-ss="refresh" type="button" aria-label="刷新空间">${icon('reset')}刷新</button></div>
    <div class="sp-status" role="status" hidden></div><div class="sp-view">${none('正在打开双人空间…')}</div>`
  const view=root.querySelector('.sp-view'), status=root.querySelector('.sp-status')
  let state=null, me=0, peer=1, busy=false, loading=false, seq=0, clearNotice=0, interrupted=false
  function notify(msg, warning=false) {
    clearTimeout(clearNotice)
    status.textContent=msg
    status.hidden=!msg
    status.classList.toggle('sp-warning',warning)
    if(!warning) clearNotice=setTimeout(()=>status.hidden=true,3200)
  }
  function gate(mode) {
    state=null
    const login=mode==='login', reset=mode==='reset'
    const title=reset?'请重新进入双人空间':login?'为你们留一个私密空间':'邀请搭档，一起开始'
    const intro=reset?'登录或绑定关系已变化。刷新后查看当前账号的空间。':login?'登录后，与搭档互相确认绑定，就能一起玩五种双人游戏。':
      '在账号里生成邀请码，交给搭档填写，再由你确认申请。已收到邀请码，也可以在账号里输入。'
    view.innerHTML=`<div class="sp-guest"><img src="/assets/red.webp" alt=""><h2>${title}</h2>${text(intro)}
      ${button(reset?'reload':'account',reset?'重新进入':login?'登录 / 注册':'去绑定搭档','','primary')}
      ${helper('双方同意才开始，随时可停止。解除绑定后将无法再访问原空间。')}</div>${gameGrid(tab)}`
  }
  const person=i=>state.profiles[i]
  const name=i=>e(person(i).alias||person(i).name)
  const events=(...kinds)=>state.events.filter(item=>kinds.includes(item.kind))
  const mood=i=>state.moods.find(r=>r.side===i&&r.day===state.day)
  const myTurn=req=>req.recipient===me
  const sender=t=>t.author===me?'我':name(peer)
  const badge=t=>`<span class="sp-badge">${t}</span>`
  function pairCard() {
    const who=i=>{
      const p=person(i)
      return `<div class="sp-person">${avatar(i)}<b>${name(i)}</b><small>${e(p.role)||(i===me?'我':'搭档')} · Lv.${p.level}</small>
        <div class="sp-meter" title="${p.xp} 亲密值"><i style="width:${p.xp%50*2}%"></i></div><small>${p.xp} 亲密值</small></div>`
    }
    return `<section class="sp-pair">${who(me)}<div class="sp-days"><img src="/assets/jewel.webp" alt="">
      <strong>在一起第 <em>${state.days}</em> 天</strong><small>${state.customAnniversary?'纪念日':'记录起点'} ${state.anniversary}</small>
      ${link('profile','称呼与纪念日')}</div>${who(peer)}</section>`
  }
  function moodCard() {
    const current=mood(me), other=mood(peer)
    return panel('今天的心情',`<div class="sp-comment">${avatar(peer)}<div><strong>${name(peer)} · ${other?e(other.mood):'今天还没记录'}</strong>
      ${other?.message?text(e(other.message)):''}</div></div>`+
      form('mood',`<fieldset class="sp-moods"><legend>我的心情</legend>${moods.map(label=>
        `<label><input type="radio" name="mood" value="${label}" required ${current?.mood===label?'checked':''}><span>${label}</span></label>`).join('')}</fieldset>`+
        area('message','给搭档捎句话','今天想被怎样陪伴？',e(current?.message||''),120,false)+submit(current?'更新心情':'记录心情')))
  }
  function home() {
    const active=events('remote').find(t=>['pending','accepted'].includes(t.state))
    const todo=events('task').filter(t=>t.state==='open'&&myTurn(t))
    const pending=state.pact?.state==='pending'&&!state.pact.votes[me]
    const open=events('box').filter(t=>myTurn(t)&&t.state==='open').length
    const today=panel('今天的约定',
      (active?link('remote',active.state==='accepted'?'有一项遥控邀请进行中':myTurn(active)?'有新的遥控邀请':'等待搭档回应'):'')+
      (pending?link('pact','有一份契约等你确认'):'')+
      (state.dateRequest?.author===peer?link('profile','搭档邀请你确认纪念日'):'')+
      (state.quiz.ready&&state.quiz.mine&&!state.quiz.confirmed?link('match','偏好更新，等待你重新确认'):'')+
      (todo.length?todo.slice(0,2).map(t=>`<a class="sp-pending" href="${pageLink('diary')}">${icon('calendar')}<span>${e(t.text)}</span>${icon('right')}</a>`).join('')
        :helper('目前没有待打卡的任务。可以给搭档安排一个小愿望。'))+
      actions(link('diary','布置与打卡'),link('rewards',open?'有 '+open+' 个盲盒待开':'奖励商店')),badge(person(me).points+' 心动币'))
    const links=Object.entries(tabs).slice(1).map(([k,[title,symbol]])=>
      `<a class="sp-jump" href="${pageLink(k)}">${icon(symbol)}<strong>${title}</strong>${icon('right')}</a>`).join('')
    return pairCard()+gameGrid()+pairGrid(moodCard(),today+panel('我们的日常',links))
  }
  function bounds(i) {
    const p=person(i)
    return `<dl class="sp-kv">${[['喜欢',p.likes],['先询问',p.ask],['不接受',p.limits]].map(([k,v])=>
      `<div><dt>${k}</dt><dd>${e(v)||'还没填写'}</dd></div>`).join('')}</dl>`
  }
  function anniversary() {
    const pending=state.dateRequest
    const request=pending?
      text((pending.author===me?'你提议的日期':'搭档提议的日期')+' · '+pending.date)+
      actions(pending.author===me?helper('等待搭档确认'):button('confirmDate','确认新日期',pending.id,'primary'),
        button('cancelDate',pending.author===me?'撤回申请':'保留原日期',pending.id)):
      form('proposeDate',`<label class="sp-field">希望从哪天开始计算？
        <input type="date" name="date" value="${state.anniversary}" max="${state.day}" required></label>`+submit('邀请搭档确认日期'))
    return panel('我们的纪念日',text(state.anniversary+' · 第 '+state.days+' 天')+
      helper('按北京时间计算，起始日算第 1 天。旧账号如缺少绑定日期，默认从系统升级日开始。新日期须经双方确认。')+
      request,badge(state.customAnniversary?'双方已选定':'系统记录'))
  }
  function profile() {
    const p=person(me), other=person(peer)
    return pairGrid(
      panel('我的专属身份',form('profile',input('alias','我在这里的称呼',e(p.alias),e(p.name),16,false)+
        input('role','我的角色',e(p.role),'例如，主导者、体验者、自由切换',16,false)+submit('保存称呼和角色')))+
      panel('我的边界',helper('这些内容会展示给当前搭档，留空不代表同意。')+
        form('boundaries',area('likes','我喜欢的','想一起尝试什么？',e(p.likes),180,false)+
          area('ask','需要先询问的','先问过我，再一起决定',e(p.ask),180,false)+
          area('limits','我不接受的','任何时候都不能做的事',e(p.limits),180,false)+submit('更新边界'))),
      anniversary()+panel(name(peer)+' 的边界',helper(e(other.role)||'搭档还没有填写角色')+bounds(peer)+
        helper('每次开始前都要重新确认意愿。即使已有约定，也可以随时拒绝或停止。'))+
      panel('绑定关系',helper('系统记录的绑定日期为 '+state.bound+'。解绑后，双方都不能再访问这段绑定的空间，重新绑定会从头开始。')+
        button('account','管理绑定关系')))
  }
  const safety=()=>`<details class="sp-bound"><summary>${icon('shield')}先看看搭档的边界</summary>${bounds(peer)}
    ${link('profile','修改我的边界')}</details>`
  function pact() {
    const p=state.pact, active=p&&['pending','active'].includes(p.state)
    const description=helper('仅限双方自愿的角色游戏。确认不代表同意任何具体行为，任何一方随时可以撤销。')
    const create=form('propose',
      `<div class="sp-fields">${input('mine','我的角色',e(person(me).role),'例如，主导者')}${input('theirs','邀请搭档扮演',e(person(peer).role),'例如，体验者')}</div>`+
      area('likes','希望一起做的事','写下双方都想尝试的互动','',180)+area('limits','排除项和边界','明确写下哪些事不做','',180)+
      `<div class="sp-fields">${input('stop','暂停口令','','例如，红灯',24)}<label class="sp-field">有效天数<input type="number" name="term" min="1" max="365" required value="7"></label></div>`+
      submit('发起契约，等待双方确认'))
    const intro=panel('约定之前',description+safety()+link('match','先做偏好匹配'))
    if(!active) return pairGrid(panel('拟定新的契约',create),intro+(p?panel('上一份契约',text(p.state==='expired'?'约定已到期':'约定已撤销')):''))
    const terms=[['我的角色',p.roles[me]],['搭档角色',p.roles[peer]],['约定内容',p.likes],['不做的事',p.limits],['暂停口令',p.stop],
      ['有效期',p.until?'至 '+days(p.until):'双方确认后生效，共 '+p.term+' 天']]
    return pairGrid(panel('我们的契约',`<dl class="sp-kv">${terms.map(([k,v])=>`<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`+
      `<div class="sp-signatures">${[me,peer].map(i=>`<span>${avatar(i)}${name(i)} · ${p.votes[i]?'已确认':'待确认'}</span>`).join('')}</div>`+
      (!p.votes[me]?form('sign',`<label class="sp-agree"><input name="agreed" type="checkbox" required>我已阅读并自愿同意这份角色约定</label>`+submit('本人确认'),p.id):'')+
      button('revoke','撤销契约',p.id,'plain'),badge(p.state==='active'?'已生效':'等待双方确认'),'sp-paper'),intro)
  }
  function match() {
    const q=state.quiz
    const results=q.matches.map(i=>`<li>${icon('love')}${e(q.labels[i])}</li>`).join('')
    const awaiting=q.mine&&q.ready&&!q.revealed
    const summary=results?`<ul class="sp-matches">${results}</ul>`:none(!q.mine?'请先提交你的清单':!q.ready?'等待搭档填写':
      awaiting?(q.confirmed?'你已确认，等待搭档重新确认。':'答案有变化，请先检查你的清单，再确认是否参与本次匹配。'):'目前没有共同选中的项目')
    const quiz=q.labels.map((label,i)=>`<fieldset class="sp-answer"><legend>${i+1}. ${e(label)}</legend>
      ${q.choices.map(([n,v])=>`<label><input type="radio" name="q${i}" value="${n}" ${q.mine?.[i]===n?'checked':''}><span>${e(v)}</span></label>`).join('')}</fieldset>`).join('')
    const decision=awaiting&&!q.confirmed?button('confirmQuiz','我确认本轮匹配','','primary'):''
    return pairGrid(panel('秘密偏好清单',helper('每项四选一，可留空。「喜欢」和「愿意尝试」都算感兴趣。只展示双方都有兴趣的项目，不公开各自的答案。')+
      form('quiz',quiz+submit(q.mine?'更新我的答案':'提交我的答案'))),
      panel('共同心愿','<div class="sp-match-output">'+summary+decision+'</div>'+
        helper('完成匹配后，任一方修改或清除答案，结果就会隐藏。双方都重新确认才会再次揭晓。开始前请另行确认意愿。')+
        (q.mine?button('clearQuiz','清除我的答案','','plain'):'')+link('remote','邀请搭档一起试试'),
        badge(q.revealed?'双方已确认':awaiting?(q.partnerConfirmed?'搭档已确认':'待双方确认'):q.ready?'搭档已答':'搭档待答')))
  }
  function hideUnsubmitted() {
    const output=view.querySelector('.sp-match-output')
    if(output) output.innerHTML=helper('你有未提交的修改，请先保存清单。')
  }

  const composer=(kind,title,placeholder,caption,suggestions=[],cost=false)=>form('add',
    (suggestions.length?chips(suggestions):'')+area('text',title,placeholder,'',['note','letter'].includes(kind)?400:140)+
    (cost?'<label class="sp-field">兑换价格（心动币）<input type="number" name="price" required value="10" min="1" max="500"></label>':'')+
    submit(caption),'',kind)
  const stateName={open:'待打卡',pending:'等回应',accepted:'已接受',done:'已完成',cancelled:'已取消',skipped:'已跳过',
    claimed:'待兑现',refunded:'已退回',saved:'已保存'}
  const entry=(t,body='',label='')=>`<article class="sp-entry" data-record="${t.id}">
    <div class="sp-meta"><span>${sender(t)} · ${t.day}</span>${badge(label||stateName[t.state])}</div>
    ${text(e(t.text))}${body}</article>`
  function taskItem(t) {
    const own=t.author===me
    let more=''
    if (t.state==='pending') {
      more+=myTurn(t)?
        actions(button('accept','接受邀请',t.id,'primary'),button('skip',own?'取消邀请':'跳过',t.id))+
        `<details class="sp-edit"><summary>修改后发回</summary>${form('counter',area('text','我想换成', '',e(t.text))+submit('发送修改'),t.id)}</details>`:
        helper('已发送，等待搭档确认。')+button('skip',own?'取消邀请':'跳过',t.id,'plain')
    }
    if (['accepted','open'].includes(t.state)) {
      if(!own) more+=form('checkin',area('result','打卡反馈','实际做了什么？感觉怎么样？','',250)+submit('完成打卡 · +10 心动币'),t.id)
      else more+=helper('等待搭档打卡。')
      more+=button('skip',own?'取消任务':'跳过',t.id,'plain')
    }
    if (t.state==='done') {
      more+=`<div class="sp-response"><b>${name(1-t.author)} 的打卡</b>${text(e(t.result))}${t.reply?'<b>'+name(t.author)+' 的回应</b>'+text(e(t.reply)):''}</div>`
      if (own&&!t.reply) more+=form('reply',area('reply','回一句','给搭档一点鼓励','',180)+submit('发送回应'),t.id)
    }
    return entry(t,more,t.kind==='remote'&&t.state==='pending'&&myTurn(t)?'等我确认':'')
  }
  function remote() {
    const all=events('remote')
    const current=all.find(t=>['pending','accepted'].includes(t.state))
    const previous=all.filter(t=>t!==current)
    return pairGrid(panel('向 '+name(peer)+' 发出邀请',
      helper('只发送一条文字邀请。搭档可以接受、修改或跳过，任何一方都可以随时结束。')+safety()+
      (current?taskItem(current):composer('remote','邀请内容','选上面一句，或者自己写。','发送邀请',prompts)),
      badge('每 3 秒同步'),'sp-radio'),
      panel('互动记录',previous.length?previous.map(taskItem).join(''):none('发送第一条邀请，看看搭档怎么回应。')))
  }
  function diary() {
    const jobs=events('task')
    const inbox=jobs.filter(t=>myTurn(t)&&t.state==='open')
    const mine=jobs.filter(t=>!myTurn(t)&&t.state==='open')
    const history=jobs.filter(t=>t.state!=='open')
    const left=panel('布置今日任务',helper('每天都能为搭档留一项约定，不想做可以直接跳过。')+safety()+
      composer('task','发给 '+name(peer),'例如，今晚睡前用一句话告诉我你最喜欢的互动。','交给搭档'))+
      panel('我布置的',mine.map(taskItem).join('')||none('没有等待完成的任务'))
    const right=panel('等我打卡',inbox.map(taskItem).join('')||none('等搭档给你留一项任务吧'),badge(inbox.length+' 项'))+
      panel('日记与反馈',history.map(taskItem).join('')||none('完成或跳过的任务会留在这里。'))
    return pairGrid(left,right)
  }
  function rewards() {
    const list=events('box','shop').sort((a,b)=>b.stamp-a.stamp)
    const boxes=list.filter(t=>t.kind==='box'&&t.state==='open'&&myTurn(t))
    const store=list.filter(t=>t.kind==='shop'&&t.state==='open'&&myTurn(t))
    const inventory=list.filter(t=>t.state==='open'&&!myTurn(t))
    const redeemed=list.filter(t=>t.state!=='open')
    const points=person(me).points
    const box=panel('我的奖励盲盒',`<div class="sp-gift"><span class="sp-present">${icon('date')}</span><b>${boxes.length?'有 '+boxes.length+' 份惊喜等待揭晓':'等待搭档放入惊喜'}</b>${helper('每次从搭档准备的盲盒中随机抽取一份。')}
      ${boxes.length&&points>=10?button('openBox','开启盲盒 · 10 币','','primary'):link('diary','完成打卡赚 10 币')}</div>`,
      badge(points+' 心动币'))
    const shop=panel('心动商店',store.map(t=>entry(t,points>=t.price?button('redeem','兑换奖励',t.id,'primary'):helper('还差 '+(t.price-points)+' 币'),t.price+' 心动币')).join('')||none('搭档还没上架奖励'))
    const claimed=panel('兑换记录',redeemed.map(t=>entry(t,t.state==='claimed'?
      actions(myTurn(t)?button('received','确认收到',t.id,'primary'):helper('等搭档确认收到'),button('refund','取消并退币',t.id)):'')).join('')||none('打开盲盒或兑换奖励后，在这里确认收到。'))
    const stock=panel('给搭档准备惊喜',composer('box','盲盒内容','只有搭档打开后才会揭晓','放进盲盒 · 每份 10 币',gifts)+
      `<details class="sp-edit"><summary>另上架一份明码奖励</summary>${composer('shop','奖励名称','例如，双人电影之夜','上架商店',[],true)}</details>`)
    const pending=panel('我准备的奖励',inventory.map(t=>entry(t,button('remove','撤下',t.id,'plain'),t.kind==='box'?'盲盒':t.price+' 币')).join('')||none('还没准备礼物'))
    return pairGrid(box+shop+claimed,stock+pending)
  }
  function wishes() {
    const list=events('wish')
    return pairGrid(panel('写下一个心愿',composer('wish','和搭档一起','例如，周末一起看日落。','加入心愿清单')+
      helper('任一方都可以点亮已经实现的心愿。')),panel('共同清单',list.map(t=>entry(t,t.state==='open'?
        actions(button('fulfill','已实现',t.id,'primary'),t.author===me?button('remove','移除',t.id,'plain'):''):'',
        t.state==='open'?'待实现':'已实现')).join('')||none('你们的第一个心愿会是什么？'),badge(state.counts.wishes+' 个已实现')))
  }
  function notes() {
    const items=kind=>events(kind).map(t=>entry(t,t.author===me?button('remove','删除',t.id,'plain'):'',kind==='note'?'仅自己':'双方可见')).join('')||none('这里还没有便笺。')
    return pairGrid(panel('只给自己的便笺',helper('这些内容不会展示给搭档。解绑后，你也无法再访问这里的便笺。')+
      composer('note','个人记录','写下自己的感受，留给以后回看。','保存私人便笺')+items('note')),
      panel('两个人的留言板',helper('留言对当前搭档可见。')+composer('letter','写给 '+name(peer),'想对搭档说什么？','发布留言')+items('letter')))
  }
  function report() {
    const report=state.report
    const tasks=report.filter(t=>['task','remote'].includes(t.kind))
    const total=state.profiles.reduce((n,p)=>n+p.xp,0)
    const counts=state.week.map(day=>tasks.filter(r=>r.day===day).reduce((n,t)=>n+t.n,0))
    const peak=Math.max(...counts,1)
    const bars=state.week.map((day,i)=>`<div><b>${counts[i]}</b><span style="height:${6+counts[i]/peak*75}px"></span><small>${day.slice(5).replace('-','/')}</small></div>`).join('')
    const rowCount=kind=>report.filter(t=>t.kind===kind).reduce((n,t)=>t.n+n,0)
    const n=state.counts
    const achievements=[['初次打卡',total>=10,'check'],['默契初现',state.quiz.matches.length>0,'love'],['彼此承诺',n.pacts>0,'shield'],
      ['共同心愿',n.wishes>0,'wish'],['惊喜送达',n.gifts>0,'date'],['十次陪伴',total>=100,'lead']]
    const earned=achievements.filter(([,yes])=>yes).length
    const table=state.week.slice().reverse().map(d=>`<tr><td>${d.slice(5)}</td>${[me,peer].map(i=>`<td>${e(state.moods.find(m=>m.day===d&&m.side===i)?.mood||'—')}</td>`).join('')}</tr>`).join('')
    return pairGrid(panel('最近七天',helper(state.week[0]+' 至 '+state.day+' · 北京时间')+
      `<div class="sp-bars">${bars}</div>`+text('共完成 '+rowCount('task')+' 项任务、'+rowCount('remote')+' 次遥控邀请，实现 '+rowCount('wish')+' 个心愿，收到 '+(rowCount('box')+rowCount('shop'))+' 份奖励。'))+
      panel('共享成就',`<div class="sp-medals">${achievements.map(([k,yes,s])=>`<div class="${yes?'sp-earned':''}">${icon(s)}<strong>${k}</strong><small>${yes?'已达成':'未达成'}</small></div>`).join('')}</div>`,badge(earned+' / '+achievements.length)),
      panel('亲密等级',text('两人共积累 '+total+' 亲密值。每次打卡，完成者获得 10 亲密值和 10 心动币。每满 50 亲密值升一级，兑换奖励不会降低等级。')+
        state.profiles.map((p,i)=>`<div class="sp-meta">${name(i)} · Lv.${p.level}${badge(p.xp+' 亲密值 · '+p.points+' 币')}</div>`).join(''))+
      panel('心情日历',`<table class="sp-calendar"><thead><tr><th>日期</th><th>${name(me)}</th><th>${name(peer)}</th></tr></thead><tbody>${table}</tbody></table>`))
  }
  function render(next, keepDrafts=true) {
    if(next.unchanged) return
    const drafts=new Map()
    const formKey=f=>[f.dataset.form,f.dataset.kind,f.dataset.eid].join(':')
    if(keepDrafts&&state?.linkId===next.linkId) {
      for(const form of view.querySelectorAll('form[data-dirty]')) {
        drafts.set(formKey(form),{data:new FormData(form),focus:form.contains(document.activeElement)?document.activeElement.name:null})
      }
    }
    const details=[...view.querySelectorAll('details[open]')].map(d=>d.querySelector('summary').textContent)
    state=next
    me=state.me
    peer=1-me
    const pages={home,profile,wishes,notes,report,pact,match,diary,rewards,remote}
    view.innerHTML=pages[tab]()+(tab==='home'?'':gameGrid(tab))
    for (const d of view.querySelectorAll('details')) if(details.includes(d.querySelector('summary').textContent))d.open=true
    for (const f of view.querySelectorAll('form')) {
      const saved=drafts.get(formKey(f))
      if(!saved) continue
      f.dataset.dirty='true'
      for(const ctrl of f.elements) {
        if(!ctrl.name) continue
        if(ctrl.type==='radio'||ctrl.type==='checkbox') ctrl.checked=saved.data.get(ctrl.name)===ctrl.value
        else ctrl.value=saved.data.get(ctrl.name)??''
      }
      if(saved.focus) f.elements.namedItem(saved.focus)?.focus?.({preventScroll:true})
      if(f.dataset.form==='quiz') hideUnsubmitted()
    }
  }
  async function sync(body=null) {
    if(!user) return gate('login')
    if(interrupted||busy||(!body&&loading)) return
    const token=++seq
    const headers={'X-Player':user.qq}
    if(state){
      headers['X-Space']=state.linkId
      headers['X-Space-Stamp']=state.stamp
    }
    const options={headers,credentials:'same-origin',cache:'no-store'}
    if(typeof AbortSignal.timeout==='function') options.signal=AbortSignal.timeout(12000)
    if(body){
      if(!state) return
      busy=true
      root.setAttribute('aria-busy','true')
      options.method='POST'
      headers['Content-Type']='application/json'
      options.body=JSON.stringify({...body,linkId:state.linkId,revision:state.revision})
    } else loading=true
    let reload=false
    try {
      const response=await fetch('/api/space',options)
      const next=await response.json()
      if(token!==seq) return
      if(!response.ok) {
        if(response.status===401||(response.status===403&&next.error?.includes('绑定'))||next.error?.includes('账号已切换')) {
          const old=!!state
          interrupted=old||response.status===401
          gate(interrupted?'reset':'unbound')
          return
        }
        if(response.status===409) reload=true
        throw new Error(next.error||'请刷新后重试')
      }
      const prize=body?.action==='openBox'&&next.events.find(event=>
        event.kind==='box'&&event.state==='claimed'&&event.recipient===me&&
        state.events.some(old=>old.id===event.id&&old.state==='open'))
      render(next,body?.action!=='quiz'||body.answers!==null)
      if(body) {
        if(prize){
          const record=view.querySelector('[data-record="'+prize.id+'"]')
          record?.classList.add('sp-revealed')
          record?.scrollIntoView({block:'center'})
        }
        if(body.action==='quiz'||body.action==='confirmQuiz') view.querySelector('.sp-match-output')?.scrollIntoView({block:'center'})
        const msg={checkin:'已打卡，获得 10 亲密值和 10 心动币',openBox:'盲盒已开启，收到奖励后再确认',counter:'已把修改发给搭档',
          quiz:body.answers?'偏好已保存':'已清除我的答案',confirmQuiz:next.quiz.revealed?'双方已确认，匹配结果已更新':'已确认，等待搭档确认',
          proposeDate:'纪念日已发给搭档确认',confirmDate:'两人已确认纪念日',cancelDate:'继续使用原来的日期'}
        notify(msg[body.action]||'已更新')
      } else if(status.classList.contains('sp-warning')&&!next.unchanged) notify('')
    }catch(error) {
      if(token===seq) notify(error.message||'网络不稳定，请刷新重试。',true)
    }finally{
      if(token===seq) {
        busy=loading=false
        root.removeAttribute('aria-busy')
        if(reload) sync()
      }
    }
  }
  root.addEventListener('input',event=>{
    if(event.target.form) event.target.form.dataset.dirty='true'
    if(event.target.form?.dataset.form==='quiz') hideUnsubmitted()
  })
  root.addEventListener('submit',event=>{
    const f=event.target
    if(!f.matches('form[data-form]')) return
    event.preventDefault()
    if(busy||!state) return
    const body=Object.fromEntries(new FormData(f))
    body.action=f.dataset.form
    if(f.dataset.eid) body.id=f.dataset.eid
    if(f.dataset.kind) body.kind=f.dataset.kind
    if(body.term) body.term=Number(body.term)
    if(body.price) body.price=Number(body.price)
    if(body.agreed) body.agreed=true
    if(body.action==='quiz') {
      body.answers=state.quiz.labels.map((_,i)=>Number(body['q'+i]||0))
      for (let i=0;i<body.answers.length;i++) delete body['q'+i]
    }
    delete f.dataset.dirty
    sync(body).then(()=>{if(f.isConnected) f.dataset.dirty='true'})
  })
  root.addEventListener('click',event=>{
    const b=event.target.closest('button')
    if(!b||busy) return
    if(b.hasAttribute('data-suggest')) {
      const field=b.closest('form').elements.namedItem('text')
      field.value=b.textContent
      field.form.dataset.dirty='true'
      field.focus()
      return
    }
    const action=b.dataset.ss
    if(!action)return
    if(action==='refresh') return interrupted?location.reload():sync()
    if(action==='account') return document.getElementById('account')?.click()
    if(action==='reload') return location.reload()
    if(action==='clearQuiz') return sync({action:'quiz',answers:null})
    sync({action,id:b.dataset.eid})
  })
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)sync()})
  const interval=setInterval(()=>{
    if(!root.isConnected||interrupted||!user) return clearInterval(interval)
    if(!document.hidden)sync()
  },tab==='remote'?3000:8000)
  sync()
}
