from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.api.app.ml.evaluation import classification_metrics  # noqa: E402


def main() -> None:
    raise SystemExit("No labeled evaluation data is present. See data/labels/README.md; no metrics were computed.")


if __name__ == "__main__":
    main()
