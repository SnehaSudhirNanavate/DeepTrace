import io
import os
from datetime import datetime
from typing import Any, Dict, List, Optional

import os as _os
_os.environ.setdefault("MPLCONFIGDIR", _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "data", ".mplcache"))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from reportlab.graphics.shapes import Circle, Drawing, Line, Path, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY_DARK = colors.HexColor("#060b19")
NAVY_CARD = colors.HexColor("#0d162d")
CYAN = colors.HexColor("#06b6d4")
ELECTRIC = colors.HexColor("#22d3ee")
PURPLE = colors.HexColor("#8b5cf6")
SLATE_LIGHT = colors.HexColor("#e2e8f0")
SLATE_MUTED = colors.HexColor("#64748b")
SLATE_BORDER = colors.HexColor("#cbd5e1")
EMERALD = colors.HexColor("#059669")
ROSE = colors.HexColor("#e11d48")
AMBER = colors.HexColor("#d97706")


def _build_logo_drawing(width: float = 42, height: float = 34) -> Drawing:
    d = Drawing(width, height)
    # Eye outer almond path
    eye = Path(strokeColor=ELECTRIC, strokeWidth=2.0, fillColor=NAVY_CARD)
    eye.moveTo(4, height / 2)
    eye.curveTo(width * 0.25, height - 3, width * 0.75, height - 3, width - 4, height / 2)
    eye.curveTo(width * 0.75, 3, width * 0.25, 3, 4, height / 2)
    d.add(eye)
    # Iris & scanning pupil
    d.add(Circle(width / 2, height / 2, 7.5, strokeColor=CYAN, strokeWidth=1.5, fillColor=colors.HexColor("#0e1d3d")))
    d.add(Circle(width / 2, height / 2, 3.2, strokeColor=PURPLE, strokeWidth=1.0, fillColor=ELECTRIC))
    # Horizontal digital scan line
    d.add(Line(2, height / 2, width - 2, height / 2, strokeColor=colors.HexColor("#22d3ee"), strokeWidth=0.9))
    return d


def _render_lipsync_chart_png(lipsync: Dict[str, Any]) -> Optional[io.BytesIO]:
    timeline = lipsync.get("timeline") or []
    if len(timeline) < 3:
        return None
    try:
        ts = [p["t"] for p in timeline]
        mouth = [p["mouth"] for p in timeline]
        audio = [p["audio"] for p in timeline]

        fig, ax = plt.subplots(figsize=(7.2, 2.3), dpi=140)
        fig.patch.set_facecolor("#060b19")
        ax.set_facecolor("#0b1224")

        # Shade suspicious segments
        for seg in lipsync.get("suspicious_segments", []):
            ax.axvspan(seg["start"], seg["end"], color="#f43f5e", alpha=0.22, label="_nolegend_")

        ax.plot(ts, mouth, color="#22d3ee", linewidth=1.7, label="Mouth Activity (MAR)")
        ax.plot(ts, audio, color="#a78bfa", linewidth=1.5, linestyle="-", alpha=0.92, label="Audio Energy (RMS)")
        ax.set_ylim(-0.05, 1.08)
        ax.set_xlabel("Time (seconds)", color="#94a3b8", fontsize=8)
        ax.set_ylabel("Normalized Activity", color="#94a3b8", fontsize=8)
        ax.set_title("Lip-Sync Timeline — Mouth Movement vs. Audio Energy", color="#22d3ee", fontsize=9.5, fontweight="bold", pad=8)
        ax.tick_params(colors="#64748b", labelsize=7.5)
        ax.grid(color="#1e293b", linestyle="--", linewidth=0.5, alpha=0.8)
        for spine in ax.spines.values():
            spine.set_color("#1e293b")
        ax.legend(loc="upper right", frameon=True, facecolor="#0d162d", edgecolor="#1e293b", labelcolor="#e2e8f0", fontsize=7.5)

        plt.tight_layout()
        buf = io.BytesIO()
        fig.savefig(buf, format="png", facecolor=fig.get_facecolor(), bbox_inches="tight")
        plt.close(fig)
        buf.seek(0)
        return buf
    except Exception:
        plt.close("all")
        return None


