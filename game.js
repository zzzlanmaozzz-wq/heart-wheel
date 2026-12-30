import romance from './content/romance.js'
import play from './content/play.js'
import connection from './content/connection.js'
import intimacy from './content/intimacy.js'
import mood from './content/mood.js'
import personal from './content/private.js'
import kink from './content/kink.js'
import translated from './content/imported.js'
import leadPlay from './content/circle-a.js'
import taps from './content/circle-b.js'
import theater from './content/circle-c.js'
import privatePlay from './content/circle-d.js'

export const labels = {
  kiss:'亲吻', hug:'拥抱', whisper:'耳语', massage:'按摩', gaze:'对视',
  dance:'双人舞', touch:'轻抚', tease:'撩拨', role:'角色扮演', music:'音乐',
  snack:'美食', senses:'感官', memory:'回忆', confession:'告白', sync:'默契',
  date:'约会', wish:'心愿',
  lead:'主导游戏', tantra:'双人冥想', feet:'足部', lipstick:'唇印',
  cinema:'私密观影', drinks:'微醺', photo:'私房摄影', toys:'情趣玩具',
  oral:'口唇亲密', back:'后庭话题', positions:'亲密体位', solo:'自我探索',
  bdsm:'BDSM',spank:'Spank',truth:'真心话', custom:'私房题'
}
export const categories = Object.keys(labels).slice(0,-2)
Object.assign(labels,{dice:'浪漫骰子',keywords:'关键词剧场',never:'我从来没有',sm:'随机 SM 任务',pose:'姿势转盘'})
export const romantic = categories.slice(0,17)
export const intimate = categories.slice(17)
export const levels = ['初遇','心动','暧昧','热恋','炽热','字母圈']
export const hints = ['从牵手和拥抱开始','靠近一点，说句情话','让一个吻多停留一会儿','大胆说出你的心愿','把主动权交给彼此','圈内专属 · 手动开启']
export const circleTopics=['orders','service','costume','teasing','switch','ritual','spank','truth']
Object.assign(labels,{orders:'主导指令',service:'服从游戏',costume:'角色扮演',teasing:'感官挑逗',switch:'身份互换',ritual:'亲密仪式'})
function sectorKey(topic,text,part,i){
  if(topic!=='bdsm') return topic
  if(/互换|交换|轮流|交接|换位|换人|交出|换过来|换个角色/.test(text)) return 'switch'
  if(/收工|散场|游戏结束|收尾|退场|退出|温水|暗号|复盘|道具|入戏/.test(text)) return 'ritual'
  if(/扮演|假装|舞会|客人|剧院|旅店|蒙面|会所|魔术|扮成/.test(text)) return 'costume'
  if(/指尖|指腹|闭眼|掌心|丝绒|耳语|靠近|耳边|合眼/.test(text)) return 'teasing'
  if(/服从|申请|跪|伺候|侍从|请求|sub/.test(text)) return 'service'
  if(part===2) return i<12||i>=24&&i<42?'costume':i>=42?'ritual':'teasing'
  return 'orders'
}
export const circleDeck=[leadPlay,taps,theater,privatePlay].flatMap((part,group)=>part.map(([topic,text],i)=>({
  id:'circle-'+group+'-'+i,tier:5,text,topic:sectorKey(topic,text,group,i)
})))
export function circlePool(settings, favorites, items=[]) {
  const selected=new Set(settings.circleTopics||circleTopics)
  const saved=new Set(favorites)
  const approved=items.filter(c=>c.tier===5).map(c=>({...c,topic:['sm','bdsm'].includes(c.topic)?'orders':c.topic}))
  return [...circleDeck,...approved].filter(c=>selected.has(c.topic)&&(!settings.onlyFav||saved.has(c.id)))
}
export const paces = [[25,'慢慢来'],[15,'悠闲'],[10,'舒缓'],[7,'适中'],[5,'轻快'],[3,'快速'],[1,'极速'],[0,'手动']]
export const preview = ['kiss','truth','hug','music','massage','confession','gaze','date']
const library = {...romance, ...play, ...connection, ...intimacy, ...mood, ...personal,...kink}

