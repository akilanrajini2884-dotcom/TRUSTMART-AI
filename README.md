# TRUSTMARK AI

**Verify Authenticity. Detect Fraud. Build Digital Trust.**

TRUSTMARK AI is a production-ready full-stack monorepo for verifying physical product authenticity using 3D Digital Twin models and detecting tampered or duplicate certificates with AI-assisted forensics.

## Architecture

```text
trustmark-ai/
├── client/      # React + Vite + TypeScript + Tailwind CSS + Three.js (R3F) + Socket.io
├── server/      # Node.js + Express + TypeScript + Prisma ORM (PostgreSQL) + Socket.io
├── ai-engine/   # Python FastAPI forensics microservice (OpenCV, Pillow, Tesseract, Pyzbar)
├── package.json # Root orchestration scripts
└── README.md
```

### Client Routes
| Route | Description |
| --- | --- |
| `/` | Home & Pre-Purchase Scanner |
| `/verify/product` | 3D Product Verification Studio |
| `/verify/certificate` | Certificate Forensics & Bulk Check |
| `/issuer` | Trusted Issuer Portal |
| `/report/:id` | Verification Report & Evidence Pack |
| `/passport/:hash` | Public Digital Product Passport |

### Design System
- **Background:** `#050B0E` (Deep cyber-dark)
- **Primary Accents:** `#10B981`, `#34D399` (Emerald green)
- **Secondary Highlight:** `#06B6D4` (Cyber cyan)
- **Surfaces:** Glassmorphic cards with subtle glowing borders

## Prerequisites

- **Node.js** >= 20 and **npm** >= 10
- **PostgreSQL** >= 15 (for `server` persistence)
- **Python** >= 3.10 (for `ai-engine`)
- System binaries for `ai-engine` OCR/QR decoding:
  - `tesseract-ocr`
  - `zbar` (`libzbar0` on Debian/Ubuntu)

## Quick Start

### 1. Install Node.js dependencies
```bash
npm run install:all
```

### 2. Configure environment variables
Copy each `.env.example` to `.env` and adjust values for your environment:

```bash
# Client
cp client/.env.example client/.env

# Server
cp server/.env.example server/.env

# AI Engine
cp ai-engine/.env.example ai-engine/.env
```

On Windows PowerShell:
```powershell
Copy-Item client/.env.example client/.env
Copy-Item server/.env.example server/.env
Copy-Item ai-engine/.env.example ai-engine/.env
```

### 3. Generate Prisma client & run migrations
Ensure PostgreSQL is running and `server/.env` has a valid `DATABASE_URL`:
```bash
npm run prisma:generate
npm run prisma:migrate
```

> **Local Fallback Tip:** If you do not have PostgreSQL running locally during initial prototyping, see the fallback notes inside `server/.env.example`.

### 4. Set up Python AI Engine
```bash
cd ai-engine
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Or build and run via Docker (includes `tesseract-ocr` and `libzbar0`):
```bash
cd ai-engine
docker build -t trustmark-ai-engine .
docker run -p 8000:8000 --env-file .env trustmark-ai-engine
```

### 5. Run the platform in development
From the repository root:

```bash
# Run client + server concurrently
npm run dev

# Or run individually
npm run dev:client   # http://localhost:5173
npm run dev:server   # http://localhost:5000
npm run dev:ai       # http://localhost:8000
```

## Build & Verification

```bash
# Type-check both client and server
npm run typecheck

# Build production bundles for client and server
npm run build
```

## Health Endpoints

- **Server API:** `GET http://localhost:5000/api/health`
- **AI Engine:** `GET http://localhost:8000/health`
- **AI Engine Docs:** `GET http://localhost:8000/docs`
