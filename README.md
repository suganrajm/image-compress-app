# 🧠 AI-Based Image Compression using Deep Autoencoders

> Final Year Project – Department of ECE, PSNACET  
> Guided by **Dr. S. Arunkumar**, Assistant Professor

---

## 👥 Team Members

| Roll No | Name |
|---|---|
| 92132215205 | Suganraj M |
| 92132215217 | Thivahar S |
| 92132215197 | Sri Ram Pandi S |
| 92132215196 | Sriram P |

---

## 📌 Project Overview

An adaptive AI-based image compression system that:

- Dynamically selects compression level based on **Shannon entropy** of the image
- Uses a **Convolutional Autoencoder** (encoder + decoder) implemented in TensorFlow
- Evaluates quality with **PSNR, SSIM, MSE, and Compression Ratio**
- Provides a **React.js web interface** for real-time image upload and compression
- Allows **on-the-fly training** on uploaded images (20 epochs)

---

## 🏗 Architecture

```
Image Upload
    ↓
Preprocessing (resize to 128×128, normalize to [0,1])
    ↓
Entropy Calculation (Shannon entropy)
    ↓
Adaptive Level Selection:
    entropy < 4.0  → LOW   (latent_dim = 64)
    entropy < 6.0  → MED   (latent_dim = 128)
    entropy ≥ 6.0  → HIGH  (latent_dim = 256)
    ↓
Convolutional Encoder
    Conv2D(32) → Conv2D(64) → Conv2D(128) → Flatten → Dense(512) → Dense(latent_dim)
    ↓
Latent Representation (compressed)
    ↓
Convolutional Decoder
    Dense(512) → Dense(16×16×128) → Reshape → ConvTranspose×3 → Output
    ↓
Reconstructed Image
    ↓
Performance Metrics (PSNR / SSIM / MSE / CR)
```

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Deep Learning | TensorFlow 2.15 / Keras |
| Image Processing | NumPy, OpenCV, Pillow |
| Entropy / Metrics | SciPy, scikit-image |
| Backend API | Flask + Flask-CORS |
| Frontend | React 18 + Vite |
| Styling | Custom CSS (no framework) |

---

## 🚀 Quick Start

### Prerequisites
- Python 3.9+ with pip
- Node.js 18+ with npm

### 1. Clone / Extract the project
```bash
cd image-compressor
```

### 2. Start everything at once
```bash
chmod +x start.sh
./start.sh
```

This will:
1. Create a Python virtual environment
2. Install all Python dependencies
3. Start Flask backend on **http://localhost:5000**
4. Install Node dependencies
5. Start React dev server on **http://localhost:3000**

### 3. Open in browser
```
http://localhost:3000
```

---

## 🔧 Manual Setup (if start.sh doesn't work)

### Backend
```bash
cd backend
python3 -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

### Frontend (in a new terminal)
```bash
cd frontend
npm install
npm run dev
```

---

## 📡 API Endpoints

### `GET /api/health`
Returns model status.

### `POST /api/compress`
Compresses an uploaded image.

**Request:** `multipart/form-data` with `image` field  
**Response:**
```json
{
  "original_image": "<base64 PNG>",
  "compressed_image": "<base64 PNG>",
  "metrics": {
    "psnr": 28.45,
    "ssim": 0.8821,
    "mse": 0.000912,
    "compression_ratio": 12.4,
    "entropy": 5.21,
    "latent_dim": 128,
    "compression_level": "medium",
    "original_size_kb": 87.3,
    "latent_size_kb": 1.0,
    "compress_time_ms": 34.2
  }
}
```

### `POST /api/train`
Trains the autoencoder on the uploaded image for 20 epochs.

**Request:** `multipart/form-data` with `image` field  
**Response:**
```json
{
  "loss": 0.012345,
  "history": [0.09, 0.07, ...],
  "level": "medium"
}
```

---

## 📊 Performance Metrics Explained

| Metric | Description | Good Value |
|---|---|---|
| PSNR | Peak Signal-to-Noise Ratio (higher = better quality) | > 25 dB |
| SSIM | Structural Similarity Index (1 = perfect) | > 0.7 |
| MSE | Mean Squared Error (lower = less distortion) | < 0.01 |
| CR | Compression Ratio (original / latent bytes) | > 5× |

---

## 📁 Project Structure

```
image-compressor/
├── backend/
│   ├── app.py              # Flask API + TensorFlow autoencoder
│   └── requirements.txt    # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Main React component
│   │   ├── index.css       # Styles
│   │   └── main.jsx        # React entry point
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── start.sh                # One-command startup
└── README.md
```

---

## 📚 References

1. Minnen, D., Ballé, J., and Toderici, G., *"Joint Autoregressive and Hierarchical Priors for Learned Image Compression,"* NeurIPS, 2018.
2. Theis, L., Shi, W., Cunningham, A., and Huszár, F., *"Lossy Image Compression with Compressive Autoencoders,"* ICLR, 2017.
3. Mentzer, F. et al., *"Conditional Probability Models for Deep Image Compression,"* CVPR, 2018.
4. Agustsson, E., and Theis, L., *"Universally Quantized Neural Compression,"* NeurIPS, 2020.

---

*Built with TensorFlow, Flask, and React · PSNACET ECE Department · 2025*
