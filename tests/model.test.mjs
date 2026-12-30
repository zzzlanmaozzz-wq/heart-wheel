import test from 'node:test'
import assert from 'node:assert/strict'
import {
  atLevel, circleDeck, circlePool, circleTopics, categories, defaults, draw, finishTurn, labels, levels, localDay,
  makePool, newGame, paces, preview, prompts, remember, sectors
} from '../game.js'

const custom = { id: 'mine', topic: 'custom', tier: -1, text: '给这次约会取个名字。' }
const pool = (settings = {}, favorites = []) =>
  makePool({ ...defaults(), ...settings }, favorites, [custom])
const ids = cards => cards.map(card => card.id)
const optional = ['lead', 'tantra', 'feet', 'lipstick', 'cinema', 'drinks', 'photo', 'toys',
  'oral', 'back', 'positions', 'solo', 'bdsm', 'spank']
const basic = categories.filter(topic => !optional.includes(topic))
const original = prompts.filter(c => !c.id.startsWith('zip-'))
const translated = prompts.filter(c => c.id.startsWith('zip-'))
const tags = c => c.topics ?? [c.topic]

// A repeatable sequence for end-to-end draws. Node restores Math.random after each test.
function seed(t) {
  let state = 42
  t.mock.method(Math, 'random', () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 2 ** 32
  })
}

test('the combined deck retains every source ID and original coverage at every tier', () => {
  assert.equal(levels.length, 6)
  assert.equal(new Set(basic).size, 17)
  assert.equal(new Set(categories).size, categories.length)
  assert.equal(original.length, 1790)
  assert.equal(translated.length, 1601)
  assert.equal(prompts.length, 3391)
  assert.equal(new Set(ids(prompts)).size, prompts.length)
  // Some translated prompts have the same text but apply to different players.
  assert.equal(new Set(original.map(p => p.text.trim())).size, original.length)
  assert.ok(prompts.every(p => p.id && /\p{Script=Han}/u.test(p.text)))
  assert.deepEqual(new Set(prompts.map(p => p.topic)), new Set([...categories, 'truth']))
  assert.equal(categories.length, 31)
  assert.deepEqual(pool({topics: categories, useCustom:false}), prompts)
  for (const topic of [...categories, 'truth']) {
    assert.ok(labels[topic])
    for (const tier of levels.slice(0,5).keys()) {
      const count = original.filter(p => p.topic === topic && p.tier === tier).length
      assert.ok(count >= 10, topic + ' / ' + levels[tier])
    }
  }
})

test('settings and game records are independent for each new session', () => {
  const settings = defaults()
  settings.topics.pop()
  settings.names[0] = '小雨'
  assert.deepEqual(defaults().topics, basic)
  assert.deepEqual(defaults().names, ['', ''])
  const game = newGame(2)
  game.seen.push('mine')
  game.history.push(custom)
  assert.deepEqual(newGame(2), {
    tier: 2, turn: 0, progress: 0, completed: 0, seen: [], history: [], result: null
  })
})

test('topics, truth, personal cards and favorites are independent filters', () => {
  assert.equal(pool().length, 1732)
  assert.equal(pool().filter(c => original.includes(c)).length, 950)
  const none = { topics: [], truth: false, useCustom: false }
  assert.deepEqual(pool(none), [])
  assert.deepEqual(pool({ ...none, useCustom: true }), [custom])
  assert.deepEqual(pool({ ...none, truth: true }), prompts.filter(p => tags(p).every(t=>t==='truth')))
  const hugs = pool({ ...none, topics: ['hug', 'hug'] })
  assert.equal(hugs.length, 50)
  assert.ok(hugs.every(p => p.topic === 'hug'))
  const favorites = [hugs[0].id, hugs[0].id, 'mine', 'missing']
  const onlyFav = { ...none, onlyFav: true }
  assert.deepEqual(pool(onlyFav, favorites), [])
  assert.deepEqual(pool({ ...onlyFav, topics: ['hug'] }, favorites), [hugs[0]])
  assert.deepEqual(pool({ ...onlyFav, useCustom: true }, favorites), [custom])
  assert.deepEqual(pool({ onlyFav: true }), [])
})

test('optional themes require an explicit selection even on a favorite or higher tier', () => {
  assert.ok(pool({ tier: 4 }).every(p => tags(p).every(t=>!optional.includes(t))))
  const cards = prompts.filter(p => tags(p).some(t=>optional.includes(t)))
  assert.deepEqual(pool({ onlyFav: true }, ids(cards)), [])
  const optIn = pool({ topics: optional, truth: false, useCustom: false })
  assert.deepEqual(optIn, cards.filter(p=>tags(p).every(t=>optional.includes(t))))
})

