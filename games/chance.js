// Each action works with all six areas at its level. Held dice stay in place
// for another turn at the same level, never across a change of level.
const areas = [
  ['手心','手背','指尖','肩膀','手臂','手腕'],
  ['手心','手腕','手背','脸颊','肩头','前臂'],
  ['指尖','手腕','脸颊','额头','肩头','手背'],
  ['耳侧','脸颊','肩头','额头','手腕','下巴'],
  ['肩头','脸颊','颈侧','耳侧','手背','锁骨'],
  ['肩头','上臂','上背','腰侧','大腿外侧','膝头'],
]
const moves = [
  [
    ['夸一夸','找出对方的$特别可爱的地方，认真夸一句。'],
    ['碰一下','问过对方后，用指尖轻碰一下对方的$，像在打招呼。'],
    ['比一比','和对方比一比各自的$，看看哪里最相似。'],
    ['画个圈','用手指在对方的$上方，隔空画一个小圆。'],
    ['比个心','用双手在对方的$旁边比一颗心，送上一个笑脸。'],
    ['打节拍','请对方选一段节奏，用两根手指在对方的$上轻轻打拍子。'],
  ], [
    ['轻轻拍','和对方约定一个加油信号，在对方的$上轻拍两下。'],
    ['画颗心','用一根手指在对方的$上画一颗圆圆的爱心。'],
    ['贴一贴','让自己的手背轻贴对方的$，感受一下彼此的温度。'],
    ['写个字','在对方的$上写一个简单的字，让对方猜你写了什么。'],
    ['轻轻抚','用指腹轻抚对方的$，问问对方喜欢怎样的力度。'],
    ['送飞吻','向对方的$送上一个小小的飞吻，请对方接住它。'],
  ], [
    ['印一吻','问对方愿不愿意让你在$上印一个小小的吻。'],
    ['慢慢描','用指尖缓缓描一遍对方$的轮廓，再轻声叫一下对方的名字。'],
    ['暖一暖','把双手搓热，用掌心轻轻暖一暖对方的$。'],
    ['写昵称','轻轻在对方的$上写出你给对方起的昵称。'],
    ['蹭一蹭','邀请对方靠近，用你的脸颊轻蹭对方的$。'],
    ['吹口气','问问对方愿不愿意让你在$旁轻吹一口气。'],
  ], [
    ['吻两次','在对方的$上留下两个轻吻，中间停一下，交换一个眼神。'],
    ['轻轻抚','温柔地抚过对方的$，说一句平时不好意思说的情话。'],
    ['亲一下','轻吻对方的$，让对方告诉你这个吻的甜度。'],
    ['靠近说','靠近对方的$，用只有两人听得见的声音说一句「我想你」。'],
    ['慢慢贴','请对方引导你，让你的脸颊慢慢贴近对方的$。'],
    ['先留白','靠近对方的$，停在一个吻的距离，问问对方想不想继续。'],
  ], [
    ['长吻','在对方的$上停留一个绵长的吻，时长由对方决定。'],
    ['先抚后吻','先用指腹轻抚对方的$，再问那里可不可以落下一个吻。'],
    ['吻三次','和对方商量好节奏，在对方的$上送出三个轻柔的吻。'],
    ['交给你','请对方选一个喜欢的亲密动作，告诉你怎样温柔地对待对方的$。'],
    ['相拥吻','邀请对方和你相拥，在对方的$上轻轻一吻，抱紧一会儿。'],
    ['换个吻','亲一下对方的$，邀请对方在你的同一个位置回赠一个吻。'],
  ], [
    ['听令','让对方发两道口令。「来」时隔衣轻抚对方的$，「停」时立刻收手。最后问一句：「还想再来吗？」'],
    ['请示','向对方低声请示：「今晚第一个吻，能落在你的$吗？」收到邀请后，隔着衣料吻一下。'],
    ['慢三拍','隔着衣料把手掌轻贴在对方的$上。你说「跟着我数」，一起慢数三拍，再请对方发出下一道指令。'],
    ['暗号','你来出题。隔着衣服在对方的$上轻轻写「吻」或「抱」。请对方猜一猜，再选要不要兑现。'],
    ['等一等','指尖悬在对方的$上方。轻声问：「想让我再近一点吗？」等到肯定的回答，再隔衣轻轻划过。'],
    ['换主场','你先说：「今晚听我的，看着我。」隔衣在对方的$上轻点两下，把发号施令的角色交给对方。'],
  ],
]

