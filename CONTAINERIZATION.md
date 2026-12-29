# Containerization Guide

The whole app runs in **one container**: FastAPI serves both the API and the built
Angular UI on a single port. The same image runs locally and on a host.

## Files

- `Dockerfile`: multi-stage build of the UI and the API into one image
- `docker-compose.yml`: runs that image locally on port 8000
- `.dockerignore`: keeps secrets, virtual environments, MLflow data, tests and
  checkpoints out of the build

## How the Dockerfile works

It has two stages:

1. **`ui` stage** (`node:22-alpine`): runs `npm ci` and `npm run build` in `frontend/`.
2. **Final stage** (`python:3.11-slim`): installs `requirements-api.txt` (CPU-only
   PyTorch), copies `api.py`, `complex_model.py` and `inference.py`, and copies only
   the built UI files from the first stage into `./static`.

Node and `node_modules` never reach the final image. That is the point of a
multi-stage build: build with one image, ship a smaller one.

The container runs as an ordinary user (uid 1000), not root.

## Where the model weights come from

The weights are not copied into the image. At startup the API looks for them in
this order:

1. **A local file** at `MODEL_PATH`. `docker-compose.yml` mounts `./complex_checkpoints`
   read-only and sets `MODEL_PATH=complex_checkpoints/dcunet_v1.pth`.
2. **A download from Hugging Face**, if the file is missing and `HF_MODEL_REPO` is set.
   `HF_MODEL_REVISION` pins the version (for example `v1`), and `HF_TOKEN` is needed
   for a private repo. This is how a hosted container gets the weights.

Make the weights-only file from a training checkpoint with:

```bash
python scripts/export_weights.py complex_checkpoints/dcunet_epoch_120.pth complex_checkpoints/dcunet_v1.pth
```

## How to run

From the project root:

```bash
docker compose up --build
```

Then open `http://localhost:8000`. The UI is at `/`, and the API is on the same address:

| Path | What it is |
|---|---|
| `/` | Angular UI |
| `POST /denoise` | Upload audio, get a cleaned WAV back |
| `/health` | `ready` once the model is loaded, otherwise 503 |
| `/api/info` | Current configuration |
| `/docs` | Interactive API docs |

## Running the image without compose

With the local weights:

```bash
docker build -t noise-suppression .
docker run -p 8000:8000 \
  -e MODEL_PATH=complex_checkpoints/dcunet_v1.pth \
  -v "$PWD/complex_checkpoints:/app/complex_checkpoints:ro" \
  noise-suppression
```

Downloading the weights, as a host would:

```bash
docker run -p 8000:8000 \
  -e HF_MODEL_REPO=<user>/dcunet-denoiser -e HF_MODEL_REVISION=v1 -e HF_TOKEN \
  noise-suppression
```

Hosts that choose the port themselves (Cloud Run, Render) pass it as `PORT`; the
image listens on `PORT` if it is set, otherwise on 8000.

## Development without Docker

Run the two parts separately for fast reloading:

```bash
uvicorn api:app --reload --port 8000      # terminal 1
cd frontend && npm start                   # terminal 2, http://localhost:4200
```

`frontend/proxy.conf.json` forwards `/denoise`, `/health` and `/api` from the Angular
dev server to port 8000, so the UI code always calls a relative `/denoise`.

## Useful commands

```bash
docker compose up --build     # build and start
docker compose down           # stop
docker compose logs -f app    # follow the logs
```

## Concepts this setup shows

1. **Image**: a built package of the app and its dependencies.
2. **Container**: a running instance of that image.
3. **Port mapping**: `8000:8000` lets your machine reach the server inside the container.
4. **Volume mount**: the container reads the local checkpoints folder without copying it.
5. **Multi-stage build**: build the UI with Node, ship only the result.
6. **Configuration by environment variables**: the same image behaves differently
   locally and when hosted.

## Next improvements

- GitHub Actions to run the tests and build the image on every push
- Deploy the image to a host (Cloud Run, Render or Hugging Face Spaces)