test('secondary tags on dares and truths are enforced for every filter, including favorites', () => {
  const known = new Set([...categories, 'truth'])
  assert.ok(translated.every(c => c.topics.includes(c.topic) && c.topics.every(t=>known.has(t))))
  assert.equal(translated.filter(c=>c.topic==='truth' && c.topics.length>1).length,25)
  for (const excluded of known) {
    const options = {topics:categories.filter(t=>t!==excluded), truth:excluded!=='truth', useCustom:false}
    const expected = ids(prompts.filter(c=>!tags(c).includes(excluded)))
    assert.deepEqual(ids(pool(options)),expected)
    assert.deepEqual(ids(pool({...options, onlyFav:true},ids(prompts))),expected)
  }
})

test('all 3,391 cards are reachable within role and tier, shared cards work for both players', () => {
  const cards = pool({topics:categories,useCustom:false})
  const reached = new Set()
  assert.equal(translated.filter(c=>c.seconds!=null).length,355)
  assert.ok(translated.every(c=>[0,1].includes(c.role) && (c.seconds==null || c.seconds>0)))
  for (const tier of levels.slice(0,5).keys()) {
    for (const turn of [0,1]) {
      const eligible = atLevel(cards,tier,turn)
      assert.ok(eligible.every(c=>c.tier===tier && (c.role==null || c.role===turn)))
      assert.equal(eligible.filter(c=>c.role==null).length,original.filter(c=>c.tier===tier).length)
      assert.ok(eligible.some(c=>c.role===turn))
      for (const c of eligible) reached.add(c.id)
    }
  }
  assert.equal(reached.size,3391)
  const lower=translated.find(c=>c.tier===0 && c.role===0)
  const other=translated.find(c=>c.tier===1 && c.role===1)
  const hotter=translated.find(c=>c.tier===2 && c.role===0)
  assert.deepEqual(atLevel([lower,other,hotter],1,0),[lower])
  assert.deepEqual(atLevel([other,hotter],1,0),[])
  assert.deepEqual(atLevel([lower,other,hotter],1,1),[other])
})

test('exact tier and unrestricted personal cards take priority, fallback may only go lower', () => {
  for (const tier of levels.slice(0,5).keys()) {
    const cards = atLevel(pool(), tier)
    assert.equal(cards.length, [469,448,364,264,191][tier])
    assert.ok(cards.includes(custom))
    assert.ok(cards.every(p => p === custom || p.tier === tier))
  }
  const low = prompts.find(p => p.tier === 1)
  const high = prompts.find(p => p.tier === 4)
  assert.deepEqual(atLevel([low, high], 0), [])
  assert.deepEqual(atLevel([low, high], 3), [low])
  assert.deepEqual(atLevel([low, high], 4), [high])
  assert.deepEqual(atLevel([custom, high], 2), [custom])
  assert.deepEqual(atLevel([], 4), [])
})

test('first wheel uses the preview, subsequent wheels rotate only through eligible topics', t => {
  seed(t)
  assert.deepEqual(sectors([], true), [])
  assert.deepEqual(sectors([]), [])
  const cards = atLevel(prompts, 0)
  assert.deepEqual(sectors(cards, true), preview)
  const wheels = Array.from({ length: 100 }, () => sectors(cards))
  assert.ok(new Set(wheels.map(w => w.join(','))).size > 1)
  assert.ok(wheels.every(w => w.length === 8 && new Set(w).size === 8 && w.includes('truth')))
  assert.deepEqual(new Set(wheels.flat()), new Set(cards.map(p => p.topic)))
})

test('adding custom to a full wheel preserves truth even when truth occupies the last slot', t => {
  t.mock.method(Math, 'random', () => 0.999) // Keep the incoming order during both shuffles.
  const topics = [...categories.slice(0, 7), 'truth', 'custom']
  const wheel = sectors(topics.map(topic => ({ topic })))
  assert.equal(wheel.length, 8)
  assert.ok(wheel.includes('truth'))
  assert.ok(wheel.includes('custom'))
})

