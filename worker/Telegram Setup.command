#!/bin/bash
set -eu
cd "$(dirname "$0")"
unset RYADOM_URL RYADOM_KEYS WHISPER_TINY
exec "$HOME/Downloads/voice-60-experiment/venv/bin/python" -E -s -B -u telegram_admin.py setup
