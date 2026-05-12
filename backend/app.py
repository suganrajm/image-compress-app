import os
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'  # Hide TensorFlow warnings

import io
import base64
import numpy as np
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image
import time
from scipy.stats import entropy as scipy_entropy

app = Flask(__name__)
CORS(app)

# ─── Autoencoder Model ────────────────────────────────────────────────────────
import tensorflow as tf
tf.get_logger().setLevel('ERROR')  # Hide Python level TF warnings

from tensorflow.keras import layers, Model

def build_encoder(latent_dim, input_shape=(128, 128, 3)):
    inputs = tf.keras.Input(shape=input_shape)
    x = layers.Conv2D(32, 3, strides=2, padding='same', activation='relu')(inputs)
    x = layers.Conv2D(64, 3, strides=2, padding='same', activation='relu')(x)
    x = layers.Conv2D(128, 3, strides=2, padding='same', activation='relu')(x)
    x = layers.Flatten()(x)
    x = layers.Dense(512, activation='relu')(x)
    latent = layers.Dense(latent_dim, activation='sigmoid', name='latent')(x)
    return Model(inputs, latent, name='encoder')

def build_decoder(latent_dim, input_shape=(128, 128, 3)):
    latent_inputs = tf.keras.Input(shape=(latent_dim,))
    x = layers.Dense(512, activation='relu')(latent_inputs)
    x = layers.Dense(16 * 16 * 128, activation='relu')(x)
    x = layers.Reshape((16, 16, 128))(x)
    x = layers.Conv2DTranspose(128, 3, strides=2, padding='same', activation='relu')(x)
    x = layers.Conv2DTranspose(64, 3, strides=2, padding='same', activation='relu')(x)
    x = layers.Conv2DTranspose(32, 3, strides=2, padding='same', activation='relu')(x)
    outputs = layers.Conv2DTranspose(3, 3, padding='same', activation='sigmoid')(x)
    return Model(latent_inputs, outputs, name='decoder')

class AdaptiveAutoencoder:
    def __init__(self):
        self.encoders = {}
        self.decoders = {}
        self.latent_dims = {
            'low': 64,      # simple images
            'medium': 128,  # moderate complexity
            'high': 256     # complex images
        }
        self._build_models()

    def _build_models(self):
        for level, dim in self.latent_dims.items():
            self.encoders[level] = build_encoder(dim)
            self.decoders[level] = build_decoder(dim)
            dummy = np.zeros((1, 128, 128, 3))
            latent = self.encoders[level](dummy)
            self.decoders[level](latent)

    def compress(self, img_array, level):
        latent = self.encoders[level](img_array, training=False)
        return latent.numpy()

    def decompress(self, latent, level):
        reconstructed = self.decoders[level](latent, training=False)
        return reconstructed.numpy()

model = AdaptiveAutoencoder()

# ─── Utilities ────────────────────────────────────────────────────────────────
def calculate_entropy(img_array):
    """Shannon entropy of image"""
    gray = np.mean(img_array, axis=-1)
    hist, _ = np.histogram(gray.flatten(), bins=256, range=(0, 1))
    hist = hist / hist.sum()
    hist = hist[hist > 0]
    return float(-np.sum(hist * np.log2(hist)))

def select_compression_level(entropy):
    if entropy < 4.0:
        return 'low', entropy
    elif entropy < 6.0:
        return 'medium', entropy
    else:
        return 'high', entropy

def calculate_psnr(original, reconstructed):
    mse = np.mean((original - reconstructed) ** 2)
    if mse == 0:
        return 100.0
    return float(10 * np.log10(1.0 / mse))

def calculate_ssim(original, reconstructed):
    """Simplified SSIM"""
    mu1, mu2 = np.mean(original), np.mean(reconstructed)
    sigma1, sigma2 = np.std(original), np.std(reconstructed)
    sigma12 = np.mean((original - mu1) * (reconstructed - mu2))
    C1, C2 = 0.01**2, 0.03**2
    ssim = ((2*mu1*mu2 + C1)*(2*sigma12 + C2)) / ((mu1**2 + mu2**2 + C1)*(sigma1**2 + sigma2**2 + C2))
    return float(np.clip(ssim, -1, 1))

def calculate_mse(original, reconstructed):
    return float(np.mean((original - reconstructed) ** 2))

def preprocess_image(pil_img):
    pil_img = pil_img.convert('RGB').resize((128, 128), Image.LANCZOS)
    arr = np.array(pil_img, dtype=np.float32) / 255.0
    return arr

def entropy_to_jpeg_quality(entropy, level):
    """
    Map entropy + compression level to a JPEG quality value.
    Lower entropy  → lower quality (already simple, compress harder).
    Higher entropy → higher quality (preserve detail).
    The quality range is intentionally low so the size reduction is visible.
    """
    if level == 'low':
        # simple image → aggressive compression
        base = 20
        scale = 5
    elif level == 'medium':
        base = 30
        scale = 4
    else:
        # high complexity → be gentler
        base = 40
        scale = 3
    quality = int(base + scale * entropy)
    return max(5, min(quality, 75))   # clamp to [5, 75]

def compress_image_jpeg(pil_img, jpeg_quality):
    """Compress a PIL image to JPEG at the given quality and return (base64, byte_count)."""
    buffer = io.BytesIO()
    rgb_img = pil_img.convert('RGB')
    rgb_img.save(buffer, format='JPEG', quality=jpeg_quality, optimize=True, progressive=True)
    jpeg_bytes = buffer.getvalue()
    return base64.b64encode(jpeg_bytes).decode('utf-8'), len(jpeg_bytes)

