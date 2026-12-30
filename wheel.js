import {labels} from './game.js'
import {icon} from './icons.js'
const disc=document.getElementById('disc')
const pin=document.querySelector('.pin')
const hub=document.getElementById('spinLabel')
const button=document.getElementById('wheel')
const angle=i=>i*Math.PI/4
const bezel=document.querySelector('.bezel')
bezel.innerHTML=Array.from({length:32},(_,i)=>{
  const a=i*Math.PI/16
  return '<i style="left:'+(50+47.2*Math.sin(a))+'%;top:'+(50-47.2*Math.cos(a))+'%"></i>'
}).join('')
let angleNow=0
export function drawWheel(keys,mode) {
  hub.textContent=mode==='preview'?'试一试':'转一下'
  button.setAttribute('aria-label',mode==='preview'?'试玩转盘':'转动转盘')
  button.disabled=!keys.length
  disc.classList.toggle('empty',!keys.length)
  disc.replaceChildren()
  angleNow=0
  disc.style.transform=''
  keys.forEach((key,i)=>{
    const piece=document.createElement('span')
    piece.className='slice'+(i%2?' light':'')
    piece.style.left=(50+34.1*Math.sin(angle(i)))+'%'
    piece.style.top=(50-34.1*Math.cos(angle(i)))+'%'
    piece.innerHTML=icon(key)+'<b>'+labels[key]+'</b>'
    if (labels[key].length>=4) piece.classList.add('long')
    disc.append(piece)
  })
}
let ctx, sound=true
export function setSound(on) {sound=on}
export function enableSound() {
  if(!sound) return
  try {
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(ctx.state==='suspended') ctx.resume().catch(()=>{})
  } catch {ctx=null}
}
export function tick(end=false) {
  if(!sound||!ctx||ctx.state!=='running') return
  const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime
  osc.type='sine'
  osc.frequency.setValueAtTime(end?640:880,t)
  osc.frequency.exponentialRampToValueAtTime(end?920:340,t+(end?.14:.025))
  gain.gain.setValueAtTime(.0001,t)
  gain.gain.exponentialRampToValueAtTime(end?.1:.048,t+.003)
  gain.gain.exponentialRampToValueAtTime(.0001,t+(end?.33:.044))
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t+.38)
}
export async function roll(index) {
  const delta=(360-index*45-angleNow+360)%360
  const travel=delta+4*360
  const start=angleNow
  const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration=quiet?80:3200
  disc.classList.add('rolling')
  let oldIndex=0
  await new Promise(resolve=>{
    const t0=performance.now()
    function step(t) {
      const pct=Math.max(0,Math.min(1,(t-t0)/duration))
      const moved=travel*(1-(1-pct)**3.25)
      const realAngle=quiet?start+delta:start+moved
      disc.style.transform='rotate('+realAngle+'deg)'
      for (const piece of disc.children) piece.style.transform='translate(-50%,-50%) rotate('+(-realAngle)+'deg)'
      const current=Math.floor((moved+22.5)/45)
      if(!quiet && current!==oldIndex) {
        tick()
        pin.animate([{rotate:'-8deg'},{rotate:'0deg'}],{duration:90,easing:'ease-out'})
        oldIndex=current
      }
      if (pct<1) requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  })
  angleNow=(start+delta)%360
  disc.classList.remove('rolling')
  tick(true)
  await new Promise(resolve=>setTimeout(resolve,quiet?80:380))
}

