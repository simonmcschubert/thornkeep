#!/usr/bin/env bash
# Run against a built native executable. All launcher files stay in a disposable home.
set -euo pipefail
export BINARY=$(realpath "${1:?pass the path to Thornkeep}")
updater=$(realpath "$(dirname "$0")/../native/update.sh")
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
export HOME="$work" XDG_DATA_HOME="$work/data with spaces" XDG_CONFIG_HOME="$work/config"
target="$XDG_DATA_HOME/thornkeep/Thornkeep"
"$BINARY" --self-test
"$BINARY" --install
cmp "$target" "$BINARY"
test -x "$target"
test -s "$XDG_DATA_HOME/icons/hicolor/256x256/apps/thornkeep.png"
grep -Fx "Exec=\"$target\"" "$XDG_DATA_HOME/applications/thornkeep.desktop"
if command -v desktop-file-validate >/dev/null; then
  desktop-file-validate "$XDG_DATA_HOME/applications/thornkeep.desktop"
fi

# Feed the real updater a release response without depending on live GitHub.
mkdir bin
export PATH="$work/bin:$PATH"
cat > bin/curl <<'CURL'
#!/usr/bin/env bash
set -eu
case "$*" in
  *releases/latest*) printf '{"tag_name":"v9.9.9","assets":[{"name":"Thornkeep-linux-x86_64","digest":"sha256:%s"}]}' "$HASH" > release.json ;;
  */v9.9.9/Thornkeep-linux-x86_64*) cp "$BINARY" Thornkeep ;;
  *) exit 1 ;;
esac
CURL
chmod +x bin/curl
export HASH=$(printf '0%.0s' {1..64})
if bash "$updater" stable previous "$target" "$target"; then
  echo 'Invalid digest accepted' >&2
  exit 1
fi
cmp "$target" "$BINARY"
HASH=$(sha256sum "$BINARY" | cut -d' ' -f1)
bash "$updater" stable previous "$target" "$target" | grep -Fx installed
bash "$updater" stable v9.9.9 "$target" "$target" | grep -F 'Already up to date'
cmp "$target" "$BINARY"
test ! -e "$XDG_CONFIG_HOME/Thornkeep/Thornkeep.conf"

# Drive Settings → Update now in a private Wayland session. The replacement can
# open even if the original process crashes while finishing its last frame.
if [[ ${2:-} == --wayland ]]; then
  export XDG_RUNTIME_DIR="$work/runtime" QT_QPA_PLATFORM=wayland
  mkdir -m 700 "$XDG_RUNTIME_DIR"
  unset WAYLAND_DISPLAY WAYLAND_SOCKET
  WLR_BACKENDS=headless WLR_RENDERER=pixman timeout 15 cage -- bash -ec '
    "$XDG_DATA_HOME/thornkeep/Thornkeep" &
    original=$!
    wtype -s 1000 -k Down -k Down -k Return -s 300 -k Tab -k Left -k Return
    status=0
    wait "$original" || status=$?
    # Mute and quit the new game to confirm it accepts input.
    wtype -s 1000 -k m -k Up -k Return
    exit "$status"
  '
  grep -Fx sound=off "$XDG_CONFIG_HOME/Thornkeep/Thornkeep.conf"
fi
