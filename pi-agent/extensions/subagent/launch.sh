#!/bin/bash
set -euo pipefail

SESSION_NAME="$1"
PROMPT_FILE="$2"
STDOUT_FILE="$3"
STDERR_FILE="$4"
EXITCODE_FILE="$5"
MODEL="$6"
TIMEOUT="${7:-1200}"
TMPDIR="/tmp/pi-subagent"

# Validate inputs
if [ -z "$SESSION_NAME" ] || [ -z "$PROMPT_FILE" ] || [ -z "$MODEL" ]; then
  echo "Usage: launch.sh <session_name> <prompt_file> <stdout_file> <stderr_file> <exitcode_file> <model> [timeout]" >&2
  exit 1
fi

# Check tmux
if ! command -v tmux &> /dev/null; then
  echo "tmux not installed. Install with: brew install tmux" >&2
  exit 2
fi

# Check if session already exists
if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "SESSION_EXISTS" >&2
  exit 3
fi

mkdir -p "$TMPDIR"

# Launch detached tmux session.
# bash -c positional args: $0=model, $1=promptFile, $2=stdoutFile, $3=stderrFile, $4=exitcodeFile
if ! tmux new-session -d -s "$SESSION_NAME" bash -c '
  pi -p --model "$0" --no-session --exclude-tools launch_subagent < "$1" > "$2" 2> "$3"
  echo $? > "$4"
' "$MODEL" "$PROMPT_FILE" "$STDOUT_FILE" "$STDERR_FILE" "$EXITCODE_FILE" 2>/dev/null; then
  echo "Failed to create tmux session" >&2
  exit 4
fi

# Poll until completion or timeout
ELAPSED=0
INTERVAL=2
while [ "$ELAPSED" -lt "$TIMEOUT" ]; do
  if ! tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
    exit 0
  fi
  sleep "$INTERVAL"
  ELAPSED=$((ELAPSED + INTERVAL))
done

# Timeout
tmux kill-session -t "$SESSION_NAME" 2>/dev/null || true
echo "TIMEOUT" > "$EXITCODE_FILE"
exit 5
