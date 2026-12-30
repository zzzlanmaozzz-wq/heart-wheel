export const roleName=turn=>turn===0?'男方':'女方'

// Use absolute time while running. Save changes only on user actions or expiry,
// never every second. Leaving the result pauses a countdown until it is reopened.
export function countdown(container, card, save, soundOn, ring) {
  if (!Number.isFinite(card.seconds) || card.seconds<=0) return null
  const el=document.createElement('div')
  el.className='wd-clock'
  el.innerHTML='<output role="timer" aria-label="挑战剩余时间"></output>'+
    '<button type="button" data-clock="toggle"></button>'+
    '<button type="button" data-clock="reset">重置</button>'
  container.querySelector('p').after(el)
  const out=el.querySelector('output')
  const toggle=el.querySelector('[data-clock="toggle"]')
  const reset=el.querySelector('[data-clock="reset"]')
  const full=card.seconds*1000
  let interval
  const remaining=()=>card.endsAt ? Math.max(0,card.endsAt-Date.now()) : card.leftMs??full
  function paint() {
    const seconds=Math.ceil(remaining()/1000)
    const pad=n=>String(n).padStart(2,'0')
    out.textContent=pad(Math.floor(seconds/60))+':'+pad(seconds%60)
    el.classList.toggle('wd-expired',seconds===0)
    toggle.textContent=!seconds?'再计一次':card.endsAt?'暂停':card.leftMs!=null?'继续':'开始计时'
    if (card.endsAt && !seconds) {
      clearInterval(interval)
      card.leftMs=0
      delete card.endsAt
      save()
      ring()
    }
  }
  function pause() {
    clearInterval(interval)
    if (!card.endsAt) return
    card.leftMs=remaining()
    delete card.endsAt
    save()
    paint()
  }
  toggle.onclick=()=>{
    if (card.endsAt) return pause()
    soundOn()
    card.endsAt=Date.now()+(card.leftMs || full)
    delete card.leftMs
    save()
    paint()
    interval=setInterval(paint,200)
  }
  reset.onclick=()=>{
    clearInterval(interval)
    delete card.endsAt
    delete card.leftMs
    save()
    paint()
  }
  paint()
  if (card.endsAt) interval=setInterval(paint,200)
  return pause
}
