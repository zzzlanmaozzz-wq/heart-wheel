import {scales,wishes} from './quiz-bank.js'
import {quizzes} from './catalog.js'
import {icon} from '../icons.js'

const dimensions={
  bdsm:['主导 Dom','服从 Sub','切换 Switch','调皮 Brat'],
  desire:['感官','仪式','幻想','探索'],
  dominance:['主动带领','安心跟随'],
  persona:['约会策划师','即兴冒险家','温柔守护者','心动挑逗家'],
  couple:['约会','沟通','亲密','新鲜感']
}
const notes={
  bdsm:['你享受提出邀请、掌握节奏，也愿意留意对方的反馈。','你喜欢明确的指引，可以先说出希望对方如何带领。','你享受交换身份的过程，今晚可以轮流安排一个小惊喜。','你喜欢用一点玩笑试探气氛。事先约定好玩笑和拒绝的区别。'],
  desire:['声音、温度和触感容易让你心动。试着用一个慢舞开始约会。','你在意特别的一刻。为下次见面留一封手写邀请吧。','你很容易走进故事，可以一起为今晚写一段开场对白。','新鲜感让你期待下一次靠近。挑一个两人都愿意的新尝试。'],
  dominance:['你比较享受安排节奏。开始之前，记得先问对方想怎样参与。','你比较享受由伴侣发出邀请。让对方知道怎样带领能让你安心。'],
  persona:['擅长把一段普通的时间安排成只属于两个人的约会。','总能接住突如其来的台词，也愿意让一次约会临时改道。','你会先发现对方的疲惫，知道什么时候该留一个安静的拥抱。','你喜欢留一点悬念，总有办法让一句普通的晚安变得特别。']
}
const agreement=['不像我','不太像我','比较像我','很像我']
const preference=['喜欢','愿意尝试','暂不接受','绝对禁止']
const cardNames=['今晚的默契','愿望同频','默契搭档']
const button=(key,text,style='')=>'<button type="button" class="q-button '+style+'" data-q="'+key+'">'+text+'</button>'
const testURL=id=>'/quiz?test='+id

export function score(key,answers,partner) {
  const names=dimensions[key], rows=scales[key]
  if(!names||answers.length!==rows.length||!answers.every(n=>Number.isInteger(n)&&n>=0&&n<=3)) throw Error('请完成所有问题')
  if(key==='couple' && (!partner||partner.length!==rows.length||!partner.every(n=>Number.isInteger(n)&&n>=0&&n<=3))) throw Error('等待第二位玩家')
  const totals=names.map(()=>0), max=names.map(()=>0)
  rows.forEach(([axis],i)=>{
    totals[axis]+=partner?3-Math.abs(answers[i]-partner[i]):answers[i]
    max[axis]+=3
  })
  const perc=totals.map((n,i)=>Math.round(100*n/max[i]))
  const overall=Math.round(100*totals.reduce((a,b)=>a+b,0)/max.reduce((a,b)=>a+b,0))
  if(key==='dominance'){
    const t=totals[0]+totals[1]
    perc[0]=t?Math.round(100*totals[0]/t):50
    perc[1]=100-perc[0]
  }
  const high=perc.indexOf(Math.max(...perc))
  const low=perc.indexOf(Math.min(...perc))
  const tie=perc.filter(v=>v===perc[high]).length>1
  const title=partner?cardNames[overall>=85?2:overall>=65?1:0]+' · '+overall+'%':tie?'多面型选手':names[high]
  const copy=partner?(high===low?'你们在这四个方面的回答相似度一样。':'你们在「'+names[high]+'」方面最合拍。下次约会，聊聊彼此对「'+names[low]+'」的期待吧。'):
    tie?'几种选择对你同样有吸引力。试试为每次约会换一个角色。':notes[key][high]
  return {perc,title,copy,names,overall}
}

