.PHONY: help up down test build migrate seed clean

help:
	@echo "Proof of Spend - Development Commands"
	@echo ""
	@echo "  make up          - Start development server"
	@echo "  make down        - Stop development server"
	@echo "  make test        - Run tests"
	@echo "  make build       - Build TypeScript"
	@echo "  make migrate     - Run database migrations"
	@echo "  make seed        - Seed initial annotation tasks"
	@echo "  make clean       - Clean build artifacts and database"
	@echo ""

up:
	bun run dev

down:
	# Kill any bun processes (Ctrl+C in terminal)
	@echo "Press Ctrl+C in the development terminal to stop"

test:
	bun test

build:
	bun run build

migrate:
	bun run db:migrate

seed:
	bun run seed

clean:
	rm -rf dist/ build/ *.tsbuildinfo
	rm -f proof-of-spend.db
	@echo "Cleaned build artifacts and database"
