"""Compile only the supplied JSON records + checked translations; never execute zip contents."""
import json,sys,zipfile
from pathlib import Path

base=Path(__file__).resolve().parents[1]
stage=base/'.taste-skill'
translations={}
with zipfile.ZipFile(sys.argv[1]) as archive:
    records=json.loads(archive.read('wheel.json').decode('utf-8-sig'))['records']
for part in ['a','b','c','fixes']:
    path=stage/('zh-'+part+'.tsv')
    if part=='fixes' and not path.exists():
        continue
    for line in path.read_text('utf-8-sig').splitlines():
        if not line.strip():continue
        index,text=line.split('\t',1)
        index=int(index)
        assert text.strip() and (part=='fixes' or index not in translations)
        translations[index]=text.strip()
assert set(translations)==set(range(len(records)))
mapping=dict(kiss='kiss',bdsm='bdsm',massage='massage',food='snack',tantra='tantra',music='music',feet='feet',
             porn='cinema',alcohol='drinks',lipstick='lipstick',oral='oral',anal='back',roleplay='role',
             photo_video='photo',toys='toys',penetration='positions',touch_genitals='solo')
cards=[]
for i,r in enumerate(records):
    topics=[mapping[k] for k in r['category_keys']]
    if r['type']=='truth':topics.insert(0,'truth')
    card={'id':'zip-'+str(int(r['id'])),'topic':topics[0],'topics':topics,'tier':r['level']-1,
          'role':{'male':0,'female':1}[r['player']],'seconds':r['duration_seconds'],'text':translations[i]}
    cards.append(card)
assert len(cards)==1601==len(set(c['id'] for c in cards))
assert sum(bool(c['seconds']) for c in cards)==355
(base/'content/imported.js').write_text('export default [\n'+',\n'.join(json.dumps(c,ensure_ascii=False,separators=(',',':')) for c in cards)+'\n]\n','utf8')
print('Translated',len(cards),'tasks with',sum(c['topic']=='truth' for c in cards),'truths')

