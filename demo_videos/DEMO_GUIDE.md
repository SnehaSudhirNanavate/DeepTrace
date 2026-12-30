# DeepTrace — Verified Demo Media Guide

Ready-to-upload sample clips inside `demo_videos/` for demonstrating every outcome of DeepTrace to your project guide.

All results below were measured by running each file through DeepTrace's real backend pipeline (`MediaPipe Face Mesh` + `Librosa` + `FFmpeg` + cross-correlation).

## Source Attribution
- **Base talking-head video (`01_authentic_synced.mp4`):** 12-second excerpt (65–77 s) from `File:WIKITONGUES- William speaking English.webm` on Wikimedia Commons (CC BY-SA 4.0).
- **Alternate speech audio (`sample_audio_only.wav` and swapped into #3):** sample speech audio from `assets.sync.so/docs/example-audio.wav`.
- Variants #2–#5 were produced deterministically from #1 using FFmpeg so you can explain the exact manipulation applied to each test case.

---

## Verified Demo Suite

| File | What Was Done | Face | Lip-Sync | A/V Sync | Global `r` | Est. Lag | Suspicious Intervals | Result |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **`01_authentic_synced.mp4`** (0.29 MB) | Original naturally synced clip | 100.0% | **72.6%** | **81.8%** | +0.38 | −0.1 s | **0** | **LIKELY AUTHENTIC** |
| **`02_desync_delayed_audio.mp4`** (0.29 MB) | Audio delayed by +0.85 s via FFmpeg | 100.0% | 62.6% | 68.9% | +0.30 | −0.2 s | **2** | **SUSPICIOUS / POTENTIALLY MANIPULATED** |
| **`03_replaced_audio_mismatch.mp4`** (0.22 MB) | Replaced audio with a different speech track | 100.0% | 63.8% | 76.5% | +0.44 | +0.1 s | **1** | **INCONCLUSIVE** |
| **`04_muted_no_audio.mp4`** (0.17 MB) | Audio stream stripped (`-an`) | 100.0% | N/A | N/A | N/A | N/A | 0 | **INCONCLUSIVE** |
| **`05_spliced_audio_glitches.mp4`** (0.26 MB) | +0.65 s shift, two muted cutouts, loud gain burst | 100.0% | **5.0%** | **37.6%** | **−0.10** | +0.6 s | **2** | **SUSPICIOUS / POTENTIALLY MANIPULATED** |
| **`sample_audio_only.wav`** (2.74 MB) | Standalone audio file (use **Audio Only** tab) | — | — | — | — | — | — | Spectral & waveform inspection |

---

## Suggested Live Demo Order (5 Minutes)

1. **`01_authentic_synced.mp4`** — Shows 100% MediaPipe Face Mesh tracking, aligned MAR/RMS graph, spectrogram, annotated keyframes, and **`LIKELY AUTHENTIC`**.
2. **`05_spliced_audio_glitches.mp4`** — Sharp contrast: negative correlation (`r = −0.10`), lag shift (`+0.6 s`), 2 clickable suspicious intervals, and **`SUSPICIOUS / POTENTIALLY MANIPULATED`**. Click a suspicious timestamp to jump the video player right to it.
3. **`02_desync_delayed_audio.mp4`** — Subtle real-world lip-sync lag detection (`2` flagged segments).
4. **`03_replaced_audio_mismatch.mp4`** — Great talking point for limitations: shows **`INCONCLUSIVE`** when swapped speech happens to share similar pacing, proving honestly why lightweight correlation is a screening tool rather than definitive proof.
5. **`04_muted_no_audio.mp4`** — Shows graceful handling (`NOT AVAILABLE` instead of fabricated scores when audio is absent).
6. **Download PDF Report** on #1 or #5 to show the ReportLab export, then open **Overview** & **Case History** to confirm SQLite stats updated live.
7. Optional: Open **Live Monitor** and speak into your webcam/mic for a live demonstration.
