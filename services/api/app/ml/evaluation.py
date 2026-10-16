from collections import Counter
from typing import Iterable


def classification_metrics(expected: Iterable[str], predicted: Iterable[str], positive: str) -> dict[str, float | int]:
    pairs = list(zip(expected, predicted, strict=True))
    counts = Counter((truth == positive, guess == positive) for truth, guess in pairs)
    tp = counts[(True, True)]; fp = counts[(False, True)]; fn = counts[(True, False)]
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return {"n": len(pairs), "precision": precision, "recall": recall, "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0}