// Each position is available at every heat level. The short names are for
// the wheel; each result and each saved variation carries the full description.
const poses = [
  ['传教士式','一方仰卧，屈膝分腿，另一方与其面对面，俯身在双腿之间，用前臂支撑自己的重量。',[
    '仰卧的一方可以把脚掌平放在床面，调整膝盖张开的幅度。',
    '上方的人可以改用双手撑住床面，让两人的上身稍稍分开。',
    '试着在仰卧一方的臀下垫一只薄枕，比较两种角度。']],
  ['骑乘式','一方仰卧，另一方与其面对面跨坐在髋部两侧，双膝落在床面，由上方的人掌握节奏。',[
    '上方的人可以把双手撑在对方肩膀两侧的床面，稍稍前倾。',
    '上方的人坐直一些，让双膝和小腿一起分担重量。',
    '下方的人可以将上背靠在软垫上，让两人更容易对视。']],
  ['反向骑乘','一方仰卧，另一方背对伴侣，面向对方的脚跨坐在髋部，两膝分落两侧。',[
    '上方的人把双手放在自己的大腿上，保持上身直立。',
    '上方的人可以向前微倾，把双手撑在床面上分担重量。',
    '下方的人把双腿自然伸开，上方的人调整两膝间距，找到稳定的坐姿。']],
  ['后入式','一方跪在床面上，用双手和双膝支撑身体，另一方从身后跪姿靠近，双方髋部大致同高。',[
    '前方的人可以改用前臂支撑，降低上身位置。',
    '在膝下放一层折好的薄毯，调整跪姿的软硬度。',
    '前方的人可以让上身靠在几只叠好的枕头上，放松肩膀。']],
  ['汤匙式','两人同向侧卧，前方的人稍微屈膝，后方的人顺着对方的背部贴近，两人的髋部上下对齐。',[
    '前方的人把上侧的膝盖稍微往前移，在膝下放一只枕头。',
    '把各自的下侧手臂放在身前，头部由枕头支撑。',
    '前方的人可以伸直下侧腿，只弯曲上侧腿，再调整两人间距。']],
  ['蝴蝶式','一方仰卧在稳固的床面上，臀部靠近床沿，另一方站在床边，面朝伴侣，从两腿之间靠近。',[
    '仰卧的人屈起双膝，把脚掌留在床面上，试试较低的腿位。',
    '如果床沿偏高或偏低，换到髋部高度更接近的稳固床面。',
    '仰卧的人可以把小腿轻放在对方前臂上，共同调整屈膝的角度。']],
  ['莲花式','一方在床上盘腿坐好，另一方与其面对面跨坐在腿上，双腿绕至对方腰侧，两人上身相对。',[
    '下方的人背靠床头软垫，上方的人轻扶对方肩背。',
    '如果盘腿不舒服，下方的人可以把双腿向前伸开。',
    '上方的人可以把双脚放回床面，膝盖分落在对方身体两侧。']],
  ['猫式','猫式是传教士式的变化。下方的人仰卧，上方的人用前臂支撑，身体略向对方头侧平移，让两人的骨盆前侧贴近。',[
    '上方的人把肘部放在对方肩膀外侧，让上身重量落在自己手臂上。',
    '下方的人可以略微屈膝，尝试让双腿更自然地向前伸展。',
    '先停在双方都舒服的位置，再小幅调整骨盆的倾斜角度。']],
  ['俯卧式','一方俯卧，双腿自然伸展，另一方在其身后同向俯身，用双手或前臂和膝盖撑住自己。',[
    '下方的人可以在髋部下方放一只薄枕，改变身体的倾斜角度。',
    '上方的人用双手撑在对方肩侧的床上，留出上身活动空间。',
    '下方的人可以把一侧膝盖向外屈起，另一条腿自然伸直。']],
  ['椅坐式','一方坐在稳固、无轮的椅子上，双脚踩地，另一方与其面对面跨坐在腿上，两人的上身相对。',[
    '坐在椅子上的人靠稳椅背，另一方将脚掌或脚尖落地支撑。',
    '选一把没有扶手的宽椅子，给跨坐的一方留出膝盖活动的空间。',
    '试试换到高度合适的沙发边缘，保持双脚有支撑。']],
]

