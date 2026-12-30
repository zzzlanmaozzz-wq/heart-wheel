import {icon} from '../icons.js'
import {roomArt} from './room-art.js'

export const quizzes=[
  ['bdsm','BDSM 属性测试','主导、跟随、切换和调皮',6],
  ['desire','隐藏欲望测试','哪种瞬间最让你心动',7],
  ['dominance','主导倾向测试','谁来决定下一步',8],
  ['couple','情侣契合度测试','两人答题，听见彼此',9],
  ['list','秘密偏好清单','两个人都想试的事',10],
  ['persona','字母圈人格卡','生成你的专属分享卡',11]
]
const circle=[
  ['pact','主从契约','一起约好角色与期限',0],
  ['swap','角色互换夜','等铃响，换你来主导',1],
  ['remote','心动遥控器','远程发出心动邀请',2],
  ['diary','调教日记','今日任务与彼此反馈',3],
  ['rewards','奖励盲盒','打开搭档准备的惊喜',4],
  ['match','欲望匹配','只看双方共同的选择',5],
  ['auction','欲望拍卖行','用虚拟心币秘密出价'],
  ['secret','秘密指令','把你的任务藏进聊天里'],
  ['forbidden','禁词挑战','别说出那个词'],
  ['masquerade','假面俱乐部','换个身份赴约']
]
const parties=[
  ['king','国王游戏','点一个神秘号码'],
  ['spy','谁是老司机','藏好你的那一个词'],
  ['trial','匿名审判庭','匿名提问，全场表态'],
  ['bomb','心动炸弹','在倒数结束前传出去'],
  ['likely','谁最有可能','投票找出隐藏主角'],
  ['bottle','欲望漂流瓶','寄出匿名信，等一封回音'],
  ['signal','暗号猎人','找出悄悄发信号的人'],
  ['captain','今晚听谁的','猜数争当队长'],
  ...circle.slice(6)
]
const tabs=[
  ['duo','双人游戏','love','#duo'], ['circle','字母圈','lead','#circle'],
  ['party','多人派对','tiles','#party'], ['tests','心理测试','wish','#tests'],
  ['space','双人空间','sync','/space'], ['grove','树洞','whisper','/grove']
]
const moods={
  duo:['今晚玩什么？','双人游戏、多人派对，全部免费'],
  circle:['今晚谁主导？','两个人的默契，从约好界限开始'],
  party:['好友都到齐了吗？','每人一部手机，最多 20 人同玩'],
  tests:['看看另一个你','答案留在当前页面，仅供娱乐和交流']
}
const roomHref=key=>'/rooms?game='+key
const jump=(href,text,ic)=>'<a class="ct-jump" href="'+href+'">'+icon(ic)+text+'</a>'

export function mountCatalog(lobby,games){
  function paint(){
    const slug=location.hash.slice(1)
    const cat=Object.hasOwn(moods,slug)?slug:'duo'
    const [title,intro]=moods[cat]
    document.documentElement.toggleAttribute('data-dark',cat==='circle')
    lobby.dataset.cat=cat
    const actions=cat==='party'?jump('/rooms','创建房间','plus')+jump('/rooms?join=1','加入房间','right'):
      cat==='circle'?jump('/wheel?circle=1','专属转盘','reset')+jump('/sm','每日任务','calendar'):
      cat==='tests'?jump('/space?game=match','和搭档匹配','heart'):jump('/community','投稿广场','custom')
    const list=cat==='party'?parties:cat==='circle'?circle:cat==='tests'?quizzes:games
    const tiles=list.map(([id,title,hint,img],i)=>{
      const original=cat==='duo'
      const party=!original&&typeof img!=='number'
      const link=original?'/'+id:party?roomHref(id):cat==='tests'?'/quiz?test='+id:id==='swap'?'/swap':'/space?game='+id
      const art=party?roomArt(id):'<img src="/assets/'+(original?'item-'+i:'club-'+img)+'.webp" width="128" height="128" alt="">'
      return '<a class="game-link g'+(i%10)+'" href="'+link+'">'+art+'<div><h2>'+title+'</h2><p>'+hint+'</p></div>'+icon('right')+'</a>'
    }).join('')
    lobby.innerHTML='<div class="welcome"><img width="46" height="46" src="/assets/red-small.webp" alt=""><h1>'+title+'</h1><img width="39" height="39" src="/assets/pink-small.webp" alt=""></div>'+
      '<div class="lobby-intro"><span>'+intro+'</span>'+actions+'</div>'+
      '<nav class="ct-tabs" aria-label="选择游戏板块">'+tabs.map(([key,name,ic,href])=>
       '<a href="'+href+'"'+(key===cat?' aria-current="page"':'')+'>'+icon(ic)+name+'</a>').join('')+'</nav>'+
      '<div class="library">'+tiles+'</div>'
  }
  paint()
  window.addEventListener('hashchange',paint)
}
