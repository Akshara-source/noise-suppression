"""Write a weights-only copy of a training checkpoint, for hosting.

Training checkpoints also hold optimizer and scheduler state, which only matter for
resuming training. The served model needs just the weights (about a third of the size).

Usage:
    python scripts/export_weights.py complex_checkpoints/dcunet_epoch_120.pth complex_checkpoints/dcunet_v1.pth
"""

import argparse
import hashlib
import os
import sys

import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from complex_model import DeepComplexUNet  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint")
    parser.add_argument("output")
    args = parser.parse_args()

    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    state_dict = checkpoint.get("model_state_dict", checkpoint)
    DeepComplexUNet(n_channels=1).load_state_dict(state_dict)  # fail here, not on the server
    torch.save(state_dict, args.output)

    with open(args.output, "rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    size_mb = os.path.getsize(args.output) / 1e6
    print(f"Wrote {args.output} ({size_mb:.0f} MB, sha256 {digest[:12]})")


if __name__ == "__main__":
    main()
