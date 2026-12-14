#!/bin/bash
# OctopusBrain: Launch Live Cognitive Telemetry Bridge & 3D Web Visualizer

# 1. Clean up any lingering processes on ports 8765 or 5173
lsof -ti:8765 | xargs kill -9 2>/dev/null
lsof -ti:5173 | xargs kill -9 2>/dev/null

echo "================================================================================"
echo "🐙 Starting OctopusBrain Live Cognitive Bridge & 3D Web Visualizer..."
echo "================================================================================"

# 2. Resolve Python interpreter with numpy and torch installed
PYTHON_BIN=""
for candidate in ".venv/bin/python" "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3" "/usr/local/bin/python3" "$(which python3 2>/dev/null)" "python3"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ] && "$candidate" -c "import numpy, torch" >/dev/null 2>&1; then
        PYTHON_BIN="$candidate"
        break
    fi
done

if [ -z "$PYTHON_BIN" ]; then
    echo "⚠️ Warning: Could not locate a Python environment with numpy and torch installed."
    echo "Defaulting to python3..."
    PYTHON_BIN="python3"
else
    echo "--> Using Python interpreter: $PYTHON_BIN"
fi

PYTHONPATH=. $PYTHON_BIN experiments/live_bridge.py &
BRIDGE_PID=$!

# 3. Clean exit trap: When user presses Ctrl+C, shut down the bridge cleanly
cleanup() {
    echo -e "\n--> Shutting down Live Cognitive Bridge (PID: $BRIDGE_PID)..."
    kill -9 $BRIDGE_PID 2>/dev/null
    exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# 4. Launch Vite 3D Visualizer in foreground
cd visualizer && npm run dev
