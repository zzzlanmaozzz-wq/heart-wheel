"""Build a deployment bundle without storing the site's addresses in Git."""
from io import BytesIO
from ipaddress import IPv4Address
from pathlib import Path
import re
import tarfile

root=Path(__file__).resolve().parents[1]
deploy = root/'deploy'


def addresses():
    config = deploy/'.env.local'
    if not config.is_file():
        raise SystemExit('Copy deploy/.env.example to deploy/.env.local and configure your site before packaging.')
    values = {}
    for line in config.read_text(encoding='utf-8-sig').splitlines():
        if line.strip() and not line.lstrip().startswith('#'):
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip()
    host = values.get('SITE_DOMAIN','').lower()
    labels = host.split('.')
    if len(labels)<2 or len(host)>253 or not all(
            re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', label) for label in labels):
        raise SystemExit('Invalid SITE_DOMAIN')
    ip = str(IPv4Address(values.get('SITE_IP','')))
    port = int(values.get('SITE_PORT','0'))
    if not 1 <= port <= 65535 or port in (80,443):
        raise SystemExit('Invalid SITE_PORT')
    return {'example.invalid': host, '192.0.2.10': ip, ':9443': ':'+str(port)}


def add_config(bundle, filename, values):
    path = deploy/filename
    text = path.read_text(encoding='utf8')
    pattern = '|'.join(re.escape(key) for key in values)
    data = re.sub(pattern, lambda m: values[m.group()], text).encode('utf8')
    info = bundle.gettarinfo(str(path), arcname=filename)
    info.size = len(data)
    bundle.addfile(info, BytesIO(data))


site = addresses()
paths=['index.html','style.css','arcade.css','arcade.js','account.css','account.js','enter.js','app.js','game.js','wheel.js','icons.js','assets','content','games']
with tarfile.open(root / 'heart-wheel.tgz','w:gz') as bundle:
    for f in [*paths,'community.js','community.css','wheeldeck.js','captcha.js','circle.css']:
        bundle.add(root/f,'public/'+f)
    for f in ('nginx.conf','game-locations.conf','compose.yaml','renew.sh','heart-wheel-renew.service','heart-wheel-renew.timer'):
        add_config(bundle,f,site)
    for f in ('Dockerfile','app.py','captcha.py','requirements.txt','.dockerignore','schema.sql','test_api.py','test_moderation.py','moderation.py','daily.py','daily_bank.json','test_daily.py','test_tier.py','make_admin.py','admin.html','admin.js','admin.css','rooms.py','space.py','grove.py','test_space.py','test_rooms.py','test_grove.py'):
        bundle.add(root/'server'/f,'server/'+f)
