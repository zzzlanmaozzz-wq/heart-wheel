FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/data
WORKDIR /srv/heart
COPY requirements.txt ./
RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.txt \
    && groupadd --gid 1000 heart && useradd --uid 1000 --gid heart --no-create-home heart \
    && install -d -o heart -g heart -m 0700 /data
COPY app.py captcha.py schema.sql moderation.py daily.py daily_bank.json make_admin.py admin.html admin.css admin.js ./
COPY rooms.py space.py grove.py ./
USER 1000:1000
VOLUME ["/data"]
EXPOSE 8000
CMD ["gunicorn", "--no-control-socket", "--preload", "--bind", "0.0.0.0:8000", "--workers", "2", "--worker-class", "sync", "--umask", "63", "--timeout", "30", "app:create_app()"]