const savedArt=async (entry,result)=>{
  const {perc,title,copy,names}=result
  const canvas=document.createElement('canvas')
  canvas.width=900;canvas.height=1180
  const ctx=canvas.getContext('2d')
  const paint=ctx.createLinearGradient(0,0,800,1180)
  paint.addColorStop(0,'#8b203f');paint.addColorStop(1,'#291222')
  ctx.fillStyle=paint;ctx.fillRect(0,0,900,1180)
  ctx.strokeStyle='#fbcc92';ctx.lineWidth=3;ctx.strokeRect(32,32,836,1116)
  ctx.strokeStyle='#fbd69a35'
  for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(450,15,260+i*18,0,Math.PI*2);ctx.stroke()}
  const write=(text,x,y,px,color='#fff2de',align='center',weight='600')=>{
    ctx.textAlign=align;ctx.fillStyle=color;ctx.font=weight+' '+px+'px "PingFang SC","Microsoft YaHei",sans-serif'
    ctx.fillText(text,x,y,735)
  }
  write('心 动 时 刻   ·   '+entry[1],450,117,31,'#ffdda7')
  const img=new Image()
  await new Promise(ok=>{img.onload=img.onerror=ok;img.src='/assets/club-'+entry[3]+'.webp'})
  if(img.naturalWidth)ctx.drawImage(img,336,147,228,228)
  write(title,450,466,70)
  let line='',y=545
  for(const c of copy){
    if(line.length>=23){write(line,450,y,29,'#ffded7','center','400');line='';y+=46}
    line+=c
  }
  write(line,450,y,29,'#ffded7','center','400')
  for(const [i,name] of names.entries()){
    const top=710+i*82
    write(name,110,top,27,'#ffe7cf','left')
    write(perc[i]+'%',790,top,27,'#ffe7cf','right')
    ctx.fillStyle='#ffffff2e';ctx.fillRect(110,top+18,680,9)
    ctx.fillStyle='#ffbd9c';ctx.fillRect(110,top+18,680*perc[i]/100,9)
  }
  write('心动时刻     ·     仅供娱乐',450,1080,23,'#ffcbab')
  return new Promise(ok=>canvas.toBlob(ok,'image/png'))
}
export function mountQuiz(root) {
  const id=new URLSearchParams(location.search).get('test')
  const item=quizzes.find(item=>item[0]===id)
  root.classList.add('quiz-page')
  if(!item){
    root.innerHTML='<h1>心理测试</h1><div class="quiz-choices">'+quizzes.map(([k,name,hint,i])=>
      '<a href="'+testURL(k)+'"><img width="84" height="84" alt="" src="/assets/club-'+i+'.webp"><h2>'+name+'</h2><p>'+hint+'</p></a>').join('')+'</div>'
    return
  }
  const joint=id==='couple', list=id==='list'
  const content=list?wishes:scales[id]
  const answers=[[],[]]
  let side=0, at=0, art=null
  document.title=item[1]+' · 心动时刻'
  const artTag='<img class="q-icon" src="/assets/club-'+item[3]+'.webp" alt="">'
  root.innerHTML='<div class="q-top"><a href="/#tests">'+icon('left')+'全部测试</a><h1>'+item[1]+'</h1>'+button('clear','重来')+'</div><section class="q-sheet" aria-live="polite"></section><p class="q-disclaimer">'+icon('shield')+'仅供娱乐，答案不上传，离开页面后清除</p>'
  const stage=root.querySelector('.q-sheet')
  function ask(){
    const value=answers[side][at], options=list?preference:agreement
    stage.innerHTML='<div class="q-meta"><span>'+(joint?'第 '+(side+1)+' 位玩家':item[1])+'</span><b>'+(at+1)+' / '+content.length+'</b></div>'+
      '<progress value="'+(at+1)+'" max="'+content.length+'"></progress>'+artTag+
      '<h2>'+(list?content[at]:content[at][1])+'</h2><p>'+(list?'你愿意尝试这件事吗？':'选一项最符合你现在感受的回答')+'</p>'+
      '<div class="q-options">'+options.map((label,i)=>'<button aria-pressed="'+(value===i)+'" data-response="'+i+'">'+label+'</button>').join('')+'</div>'+
      '<div class="q-actions">'+(at?button('back',icon('left')+'上一题'):'<span></span>')+
      (value!=null?button('next','保留选择，继续'+icon('right')):'<small>选择后自动进入下一题</small>')+'</div>'
  }
  function report(){
    if(list){
      stage.innerHTML='<h2>我的偏好清单</h2><p>这是你自己的清单。可以返回修改，也可以清除全部选择。</p>'+
        preference.map((name,i)=>{
          const entries=wishes.filter((_,j)=>answers[0][j]===i)
          return '<section class="q-row"><h3>'+name+' · '+entries.length+'</h3>'+entries.map(v=>'<span>'+v+'</span>').join('')+'</section>'
        }).join('')+'<div class="q-results"><a class="btn primary" href="/space?game=match">前往双人匹配</a>'+button('review','逐项修改')+button('clear','清除答案')+'</div><p>偏好清单不会自动发送给搭档。</p>'
      return
    }
    const result=score(id,answers[0],joint?answers[1]:null)
    stage.innerHTML='<section class="q-report">'+artTag+'<p>'+item[1]+'</p><h2>'+result.title+'</h2><p>'+result.copy+'</p><div class="q-bars">'+
      result.perc.map((v,i)=>'<div><span>'+result.names[i]+'</span><b>'+v+'%</b></div><progress max="100" value="'+v+'"></progress>').join('')+'</div></section>'+
      '<details><summary>分数怎么算？</summary><p>'+(joint?'两人回答相同得 3 分，每相差一档少 1 分。各项和总分都换算为百分比。':id==='dominance'?'各题按认同程度从 0 到 3 分计入两类。两类按总分分配占比，零分时均分。':'各题按认同程度从 0 到 3 分计分，按各维度可得满分换算百分比。各维度独立。')+'结果描述当下偏好，不用于诊断。</p></details>'+
      '<div class="q-results">'+button('save','保存结果卡','btn primary')+button('share','分享结果','btn secondary')+'</div><p class="q-msg" role="status"></p>'
    art=savedArt(item,result)
  }
  function next(){
    if(++at<content.length) return ask()
    if(joint&&!side){
      stage.innerHTML=artTag+'<h2>把手机交给第二位玩家</h2><p>第一位的选择已隐藏。两人答完后，只展示整体和各维度的契合度。</p>'+button('handover','我准备好了','btn primary')
      return
    }
    report()
    stage.scrollIntoView({block:'nearest'})
  }
  async function output(share){
    const blob=await art
    const msg=stage.querySelector('.q-msg')
    if(!blob||!msg)return
    if(share&&navigator.share&&window.File){
      const file=new File([blob],'heart-card.png',{type:'image/png'})
      try{
        if(navigator.canShare?.({files:[file]})){
          await navigator.share({files:[file],title:item[1]});return
        }
      }catch(err){if(err.name==='AbortError')return}
    }
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download='心动时刻-'+item[1]+'.png'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
    msg.textContent=share?'已下载结果卡，可选择要分享的朋友。':'已生成结果卡，仅含汇总结果。'
  }
  root.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el)return
    const {q,response}=el.dataset
    if(response!=null){answers[side][at]=Number(response);next();return}
    if(q==='handover'){side=1;at=0;ask()}
    if(q==='back'&&at>0){at--;ask()}
    if(q==='next'&&answers[side][at]!=null)next()
    if(q==='review'){at=0;ask()}
    if(q==='clear'){at=side=0;answers[0]=[];answers[1]=[];art=null;ask()}
    if(q==='save'||q==='share')output(q==='share')
  })
  ask()
}
