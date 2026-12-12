"""CLI wrapper to run the Kaggle tabular risk training pipeline."""
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from ml.train_kaggle_risk import main  # noqa: E402

if __name__ == "__main__":
    main()
