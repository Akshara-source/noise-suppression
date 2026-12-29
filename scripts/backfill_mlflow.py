"""Record the already-trained epoch-120 DCUnet as an MLflow run and register it as version 1.

The model was trained on the AAU cluster before MLflow was added, so this script
rebuilds the run from what survived: the per-epoch CSV log and the checkpoint.
Facts that were not recorded at the time are tagged as unknown, not guessed.

Usage (MLflow server running on port 5001):
    python scripts/backfill_mlflow.py --log-csv ~/unet-project/UNet-V1/complex_checkpoints/training_log.csv
"""

import argparse
import csv
import hashlib
import os
import sys

import mlflow
import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from complex_model import DeepComplexUNet  # noqa: E402

EXPERIMENT = "dcunet-denoising"
REGISTERED_NAME = "dcunet-denoiser"


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", default="complex_checkpoints/dcunet_epoch_120.pth")
    parser.add_argument("--log-csv", required=True)
    parser.add_argument("--tracking-uri", default=os.getenv("MLFLOW_TRACKING_URI", "http://127.0.0.1:5001"))
    args = parser.parse_args()

    mlflow.set_tracking_uri(args.tracking_uri)
    mlflow.set_experiment(EXPERIMENT)

    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    state_dict = checkpoint.get("model_state_dict", checkpoint)
    model = DeepComplexUNet(n_channels=1)
    model.load_state_dict(state_dict)
    model.eval()

    with mlflow.start_run(run_name="epoch-120-backfill") as run:
        mlflow.log_params({
            "architecture": "DeepComplexUNet",
            "n_params": sum(p.numel() for p in model.parameters()),
            "epochs": 120,
            "batch_size": 16,
            "optimizer": "Adam",
            "lr_initial": 2e-4,
            "lr_final_finetune": 5e-5,
            "scheduler": "ReduceLROnPlateau(patience=3, factor=0.5)",
            "loss": "wSDR",
            "snr_range_db": "(-15, 10)",
            "sample_rate": 16000,
            "n_fft": 512,
            "hop_length": 256,
            "grad_clip": 5.0,
        })
        mlflow.set_tags({
            "source": "backfilled from training_log.csv after training",
            "trained_on": "AAU cluster (Slurm)",
            "lr_switch_epoch": "unknown (resumed with lower LR)",
            "data_split": "unknown (validation set was not fixed)",
            "checkpoint_sha256": sha256(args.checkpoint),
            "checkpoint_best_val_loss_field": "is latest val loss, not best (known bug)",
        })

        with open(os.path.expanduser(args.log_csv), newline="") as f:
            for row in csv.DictReader(f):
                step = int(row["Epoch"])
                mlflow.log_metrics({
                    "train_wsdr": float(row["Train_wSDR_Loss"]),
                    "val_wsdr": float(row["Val_wSDR_Loss"]),
                }, step=step)

        mlflow.log_artifact(os.path.expanduser(args.log_csv), artifact_path="logs")

        mlflow.pytorch.log_model(
            model,
            name="model",
            code_paths=["complex_model.py"],
            # MLflow 3.x defaults to "pt2" (a traced graph that needs an example input).
            # "pickle" stores the module as-is; complex_model.py travels with it via code_paths.
            serialization_format="pickle",
            registered_model_name=REGISTERED_NAME,
        )
        print(f"Run {run.info.run_id} logged and registered as '{REGISTERED_NAME}'.")


if __name__ == "__main__":
    main()