// Match each of the ten positions by index. Only the opt-in tier uses this script.
const circleLines = [
  '躺着的人先下令：「看着我，慢慢靠近。」上方的人停在一个吻的距离，轻声请示。',
  '上方的人问：「今晚想怎么称呼我？」等对方选定称呼，再用它发出一份索吻申请。',
  '背对伴侣的人宣布：「现在只听声音。」让身后的人用两种语气说「我想靠近你」，挑出更撩人的那一种。',
  '前方的人当导演，给身后的搭档一个口令：「用你最迷人的声音，把刚才那句再说一遍。」',
  '身后的人轻声说：「我有个请求。」请前方的人决定，先听请求，还是先给一个拥抱。',
  '床边的人扮演赴约的神秘访客。躺着的人问：「你带来的暗号呢？」用一句大胆的心愿作答。',
  '两个人轮流当领舞。先用目光邀请一个拥抱，再请对方轻声说「换我」，接手下一段对白。',
  '下面的人先出题：「夸我一句，想好再说。」上面的人用一个专属称呼开头，送出低声的赞美。',
  '俯卧的人决定下一幕，给出「晚安」或「再留一会儿」的口令。身后的人用一句耳语接戏。',
  '坐着的人演俱乐部主人，问：「今晚想领哪种奖励？」让对方在手背吻、额头吻和悄悄话中挑一个。',
]

