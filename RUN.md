## Backend
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

## Frontend
```powershell
cd frontend
npm run dev
```

## URLs
- Frontend: `http://localhost:3000`
- API Docs: `http://localhost:8000/docs`
- Health: `http://localhost:8000/api/health`

## First-Time Setup (Backend)
```powershell
cd backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.seed
```

## First-Time Setup (Frontend)
```powershell
cd frontend
Copy-Item .env.local.example .env.local
npm install
```

## Build / Lint (Frontend)
```powershell
cd frontend
npm run build
npm run start
npm run lint
```

## Docker (Backend)
```powershell
cd backend
docker build -t retentioniq-backend .
docker run -p 7860:7860 --env-file .env retentioniq-backend
```
