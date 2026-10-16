# ML evaluation status

ML is disabled. The MVP uses deterministic, documented rules and does not produce probabilities or a fraud score. No trained model, real-world labeled set, or performance claim is included. `metrics.py` provides a small evaluation helper for future, properly governed experiments. Do not enable inference until data provenance, subgroup analysis, calibration, false-positive review, and the release gate in `docs/evaluation.md` are satisfied.