const never = [
  [
    '为了多睡五分钟，连续按掉三个闹钟','偷偷给喜欢的人取过外号','洗澡时开过个人演唱会',
    '为了等一条消息，反复解锁手机','把喜欢的电影连看两遍','为了美食专门去过一座城市',
    '在电梯里对着镜子偷偷跳舞','把给别人的礼物买了两份，自己留一份','给一只不认识的猫编过身世',
    '为了躲雨，走进一家后来很喜欢的店','点完菜又眼馋对方那一份','说着不饿，最后吃掉半包零食',
    '抢着按过电梯里的关门键','出门以后又回家确认门锁好了','走在路上突然想起一件事，自己笑出声',
    '明明迷路了，还假装在看风景','假装没睡着，其实错过了半部电影','在旅行时寄过明信片给自己',
  ], [
    '为了偶遇某个人，故意绕过远路','因为一句晚安，抱着手机傻笑','偷偷记住喜欢的人点饮料的口味',
    '给心上人专门设过消息提示音','在约会前一天试穿三套以上的衣服','写过一封没有送出去的情书',
    '装作不经意地向朋友打听过某个人','提前在心里排练过第一次见面的对白','为了一次约会查好几条备用路线',
    '因为喜欢的人推荐，补完一部长剧','把两人聊天时的口头禅当成自己的','给一段还没开始的恋情选过主题曲',
    '悄悄记下某个人说过的愿望','舍不得扔掉一场约会的电影票','为了给对方拍照，研究过好几种角度',
    '想过如果早一点遇见彼此会怎样','醒来第一件事就是翻昨晚的聊天记录','认真想过两个人一起养什么宠物',
  ], [
    '明明想牵手，却假装在比较手掌大小','把一句想念藏在分享的歌里','借看手相的名义牵过喜欢的人的手',
    '故意晚一点走，只为了多待五分钟','打完一句告白又默默换成了表情','盼着雨再大一点，好共用一把伞',
    '一边假装看电影，一边偷偷看身边的人','给对方发消息前，先请朋友帮忙润色','在告白之前就想象过接吻的场景',
    '因为对方换了香水，忍不住想靠近一点','在快要亲吻时紧张得笑出声','点开某个人的语音反复听同一句话',
    '因为一次对视忘了自己正要说什么','故意把一句情话说成玩笑','幻想过在陌生城市和对方重新认识',
    '为等对方一句挽留，走得比平时慢很多','偷偷练习过一个看起来很自然的眨眼','明明不怕黑，却很期待有人来牵手',
  ], [
    '在道别以后又折回来讨一个拥抱','因为一句耳语突然脸红','在厨房等水烧开时和恋人跳过舞',
    '被恋人抱住后，临时决定再晚点出门','在一个吻之后忘了刚才吵架的原因','试过一整晚窝在沙发上说情话',
    '替一个吻起过只有两个人懂的名字','在旅行途中想过和恋人一直住在这里','为了制造惊喜，装作忘了纪念日',
    '想过把最难忘的一次约会原样再过一遍','喜欢过对方刚睡醒时迷迷糊糊的声音','拥抱时偷偷数过对方的心跳',
    '被恋人亲吻时，因为太开心而笑场','在约会结束前就约好了下一次见面','穿过恋人的外套，只因为上面有熟悉的气味',
    '认真计划过一次不带手机的双人周末','在一段长吻结束后立刻又想再来一次','因为舍不得挂电话，和恋人说过三次晚安',
  ], [
    '和恋人商量过只有彼此懂的求吻暗号','把亲密愿望写下来，又害羞地收回去','邀请过恋人和自己扮演陌生人重新约会',
    '在亲密时刻主动说出自己喜欢的节奏','为两个人的独处认真挑过灯光和香气','因为一个大胆的念头主动发起深夜约会',
    '问过恋人最喜欢自己怎样亲吻','在白天就开始期待夜晚的二人世界','在恋人耳边低声说过一个秘密幻想',
    '一边拥吻一边听完了一整首歌','主动邀请恋人尝试一种新的亲密姿势','和恋人一起挑过情趣小物',
    '想过把某次热烈的拥吻写进小说','在亲密时刻和恋人交换过带领者的角色','想过专门订一个房间庆祝平凡的一天',
    '和恋人聊过彼此最心动的触碰方式','发现坦白说出自己的界限以后反而更亲密','和恋人约好一个只用来相拥的清晨',
  ], [
    '在约会前练习过怎样把「看着我」说得又温柔又有威严',
    '因为恋人低声叫了一句「主人」，忘了接下来的台词',
    '和恋人商量过今晚由谁发号施令，最后两个人都想听令',
    '特意挑过一件衬衫，想让对方替我整理衣领，再问我下一步',
    '把一次索吻说得像一份郑重的书面申请',
    '试过听到约好的暗号才靠近，结果等待本身就很让人心动',
    '把给恋人的三条约会指令藏进一封邀请函里',
    '在两个人的假面舞会上给自己起过一个大胆的化名',
    '和恋人演过一场私人管家与晚宴主人的戏',
    '幻想过由我掌管整晚的节奏，连第一句耳语都提前想好',
    '用一句「请再说一遍」让恋人重复一条让我脸红的命令',
    '在扮演主导者时，因为对方的一句夸奖突然害羞',
    '请过恋人用指尖在我背上写下今晚的第一道口令',
    '专门为一次角色约会准备过丝绒手套、面具或礼帽',
    '被对方一个邀请的眼神打动，主动提出交换角色',
    '在亲密游戏里发现，轻声请求比大声发号施令更能撩到我',
    '让恋人在耳边慢慢倒数，只为等最后那一个吻',
    '和恋人约过一场只有两个成年人参加的秘密入会仪式',
    '用一个手背吻作为把主导权交给对方的信号',
    '因为听到恋人说「做得真好」，比接吻时还要脸热',
    '写过一份只给恋人看的奖励菜单，把最喜欢的那一项排在最后',
    '试过请恋人隔着衣服轻拍一下我的臀部，作为跳舞的结束信号',
    '假装自己是私人裁缝，用量衣服的借口靠近恋人',
    '在一场角色游戏里，主动请对方给我一个只在独处时用的称呼',
    '在交还主导权之前，最后一次发出指令说「现在抱紧我」',
    '扮演过一个善于听令的角色，却用一句悄悄话反客为主',
    '发现散场后对方替我披上外套的动作，比整场戏都让我心动',
    '想过下一次约会还要演同一段戏，但把彼此的角色完全调换',
  ],
]

