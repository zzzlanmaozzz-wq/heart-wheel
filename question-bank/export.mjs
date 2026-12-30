import { readFileSync, writeFileSync } from 'node:fs'
import { prompts, circleDeck, levels, labels } from '../game.js'
import { sceneCards } from '../games/cards.js'

const path = name => new URL(name, import.meta.url)
const daily = JSON.parse(readFileSync(path('../server/daily_bank.json'), 'utf8'))
const cards = [...prompts, ...circleDeck]
const byId = new Map(cards.map(c => [c.id, c]))
if (byId.size !== cards.length) throw new Error('Duplicate question IDs')
for (const task of daily) {
  const card = byId.get(task.id)
  if (!card || task.text !== card.text || task.tier !== card.tier) {
    throw new Error('Run node deploy/daily-bank.mjs to refresh daily tasks')
  }
}
const dailyIds = new Set(daily.map(d => d.id))
const columns = ['题目编号','来源','热度','热度名称','主分类','所有分类','适用方','时长（秒）','每日任务','中文题目']
const rows = cards.map(c => [
  c.id, c.id.startsWith('zip-') ? '导入译文' : c.tier === 5 ? '字母圈' : '原创',
  c.tier+1, levels[c.tier], labels[c.topic], (c.topics || [c.topic]).map(t=>labels[t]).join('、'),
  ['男方','女方'][c.role] || '通用', c.seconds ?? '', dailyIds.has(c.id) ? '是' : '否', c.text
])
function csvCell(value) {
  const raw = String(value)
  const safe = /^[\s]*[=+@-]/.test(raw) ? "'" + raw : raw
  return '"' + safe.replaceAll('"','""') + '"'
}
function json(name, items) {
  writeFileSync(path(name), '[\n' + items.map(c => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n')
}
json('questions.json', cards)
json('scenes.json', sceneCards)
writeFileSync(path('questions.csv'), '\uFEFF' + [columns,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n')
console.log({regular:prompts.length, circle:circleDeck.length, total:cards.length, daily:dailyIds.size, scenes:sceneCards.length})
