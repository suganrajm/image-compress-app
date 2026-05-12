#!/bin/bash
# ─── AutoEncoder Compress – Startup Script ───────────────────────────────────

set -e

echo ""
echo "  🧠 AutoEncoder Compress"
echo "  AI-Based Image Compression using Deep Autoencoders"
echo "  ─────────────────────────────────────────────────"
echo ""

# ── Backend Setup ────────────────────────────────────────────────────────────
echo "📦 Setting up Python backend..."
cd backend

if [ ! -d "venv" ]; then
  python3 -m venv venv
  echo "   Created virtual environment"
fi

source venv/bin/activate
pip install -r requirements.txt -q
echo "   ✓ Python dependencies installed"

echo "🚀 Starting Flask backend (port 5000)..."
python app.py &
BACKEND_PID=$!
echo "   ✓ Backend PID: $BACKEND_PID"

cd ..

# ── Frontend Setup ───────────────────────────────────────────────────────────
echo ""
echo "📦 Setting up React frontend..."
cd frontend

if [ ! -d "node_modules" ]; then
  npm install --silent
  echo "   ✓ Node dependencies installed"
fi

echo "🌐 Starting React frontend (port 3000)..."
npm run dev &
FRONTEND_PID=$!
echo "   ✓ Frontend PID: $FRONTEND_PID"

cd ..

echo ""
echo "  ✅ Application running!"
echo "  → Frontend:  http://localhost:3000"
echo "  → Backend:   http://localhost:5000"
echo ""
echo "  Press Ctrl+C to stop both servers"
echo ""

# Handle graceful shutdown
cleanup() {
  echo ""
  echo "Stopping servers..."
  kill $BACKEND_PID 2>/dev/null || true
  kill $FRONTEND_PID 2>/dev/null || true
  echo "Goodbye!"
  exit 0
}
trap cleanup INT TERM

wait