def _fmt_score(val: Optional[float], suffix: str = "%") -> str:
    if val is None:
        return "NOT AVAILABLE"
    return f"{val:.1f}{suffix}"


def generate_pdf_report(analysis_record: Dict[str, Any]) -> bytes:
    """Builds a downloadable forensic screening PDF report using ReportLab."""
    result = analysis_record.get("result") or {}
    meta = result.get("metadata") or {}
    face = result.get("face_analysis") or {}
    audio = result.get("audio_analysis") or {}
    lipsync = result.get("lipsync_analysis") or {}
    visual = result.get("visual_analysis") or {}

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
        title=f"DeepTrace AI Report — {analysis_record.get('filename', 'Media')}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DTTitle",
        parent=styles["Heading1"],
        fontSize=19,
        textColor=colors.white,
        leading=22,
        spaceAfter=2,
    )
    tagline_style = ParagraphStyle(
        "DTTagline",
        parent=styles["Normal"],
        fontSize=8.5,
        textColor=ELECTRIC,
        leading=11,
    )
    h2_style = ParagraphStyle(
        "DTH2",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=NAVY_DARK,
        spaceBefore=12,
        spaceAfter=5,
        borderPadding=2,
    )
    body_style = ParagraphStyle(
        "DTBody",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#1e293b"),
        leading=13,
        spaceAfter=4,
    )
    small_style = ParagraphStyle(
        "DTSmall",
        parent=styles["Normal"],
        fontSize=8,
        textColor=colors.HexColor("#475569"),
        leading=11,
    )
    disclaimer_style = ParagraphStyle(
        "DTDisclaimer",
        parent=styles["Normal"],
        fontSize=8.5,
        textColor=colors.HexColor("#7f1d1d"),
        leading=12,
    )

    story: List[Any] = []

    # 1. Branded header banner
    header_table = Table(
        [[
            _build_logo_drawing(46, 36),
            [
                Paragraph("<b>DEEPTRACE AI</b>", title_style),
                Paragraph("Uncovering the Truth Behind Every Frame  |  Multimodal Forensic Screening Report", tagline_style),
            ],
        ]],
        colWidths=[0.85 * inch, 6.45 * inch],
    )
    header_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), NAVY_DARK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 14),
        ("RIGHTPADDING", (0, 0), (-1, -1), 14),
        ("TOPPADDING", (0, 0), (-1, -1), 12),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
        ("LINEBELOW", (0, 0), (-1, -1), 2.5, CYAN),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 10))

    # 2. Assessment Banner
    classification = analysis_record.get("overall_classification", "INCONCLUSIVE")
    if classification == "LIKELY AUTHENTIC":
        badge_bg, badge_fg = colors.HexColor("#ecfdf5"), EMERALD
    elif "SUSPICIOUS" in classification:
        badge_bg, badge_fg = colors.HexColor("#fff1f2"), ROSE
    else:
        badge_bg, badge_fg = colors.HexColor("#fffbeb"), AMBER

    assess_tbl = Table(
        [[
            Paragraph(f"<font size=8 color='#475569'>OVERALL FORENSIC SCREENING ASSESSMENT</font><br/>"
                      f"<font size=13 color='{badge_fg.hexval()}'><b>{classification}</b></font>", body_style),
            Paragraph(f"<font size=8 color='#475569'>Report ID:</font> <font size=8>{analysis_record.get('id', 'N/A')[:13]}</font><br/>"
                      f"<font size=8 color='#475569'>Generated:</font> <font size=8>{datetime.now().strftime('%Y-%m-%d %H:%M')}</font>", small_style),
        ]],
        colWidths=[4.9 * inch, 2.4 * inch],
    )
    assess_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), badge_bg),
        ("BOX", (0, 0), (-1, -1), 1.2, badge_fg),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    story.append(assess_tbl)
    story.append(Spacer(1, 6))

    # 2b. Separate Video, Audio, and Lip-Sync Screening Verdicts
    mv = result.get("media_verdicts") or {}
    if mv:
        v_d = mv.get("video") or {}
        a_d = mv.get("audio") or {}
        s_d = mv.get("lipsync") or {}
        mv_rows = [
            ["Video Verdict", "Audio Verdict", "Lip-Sync Check"],
            [
                f"{v_d.get('label', 'N/A')}" + (f" ({v_d['score']:.1f}%)" if v_d.get("score") is not None else ""),
                f"{a_d.get('label', 'N/A')}" + (f" ({a_d['score']:.1f}%)" if a_d.get("score") is not None else ""),
                f"{s_d.get('label', 'N/A')}" + (f" ({s_d['score']:.1f}%)" if s_d.get("score") is not None else ""),
            ],
            [
                Paragraph(str(v_d.get("reason", "")), small_style),
                Paragraph(str(a_d.get("reason", "")), small_style),
                Paragraph(str(s_d.get("reason", "")), small_style),
            ],
        ]
        mv_tbl = Table(mv_rows, colWidths=[2.43 * inch, 2.43 * inch, 2.44 * inch])
        mv_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 1), 8.2),
            ("GRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(mv_tbl)
    story.append(Spacer(1, 8))

    # 3. File Metadata
    story.append(Paragraph("1. Case & Media File Information", h2_style))
    file_size_mb = (analysis_record.get("file_size") or meta.get("file_size") or 0) / (1024 * 1024)
    duration_val = analysis_record.get("duration") or meta.get("duration") or 0
    meta_rows = [
        ["Filename", str(analysis_record.get("filename", "Unknown")), "Analysis Type", str(analysis_record.get("analysis_type", "video")).upper()],
        ["Analysis Date", str(analysis_record.get("created_at", ""))[:19].replace("T", " ") + " UTC", "File Size", f"{file_size_mb:.2f} MB"],
        ["Duration", f"{float(duration_val):.2f} s", "Resolution", str(meta.get("resolution", "N/A"))],
        ["Frame Rate", f"{meta.get('fps', 'N/A')} fps" if meta.get("fps") else "N/A", "Audio Codec", str(meta.get("audio_codec") or "None / N/A")],
        ["SHA-256 Digest", str((meta.get("file_sha256") or "N/A")[:32]) + ("…" if meta.get("file_sha256") else ""), "Engine Mode", "Signal Correlation v1"],
    ]
    meta_tbl = Table(meta_rows, colWidths=[1.35 * inch, 2.3 * inch, 1.35 * inch, 2.3 * inch])
    meta_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.2),
        ("GRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(meta_tbl)

    # 4. Individual Module Scores
    story.append(Paragraph("2. Multimodal Forensic Indicator Scores", h2_style))
    score_rows = [
        ["Module", "Computed Score", "Method Used", "Status / Notes"],
        [
            "Face Detection Coverage",
            _fmt_score(face.get("face_detection_rate")),
            str(face.get("method", "NOT AVAILABLE")),
            f"{face.get('frames_with_face', 0)}/{face.get('total_frames_analyzed', 0)} frames" if face.get("available") else "N/A",
        ],
        [
            "Lip-Sync Consistency",
            _fmt_score(lipsync.get("lip_sync_score")),
            "MAR vs RMS Correlation",
            f"r={lipsync.get('global_correlation'):.2f}" if lipsync.get("global_correlation") is not None else "NOT AVAILABLE",
        ],
        [
            "Audio-Video Synchronization",
            _fmt_score(lipsync.get("av_sync_score")),
            "Cross-Correlation Lag",
            f"lag={lipsync.get('best_lag_seconds'):+.2f}s" if lipsync.get("best_lag_seconds") is not None else "NOT AVAILABLE",
        ],
        [
            "Audio Signal Integrity",
            _fmt_score(audio.get("score")),
            "Librosa Spectral/RMS",
            f"SNR={audio.get('metrics', {}).get('snr_estimate_db', 'N/A')} dB" if audio.get("available") else "NOT AVAILABLE",
        ],
        [
            "Visual Frame Consistency",
            _fmt_score(visual.get("score")),
            "OpenCV + Landmark Jitter",
            f"{len(visual.get('anomalies', []))} note(s)" if visual.get("available") else "NOT AVAILABLE",
        ],
    ]
    score_tbl = Table(score_rows, colWidths=[2.0 * inch, 1.3 * inch, 1.85 * inch, 2.15 * inch])
    score_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY_DARK),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.2),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("GRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
        ("PADDING", (0, 0), (-1, -1), 6),
        ("ALIGN", (1, 1), (1, -1), "CENTER"),
    ]))
    story.append(score_tbl)

    # 2c. Multi-Detector Consensus Matrix (if available)
    detectors = result.get("detectors") or []
    if detectors:
        story.append(Spacer(1, 8))
        story.append(Paragraph("Multi-Detector Consensus Matrix", ParagraphStyle("DTSub", parent=styles["Heading3"], fontSize=9.5, textColor=NAVY_DARK, spaceAfter=4)))
        det_rows = [["Detector", "Modality", "Weight", "Status", "Finding"]]
        for d in detectors:
            det_rows.append([
                str(d.get("name", "")),
                str(d.get("modality", "")),
                str(d.get("weight", "")),
                str(d.get("status", "")).replace("_", " ").upper(),
                Paragraph(str(d.get("finding", "")), small_style),
            ])
        det_tbl = Table(det_rows, colWidths=[1.65 * inch, 0.85 * inch, 0.9 * inch, 1.0 * inch, 2.9 * inch])
        det_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY_CARD),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(det_tbl)

    # 5. Executive Summary & Lip-Sync Chart
    story.append(Paragraph("3. Executive Summary & Lip-Sync Visualization", h2_style))
    story.append(Paragraph(str(analysis_record.get("summary") or result.get("overall_summary") or "No summary available."), body_style))

    chart_buf = _render_lipsync_chart_png(lipsync)
    if chart_buf:
        story.append(Spacer(1, 4))
        story.append(Image(chart_buf, width=7.1 * inch, height=2.25 * inch))
        story.append(Paragraph("Figure 1: Normalized mouth movement activity (cyan) compared with audio RMS energy (purple). Shaded rose bands indicate potentially mismatched intervals.", small_style))

    # 6. Spectrogram if available
    spec_path = audio.get("spectrogram_path")
    if spec_path and os.path.isfile(spec_path):
        story.append(Spacer(1, 8))
        story.append(Image(spec_path, width=7.1 * inch, height=2.2 * inch))
        story.append(Paragraph("Figure 2: Audio log-magnitude spectrogram generated via Librosa STFT.", small_style))

    # 7. Suspicious / Analyzed Segment Timestamps (or Live Speech Transcript)
    transcript = result.get("transcript_entries") or []
    if analysis_record.get("analysis_type") == "live" and transcript:
        story.append(Paragraph("4. Live Speech Transcript & Token Summary", h2_style))
        style_stats = result.get("style_stats") or {}
        tok_rows = [[
            f"Words: {style_stats.get('wordCount', 0)}",
            f"Est. Tokens: {style_stats.get('estimatedTokens', 0)}",
            f"Sentences: {style_stats.get('sentenceCount', 0)}",
            f"WPM: {style_stats.get('wpm') or 'N/A'}",
        ]]
        tok_tbl = Table(tok_rows, colWidths=[1.8 * inch, 1.9 * inch, 1.8 * inch, 1.8 * inch])
        tok_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f1f0ec")),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("FONTSIZE", (0, 0), (-1, -1), 8.2),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(tok_tbl)
        story.append(Spacer(1, 5))
        for entry in transcript[:40]:
            story.append(Paragraph(f"<font color='#78746a'>[{entry.get('time', '')}]</font> {entry.get('text', '')}", body_style))
    else:
        story.append(Paragraph("4. Timeline & Suspicious Segment Breakdown", h2_style))
        segments = lipsync.get("segments") or []
        if segments:
            seg_rows = [["Time Interval", "Status", "Avg Corr (r)", "Interpretation"]]
            for seg in segments[:20]:
                seg_rows.append([
                    seg.get("range_label", ""),
                    seg.get("status", "").replace("_", " ").upper(),
                    f"{seg.get('avg_correlation', 0.0):.2f}",
                    seg.get("label", ""),
                ])
            seg_tbl = Table(seg_rows, colWidths=[1.2 * inch, 1.3 * inch, 0.9 * inch, 3.9 * inch])
            seg_tbl.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), NAVY_CARD),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.8),
                ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("PADDING", (0, 0), (-1, -1), 4.5),
                ("ALIGN", (2, 1), (2, -1), "CENTER"),
            ]))
            story.append(seg_tbl)
        else:
            story.append(Paragraph("No lip-sync timeline segments available for this analysis.", body_style))

    # 8. Annotated Keyframe Screenshots
    keyframes = [kf for kf in (visual.get("keyframes") or []) if kf.get("image_path") and os.path.isfile(kf["image_path"])]
    if keyframes:
        story.append(Paragraph("5. Selected Annotated Video Keyframes (MediaPipe Face Mesh)", h2_style))
        row_imgs = []
        row_caps = []
        grid_data = []
        for kf in keyframes[:6]:
            img = Image(kf["image_path"], width=2.25 * inch, height=1.32 * inch)
            row_imgs.append(img)
            cap_text = f"t={kf.get('timestamp', 0):.2f}s | {kf.get('label', 'SAMPLE')} | MAR={kf.get('mar') if kf.get('mar') is not None else 'N/A'}"
            row_caps.append(Paragraph(cap_text, small_style))
            if len(row_imgs) == 3:
                grid_data.append(row_imgs)
                grid_data.append(row_caps)
                row_imgs, row_caps = [], []
        if row_imgs:
            while len(row_imgs) < 3:
                row_imgs.append("")
                row_caps.append("")
            grid_data.append(row_imgs)
            grid_data.append(row_caps)
        kf_tbl = Table(grid_data, colWidths=[2.4 * inch, 2.4 * inch, 2.4 * inch])
        kf_tbl.setStyle(TableStyle([
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(kf_tbl)

    # 9. Technical Explanation & Limitations
    story.append(Paragraph("6. Technical Explanation & Methodology", h2_style))
    tech_notes = [
        f"<b>Facial Tracking:</b> {face.get('method', 'N/A')} — tracks facial oval, eyes, and inner/outer mouth contour to compute scale-invariant Mouth Aspect Ratio (MAR).",
        f"<b>Lip-Sync Analysis:</b> {lipsync.get('explanation', 'Not available.')} {lipsync.get('syncnet_note', '')}",
        f"<b>Audio Analysis:</b> {audio.get('summary', 'Not available.')}",
        f"<b>Visual Analysis:</b> {visual.get('summary', 'Not available.')}",
    ]
    for note in tech_notes:
        story.append(Paragraph(f"• {note}", body_style))

    story.append(Paragraph("7. Detection Limitations", h2_style))
    limitations = [
        "Synchronization mismatches can occur due to benign causes including dubbing, voice-over editing, network latency, compression, or recording conditions.",
        "Good lip-sync correlation does not prove a video is authentic; modern lip-sync synthesis tools can produce well-aligned outputs.",
        "Waveform, RMS energy, and spectrogram statistics alone cannot conclusively detect AI-generated or cloned speech.",
        "Facial landmark jitter or blur contrast may arise from low light, camera focus shifts, rapid motion, or occlusions.",
        "DeepTrace AI uses lightweight open-source libraries and pretrained landmark detectors without a custom-trained deepfake classifier.",
    ]
    for lim in limitations:
        story.append(Paragraph(f"• {lim}", small_style))

    # 10. Required Forensic Disclaimer Box
    story.append(Spacer(1, 10))
    story.append(HRFlowable(width="100%", thickness=0.8, color=SLATE_BORDER))
    story.append(Spacer(1, 6))
    disc_tbl = Table(
        [[Paragraph(
            "<b>IMPORTANT DISCLAIMER:</b> This report provides automated multimedia forensic screening indicators. "
            "Results are not definitive proof of authenticity or manipulation and should be interpreted with additional verification.",
            disclaimer_style,
        )]],
        colWidths=[7.3 * inch],
    )
    disc_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fef2f2")),
        ("BOX", (0, 0), (-1, -1), 1.0, ROSE),
        ("PADDING", (0, 0), (-1, -1), 9),
    ]))
    story.append(disc_tbl)

    doc.build(story)
    return buf.getvalue()
