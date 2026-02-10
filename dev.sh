#!/bin/bash

echo "🚀 Starting MewTools in development mode..."
echo ""
echo "📦 This will:"
echo "  1. Load plugins from: $(pwd)/plugins"
echo "  2. Start Vite dev server on http://localhost:1420"
echo "  3. Launch Tauri window"
echo ""
echo "⌨️  Shortcuts (when app window is focused):"
echo "  - Cmd+K (Mac) / Alt+K (Win/Linux): Toggle launcher"
echo "  - Arrow keys: Navigate"
echo "  - Enter: Select plugin"
echo "  - Esc: Close"
echo ""
echo "💡 Tip: The app window stays on top for easy access!"
echo ""
echo "Starting..."
echo ""

pnpm tauri dev
