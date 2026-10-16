# Evaluation plan and current status

## Status

There is no real-world labeled dataset and no enabled classifier. This release uses deterministic rules as transparent review prompts. No accuracy, calibration, or fraud-detection performance claim is made.

## Rule review

Rule unit/API tests cover payment language, a no-fee statement, contact/application domain differences, source conflicts, failed source retrieval, URL safety, upload limits, report editing/deletion, and safe CSV output. The synthetic Northstar sample is fictional and is not an evaluation observation.

## Future ML release gate

Before training or inference is enabled, the project needs a documented, consented data source; explicit label definitions; independent double-labeling and adjudication; employer/source-separated train/validation/test partitions; subgroup and error analysis; calibration analysis if probabilities are shown; human review of false positives; a model/data card; and a rollback plan. User feedback must not become ground truth automatically.

The helper at `ml-evaluation/metrics.py` intentionally exits without reporting metrics when no labeled file exists. Never invent results to fill a portfolio report.
