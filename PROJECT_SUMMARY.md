# Noise Suppression Project Summary

> **Snapshot from 2026-07-27.** Many API issues listed below have been fixed since: chunking, in-memory audio handling, threaded inference, the ISTFT length, `TORCH_DEVICE`, output naming, tests, and the single-container setup. See the git history and CONTAINERIZATION.md for the current state.

## Overview

This project is a full-stack prototype for audio denoising using a Deep Complex U-Net (DCUnet) model.

It contains three main parts:

1. A PyTorch model for complex-domain speech enhancement.
2. A FastAPI backend that loads a trained checkpoint and exposes an audio denoising API.
3. An Angular frontend that lets a user upload noisy audio, send it to the backend, preview the result, and download the cleaned file.

The repository currently looks like a research/demo project rather than a production-ready application.

## Main Goal

The project takes noisy audio input, computes its complex spectrogram, predicts a complex ratio mask with a Deep Complex U-Net, reconstructs a cleaned waveform, and returns the enhanced audio.

The README refers to both:

- general noise suppression
- wind noise suppression

Based on the code, the implementation is general speech denoising, not a wind-specific pipeline.

## Top-Level Structure

### Python backend and model

- `api.py`
- `complex_model.py`
- `complex_data_prep.py`
- `complex_train.py`
- `complex_local_inference.py`
- `plot_loss.py`
- `requirements.txt`
- `submit_job.sh`

### Model artifacts

- `complex_checkpoints/`

### Frontend

- `frontend/`

### Documentation

- `README.md`
- `PROJECT_SUMMARY.md`
- `CONTAINERIZATION.md`

### Containerization

- `Dockerfile`
- `frontend/Dockerfile`
- `docker-compose.yml`
- backend and frontend `.dockerignore` files

## Core Components

## 1. Model Architecture

File: `complex_model.py`

The model is a custom Deep Complex U-Net built from:

- `ComplexConv2d`
- `ComplexConvTranspose2d`
- `ComplexBatchNorm2d`
- `ComplexLeakyReLU`
- encoder-decoder skip connections

### Input and output

- Input: real and imaginary parts of a normalized complex spectrogram
- Output: predicted real and imaginary parts of a complex ratio mask

### Model behavior

The model:

1. Encodes the complex spectrogram through several downsampling blocks.
2. Decodes it through upsampling blocks with skip connections.
3. Produces a complex mask bounded by `tanh`.
4. Applies the mask to the mixture spectrogram to estimate the clean speech spectrogram.

## 2. Data Preparation

File: `complex_data_prep.py`

The dataset pipeline:

- loads clean speech `.wav` files
- loads noise `.wav` files
- optionally loads room impulse responses
- converts audio to mono
- resamples to 16 kHz
- peak-normalizes audio
- pads or truncates each sample to 4 seconds
- optionally applies reverberation
- mixes speech and noise at a random SNR
- computes STFT features
- returns normalized real/imaginary spectrogram tensors

### Important behavior

- Clean files are used as the base index.
- Noise files are randomly sampled per item.
- Silent audio is avoided with retry logic.
- Validation split is created with `random_split`.
- `_load_audio()` always falls back to `self.clean_files`; when it is called for
  noise, a silent or unreadable noise file can therefore be replaced with clean
  speech. The loader should receive the appropriate clean/noise candidate list.
- Validation is not fixed: noise, crop, SNR, and RIR choices are randomized on
  every access. A deterministic validation manifest is needed for meaningful
  epoch and experiment comparisons.

## 3. Training Pipeline

File: `complex_train.py`

The training script:

- selects `cuda` if available, otherwise `cpu`
- builds the `DeepComplexUNet`
- uses Adam optimizer
- uses a custom `wSDRLoss`
- reduces learning rate on plateau
- writes checkpoints and CSV logs
- resumes from `latest_checkpoint.pth` if present

### Training configuration

- `BATCH_SIZE = 16`
- `NUM_EPOCHS = 120`
- `LEARNING_RATE = 5e-5`

### Loss

The custom loss reconstructs time-domain waveforms using ISTFT and computes a weighted SDR-style objective that balances:

- speech reconstruction quality
- noise separation quality

### Checkpoint behavior

- latest checkpoint is saved every epoch
- archive checkpoint is saved every 10 epochs
- the saved field named `best_val_loss` currently contains the latest validation
  loss, not the best historical loss; no conditional best-checkpoint save exists
- skipped NaN or zero-loss training batches remain in the epoch-average
  denominator, which can make the reported training loss misleading

## 4. Local Inference Script

File: `complex_local_inference.py`

