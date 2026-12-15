#!/bin/bash
set -eu
cd "$(dirname "$0")"
exec "../.venv/bin/python" -E -s -B -u telegram_admin.py setup
