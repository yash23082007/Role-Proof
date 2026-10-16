# Data card

## Data in this repository

`data/synthetic/northstar-opportunity.json` contains a fictional employer, role, and compensation example for the UI demo. It is not a record of a real company and must not be treated as a model label.

No real job postings, recruiter messages, uploaded files, labels, or model training data are committed. The application does not use user materials for training.

## Local processing

The app extracts text from a submitted input and stores claims, source excerpts, and findings in the local SQLite database so a report can be reopened. Original upload bytes are not persisted. Deleting a check removes its related database records. Local database files are not encrypted by the application.

## Future dataset requirements

Any future labeled set must record provenance, consent or license, collection date, permitted use, de-identification steps, label definitions, annotator agreement, adjudication, and leakage-resistant splits. Include a deletion process and document likely selection and language biases. Do not publish private recruiter or applicant data.
