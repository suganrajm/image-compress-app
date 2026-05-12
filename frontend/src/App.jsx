import { useState, useCallback, useRef, useEffect } from "react";

function Lightbox({ src, mime, label, onClose }) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const posRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const onWheel = (e) => {
    e.preventDefault();
    setScale(s => Math.min(10, Math.max(0.5, s - e.deltaY * 0.001)));
  };

  const onMouseDown = (e) => {
    e.preventDefault();
    dragging.current = true;
    dragStart.current = { x: e.clientX - posRef.current.x, y: e.clientY - posRef.current.y };
  };
  const onMouseMove = (e) => {
    if (!dragging.current) return;
    const nx = e.clientX - dragStart.current.x;
    const ny = e.clientY - dragStart.current.y;
    posRef.current = { x: nx, y: ny };
    setPos({ x: nx, y: ny });
  };
  const onMouseUp = () => { dragging.current = false; };

  const reset = (e) => { e.stopPropagation(); setScale(1); setPos({ x: 0, y: 0 }); posRef.current = { x: 0, y: 0 }; };

  return (
    <div
      className="lightbox-overlay"
      onClick={onClose}
      onWheel={onWheel}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      <div className="lightbox-toolbar" onClick={e => e.stopPropagation()}>
        <span className="lightbox-label">{label}</span>
        <button className="lightbox-reset" onClick={reset}>↺ Reset Zoom</button>
        <button className="lightbox-close" onClick={onClose}>✕</button>
      </div>
      <div className="lightbox-hint">Scroll to zoom · Drag to pan · Esc to close</div>
      <img
        src={`data:image/${mime};base64,${src}`}
        alt={label}
        className="lightbox-img"
        style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, cursor: dragging.current ? 'grabbing' : 'grab' }}
        onClick={e => e.stopPropagation()}
        onMouseDown={onMouseDown}
        draggable={false}
      />
      <div className="lightbox-zoom-badge">{Math.round(scale * 100)}%</div>
    </div>
  );
}

const API_BASE = "http://localhost:5000/api";

function MetricCard({ label, value, unit, color, icon }) {
  return (
    <div className="metric-card" style={{ borderTop: `3px solid ${color}` }}>
      <span className="metric-icon">{icon}</span>
      <div className="metric-value">
        {value}
        {unit && <span className="metric-unit">{unit}</span>}
      </div>
      <div className="metric-label">{label}</div>
    </div>
  );
}

function LevelBadge({ level }) {
  const colors = { low: "#22c55e", medium: "#f59e0b", high: "#ef4444" };
  const labels = { low: "Low Complexity", medium: "Medium Complexity", high: "High Complexity" };
  return (
    <span className="level-badge" style={{ background: colors[level] + "22", color: colors[level], border: `1px solid ${colors[level]}` }}>
      ● {labels[level]}
    </span>
  );
}

