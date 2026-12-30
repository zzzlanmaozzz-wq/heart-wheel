const route=new URLSearchParams(location.search).get('game')||location.pathname.split('/')[1]
if (window.isSecureContext) {
  window.heartSession=fetch('/api/me',{credentials:'same-origin',cache:'no-store',redirect:'error',
    signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(5000):undefined})
    .then(response=>response.ok?response.json():null).catch(()=>null)
}
document.documentElement.dataset.page=route==='wheel'?'wheel':route&&route!=='index.html'?'game':'home'
document.documentElement.classList.add('m-enter')
setTimeout(() => document.documentElement.classList.add('m-enter-done'),700)

