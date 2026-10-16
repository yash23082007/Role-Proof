# Methodology (MVP)

## Scope

RoleProof extracts a fixed set of fields from supplied text, supported documents, and bounded public pages. It then applies deterministic string rules to those claims. It does not search the wider web, access private systems, authenticate a sender, contact an employer, or call a hosted model.

## Finding states

- **Review carefully:** a configured rule matched. Context can make the match benign.
- **Consistent statement:** supplied text explicitly says no application fee is required. The statement is not independently verified.
- **Open question:** the available material does not establish a fact, such as employer identity or recruiter authorization.
- **Inconsistency:** selected details differ across supplied source excerpts. The user should inspect both records.

No state means safe or fraudulent. A missing match does not establish safety.

## Rules

| Rule ID | Trigger | Interpretation |
| --- | --- | --- |
| R-PAYMENT-01 | Payment, fee, deposit, or transfer wording | Review the excerpt; independently verify before paying. |
| R-DOMAIN-01 | Email and application URL hosts differ | A discrepancy to ask about; agencies and separate systems can be legitimate. |
| R-EMAIL-01 | Contact uses a common personal email provider | Verify through an independently found company channel. |
| R-PROMISE-01 | Configured broad guarantee language | Ask for specific terms; do not infer deception. |
| R-SOURCE-01 | Employer name found in supplied material | Identity and ownership remain unverified. |
| R-AUTH-01 | Always present | Available evidence does not establish recruiter authorization. |
| R-SCOPE-01 | No other configured rule matched | Only means these limited rules did not match. |
| R-CONFLICT-01 | Selected extracted values differ across source excerpts | Inspect the source records and confirm which value is current. |

Rules are heuristic, English-centric, and have not been validated on a labeled real-world dataset. They can produce false positives and false negatives.

## Corrections, persistence, and exports

Claim edits are saved to SQLite and recalculate rule findings from stored claim and source excerpts. Original input bodies and uploaded file bytes are not retained, so interrupted runs need resubmission. Deleting a check removes its related claims, sources, findings, and feedback.

## Evaluation

No labeled dataset, model, or measured performance evaluation is included. Do not publish accuracy, fraud-prevention, adoption, or time-saved claims. See [evaluation.md](evaluation.md) for the future evaluation protocol.
