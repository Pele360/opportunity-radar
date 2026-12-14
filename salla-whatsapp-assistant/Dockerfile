FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
ENV DATABASE_PATH=/data/stores.sqlite3 PYTHONUNBUFFERED=1
# One worker on purpose: chat memory and handover flags live in this process's RAM.
CMD ["sh", "-c", "gunicorn -w 1 --threads 8 -b 0.0.0.0:${PORT:-8000} 'app.server:create_app()'"]