const rand = n => Math.floor(Math.random()*n)
const range = n => Array.from({length:n},(_,i)=>i)
function shuffle(list) {
  const out = [...list]
  for (let i=out.length-1; i>0; i--) {
    const j = rand(i+1)
    ;[out[i],out[j]] = [out[j],out[i]]
  }
  return out
}
function drawFromBag(s, tier, n) {
  s.bags ??= {}
  if (!s.bags[tier]?.length) {
    const bag = shuffle(range(n))
    if (bag[n-1]===s.last?.[tier]) bag.reverse()
    s.bags[tier] = bag
  }
  const next = s.bags[tier].pop()
  s.last ??= {}
  s.last[tier] = next
  return next
}

// Abandon in-flight animation callbacks as soon as settings or navigation remounts the game.
function animate(el, duration, paint, complete) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const start = performance.now()
  function step(now) {
    if (!el.isConnected) return
    const t = reduced ? 1 : Math.max(0,Math.min(1,(now-start)/duration))
    paint(t, reduced)
    if (t<1) requestAnimationFrame(step)
    else setTimeout(()=>{ if (el.isConnected) complete() }, reduced?70:330)
  }
  requestAnimationFrame(step)
}
function reveal(api, data) {
  api.save()
  api.prompt(data, {
    done:()=>api.advance(),
    skip:()=>api.rerender(),
  })
}

