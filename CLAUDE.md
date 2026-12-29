# DCUnet noise suppression

AAU semester-2 project (grade 12), now a portfolio project. Review snapshot: PROJECT_SUMMARY.md (2026-07-27, partly outdated). Containers: CONTAINERIZATION.md.
- Deep Complex U-Net (16.2M params, complex ratio mask) → FastAPI POST /denoise (api.py, inference.py) → Angular upload UI (frontend/).
- One container serves UI and API on :8000 (`docker compose up --build`). Dev: `uvicorn api:app --reload --port 8000` + `cd frontend && npm start` (proxied).
- Weights for serving: complex_checkpoints/dcunet_v1.pth (weights only, 65 MB, sha256 316eebf8503f), made by scripts/export_weights.py from dcunet_epoch_120.pth. If MODEL_PATH is missing, the API downloads HF_MODEL_REPO@HF_MODEL_REVISION.
- Private Hugging Face model repo: Akshara-s-sarun/dcunet-denoiser, tag v1.
- MLflow (local): `mlflow server --backend-store-uri sqlite:///mlflow.db --port 5001`. Experiment dcunet-denoising; model dcunet-denoiser v1 = epoch 120, alias champion (backfilled by scripts/backfill_mlflow.py).
- Tests: `python -m pytest tests` (random weights, no checkpoint needed).
- Training data paths in complex_train.py are hardcoded to AAU ceph.

Hosting: Google Cloud Run (decided 2026-12-29; HF Docker Spaces need PRO). Build the image for linux/amd64 (this Mac is arm64). Weights come from the private HF repo via an HF_TOKEN secret in Secret Manager (use a read-only token). Set a billing budget alert before deploying.

Still open, fix before adding training features:
- complex_data_prep._load_audio falls back to clean files when loading noise.
- Validation is non-deterministic (needs a fixed manifest).
- The "best_val_loss" checkpoint field is actually the latest loss.
- complex_train.py does not log to MLflow yet.
- No held-out metrics (SI-SDR, STOI, RTF).
