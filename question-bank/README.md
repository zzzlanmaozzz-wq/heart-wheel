# 题库说明

[questions.csv](questions.csv) 适合在 Excel 中浏览、筛选和查找，使用 UTF-8 编码。[questions.json](questions.json) 保留运行时字段。两份文件各含相同的 3,652 条题目，按唯一编号核对。

| 内容 | 数量 | 游戏实际读取的位置 |
| --- | ---: | --- |
| 原创题 | 1,790 | [content](../content/) 中的常规主题文件 |
| 上传题目的中文译文 | 1,601 | [imported.js](../content/imported.js) |
| 字母圈专属题 | 261 | [content](../content/) 中的四份 `circle-*.js` |
| 每日任务 | 548 | [daily_bank.json](../server/daily_bank.json)，已包含在上述题目中 |
| 关键词剧场即兴场景 | 108 | [cards.js](../games/cards.js)，单独导出为 [scenes.json](scenes.json) |

骰子组合、体位及变化、「我从来没有」的独立素材保存在 [chance.js](../games/chance.js)。七日约会保存在 [app.js](../app.js)。这里不含用户投稿、私房题、个人评价、搭档信息或生产数据库。

## 中文题目字段

- `id` 是稳定编号，前缀 `zip-` 后的数字对应 [源数据](source/wheel.json) 的题目 ID。可从 [Excel](source/wheel.xlsx) 和 [CSV](source/wheel.csv) 查阅同一批英文题目。
- `tier` 在 JSON 里为 0 至 5，CSV 为方便阅读写成 1 至 6。第六档须手动选择。
- `topic` 是主分类，`topics` 提供可选的多标签筛选。名称对应表见 [game.js](../game.js)。
- `role` 为 0 时适用男方，1 时适用女方，未设置时两人通用。`seconds` 为计时秒数。
- `text` 中的 `{p}` 会在游戏中替换为搭档昵称。

## 重新导出

运行时以源码中的题目为准。修改后，在仓库根目录用 Node.js 执行以下命令。静态导出与源文件不会进入网站的公开目录。

```sh
node deploy/daily-bank.mjs
node question-bank/export.mjs
node --test tests/model.test.mjs
```
