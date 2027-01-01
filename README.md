# Speech Noise Suppression with a Deep Complex U-Net

Upload or record noisy speech in the browser and get a cleaned version back. The project covers the full path: a neural network trained in PyTorch, a FastAPI service that runs it, and an Angular web app, all packaged in one Docker container.

**[▶ Try the live demo](https://noise-suppression-396233277803.europe-north1.run.app)** (the first load can take a little while, because the app sleeps when nobody is using it)

![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-2.5-EE4C2C?logo=pytorch&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

![The web app, with a drop area for audio files and a button to record from the microphone](docs/app.png)

I started this as a second-semester project in my MSc in Computer Engineering (AI, Sound and Vision) at Aalborg University, where it received the top grade (12). I have since turned the research code into a working application.

## Hear the difference

[![Spectrograms of the same recording before and after cleaning. The background noise disappears and the speech remains.](docs/before_after.png)](https://cdn.jsdelivr.net/gh/Akshara-source/noise-suppression@main/docs/audio/before_after_demo.mp4)

**[▶ Play the before and after video](https://cdn.jsdelivr.net/gh/Akshara-source/noise-suppression@main/docs/audio/before_after_demo.mp4)** (13 seconds, both parts made louder by the same amount), or download the original clips: [noisy_speech.wav](docs/audio/noisy_speech.wav) and [cleaned_speech.wav](docs/audio/cleaned_speech.wav).

Brighter means louder. The noise fills the whole top picture. After cleaning, mostly the speech between 3 and 5 seconds is left.

Tools used for this demo: [FFmpeg](https://ffmpeg.org) for the video, and Python (SciPy and Matplotlib) for the spectrograms.

## Highlights

- **Works on magnitude and phase.** Many denoisers clean only the loudness of each frequency and reuse the noisy phase. This model predicts a complex mask, so it corrects both.
- **Trained for hard conditions.** Speech is mixed with noise from -15 to +10 dB SNR, and half of the samples get room reverb.
- **Handles long recordings.** Audio is processed in overlapping 8-second chunks and blended, so memory use stays bounded and the output has exactly the right length.
- **Honest microphone input.** The app turns off the browser's built-in noise suppression, so what you hear is the model's work.
- **Traceable results.** Every response carries a hash of the exact weights that produced it.
- **Tested.** 16 API and inference tests run without needing the trained weights.

## How it works

```mermaid
flowchart TD
    A[Noisy audio] --> B[STFT]
    B --> C[DCUnet model]
    C -->|complex mask| D[Multiply]
    B -->|noisy spectrum| D
    D --> E[Inverse STFT]
    E --> F[Clean audio]
```

| | |
|---|---|
| **Model** | U-Net with complex convolutions, 4 downsampling levels, skip connections, 16.2M parameters |
| **Input** | STFT with a 512-sample window and 256-sample hop at 16 kHz |
| **Output** | Complex ratio mask, bounded by `tanh` |
| **Loss** | Weighted SDR on the waveform, balancing speech quality and noise removal |
| **Training** | 120 epochs with Adam on a Slurm GPU cluster, using clean speech, noise and room impulse responses |

The design follows [Phase-aware Speech Enhancement with Deep Complex U-Net](https://arxiv.org/abs/1903.03107) (Choi et al., 2019), with a simplified mask, loss and batch normalisation.

## Run it

You need Docker and a weights file at `complex_checkpoints/dcunet_v1.pth`. The trained weights are not public yet, but you can [train your own](#train-your-own-model).

```bash
git clone https://github.com/Akshara-source/noise-suppression.git
cd noise-suppression
touch .env
docker compose up --build
```

Open http://localhost:8000 for the app, or http://localhost:8000/docs for the API docs. To call the API directly:

```bash
curl -F "file=@noisy.wav" http://localhost:8000/denoise -o clean.wav
```

It accepts WAV, MP3, FLAC and OGG, up to 20 MB and 10 minutes. [CONTAINERIZATION.md](CONTAINERIZATION.md) covers configuration, hosting and running without Docker.

## Run the tests

No weights needed:

```bash
pip install -r requirements-dev.txt
python -m pytest tests
```

## Train your own model

1. Install the dependencies: `pip install -r requirements.txt`
2. Set `CLEAN_DIR`, `NOISE_DIR` and `RIR_DIR` in `complex_train.py` to your folders of `.wav` files.
3. Run `python complex_train.py`. On a Slurm cluster, adapt the paths in `submit_job.sh` and submit that instead.
4. Export the weights for the app:

```bash
python scripts/export_weights.py complex_checkpoints/dcunet_epoch_120.pth complex_checkpoints/dcunet_v1.pth
```

Training resumes from the latest checkpoint if it is interrupted.

## Project structure

| Path | What it does |
|---|---|
| `complex_model.py` | The Deep Complex U-Net |
| `complex_data_prep.py` | Mixes speech, noise and reverb into training samples |
| `complex_train.py` | Training loop, loss and checkpoints |
| `inference.py` | Chunked denoising for audio of any length |
| `api.py` | FastAPI service |
| `frontend/` | Angular web app |
| `scripts/` | Weight export and MLflow registration |
| `tests/` | API and inference tests |

## Next steps

- Measure quality on a fixed, unseen test set (SI-SDR, STOI and speed)