test('one, two or three topics fill all eight slots evenly, without reintroducing other topics', t => {
  seed(t)
  for (const topics of [['hug'], ['hug', 'date'], ['hug', 'date', 'kiss']]) {
    const eligible = atLevel(pool({ topics, truth: false, useCustom: false }), 1)
    for (const first of [true, false]) {
      const wheel = sectors(eligible, first)
      assert.equal(wheel.length, 8)
      assert.deepEqual(new Set(wheel), new Set(topics))
      const counts = topics.map(topic => wheel.filter(k => k === topic).length)
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1)
    }
  }
})

test('draw matches the landing sector and exhausts unseen options before repeating', t => {
  seed(t)
  const cards = atLevel(pool({ topics: ['kiss'] }), 3)
  let seen = []
  for (let i = 0; i < cards.length; i++) {
    const wheel = sectors(cards, i === 0)
    const { card, index } = draw(cards, wheel, seen)
    assert.equal(wheel[index], card.topic)
    assert.ok(cards.includes(card))
    assert.ok(!seen.includes(card.id))
    seen = remember(seen, card.id)
  }
  assert.deepEqual(new Set(seen), new Set(ids(cards)))
})

test('a depleted theme replays its least recently seen card and updates recency exactly once', t => {
  seed(t)
  const cards = atLevel(pool({ topics: ['dance'], truth: false, useCustom: false }), 1)
  const wheel = sectors(cards)
  const seen = ids(cards).reverse()
  const original = seen.slice()
  const first = draw(cards, wheel, seen)
  assert.equal(first.card.id, original[0])
  const updated = remember(seen, first.card.id)
  assert.deepEqual(seen, original)
  assert.deepEqual(updated, [...original.slice(1), original[0]])
  assert.equal(draw(cards, wheel, updated).card.id, original[1])
})

test('skipping clears the result but preserves the player, progress, seen cards and history', () => {
  const game = { ...newGame(2), result: custom, seen: ['mine'], turn: 1, progress: 2, completed: 5 }
  const skipped = finishTurn(game, 3, true)
  assert.deepEqual(skipped, { ...game, result: null })
  assert.equal(game.result, custom)
  const completed = finishTurn(game, 3)
  assert.deepEqual(completed, {
    ...skipped, turn: 0, tier: 3, progress: 0, completed: 6, history: [custom]
  })
})

test('all paces alternate on completion, respect the tier ceiling and retain the newest 60 results', () => {
  assert.ok(paces.some(([pace]) => pace === 0), 'manual pace available')
  for (const [pace] of paces) {
    let game = newGame(0)
    for (let count = 1; count <= 130; count++) {
      game = finishTurn({ ...game, result: prompts[count - 1] }, pace)
      assert.equal(game.turn, count % 2)
      assert.equal(game.completed, count)
      assert.equal(game.tier, pace ? Math.min(Math.floor(count / pace), 4) : 0)
      assert.equal(game.result, null)
      assert.equal(game.history[0], prompts[count - 1])
    }
    assert.deepEqual(game.history, prompts.slice(70, 130).reverse())
  }
})

test('daily challenge dates use local calendar boundaries including leap day', () => {
  const leap = localDay(new Date(2024, 1, 29, 0, 1))
  assert.equal(localDay(new Date(2024, 1, 28, 23, 59)), leap - 1)
  assert.equal(localDay(new Date(2024, 1, 29, 23, 59)), leap)
  assert.equal(localDay(new Date(2024, 2, 1)), leap + 1)
})

test('circle heat is manual and stays outside ordinary prompts, including public submissions',()=>{
  assert.equal(levels[5],'字母圈')
  assert.equal(circleDeck.length,261)
  assert.equal(new Set(circleDeck.map(p=>p.text)).size,261)
  assert.equal(new Set(circleDeck.map(p=>p.id)).size,261)
  assert.deepEqual(new Set(circleDeck.map(p=>p.topic)),new Set(circleTopics))
  const item={id:'post',topic:'truth',text:'仅供测试',tier:5}
  const setup=defaults()
  assert.ok(makePool(setup,[],[item]).every(p=>p.tier!==5))
  assert.ok(circlePool(setup,[],[item]).every(p=>p.tier===5))
  assert.equal(circlePool(setup,[],[item]).length,262)
  assert.deepEqual(atLevel([custom,...prompts],5),[])
  assert.ok(circlePool({...setup,circleTopics:['orders']},[]).every(p=>p.topic==='orders'))
  assert.deepEqual(circlePool({...setup,onlyFav:true},[item.id],[item]),[item])
  let game=newGame(4)
  for(let i=0;i<10;i++) game=finishTurn({...game,result:{id:i}},1)
  assert.equal(game.tier,4)
  assert.equal(finishTurn(newGame(5),1).tier,5)
})

