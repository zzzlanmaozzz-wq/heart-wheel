// Same-origin PNG first, inline data image as a compatibility fallback.
// No dependency on HTMLImageElement.decode, including in embedded browsers.
function waitForImage(src) {
  return new Promise((resolve,reject)=>{
    const image=new Image()
    image.alt='图形验证码，点击换一张'
    const timeout=setTimeout(()=>finish(false),12000)
    function finish(ok){
      clearTimeout(timeout)
      image.onload=image.onerror=null
      if(ok && image.naturalWidth) resolve(image)
      else reject(new Error('图片加载失败'))
    }
    image.onload=()=>finish(true)
    image.onerror=()=>finish(false)
    image.src=src
  })
}

export async function fetchCaptcha(isActive) {
  for(let attempt=0;attempt<2;attempt++){
    if(!isActive()) return null
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),12000)
    try{
      const route=attempt?'/api/captcha':'/api/captcha?format=png'
      const r=await fetch(route,{credentials:'same-origin',mode:'same-origin',cache:'no-store',signal:controller.signal})
      if(r.status===429) throw Object.assign(new Error('换图过于频繁，请稍后重试。'),{limited:true})
      if(!r.ok) throw new Error('图片暂不可用')
      const data=await r.json()
      if(!isActive()) return null
      const src=data.src||data.image
      if(!data.id || !(src==='/api/captcha.png?id='+data.id || /^data:image\/png;base64,/.test(src))) throw new Error('图片格式异常')
      const image=await waitForImage(src)
      return isActive()?{id:data.id,image}:null
    }catch(error){
      if(error.limited) throw error
      if(attempt) throw new Error('验证码暂时无法显示，点「换一张」重试。')
      await new Promise(r=>setTimeout(r,350))
    }finally{clearTimeout(timeout)}
  }
  return null
}

// The server expires challenges in 180 s. Stop renewing inactive forms.
export function renewCaptcha(form,input,onExpire){
  const due=Date.now()+165000
  const dialog=form.closest('dialog')
  let timer
  function cancel(){
    clearTimeout(timer)
    document.removeEventListener('visibilitychange',check)
    dialog?.removeEventListener('close',cancel)
  }
  function check(){
    if(!form.isConnected || !dialog?.open) return cancel()
    if(document.hidden || Date.now()<due) return
    cancel()
    if(!input.disabled) onExpire()
  }
  document.addEventListener('visibilitychange',check)
  dialog?.addEventListener('close',cancel,{once:true})
  timer=setTimeout(check,165100)
  return cancel
}

