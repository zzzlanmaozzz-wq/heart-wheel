"""Package only public game files and the two production server configs."""
from pathlib import Path
import tarfile

root=Path(__file__).resolve().parents[1]
paths=['index.html','style.css','arcade.css','arcade.js','account.css','account.js','enter.js','app.js','game.js','wheel.js','icons.js','assets','content','games']
with tarfile.open(root / 'heart-wheel.tgz','w:gz') as bundle:
    for f in [*paths,'community.js','community.css','wheeldeck.js','captcha.js','circle.css']:
        bundle.add(root/f,'public/'+f)
    for f in ('nginx.conf','game-locations.conf','compose.yaml','renew.sh','heart-wheel-renew.service','heart-wheel-renew.timer'):
        bundle.add(root/'deploy'/f,f)
    for f in ('Dockerfile','app.py','captcha.py','requirements.txt','.dockerignore','schema.sql','test_api.py','test_moderation.py','moderation.py','daily.py','daily_bank.json','test_daily.py','test_tier.py','make_admin.py','admin.html','admin.js','admin.css','rooms.py','space.py','grove.py','test_space.py','test_rooms.py','test_grove.py'):
        bundle.add(root/'server'/f,'server/'+f)
