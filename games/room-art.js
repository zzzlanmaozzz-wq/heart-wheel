// Small enamel tokens shared by the private room covers and room picker.
const heart = 'M0 19C-40-6-15-24 0-10C16-24 39-6 0 19Z'
const star = 'M0-34Q4-34 12-13Q36-12 34-7L18 9L21 31Q19 35 0 24Q-21 36-21 31L-18 9L-34-7Q-36-12-12-13Q-4-34 0-34Z'
const sparkle = 'M0-19Q2-2 16 0Q2 2 0 19Q-2 2-16 0Q-2-2 0-19Z'
const medallion = '<circle r="29" fill="gold"/><circle r="22" fill="cream"/><path d="'+heart+'" transform="scale(.74)" fill="ruby"/>'
const graphics = {
  auction:'<rect x="-15" y="48" width="94" height="15" rx="7" fill="ruby"/><rect x="-7" y="40" width="78" height="12" rx="6" fill="gold"/>'+
    '<g transform="translate(21 -22)rotate(27)"><rect x="-94" y="-7" width="100" height="14" rx="7" fill="ruby"/><rect x="-54" y="-10" width="21" height="20" rx="5" fill="gold"/>'+
    '<rect x="-34" y="-35" width="68" height="70" rx="12" fill="ruby"/><rect x="-41" y="-46" width="82" height="18" rx="9" fill="gold"/><rect x="-41" y="27" width="82" height="18" rx="9" fill="gold"/><path d="'+heart+'" fill="cream"/></g>',
  secret:'<g transform="rotate(-9)"><rect x="-73" y="-43" width="146" height="104" rx="15" fill="ruby"/><path d="M-72 49-3 0 71 49" fill="rose"/>'+
    '<path d="M-74-31Q-76-46-60-46H60Q76-46 74-31L10 16Q0 22-10 16Z" fill="cream"/><g transform="translate(0 10)scale(.88)">'+medallion+'</g></g>',
  forbidden:'<path d="M-62 29C-117-71 65-100 76-15Q78 50 4 44L-43 65-33 38Z" fill="cream"/>'+
    '<g fill="ruby"><circle cx="-35" cy="-9" r="10"/><circle cy="-9" r="10"/><circle cx="35" cy="-9" r="10"/></g>'+
    '<g transform="translate(44 34)rotate(40)"><circle r="33" fill="ruby"/><rect x="-23" y="-7" width="46" height="14" rx="7" fill="cream"/></g>',
  masquerade:'<g transform="rotate(-8)"><path d="M-80-34Q-35-53 0-21Q35-53 80-34Q77 59 34 39Q14 31 0 49Q-14 31-34 39Q-77 59-80-34Z" fill="gold"/>'+
    '<path d="M-73-28Q-29-46 0-10Q29-46 73-28Q69 47 31 30Q15 21 0 38Q-15 21-31 30Q-69 47-73-28Z" fill="ruby"/>'+
    '<path d="M-57-6Q-31-18-15 7Q-48 17-57-6ZM57-6Q31-18 15 7Q48 17 57-6Z" fill="ink"/>'+
    '<path d="'+heart+'" fill="cream" transform="translate(0 -23)scale(.76)"/></g>',
  king:'<g transform="rotate(7)"><path d="M-70-29-36-4 0-55 36-4 70-29 50 45H-50Z" fill="gold"/><g fill="cream"><circle cx="-70" cy="-29" r="11"/><circle cy="-55" r="12"/><circle cx="70" cy="-29" r="11"/></g><rect x="-56" y="34" width="112" height="20" rx="10" fill="ruby"/><path d="'+heart+'" fill="ruby" transform="translate(0 6)scale(.95)"/></g>',
  spy:'<path d="M-58-13-44-53Q-40-70-21-62Q1-56 22-62Q41-70 45-53L58-13" fill="ink"/><rect x="-55" y="-33" width="110" height="26" rx="7" fill="ruby"/><rect x="-75" y="-16" width="150" height="18" rx="9" fill="ink"/>'+
    '<path d="M-34 16Q0 4 34 16" fill="none"/><g fill="ink"><circle cx="-34" cy="29" r="30"/><circle cx="34" cy="29" r="30"/></g><path d="M-49 28q2-12 16-13M19 28q2-12 15-13" fill="none" stroke="#ffdabc" stroke-width="6"/>',
  trial:'<path d="M-49-26-75 19H-23ZM49-26 23 19H75Z" fill="none"/><path d="M-77 17Q-49 69-21 17ZM21 17Q49 69 77 17Z" fill="rose"/><rect x="-9" y="-34" width="18" height="85" rx="8" fill="gold"/><rect x="-64" y="-34" width="128" height="14" rx="7" fill="gold"/><rect x="-40" y="46" width="80" height="15" rx="7" fill="ruby"/><path d="'+heart+'" transform="translate(0 -38)" fill="ruby"/>',
  bomb:'<g transform="rotate(24)"><path d="M-1-40q-4-54 37-41" fill="none" stroke-width="9"/><rect x="-21" y="-55" width="42" height="23" rx="6" fill="gold"/><circle cy="13" r="58" fill="ruby"/><path d="M-41 2Q-37-19-15-27" fill="none" stroke="#ffc3ad" stroke-width="8"/><path d="'+heart+'" transform="translate(4 16)scale(1.4)" fill="cream"/><path d="'+sparkle+'" transform="translate(39 -80)scale(1.45)" fill="gold"/></g>',
  likely:'<g transform="translate(-24 10)rotate(-16)"><rect x="-44" y="-52" width="88" height="104" rx="17" fill="rose"/><path d="'+heart+'" fill="cream"/></g>'+
    '<g transform="translate(20 -4)rotate(13)"><rect x="-47" y="-59" width="94" height="118" rx="15" fill="cream"/><path d="'+star+'" fill="gold"/><path d="M-30-44h15M15 44h15" stroke="#ed634e" stroke-width="6"/></g>',
  bottle:'<g transform="rotate(24)"><rect x="-19" y="-82" width="38" height="27" rx="6" fill="gold"/><path d="M-15-59H15V-32Q47-23 47 3V53Q47 71 30 71H-30Q-47 71-47 53V3Q-47-23-15-32Z" fill="cream"/>'+
    '<rect x="-27" y="-64" width="54" height="15" rx="7" fill="rose"/><path d="M-40 19Q-24 1 1 8Q20 16 40 1V49Q40 64 26 64H-26Q-40 64-40 49Z" stroke="none" fill="ruby"/><g transform="translate(1 19)scale(.85)">'+medallion+'</g></g>',
  signal:'<g transform="translate(0 9)"><circle r="35" fill="rose"/><path d="'+heart+'" fill="cream"/><path d="M-43-25Q-57 0-43 25M43-25Q57 0 43 25M-61-41Q-85 0-61 41M61-41Q85 0 61 41" fill="none" stroke="#cc2847" stroke-width="11"/></g>',
  captain:'<g transform="rotate(15)">'+Array.from({length:8},(_,i)=>'<rect x="-8" y="-78" width="16" height="78" rx="7" transform="rotate('+45*i+')" fill="gold"/>').join('')+
    '<circle r="49" stroke="#cf314c" stroke-width="16" fill="none"/><circle r="51" stroke="#ff957e" stroke-width="4" fill="none"/>'+medallion+'</g>'
}
const colours = {
  ruby:['#ff937d','#f8445c','#c60938'],rose:['#ffdbbf','#ff9c9d','#eb5080'],
  cream:['#fff','#fff4db','#ffcfaa'],gold:['#fff5a2','#ffcb51','#f47c23'],
  ink:['#89516e','#4d2647','#271e36']
}
let sequence=0
export function roomArt(slug){
  const id='stamp'+ ++sequence
  const defs=Object.entries(colours).map(([key,vals])=>'<linearGradient id="'+id+key+'" x1="0" y1="0" x2=".38" y2="1">'+
    vals.map((c,i)=>'<stop offset="'+[0,.5,1][i]+'" stop-color="'+c+'"/>').join('')+'</linearGradient>').join('')
  const art=(graphics[slug]||graphics.secret).replace(/fill="(ruby|gold|rose|cream|ink)"/g,'fill="url(#'+id+'$1)"')
  return '<svg viewBox="-105 -105 210 210" width="130" height="130" aria-hidden="true" class="rm-art"><defs>'+defs+'</defs><g stroke="#a02b4360" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'+
    art+'</g><path d="'+sparkle+'" fill="white" transform="translate(-73 -62)scale(.89)"/><path d="'+sparkle+'" fill="white" transform="translate(76 51)scale(.6)"/></svg>'
}
