import {prompts,circleDeck} from '../game.js'
import {writeFileSync} from 'node:fs'
const daily = prompts.filter(p=>p.topic!=='truth' && (p.topic==='spank'||p.topic==='bdsm'||p.topics?.includes('bdsm')))
  .map(({id,topic,tier,text})=>({
    id,topic:(topic==='spank'||/拍.{0,5}(屁股|臀)|打屁股|轻拍臀|臀部.{0,5}轻拍|Spank/i.test(text))?'spank':'bdsm',
    tier,text
  }))
daily.push(...circleDeck.map(p=>({...p,topic:['truth','spank'].includes(p.topic)?p.topic:'bdsm'})))
for(const topic of ['bdsm','spank']) {
  for(let t=0;t<6;t++) if(daily.filter(p=>p.tier===t && p.topic===topic).length<4) throw Error('Not enough tasks')
}
writeFileSync(new URL('../server/daily_bank.json',import.meta.url),JSON.stringify(daily))
console.log('Daily pool:',daily.length)