This script performs offline denoising for a local audio file:

1. loads a trained checkpoint
2. loads an input waveform
3. converts to mono if needed
4. resamples to 16 kHz if needed
5. computes STFT
6. runs the model
7. reconstructs the cleaned waveform with ISTFT
8. writes the output `.wav`

This is useful for local testing without running the API or frontend.

## 5. FastAPI Backend

File: `api.py`

The backend:

- loads the model once during FastAPI lifespan startup
- exposes `GET /` for health/status
- exposes `POST /denoise` for file upload and denoising
- accepts audio formats such as `.wav`, `.mp3`, `.ogg`, `.flac`
- returns a cleaned `.wav` file
- reads checkpoint path, device, sample rate, FFT settings, and CORS origins from
  environment variables with local defaults

### Backend processing flow

1. receive uploaded file
2. write it to a temporary file
3. read audio with `soundfile`
4. convert to mono if needed
5. normalize and resample
6. compute STFT
7. predict complex mask
8. reconstruct waveform
9. return output file

## 6. Angular Frontend

Folder: `frontend/`

The frontend is a small Angular application with a single main UI flow:

- drag and drop or browse for an audio file
- preview original audio
- send the file to the backend
- show processing state
- preview denoised output
- download the result

### Frontend implementation notes

- uses Angular standalone bootstrap
- uses `HttpClient`
- uses signals for component state
- hardcodes the backend URL as `http://127.0.0.1:8000/denoise`

## Runtime Workflow

## Training workflow

1. Prepare clean speech, noise, and optional RIR datasets.
2. Update dataset path variables in `complex_train.py`.
3. Run training locally or with `submit_job.sh`.
4. Save checkpoints into `complex_checkpoints/`.

## Inference workflow

1. Place a trained checkpoint in `complex_checkpoints/`.
2. Start the FastAPI backend.
3. Start the Angular frontend.
4. Upload an audio file from the frontend.
5. Receive and download the denoised `.wav`.

## Key Files and Their Roles

- `README.md`: brief project description and rough usage notes
- `complex_model.py`: complex-valued U-Net architecture
- `complex_data_prep.py`: dataset construction and audio mixing logic
- `complex_train.py`: training loop, loss, checkpointing
- `complex_local_inference.py`: local script for one-file inference
- `api.py`: backend service for model inference
- `requirements.txt`: Python dependencies
- `submit_job.sh`: Slurm submission helper
- `frontend/package.json`: frontend dependencies and scripts
- `Dockerfile`: backend container image
- `frontend/Dockerfile`: multi-stage Angular/Nginx image
- `docker-compose.yml`: local two-service container setup
- `CONTAINERIZATION.md`: container build and run notes

## Dependencies

## Python

From `requirements.txt`:

- `torch`
- `torchaudio`
- `tqdm`
- `matplotlib`
- `numpy`
- `soundfile`
- `pandas`
- `scipy`
- `fastapi`
- `uvicorn`
- `python-multipart`

## Frontend

From `frontend/package.json`:

- Angular 22
- RxJS
- TypeScript
- Prettier

## Project Size and Local Footprint

Local inspection showed:

- `complex_checkpoints/` is large because it stores model weights
- `frontend/node_modules/` is present locally and takes most of the frontend space
- `frontend/dist/` is also present

This means the repository directory is currently being used as both source code and build/runtime workspace.

## Verification Snapshot

Review date: 2026-07-27.

- Python syntax compilation passed for the main Python files.
- `complex_checkpoints/dcunet_epoch_120.pth` loaded successfully.
- The checkpoint represents completed epoch 120, contains optimizer and scheduler
  state, and stores a validation loss of approximately `-12.9226`.
- The model has `16,228,098` parameters.
- A model forward-pass smoke test returned finite real and imaginary masks with
  the expected shape.
- `docker compose config` passed and resolved the expected services, ports,
  environment values, and read-only checkpoint mount.
- A full Docker image build was not performed.
- The local Angular production build aborted with exit code 134 under Node
  25.9.0, which also emitted a non-LTS warning. The intended Docker build uses
  Node 22 and should be tested before treating this as an application-code
  defect.
- HTTP integration was not run in the active local Python environment because
  FastAPI and torchaudio were not installed there.

## Current Strengths

- End-to-end path exists from model training to UI-based inference.
- Model, backend, and frontend are logically aligned.
- FastAPI loads the model once at startup instead of per request.
- Local inference script is useful for debugging model behavior independently.
- The trained checkpoint loads successfully and passes a shape/finite-value smoke
  test.
