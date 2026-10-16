.PHONY: install dev api web test build e2e compose-up compose-down

install:
	python -m pip install -r requirements-dev.txt
	npm ci

dev:
	npm run dev:stack

api:
	python -m uvicorn services.api.app.main:app --host 127.0.0.1 --port 8000

web:
	npm run dev

test:
	python -m pytest

build:
	npm run build

e2e:
	npm run test:e2e

compose-up:
	docker compose up --build

compose-down:
	docker compose down
