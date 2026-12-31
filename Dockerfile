# One image for the whole app: FastAPI serves the API and the built Angular UI on one port.

# Stage 1: build the Angular UI. Only the built files are kept, not Node or node_modules.
# The output is plain HTML/JS, so this stage runs natively on the build machine even
# when the image is for another platform (an Apple Silicon Mac building for amd64).
FROM --platform=$BUILDPLATFORM node:22-alpine AS ui
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

# Stage 2: the Python API.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PIP_DEFAULT_TIMEOUT=1000
ENV PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements-api.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir --retries 10 -r requirements-api.txt

COPY api.py complex_model.py inference.py ./
COPY --from=ui /ui/dist/frontend/browser ./static

# Run as an ordinary user (uid 1000, which Hugging Face Spaces also expects).
# Downloaded weights are cached in its home folder.
RUN useradd --create-home --uid 1000 app
USER app
ENV HF_HOME=/home/app/.cache/huggingface

EXPOSE 8000

HEALTHCHECK --start-period=60s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:${PORT:-${API_PORT:-8000}}/health')"

# Many hosts choose the port and pass it as PORT. exec lets uvicorn receive stop signals.
CMD ["sh", "-c", "exec python -m uvicorn api:app --host ${API_HOST:-0.0.0.0} --port ${PORT:-${API_PORT:-8000}}"]