- The frontend now uses plain object-URL strings and revokes replaced/reset URLs
  instead of bypassing Angular resource security.
- The frontend uses a multi-stage Node/Nginx image, while the backend checkpoint
  is mounted read-only rather than copied into its image.

## Main Weaknesses and Risks

## Portability

- Training data paths are hardcoded to a specific AAU/ceph environment in `complex_train.py`.
- The frontend API URL is hardcoded to localhost.
- Backend runtime settings are configurable, but the frontend URL is not, and the
  Slurm script still contains an environment-specific working directory.

## Maintainability

- The README is short and incomplete for full project setup.
- There are no tests.
- Error handling is broad in some places, especially with bare `except:` blocks in data preparation.
- Comments are inconsistent and often informal.

## Security and robustness

- CORS is configurable, but its backend default remains fully open.
- Temporary output file creation in `api.py` uses `tempfile.mktemp`, which is unsafe.
- Successful output-file cleanup is not fully managed after response delivery.
- The advertised 20 MB frontend limit is not enforced in either layer, and the
  backend processes the complete decoded waveform and spectrogram in memory.
- Inference is trained on four-second segments but accepts recordings of
  arbitrary duration without chunking or a documented limit.
- ISTFT is called without the resampled input length, so recordings that are not
  aligned to the hop size can be shortened. An equivalent check reconstructed a
  3,200-sample input as 3,072 samples.
- `TORCH_DEVICE` affects checkpoint loading but the model and request tensors are
  never explicitly moved to that device, so selecting CUDA does not enable a
  correct CUDA inference path.
- WAV response data keeps the original input extension; for example, an MP3
  upload can produce WAV bytes named `clean_recording.mp3`.
- CPU-heavy decoding and model inference run directly inside an async endpoint,
  which can block the FastAPI event loop.
- File validation is based mainly on the filename extension, and internal
  exception text is returned to clients.

## Product maturity

- This is a prototype/demo, not yet a production-grade service.
- Environment-based backend configuration and a local Docker Compose deployment
  now exist.
- Authentication, observability, request limits, healthchecks, and validated
  production deployment are still missing.
- There is no fixed held-out model benchmark using unseen speakers/noises or
  metrics such as SI-SDR improvement, STOI, perceptual quality, and real-time
  factor.

## Gaps in Documentation

The project should document:

- exact backend startup command
- exact frontend startup command
- checkpoint placement expectations
- expected Python and Node versions
- how datasets should be structured
- whether the project target is general denoising or wind-noise suppression specifically

## Recommended Improvements

## High priority

1. Replace hardcoded paths with environment variables or config files.
2. Fix clean/noise fallback selection in the dataset loader.
3. Fix temporary-file creation and post-response cleanup in `api.py`.
4. Preserve exact output duration and add bounded, overlapping chunk inference
   for long recordings.
5. Correct CPU/CUDA device placement and WAV output filenames.
6. Add a deterministic held-out evaluation set and publish quality/runtime
   metrics.
7. Add a proper setup and run section to `README.md`.
8. Move frontend API URL into Angular environment/config.
9. Add tests for model loading, duration preservation, API inference, upload
   limits, and temporary-file cleanup.

## Medium priority

1. Improve input validation for uploaded files.
2. Tighten CORS for non-local usage.
3. Replace bare `except:` blocks with explicit exception handling.
4. Add logging instead of relying on `print`.
5. Clean generated or local-only artifacts from the repo structure.
6. Save a true `best_checkpoint.pth` separately from interruption-recovery
   checkpoints.

## Low priority

1. Refine comments and naming for clarity.
2. Add sample audio and demo instructions.
3. Add model quality metrics and benchmark results to documentation.

## Practical Run Notes

### Backend

The backend expects a model checkpoint at:

- `complex_checkpoints/dcunet_epoch_120.pth`

This is the default and can be changed with `MODEL_PATH`.

### Frontend

The frontend expects the backend to be available at:

- `http://127.0.0.1:8000`

### Training

The training script currently expects datasets under a hardcoded AAU path and will not run elsewhere without modification.

## Final Assessment

This project already demonstrates a full machine learning application path:

- data preparation
- model training
- local inference
- API serving
- browser-based user interface

Its strongest value is as a thesis/demo/research prototype with a working UI around a trained speech-enhancement model.

Its main limitations are:

- environment-specific configuration
- weak operational hardening
- incomplete documentation
- lack of tests
- non-deterministic validation and no held-out quality benchmark

With the data-loader correctness issue fixed, safer length-preserving inference,
a deterministic quality benchmark, and basic integration tests, it can become a
much more reusable and credible project.