const rotations = [[0,0],[0,90],[0,180],[0,-90],[90,0],[-90,0]]
const icons = ['heart','wish','love','solo','kiss','date']
function cubeTransform(side, x=0, y=0) {
  const [rx,ry] = rotations[side]
  return 'rotateY('+(y-ry)+'deg) rotateX('+(x-rx)+'deg)'
}
function padlock(locked) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0'+(locked?'v3':'')+'M12 15v2"/></svg>'
}
function dice(root, api) {
  const {state:s,tier,icon} = api
  if (s.tier!==tier) Object.assign(s,{tier, dice:[0,0], hold:-1})
  const words = [moves[tier].map(m=>m[0]),areas[tier]]
  const names = ['动作','部位']
  const create = (faces,i) => {
    const tiles = faces.map((text,j)=>{
      const [x,y] = rotations[j]
      const facing = 'rotateX('+x+'deg) rotateY('+y+'deg)'
      return '<span class="ch-core" style="transform:'+facing+' translateZ(29cqw)"></span>'+
        '<span class="ch-face" style="transform:'+facing+' translateZ(var(--r))">'+
        icon(icons[j])+'<b>'+text+'</b></span>'
    }).join('')
    return '<div class="ch-die"><div class="ch-pad" aria-hidden="true"><div class="ch-tilt"><div class="ch-cube" style="transform:'+cubeTransform(s.dice[i])+'">'+tiles+'</div></div></div>'+
      '<button type="button" class="ch-lock" aria-pressed="'+(s.hold===i)+'">'+padlock(s.hold===i)+(s.hold===i?'已锁定':'锁定')+names[i]+'</button></div>'
  }
  root.innerHTML = '<div class="ch-box ch-dice"><div class="ch-pair">'+words.map(create).join('')+
    '</div><p class="ch-tip" aria-live="polite">'+(s.hold===-1?'可以锁定一颗骰子，只重掷另一颗。':'已保留「'+words[s.hold][s.dice[s.hold]]+'」，再点一次可解锁。')+
    '</p><button type="button" class="ch-main">'+icon('play')+'掷骰子</button></div>'
  const el = root.firstElementChild
  const locks = [...el.querySelectorAll('.ch-lock')]
  const cubes = [...el.querySelectorAll('.ch-cube')]
  const roll = el.querySelector('.ch-main')
  const tip = el.querySelector('.ch-tip')
  locks.forEach((button,i)=>{
    button.setAttribute('aria-label',(s.hold===i?'解锁':'锁定')+names[i]+'骰子，当前为'+words[i][s.dice[i]])
    button.onclick = ()=>{
      s.hold = s.hold===i ? -1 : i
      api.sound()
      api.save()
      api.rerender()
      root.querySelectorAll('.ch-lock')[i]?.focus({preventScroll:true})
    }
  })
  roll.onclick = ()=>{
    if (roll.disabled) return
    roll.disabled = true
    locks.forEach(b=>b.disabled=true)
    const next = s.dice.map((face,i)=>s.hold===i ? face : rand(6))
    let beat = -1
    tip.textContent = '骰子滚动中…'
    animate(el,1300,(t,reduced)=>{
      const phase = Math.floor(7*(1-(1-t)**2))
      if (!reduced && phase!==beat) { beat=phase; api.sound() }
      cubes.forEach((cube,i)=>{
        if (i===s.hold) return
        const [x,y]=rotations[s.dice[i]]
        const [tx,ty]=rotations[next[i]]
        const local = Math.min(1,t*(i===0 ? 1.15 : 1))
        const f = 1-(1-local)**2.6
        const hop = -(1-local)*Math.abs(Math.sin(local*Math.PI*2.8))*34
        cube.style.transform = 'translateY('+hop+'%) '+cubeTransform(s.dice[i], (x-tx+720)*f, (y-ty+(i?720:-720))*f)
      })
      if (t===1) tip.textContent = words[0][next[0]]+'  ×  '+words[1][next[1]]
    },()=>{
      s.dice = next
      const [action,area] = next
      const text = moves[tier][action][1].replace('$',areas[tier][area])
      api.sound()
      reveal(api,{id:'dice-'+tier+'-'+action+'-'+area,topic:'dice',tier,text})
    })
  }
}

