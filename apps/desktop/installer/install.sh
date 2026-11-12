#!/bin/sh
# Installs the Taekwondo UIT Face ID desktop app on macOS or Linux.
#
#   curl -fsSL https://faceid.tku.io.vn/install.sh | sh
#
# Environment:
#   FACEID_CHANNEL  stable (default) or nightly
set -eu

base_url="https://faceid.tku.io.vn"

fail() {
  printf 'faceid install: %s\n' "$1" >&2
  exit 1
}

# The whole script is parsed before main runs, so an installer that reads stdin cannot eat the rest of `curl | sh`.
main() {
  case "${FACEID_CHANNEL:-stable}" in
    stable) folder=stable suffix= ;;
    nightly) folder=canary suffix=-canary ;;
    *) fail "FACEID_CHANNEL must be stable or nightly, not \"$FACEID_CHANNEL\"" ;;
  esac

  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) fail "unsupported CPU $(uname -m)" ;;
  esac

  case "$(uname -s)" in
    Darwin) file="macos-$arch-TaekwondoUITFaceID$suffix.dmg" ;;
    Linux) file="linux-$arch-TaekwondoUITFaceID$suffix-Setup.tar.gz" ;;
    *) fail "unsupported OS $(uname -s). On Windows, run: irm $base_url/install.ps1 | iex" ;;
  esac

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT

  printf 'Downloading %s\n' "$file"
  if command -v curl > /dev/null; then
    curl -fL --progress-bar "$base_url/$folder/$file" -o "$tmp/$file" || fail "download failed"
  elif command -v wget > /dev/null; then
    wget -q --show-progress "$base_url/$folder/$file" -O "$tmp/$file" || fail "download failed"
  else
    fail "needs curl or wget"
  fi

  if [ "$(uname -s)" = Darwin ]; then
    hdiutil attach -nobrowse -quiet -mountpoint "$tmp/dmg" "$tmp/$file" || fail "could not open the disk image"
    app="$(find "$tmp/dmg" -maxdepth 1 -name '*.app' | head -n 1)"
    [ -n "$app" ] || { hdiutil detach -quiet "$tmp/dmg"; fail "no app in the disk image"; }
    dest=/Applications
    [ -w "$dest" ] || { dest="$HOME/Applications"; mkdir -p "$dest"; }
    target="$dest/$(basename "$app")"
    rm -rf "$target"
    ditto "$app" "$target"
    hdiutil detach -quiet "$tmp/dmg"
    printf 'Installed %s\n' "$target"
    open "$target"
  else
    tar -xzf "$tmp/$file" -C "$tmp"
    "$tmp/installer"
  fi
}

main "$@"