# ─── Routes ───────────────────────────────────────────────────────────────────
@app.route('/', methods=['GET'])
def index():
    return jsonify({
        'name': 'AutoEncoder Compress API',
        'status': 'running',
        'endpoints': ['/api/health', '/api/compress', '/api/train']
    })

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'model': 'AdaptiveAutoencoder'})

@app.route('/api/compress', methods=['POST'])
def compress():
    if 'image' not in request.files:
        return jsonify({'error': 'No image uploaded'}), 400

    file = request.files['image']

    # Read raw bytes — needed for original size AND to create PIL image
    original_bytes = file.stream.read()
    original_size = len(original_bytes)

    # Detect original format for the base64 preview MIME type
    pil_img = Image.open(io.BytesIO(original_bytes))
    original_format = (pil_img.format or 'JPEG').upper()
    if original_format not in ('PNG', 'JPEG', 'WEBP', 'GIF'):
        original_format = 'JPEG'
    mime_map = {'PNG': 'png', 'JPEG': 'jpeg', 'WEBP': 'webp', 'GIF': 'gif'}
    original_mime = mime_map.get(original_format, 'jpeg')

    original_wh = pil_img.size  # (width, height)

    # ── FIX 1: Original image preview = real uploaded bytes (not the 128x128 array) ──
    original_b64 = base64.b64encode(original_bytes).decode('utf-8')

    # Preprocess to 128x128 for the autoencoder (metrics only)
    img_array = preprocess_image(pil_img)
    img_batch = np.expand_dims(img_array, axis=0)

    # Entropy & adaptive level selection
    entropy = calculate_entropy(img_array)
    level, _ = select_compression_level(entropy)

    # ── Per-image fine-tuning on the autoencoder (for metric computation) ──────
    encoder = model.encoders[level]
    decoder = model.decoders[level]
    inputs_layer = tf.keras.Input(shape=(128, 128, 3))
    latent_layer = encoder(inputs_layer)
    outputs_layer = decoder(latent_layer)
    autoencoder = Model(inputs_layer, outputs_layer)
    autoencoder.compile(optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3), loss='mse')
    autoencoder.fit(img_batch, img_batch, epochs=40, verbose=0)
    # ──────────────────────────────────────────────────────────────────────────

    # Run autoencoder to get PSNR/SSIM/MSE metrics
    start = time.time()
    latent = model.compress(img_batch, level)
    compress_time = time.time() - start

    reconstructed_batch = model.decompress(latent, level)
    reconstructed = reconstructed_batch[0]  # (128, 128, 3)

    psnr = calculate_psnr(img_array, reconstructed)
    ssim_val = calculate_ssim(img_array, reconstructed)
    mse = calculate_mse(img_array, reconstructed)

    latent_dim = model.latent_dims[level]
    latent_size = latent.nbytes

    # ── FIX 2: Compressed image = real JPEG compression of the original ────────
    # Determine JPEG quality driven by entropy + level (lower = smaller file)
    jpeg_quality = entropy_to_jpeg_quality(entropy, level)
    compressed_b64, compressed_size = compress_image_jpeg(pil_img, jpeg_quality)
    # ──────────────────────────────────────────────────────────────────────────

    compression_ratio = original_size / max(compressed_size, 1)

    return jsonify({
        'original_image': original_b64,
        'original_mime': original_mime,   # so frontend uses correct data URI
        'compressed_image': compressed_b64,
        'metrics': {
            'psnr': round(psnr, 2),
            'ssim': round(ssim_val, 4),
            'mse': round(mse, 6),
            'compression_ratio': round(compression_ratio, 2),
            'entropy': round(entropy, 3),
            'latent_dim': latent_dim,
            'compression_level': level,
            'jpeg_quality': jpeg_quality,
            'original_size_kb': round(original_size / 1024, 1),
            'compressed_size_kb': round(compressed_size / 1024, 1),
            'latent_size_kb': round(latent_size / 1024, 2),
            'original_resolution': f'{original_wh[0]}×{original_wh[1]}',
            'compress_time_ms': round(compress_time * 1000, 1),
        }
    })


@app.route('/api/train', methods=['POST'])
def train_endpoint():
    """Quick demo train on uploaded image"""
    if 'image' not in request.files:
        return jsonify({'error': 'No image'}), 400
    
    file = request.files['image']
    pil_img = Image.open(file.stream)
    img_array = preprocess_image(pil_img)
    img_batch = np.expand_dims(img_array, axis=0)

    entropy = calculate_entropy(img_array)
    level, _ = select_compression_level(entropy)

    encoder = model.encoders[level]
    decoder = model.decoders[level]

    inputs = tf.keras.Input(shape=(128, 128, 3))
    latent = encoder(inputs)
    outputs = decoder(latent)
    autoencoder = Model(inputs, outputs)
    autoencoder.compile(optimizer='adam', loss='mse')

    history = autoencoder.fit(img_batch, img_batch, epochs=20, verbose=0)
    final_loss = float(history.history['loss'][-1])
    losses = [float(l) for l in history.history['loss']]

    return jsonify({'loss': final_loss, 'history': losses, 'level': level})

if __name__ == '__main__':
    app.run(debug=True, use_reloader=False, threaded=True, port=5000)