function positionWheel(root, api) {
  const {state:s,tier,icon} = api
  const all = range(poses.length)
  const filtered = all.filter(i=>s.poseList?.includes(i))
  let ids = filtered.length>=2 ? filtered : all
  let angle = 0
  const bulbs = range(32).map(i=>'<i style="transform:rotate('+i*11.25+'deg) translateY(-47cqw)"></i>').join('')
  root.innerHTML = '<div class="ch-box ch-poses">'+
    '<p class="ch-rule">仅限成年人。双方都愿意再尝试，觉得不舒服随时停下。</p>'+
    '<div class="ch-stage"><button type="button" class="ch-wheel" aria-label="转动姿势转盘">'+
    '<span aria-hidden="true" class="ch-bulbs">'+bulbs+'</span><span class="ch-disc"></span>'+
    '<span class="ch-hub"><img src="/assets/jewel.webp" alt="">转一下</span><span class="ch-marker"></span></button></div>'+
    '<div class="ch-pose-tools"><button type="button" class="ch-open-filter" aria-expanded="false" aria-controls="ch-positions">'+icon('settings')+'筛选体位 <span></span></button>'+
    (api.community?.length ? '<button type="button" class="ch-community">'+icon('truth')+'社区投稿</button>' : '')+'</div>'+
    '<div class="ch-filter" id="ch-positions" hidden><div class="ch-filter-header"><span>至少保留两种体位</span><button type="button">全选</button></div>'+
    '<div class="ch-filter-list">'+poses.map((pose,i)=>'<button type="button" data-position="'+i+'">'+pose[0]+'</button>').join('')+'</div>'+
    '<button type="button" class="ch-apply">选好了</button></div>'+
    '<p class="ch-tip" aria-live="polite"></p></div>'
  const el = root.firstElementChild
  const get = selector=>el.querySelector(selector)
  const disc = get('.ch-disc')
  const wheel = get('.ch-wheel')
  const filter = get('.ch-filter')
  const open = get('.ch-open-filter')
  const options = [...el.querySelectorAll('[data-position]')]
  const tip = get('.ch-tip')
  const community = get('.ch-community')
  function toggleFilter(show) {
    filter.hidden=!show
    open.setAttribute('aria-expanded',String(show))
  }
  open.onclick = ()=>toggleFilter(filter.hidden)
  get('.ch-apply').onclick = ()=>{
    toggleFilter(false)
    wheel.focus()
  }
  function draw() {
    angle=0
    disc.style.transform = ''
    tip.textContent = ''
    const step=360/ids.length
    const colors=ids.map((_,i)=>{
      const lastOdd=i===ids.length-1 && !(i%2)
      const color=lastOdd?'#ab1946':i%2?'#ffefe1':'#dc1947'
      return color+' '+(i*step)+'deg '+((i+1)*step)+'deg'
    })
    disc.style.background='conic-gradient(from '+(-step/2)+'deg,'+colors.join(',')+')'
    disc.innerHTML=ids.map((id,i)=>{
      const rad = i*step*Math.PI/180
      const small = poses[id][0].length>3 && ids.length>7
      return '<span class="ch-wedge" style="left:'+(50+35*Math.sin(rad))+'%;top:'+(50-35*Math.cos(rad))+'%">'+
        '<b'+(small?' class="ch-long"':'')+'>'+poses[id][0]+'</b></span>'
    }).join('')
    get('.ch-open-filter span').textContent=ids.length+' / '+poses.length
    options.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(ids.includes(i)))
      button.disabled=ids.includes(i)&&ids.length===2
    })
  }
  function apply(list) {
    if (list.length<2 || wheel.disabled) return
    ids=s.poseList=list
    s.poseSeen=[]
    draw()
    api.save()
  }
  options.forEach((button,i)=>{
    button.onclick=()=>apply(all.filter(j=>j===i?!ids.includes(j):ids.includes(j)))
  })
  get('.ch-filter-header button').onclick=()=>apply(all)
  if (community) community.onclick=()=>{
    api.prompt(api.pick(api.community),{done:()=>api.advance(),skip:()=>api.rerender()})
  }
  function present(id,variation) {
    const [title,base,tips] = poses[id]
    const circle=tier===5
    const text='「'+title+'」'+base+' '+tips[variation]+(circle?' '+circleLines[id]:'')
    const key=(circle?'position-circle-':'position-')+id+'-'+variation
    api.prompt({id:key,topic:'positions',tier,text},{
      done:()=>api.advance(),
      skip:()=>{ wheel.disabled=false; spin() },
    })
    // Keep the shared favorite button bound to the exact variation on screen.
    const modal=root.ownerDocument.querySelector('#modal[open]')
    const answer=modal?.querySelector('.answer')
    if (!answer) return
    answer.classList.add('ch-pose-answer')
    const change=root.ownerDocument.createElement('button')
    change.type='button'
    change.className='ch-change'
    change.innerHTML=icon('reset')+'换个变化'
    change.onclick=()=>{
      present(id,(variation+1)%tips.length)
      modal.querySelector('.ch-change')?.focus({preventScroll:true})
    }
    answer.append(change)
    const retry=modal.querySelector('[data-do="arc-skip"]')
    if (retry) retry.innerHTML=icon('reset')+'重新转动'
  }
  function spin() {
    if (wheel.disabled) return
    toggleFilter(false)
    wheel.disabled=open.disabled=true
    if(community) community.disabled=true
    let available=ids.filter(id=>!s.poseSeen?.includes(id))
    if (!available.length) {
      s.poseSeen=[]
      available=ids.filter(id=>id!==s.lastPose)
    }
    if (available.length>1) available=available.filter(id=>id!==s.lastPose)
    const id=available[rand(available.length)]
    const step = 360/ids.length
    const start = angle
    const distance = 1080+(720-ids.indexOf(id)*step-start)%360
    let last = 0
    tip.textContent = ''
    animate(el,2550,(t,reduced)=>{
      const moved=distance*(1-(1-t)**3.2)
      angle=(start+moved)%360
      disc.style.transform = 'rotate('+angle+'deg)'
      for (const child of disc.children) child.style.transform='translate(-50%,-50%) rotate('+(-angle)+'deg)'
      const tick = Math.floor((moved+step/2)/step)
      if (tick!==last && !reduced) { last=tick; api.sound() }
      if (t===1) tip.textContent = '抽中了「'+poses[id][0]+'」'
    },()=>{
      if (root.ownerDocument.querySelector('dialog[open]')) {
        wheel.disabled=open.disabled=false
        if (community) community.disabled=false
        return
      }
      ;(s.poseSeen??=[]).push(id)
      s.lastPose=id
      api.sound()
      present(id,rand(poses[id][2].length))
    })
  }
  wheel.onclick=spin
  draw()
}