const original = Object.entries(library).flatMap(([topic, tiers]) =>
  tiers.flatMap((texts, tier) => texts.map((text,i) =>
    ({ id:topic+'-'+tier+'-'+i, topic, tier, text })
  ))
)
// IDs stay stable for saved favorites and in-progress games from either source.
export const prompts = [...original,...translated]
export const defaults = () => ({
  names:['',''], tier:0, topics:[...romantic], truth:true, pace:7, onlyFav:false, useCustom:true
})
export const newGame = tier => ({turn:0, tier, progress:0, completed:0, seen:[], history:[], result:null})
export function makePool(settings, favorites, custom) {
  const allowed = new Set(settings.topics)
  if (settings.truth) allowed.add('truth')
  if (settings.useCustom) allowed.add('custom')
  const stars = new Set(favorites)
  return [...prompts,...custom].filter(p => p.tier!==5 && allowed.has(p.topic) &&
    (!p.topics || p.topics.every(topic=>allowed.has(topic))) &&
    (!settings.onlyFav || stars.has(p.id)))
}
export function atLevel(pool,tier,turn) {
  if(tier===5) return pool.filter(p=>p.tier===5)
  // Check role first. A card written for the other player must never suppress
  // the lower-level fallback for the current player's role.
  if (turn!=null) pool=pool.filter(p=>p.role==null || p.role===turn)
  const exact = pool.filter(p => p.tier === tier || p.tier === -1)
  if (exact.length) return exact
  // A filtered deck may only contain lower levels. Never show a hotter card without consent.
  return pool.filter(p => p.tier < tier)
}
export function shuffle(items) {
  const a = [...items]
  for (let i=a.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]] = [a[j],a[i]]
  }
  return a
}
export function sectors(eligible, first=false) {
  const topics = [...new Set(eligible.map(p=>p.topic))]
  if (!topics.length) return []
  const keys = first ? [...new Set([...preview.filter(k=>topics.includes(k)),...topics])] : shuffle(topics)
  // Keep truths and personal prompts in rotation when there are more categories than spaces.
  if (!first) {
    for (const key of ['truth','custom']) {
      const index=keys.indexOf(key)
      if(index>=0) keys.unshift(...keys.splice(index,1))
    }
  }
  const list = Array.from({length:8},(_,i) => keys[i % keys.length])
  return first ? list : shuffle(list)
}
export function draw(eligible, wheel, seen) {
  const used = new Set(seen)
  const byTopic = new Map(wheel.map(k => [k,[]]))
  for (const p of eligible) byTopic.get(p.topic)?.push(p)
  const unseen = wheel.flatMap((t,i)=>byTopic.get(t).some(p=>!used.has(p.id)) ? [i] : [])
  const candidates = unseen.length ? unseen : wheel.map((_,i)=>i)
  const pick = a=>a[Math.floor(Math.random()*a.length)]
  const index = pick(candidates)
  const choices = byTopic.get(wheel[index])
  const fresh = choices.filter(p=>!used.has(p.id))
  if (!fresh.length) {
    const oldest = choices.slice().sort((a,b)=>seen.lastIndexOf(a.id)-seen.lastIndexOf(b.id))
    return { index, card:oldest[0] }
  }
  return { index, card:pick(fresh) }
}
export function remember(seen,id) {
  return [...seen.filter(old=>old!==id),id]
}
export function finishTurn(game, pace, skip=false) {
  const next = {...game, result:null}
  if (skip) return next
  next.history = [game.result,...game.history].slice(0,60)
  next.turn = 1-game.turn
  next.completed++
  next.progress++
  if (pace && next.tier < 4 && next.progress>=pace) {
    next.tier++
    next.progress=0
  }
  return next
}
export function localDay(date=new Date()) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

