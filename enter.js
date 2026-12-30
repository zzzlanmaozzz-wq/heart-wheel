const pathKey=location.pathname.split('/')[1]
const route=(!pathKey||pathKey==='index.html')?new URLSearchParams(location.search).get('game')||'':pathKey
if(route==='swap'||(!route&&location.hash==='#circle'))document.documentElement.setAttribute('data-dark','')
if (window.isSecureContext) {
  window.heartSession=fetch('/api/me',{credentials:'same-origin',cache:'no-store',redirect:'error',
    signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(5000):undefined})
    .then(response=>response.ok?response.json():null).catch(()=>null)
}
document.documentElement.dataset.page=route==='wheel'?'wheel':route&&route!=='index.html'?'game':'home'
document.documentElement.classList.add('m-enter')
setTimeout(() => document.documentElement.classList.add('m-enter-done'),700)

