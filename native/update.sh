#!/usr/bin/env bash
# Runs in a private temporary directory. Replace the installed executable only
# after the candidate passes its own offline launch check.
set -euo pipefail
repo=simonmcschubert/thornkeep
channel=$1
running=$2
current=$3
app=$4
need() {
  for command in "$@"; do
    command -v "$command" >/dev/null || { echo "Missing $command. See Linux setup in the README."; exit 1; }
  done
}
same_version() {
  if [[ $running == "$1" && -x $current ]] && cmp -s "$current" "$app"; then
    echo "Already up to date ($running)."
    exit 0
  fi
}
case "$channel" in
  stable)
    need curl jq sha256sum
    fetch=(curl --proto '=https' --proto-redir '=https' -fsSL --max-time 60)
    "${fetch[@]}" "https://api.github.com/repos/$repo/releases/latest" -o release.json
    tag=$(jq -er '.tag_name' release.json)
    [[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
    digest=$(jq -r '.assets[] | select(.name == "Thornkeep-linux-x86_64") | .digest' release.json)
    [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "No stable Linux build is available yet."; exit 1; }
    if [[ -x $current ]] && echo "${digest#sha256:}  $current" | sha256sum --check --status; then
      same_version "$tag"
    fi
    "${fetch[@]}" "https://github.com/$repo/releases/download/$tag/Thornkeep-linux-x86_64" -o Thornkeep
    echo "${digest#sha256:}  Thornkeep" | sha256sum --check --status
    chmod u+x Thornkeep
    ;;
  experimental)
    need git qmake6 make g++
    export GIT_TERMINAL_PROMPT=0
    git clone -q --single-branch --depth 1 --branch main "https://github.com/$repo.git" source
    revision=$(git -C source rev-parse --short=12 HEAD)
    same_version "$revision"
    qmake6 source/native/Thornkeep.pro "REVISION=$revision" >/dev/null
    make -s -j2 >/dev/null
    ;;
  *) exit 1 ;;
esac
./Thornkeep --self-test >/dev/null
./Thornkeep --install >/dev/null
echo installed
