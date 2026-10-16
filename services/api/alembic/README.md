# Database migrations

The local pilot currently creates its SQLite schema idempotently in `app.main.init_db`. Alembic is reserved for the hosted Postgres pilot; migrations will be added before changing the persistence backend. Do not deploy a schema-changing build until migrations and rollback behavior are reviewed.
