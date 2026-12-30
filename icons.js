const heart='M20.7 5.8a5.5 5.5 0 0 0-8.7.7 5.5 5.5 0 0 0-8.7-.7C-1.2 11 5.8 17 12 21c6.2-4 13.2-10 8.7-15.2Z'
const paths = {
  heart, love:heart, confession:heart,
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.9 2.4c-1.4 1-1.9 1.2-1.9 2.6M12 17h.01',
  sound:'M11 4 5 9H2v6h3l6 5V4ZM15 8c2 2 2 6 0 8M18 5c4 4 4 10 0 14',
  muted:'M11 4 5 9H2v6h3l6 5V4ZM16 9l6 6m0-6-6 6',
  settings:'M3 6h4m5 0h9M3 18h9m5 0h4M9.5 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm5 12a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  reset:'M3 4v6h6m-6 0a9 9 0 1 1 2 8',
  tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  speed:'M3 19a10 10 0 1 1 18 0ZM11 16l6-7-4 8M5 13h1m1-5 1 1m4-3v1m6 6h1',
  more:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM7 12h.01M12 12h.01M17 12h.01',
  right:'m9 5 7 7-7 7', next:'m14 5 7 7-7 7M3 12h17', left:'m15 5-7 7 7 7',
  play:'M6 4.6Q6 2.7 7.8 3.8l12 7Q21.7 12 19.8 13.2l-12 7Q6 21.3 6 19.4Z',
  shield:'M12 2 4 5v6c0 5 3.6 8.4 8 11 4.4-2.6 8-6 8-11V5ZM8.9 11.8l2.1 2.1 4.4-4.6',
  x:'M6 6l12 12M6 18 18 6', check:'m4 12 5 5L20 6', plus:'M4 12h16M12 4v16',
  truth:'M5 18c-2-1.6-3-3.6-3-6.3C2 6.5 6.4 3 12 3s10 3.5 10 8.7-4.4 8.7-10 8.7c-1.5 0-2.6-.2-3.8-.5L4 21.4 5 18ZM12 15.6C4 10.5 10 7 12 10c2-3 8 .5 0 5.6Z',
  kiss:'M1.5 12c4-1 6-8.8 10.5-5.2C16.5 3.2 18.5 11 22.5 12 16 21 8 21 1.5 12ZM2 12c5.2.8 8.1-2.2 10-.8 1.9-1.4 4.8 1.6 10 .8M8 15q1.4 1.1 4 1.1',
  hug:'M3 12V7q0-2 2-2l2.3 2a10 10 0 0 1 9.4 0L19 5q2 0 2 2v5c2 9-7 10-9 10S1 21 3 12ZM7.7 12h.1m8.4 0h.1M11 14.3q1 1.4 2 0m-1 .8v1M5 17c5-1 6 4 2 4m12-4c-5-1-6 4-2 4',
  music:'M9 17V5l12-2v12M9 8l12-2M9 17a3.5 2.8-15 1 1-7 1 3.5 2.8-15 1 1 7-1ZM21 15a3.5 2.8-15 1 1-7 1 3.5 2.8-15 1 1 7-1Z',
  massage:'M2 21h11c5 0 8-5 9-7 .3-1.3-1.3-2.1-2.6-.9L16 16H9m3 0h2c3 0 2-3.5.1-3.5H10C8 10 5 11 2 14M13 9C4 3 11 0 13 3.8 16-.2 22 3 13 9Z',
  gaze:'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 11v1',
  date:'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C1 9 4 1 8.5 3c2 1 3.5 6 3.5 6ZM12 9C23 9 20 1 15.5 3 13.5 4 12 9 12 9Z',
  dance:'M9 4 7 11l-5 8 10 2 10-2-5-8-2-7M8 8l4 2 4-2M10 13l-2 7m6-7 2 7',
  snack:'M7 3v6q0 3-2 3v9M2 3v6q0 3 3 3M17 21v-7c-6 0-3-12 3-11v18',
  role:'M3 5c6-3 12-3 18 0v7c0 4-4 9-9 10-5-1-9-6-9-10zM7 9l2 1m8-1-2 1m-6 5q3 3 6 0',
  memory:'M4 5v5h5m-5 0a9 9 0 1 1 2 8m6-12v6l3 2',
  sync:'M9 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm13 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM1 19v-1q5-8 10 0v1m2 0v-1q5-8 10 0v1',
  photo:'M4 7h4l1-3h6l1 3h4q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  cinema:'M2 5h20v14H2zM10 9v6l5-3z',
  drinks:'M3 3h18l-9 11zM12 14v7m-5 0h10M7 8h10',
  feet:'M14 4c-3-3-8 0-8 6 0 5 4 4 4 9 0 4 7 3 7-2 0-4-5-4-3-8q2-3 0-5Z',
  lipstick:'M7 12h10v10H7zM9 12V4l6-2v10M7 16h10',
  lead:'M2 6l5 4 5-7 5 7 5-4-3 12H5zM6 21h12',
  wish:'M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10ZM19 2v4m-2-2h4',
  solo:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 3v6m-3-3h6',
  custom:'M3 17 17 3l4 4L7 21H3zM14 6l4 4m-6 11h9',
  trash:'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  calendar:'M3 5h18v16H3zM8 3v4m8-4v4M3 10h18m-12 5 2 2 4-4'
}
const alias={touch:'massage',whisper:'truth',tease:'wish',senses:'solo',tantra:'wish',positions:'sync',oral:'kiss',back:'heart',toys:'date',orders:'lead',service:'massage',teasing:'kiss',costume:'role',switch:'reset',ritual:'wish',spank:'love'}
export function icon(name, filled=false) {
  const d=paths[alias[name]||name]||heart
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="'+(filled||name==='love'||name==='play'?'currentColor':'none')+'"><path d="'+d+'"/></svg>'
}
export function avatar(i) {
  const face=i ? '#ffcb79':'#ffafbb', ink=i?'#924920':'#91384d'
  return '<svg class="avatar" aria-hidden="true" viewBox="0 0 40 40">'+
    (i ? '<path d="M10 12Q5 6 2 16C-1 25 1 31 8 29L31 29Q43 30 37 15Q34 6 30 12Z" fill="#d58949"/>'
      : '<path d="M5 18C3-1 10 4 16 10H24C33 2 36 3 35 18" fill="#ff92a7"/>')+
    '<rect x="5" y="9" width="30" height="26" rx="13" fill="'+face+'"/>'+
    '<g fill="'+ink+'"><ellipse cx="14" cy="21" rx="1.5" ry="2.2"/><ellipse cx="26" cy="21" rx="1.5" ry="2.2"/><ellipse cx="20" cy="24" rx="1.7" ry="1.3"/></g>'+
    '<path d="M16 26q2 3 4-1 2 4 4 1" stroke="'+ink+'" stroke-width="1.4" fill="none" stroke-linecap="round"/>'+
    '<g fill="#f86a74" opacity=".72"><ellipse cx="11" cy="25" rx="2.5" ry="1.6"/><ellipse cx="29" cy="25" rx="2.5" ry="1.6"/></g></svg>'
}
const badges=[
  '<g transform="rotate(-12 16 16)"><path d="M15 29C17 19 17 13 5 13Q4 24 15 24" fill="#83c780"/><path d="M15 20Q11 5 28 4Q31 20 15 20" fill="#6bba66"/><path d="M15 29Q15 17 23 11" fill="none" stroke="#4d9f56" stroke-width="2.3" stroke-linecap="round"/></g>',
  '<path fill="#ff7799" transform="translate(2 3) scale(1.17)" d="'+heart+'"/><path d="M8 13q0-3 3-3" stroke="white" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
  '<path fill="#ffb3ba" transform="translate(11 1) scale(.9)" d="'+heart+'"/><path fill="#f9527a" transform="translate(0 7) rotate(-12 12 12)" d="'+heart+'"/>',
  '<path fill="#ff7846" d="M15 2C15 12 3 12 6 23C9 34 28 31 27 17Q26 11 23 9 24 15 20 16 22 7 15 2"/><path d="M15 16C15 20 10 21 12 26Q16 32 21 26C23 22 19 19 15 16" fill="#ffda63"/>',
  '<path fill="#f6344f" d="M14 1C16 9 9 11 8 17Q5 15 6 10C-5 34 33 36 28 14L25 9Q25 15 22 16C23 8 21 5 14 1"/><path fill="#ff994a" d="M16 12Q16 17 11 20C6 29 23 33 23 23Q23 19 16 12"/><path fill="#ffe86d" d="M16 19C17 23 11 24 15 28Q23 29 16 19"/><path fill="#ff754e" d="M9 2Q4 5 9 9Q11 7 9 2M26 2Q29 6 25 7Z"/>'
]
export function badge(i) {
  if(i===5) return '<img class="badge circle-mark" src="/assets/item-9.webp" width="34" height="34" alt="">'
  return '<svg aria-hidden="true" class="badge" viewBox="0 0 32 32">'+badges[i]+'</svg>'
}