function TrainingChart({ losses }) {
  if (!losses || losses.length === 0) return null;
  const max = Math.max(...losses);
  const min = Math.min(...losses);
  const range = max - min || 1;
  const w = 400, h = 120, pad = 20;
  const pts = losses.map((v, i) => {
    const x = pad + (i / (losses.length - 1)) * (w - 2 * pad);
    const y = h - pad - ((v - min) / range) * (h - 2 * pad);
    return `${x},${y}`;
  });
  return (
    <div className="chart-wrap">
      <div className="chart-title">Training Loss Curve</div>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%">
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <linearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polyline
          points={[...pts, `${w - pad},${h - pad}`, `${pad},${h - pad}`].join(" ")}
          fill="url(#fillGrad)"
          stroke="none"
        />
        <polyline
          points={pts.join(" ")}
          fill="none"
          stroke="url(#lineGrad)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {losses.map((v, i) => {
          if (i !== 0 && i !== losses.length - 1 && i % 5 !== 0) return null;
          const [x, y] = pts[i].split(",").map(Number);
          return <circle key={i} cx={x} cy={y} r="3" fill="#6366f1" />;
        })}
      </svg>
      <div className="chart-labels">
        <span>Epoch 1</span>
        <span>Final loss: {losses[losses.length - 1]?.toFixed(6)}</span>
        <span>Epoch {losses.length}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [dragging, setDragging] = useState(false);
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [training, setTraining] = useState(false);
  const [trainResult, setTrainResult] = useState(null);
  const [error, setError] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [dark, setDark] = useState(true);
  const fileRef = useRef();
  const fileCache = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const handleFile = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    fileCache.current = file;
    const reader = new FileReader();
    reader.onload = (e) => setImage(e.target.result);
    reader.readAsDataURL(file);
    setResult(null);
    setTrainResult(null);
    setError(null);
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }, []);

  const onDragOver = (e) => { e.preventDefault(); setDragging(true); };
  const onDragLeave = () => setDragging(false);

  const compress = async () => {
    if (!fileCache.current) return;
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("image", fileCache.current);
      const res = await fetch(`${API_BASE}/compress`, { method: "POST", body: form });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResult(data);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  };

  const train = async () => {
    if (!fileCache.current) return;
    setTraining(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("image", fileCache.current);
      const res = await fetch(`${API_BASE}/train`, { method: "POST", body: form });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setTrainResult(data);
    } catch (e) {
      setError(e.message);
    }
    setTraining(false);
  };

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="10" fill="url(#logoGrad)" />
            <path d="M10 26L18 10L26 26" stroke="white" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
            <path d="M13 21H23" stroke="white" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="10" r="2" fill="white" />
            <defs>
              <linearGradient id="logoGrad" x1="0" y1="0" x2="36" y2="36">
                <stop stopColor="#6366f1" />
                <stop offset="1" stopColor="#22d3ee" />
              </linearGradient>
            </defs>
          </svg>
          <div>
            <div className="logo-title">AutoEncoder Compress</div>
            <div className="logo-sub">Adaptive AI Image Compression</div>
          </div>
          <button
            className="theme-toggle"
            onClick={() => setDark(d => !d)}
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle theme"
          >
            {dark ? (
              // Sun icon
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              // Moon icon
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>
        <div className="header-tags">
          <span className="tag">TensorFlow</span>
          <span className="tag">Conv Autoencoder</span>
          <span className="tag">Entropy-Adaptive</span>
        </div>
      </header>

      <main className="main">
        <section className="upload-section">
          <div
            className={`dropzone ${dragging ? "dragging" : ""} ${image ? "has-image" : ""}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => !image && fileRef.current.click()}
          >
            {image ? (
              <div className="preview-wrap">
                <img src={image} alt="preview" className="preview-img" />
                <button className="change-btn" onClick={(e) => { e.stopPropagation(); fileRef.current.click(); }}>Change Image</button>
              </div>
            ) : (
              <div className="drop-content">
                <div className="drop-icon">
                  <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                    <circle cx="24" cy="24" r="24" fill="#6366f120" />
                    <path d="M16 30L24 22L32 30" stroke="#6366f1" strokeWidth="2.5" strokeLinejoin="round" />
                    <path d="M24 22V36" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
                    <rect x="14" y="14" width="20" height="2" rx="1" fill="#6366f1" />
                  </svg>
                </div>
                <p className="drop-text">Drop your image here</p>
                <p className="drop-sub">or click to browse · PNG, JPG, WEBP supported</p>
              </div>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />

          {image && (
            <div className="action-row">
              <button className="btn-primary" onClick={compress} disabled={loading || training}>
                {loading ? <><span className="spinner" /> Training &amp; Compressing (~15s)...</> : "⚡ Compress Image"}
              </button>
              <button className="btn-secondary" onClick={train} disabled={loading || training}>
                {training ? <><span className="spinner" /> Training...</> : "🧠 Train on Image (20 epochs)"}
              </button>
            </div>
          )}

          {error && <div className="error-box">⚠ {error}</div>}
        </section>

        {trainResult && (
          <section className="train-section">
            <h2 className="section-title">Training Results</h2>
            <div className="train-meta">
              <LevelBadge level={trainResult.level} />
              <span className="train-stat">Final Loss: <b>{trainResult.loss?.toFixed(6)}</b></span>
            </div>
            <TrainingChart losses={trainResult.history} />
          </section>
        )}

        {result && (
          <>
            <section className="results-section">
              <h2 className="section-title">Compression Results</h2>
              <div className="level-row">
                <span className="entropy-label">Entropy: <b>{result.metrics.entropy}</b> bits/pixel</span>
                <LevelBadge level={result.metrics.compression_level} />
              </div>
              <div className="metrics-grid">
                <MetricCard label="PSNR" value={result.metrics.psnr} unit=" dB" color="#6366f1" icon="📡" />
                <MetricCard label="SSIM" value={result.metrics.ssim} unit="" color="#22d3ee" icon="🔍" />
                <MetricCard label="MSE" value={result.metrics.mse} unit="" color="#f59e0b" icon="📉" />
                <MetricCard label="Compression Ratio" value={result.metrics.compression_ratio} unit="×" color="#22c55e" icon="🗜" />
                <MetricCard label="Original Size" value={result.metrics.original_size_kb} unit=" KB" color="#a78bfa" icon="📁" />
                <MetricCard label="Compressed Size" value={result.metrics.compressed_size_kb} unit=" KB" color="#f43f5e" icon="⚡" />
                <MetricCard label="Resolution" value={result.metrics.original_resolution} unit="" color="#fb923c" icon="🖼️" />
                <MetricCard label="Process Time" value={result.metrics.compress_time_ms} unit=" ms" color="#34d399" icon="⏱" />
                <MetricCard label="JPEG Quality" value={result.metrics.jpeg_quality} unit="" color="#818cf8" icon="🎨" />
              </div>
            </section>

            <section className="compare-section">
              <h2 className="section-title">Visual Comparison</h2>
              <p className="compare-hint">Click any image to view fullscreen &amp; zoom</p>
              <div className="compare-grid">
                <div className="compare-card">
                  <div className="compare-label original">Original</div>
                  <img
                    src={`data:image/${result.original_mime || 'jpeg'};base64,${result.original_image}`}
                    alt="original"
                    className="compare-img clickable-img"
                    onClick={() => setLightbox({ src: result.original_image, mime: result.original_mime || 'jpeg', label: 'Original Image' })}
                    title="Click to view fullscreen"
                  />
                  <div className="compare-size">{result.metrics.original_size_kb} KB</div>
                </div>
                <div className="compare-card">
                  <div className="compare-label reconstructed">AI Compressed</div>
                  <img
                    src={`data:image/jpeg;base64,${result.compressed_image}`}
                    alt="compressed"
                    className="compare-img clickable-img"
                    onClick={() => setLightbox({ src: result.compressed_image, mime: 'jpeg', label: 'AI Compressed Image' })}
                    title="Click to view fullscreen"
                  />
                  <div className="compare-size">{result.metrics.compressed_size_kb} KB · {result.metrics.compression_ratio}× smaller</div>
                </div>
              </div>
              <a
                href={`data:image/jpeg;base64,${result.compressed_image}`}
                download="compressed_output.jpg"
                className="download-btn"
              >
                ⬇ Download Compressed Image (.jpg)
              </a>
            </section>
          </>
        )}

        <section className="info-section">
          <h2 className="section-title">How It Works</h2>
          <div className="pipeline">
            {["Image Upload", "Preprocessing (128×128)", "Entropy Calculation", "Select Level (Low/Med/High)", "Adaptive Encoder", "Latent Space", "Decoder", "Upscale to Original", "JPEG Output + Metrics"].map((step, i) => (
              <div key={i} className="pipeline-step">
                <div className="step-num">{i + 1}</div>
                <div className="step-label">{step}</div>
                {i < 8 && <div className="step-arrow">→</div>}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>AI-Based Image Compression using Deep Autoencoders · PSNACET Final Year Project</p>
        <p className="footer-names">Suganraj M · Thivahar S · Sri Ram Pandi S · Sriram P · Guided by Dr. S. Arunkumar</p>
      </footer>

      {lightbox && (
        <Lightbox
          src={lightbox.src}
          mime={lightbox.mime}
          label={lightbox.label}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}