function confession(root, api) {
  const {state:s,tier,icon,turn} = api
  s.points ??= [0,0]
  if (s.tier!==tier || s.index==null || s.lead!==turn) {
    s.tier=tier
    s.lead=turn
    s.index=drawFromBag(s,tier,never[tier].length)
    s.votes=[]
    api.save()
  }
  const count = s.votes.length
  const active = count===0 ? turn : 1-turn
  const done = count===2
  const names = api.names.map(n=>api.escape(n))
  const message = done ? (s.votes[0]===s.votes[1] ? '答案一致！' : '这次的答案不一样') :
    '请 <b>'+names[active]+'</b> 回答'
  const scores = names.map((name,i)=>{
    const label = done ? (s.votes[i===turn?0:1] ? '我有' : '我没有') :
      (i===active?'作答中':count===1?'已作答':'等待中')
    return '<div class="ch-score'+(!done&&i===active?' ch-playing':'')+'"><span>'+name+'</span><b>'+s.points[i]+' 分</b><small>'+label+'</small></div>'
  }).join('')
  const buttons = done ?
    '<button type="button" class="ch-main ch-next">下一题'+icon('next')+'</button>' :
    '<div class="ch-vote"><button type="button" class="ch-main ch-no">'+icon('x')+'我没有</button>'+
      '<button type="button" class="ch-main ch-yes">'+icon('check')+'我有</button></div>'+
      '<button type="button" class="ch-skip">跳过这题'+icon('right')+'</button>'
  root.innerHTML='<div class="ch-box ch-never"><div class="ch-scores">'+scores+'</div>'+
    '<div class="ch-postcard"><div class="ch-lead">'+icon('wish')+'我从来没有'+icon('wish')+'</div>'+
    '<p>'+never[tier][s.index]+'。</p></div><div class="ch-asking" role="status">'+message+'</div>'+
    buttons+'<p class="ch-rule">两人都回答后揭晓，回答「我有」得 1 分。</p></div>'
  const el = root.firstElementChild
  if (done) {
    el.querySelector('.ch-next').onclick=()=>{
      s.index=null
      s.votes=[]
      api.advance()
    }
    return
  }
  function vote(answer) {
    if (!el.isConnected || s.votes.length!==count) return
    s.votes.push(answer)
    if (s.votes.length===2) {
      if (s.votes[0]) s.points[turn]++
      if (s.votes[1]) s.points[1-turn]++
    }
    api.sound()
    api.save()
    api.rerender()
  }
  el.querySelector('.ch-yes').onclick=()=>vote(true)
  el.querySelector('.ch-no').onclick=()=>vote(false)
  el.querySelector('.ch-skip').onclick=()=>{
    s.index=null
    s.votes=[]
    api.save()
    api.rerender()
  }
}

export function mount(id, root, api) {
  if (id==='dice') dice(root,api)
  if (id==='position-wheel') positionWheel(root,api)
  if (id==='never') confession(root,api)
}
