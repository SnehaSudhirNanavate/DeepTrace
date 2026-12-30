# DEEPTRACE AI

**Multimodal Deepfake Detection & Digital Forensic Screening Using Audio and Video Analysis**

> *"Uncovering the Truth Behind Every Frame."*

DeepTrace AI is an academic mini-project web application designed for transparent, reproducible multimedia forensic screening. It analyzes uploaded videos (and live webcam/microphone streams) using pretrained facial landmark tracking, signal-processing audio forensics, lip-sync cross-correlation, visual consistency inspection, SQLite history storage, and downloadable ReportLab PDF reports.

> **Disclaimer:** DeepTrace AI provides automated multimedia forensic screening indicators. Results are **not definitive proof** of authenticity or manipulation and should be interpreted with additional verification. Synchronization mismatches can also occur due to dubbing, editing, latency, compression, or recording conditions.

---

## Project Structure

```
deeptrace ai/
├── backend/
│   ├── main.py                # FastAPI server & REST endpoints
│   ├── video_processor.py     # OpenCV frame sampling + FFmpeg audio extraction
│   ├── audio_processor.py     # Librosa waveform, RMS, VAD, spectrogram analysis
│   ├── face_detector.py       # MediaPipe Face Mesh (478 landmarks) & MAR/EAR
│   ├── lipsync_detector.py    # Cross-correlation & sliding-window sync analysis
│   ├── visual_analyzer.py     # Frame diff, sharpness contrast, jitter & keyframes
│   ├── report_generator.py    # ReportLab PDF forensic screening report
│   ├── database.py            # SQLite storage & real dashboard aggregations
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/        # Navbar, Sidebar, VideoUploader, LipSyncGraph, AudioWaveform, WebcamView, ResultCard, ReportButton, AnalysisCard, Logo
│   │   ├── pages/             # Landing, Dashboard, VideoAnalysis, LiveDetection, History, About
│   │   ├── hooks/useWebcam.js # MediaDevices API + Web Audio API rolling sync monitor
│   │   ├── services/api.js    # Backend REST client
│   │   └── utils/helpers.js
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## Setup & Installation

### 1. Backend (Python 3.10–3.12)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

> **Note on FFmpeg:** `imageio-ffmpeg` is included in `requirements.txt` and automatically provides a bundled FFmpeg binary if FFmpeg is not installed on your system `PATH`.

### 2. Frontend (Node.js 18+)

```powershell
cd frontend
npm install
```

---

## Running the Application

Open **two terminals**:

**Terminal 1 — FastAPI Backend (Port `8000`)**
```powershell
cd backend
.\venv\Scripts\uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

**Terminal 2 — React + Vite Frontend (Port `5173`)**
```powershell
cd frontend
npm run dev
```

Then open **http://localhost:5173** in your browser.  
Interactive API documentation is available at **http://localhost:8000/docs**.

---

## Required Ports

| Service | Port | URL |
|---|---|---|
| React + Vite Frontend | `5173` | http://localhost:5173 |
| FastAPI Backend | `8000` | http://localhost:8000 |

---

## API Endpoints

- `GET /api/health` — Backend health & module capability check
- `POST /api/analyze-video` — Full multimodal video screening (frames, audio, face mesh, lip-sync, visual, SQLite)
- `POST /api/analyze-audio` — Standalone audio signal & spectrogram analysis
- `POST /api/detect-lipsync` — Focused lip-sync synchronization detection
- `POST /api/analyze-live-frame` — Single-frame MediaPipe Face Mesh detector for Live Detection
- `GET /api/history` — Stored analyses + real SQLite dashboard statistics
- `GET /api/history/{analysis_id}` — Retrieve full stored analysis result
- `DELETE /api/history/{analysis_id}` — Delete stored record & cached screenshots
- `GET /api/report/{analysis_id}` — Download generated ReportLab PDF report

---

## Deployment Guide

### Option A: Render (Backend) + Vercel (Frontend) — Recommended

1. **Push the project to GitHub** (`.gitignore` already excludes `venv/`, `node_modules/`, `dist/`, and local `data/`).
2. **Deploy Backend on Render:**
   - Go to https://render.com → **New** → **Blueprint** (auto-detects `render.yaml`) OR **New Web Service** with Root Directory `backend`, Runtime **Docker** (uses `backend/Dockerfile`).
   - Health check path: `/api/health`.
   - Copy your deployed backend URL (e.g., `https://deeptrace-backend.onrender.com`).
3. **Deploy Frontend on Vercel:**
   - Go to https://vercel.com → **Add New Project** → import your repo.
   - Set **Root Directory** to `frontend`.
   - Framework Preset: **Vite** (`npm run build`, output `dist`).
   - Add Environment Variable: `VITE_API_BASE_URL` = `https://deeptrace-backend.onrender.com` (no trailing slash).
   - Deploy! (`frontend/vercel.json` handles React Router SPA rewrites automatically.)
4. **Lock CORS on Backend:**
   - In Render Environment Variables, set `CORS_ORIGINS` to your Vercel URL (e.g., `https://your-app.vercel.app`).

### Option B: Netlify (Frontend)
- Import repo on Netlify with Base Directory `frontend`, Build Command `npm run build`, Publish Directory `dist`, and env var `VITE_API_BASE_URL`. `frontend/netlify.toml` handles SPA fallback automatically.

### Option C: Local Docker (Backend)
```bash
docker build -t deeptrace-backend ./backend
docker run -p 8000:8000 deeptrace-backend
```

---

## Optional Pretrained Models

No custom model training is required. By default:
- **MediaPipe Face Mesh** downloads/ships its lightweight landmark model automatically inside the `mediapipe` package.
- **SyncNet (Optional):** Not bundled by default. If you place a compatible checkpoint at `backend/models/syncnet_v2.model`, the status flag in `/api/health` detects it; otherwise, DeepTrace AI honestly runs its lightweight **MediaPipe MAR vs. Librosa audio energy cross-correlation** pipeline.
- **Audio Anti-Spoofing Model (Optional):** Not bundled by default; audio screening uses Librosa spectral and energy signal analysis.

---

## Implemented Features & Honest Limitations

**Implemented:**
- End-to-end upload, preview, metadata extraction, and analysis for MP4, MOV, AVI, and WebM.
- FFmpeg audio extraction (mono 16 kHz PCM WAV) and OpenCV frame sampling.
- MediaPipe Face Mesh landmark tracking, Mouth Aspect Ratio (MAR), Eye Aspect Ratio (EAR) blink estimation, and detection failure tracking.
- Librosa audio waveform, short-time energy, RMS energy, adaptive speech activity detection (VAD), spectral centroid/rolloff/flatness, silence gaps, abrupt transitions, SNR proxy, and STFT spectrogram.
- Global cross-correlation across ±1.0s lags + 2.0s sliding-window lip-sync mismatch detection with clickable suspicious timestamps.
- Live webcam and microphone monitoring using browser MediaDevices & Web Audio APIs with real-time overlay and rolling synchronization graph.
- SQLite-backed detection history and real-data dashboard charts.
- Downloadable PDF forensic report via ReportLab with embedded charts, spectrogram, and annotated keyframes.

**Limitations:**
- Does not use a custom-trained deepfake neural network or default SyncNet checkpoint.
- Lip-sync mismatches can be caused by benign dubbing, voice-over editing, network latency, compression, or recording issues.
- High lip-sync correlation does not prove a video is authentic.
- Audio waveform and spectrogram features alone cannot conclusively prove synthetic or cloned speech.
- Frame differences, sharpness contrast, and landmark jitter can be triggered by lighting, focus changes, motion blur, or compression.
