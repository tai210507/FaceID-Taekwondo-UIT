#!/bin/sh
# Installs the Taekwondo UIT Face ID desktop app on macOS or Linux.
#
#   curl -fsSL https://faceid.tku.io.vn/install.sh | sh
#
# Environment:
#   FACEID_CHANNEL  stable (default) or canary
set -eu

base_url="https://faceid.tku.io.vn"

fail() {
  printf 'faceid install: %s\n' "$1" >&2
  exit 1
}

# Downloads $base_url/$folder/$1 to $tmp/$1.
download() {
  printf 'Downloading %s\n' "$1"
  if command -v curl > /dev/null; then
    curl -fL --progress-bar "$base_url/$folder/$1" -o "$tmp/$1"
  elif command -v wget > /dev/null; then
    wget -q --show-progress "$base_url/$folder/$1" -O "$tmp/$1"
  else
    fail "needs curl or wget"
  fi
}

# Removes both channels of the Electrobun app that 0.1.3 and earlier installed. It never sees an Electron update,
# serves on the same port, and its menu entry has this app's name.
remove_electrobun() {
  if [ "$(uname -s)" = Darwin ]; then
    for bundle in "Taekwondo UIT Face ID.app" "Taekwondo UIT Face ID-canary.app"; do
      for dir in /Applications "$HOME/Applications"; do
        # Electron names the executable after the product, so only an Electrobun bundle runs a launcher.
        [ -f "$dir/$bundle/Contents/MacOS/launcher" ] || continue
        pkill -f "$dir/$bundle/" 2> /dev/null || true
        rm -rf "$dir/$bundle"
        printf 'Removed the old version at %s\n' "$dir/$bundle"
      done
    done
    data="$HOME/Library/Application Support/vn.taekwondouit.faceid"
    rm -rf "$data/stable" "$data/canary"
  else
    data="${XDG_DATA_HOME:-$HOME/.local/share}/vn.taekwondouit.faceid"
    for channel in stable canary; do
      [ -d "$data/$channel" ] || continue
      pkill -f "$data/$channel/" 2> /dev/null || true
      # Also removes its menu entry and its data under ~/.cache and ~/.local/state.
      "$data/$channel/uninstall" --quiet < /dev/null > /dev/null 2>&1 || true
      rm -rf "${data:?}/$channel"
      printf 'Removed the old version at %s\n' "$data/$channel"
    done
  fi
  # Development runs keep their own folder here.
  rmdir "$data" 2> /dev/null || true
}

# The whole script is parsed before main runs, so an installer that reads stdin cannot eat the rest of `curl | sh`.
main() {
  case "${FACEID_CHANNEL:-stable}" in
    stable) folder=stable suffix= name="Taekwondo UIT Face ID" ;;
    canary | nightly) folder=canary suffix=-canary name="Taekwondo UIT Face ID (Canary)" ;;
    *) fail "FACEID_CHANNEL must be stable or canary, not \"$FACEID_CHANNEL\"" ;;
  esac

  case "$(uname -m)" in
    x86_64 | amd64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) fail "unsupported CPU $(uname -m)" ;;
  esac

  case "$(uname -s)" in
    Darwin) file="macos-$arch-TaekwondoUITFaceID$suffix.dmg" ;;
    Linux) file="linux-$arch-TaekwondoUITFaceID$suffix.AppImage" ;;
    *) fail "unsupported OS $(uname -s). On Windows, run: irm $base_url/install.ps1 | iex" ;;
  esac

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT

  if ! download "$file"; then
    # shortcut: this script goes live before the channel has an AppImage, so until then Linux gets the last
    # Electrobun installer. Remove once both channels have published an Electron release.
    [ "$(uname -s)" = Linux ] || fail "download failed"
    file="linux-$arch-TaekwondoUITFaceID$suffix-Setup.tar.gz"
    download "$file" || fail "download failed"
    tar -xzf "$tmp/$file" -C "$tmp"
    "$tmp/installer"
    return
  fi

  remove_electrobun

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
    # The app updates the AppImage in place, so it lives at one fixed path.
    dest="${XDG_DATA_HOME:-$HOME/.local/share}/faceid"
    apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
    mkdir -p "$dest" "$apps"
    app="$dest/TaekwondoUITFaceID$suffix.AppImage"
    install -m 755 "$tmp/$file" "$app"
    # Launchers show the entry's icon, which the AppImage carries inside. Extracting it needs no FUSE.
    inner="usr/share/icons/hicolor/256x256/apps/faceid$suffix.png"
    icon="$dest/faceid$suffix.png"
    (cd "$tmp" && "$app" --appimage-extract "$inner" > /dev/null 2>&1) && install -m 644 "$tmp/squashfs-root/$inner" "$icon" || icon=
    {
      printf '[Desktop Entry]\nType=Application\nName=%s\n' "$name"
      printf 'Comment=Face ID attendance for the Taekwondo UIT club.\nExec="%s"\n' "$app"
      [ -z "$icon" ] || printf 'Icon=%s\n' "$icon"
      # Matches the window's class, so the dock groups the running app under this entry.
      printf 'StartupWMClass=%s\nTerminal=false\nCategories=Office;\n' "$name"
    } > "$apps/faceid$suffix.desktop"
    printf 'Installed %s\n' "$app"
    # AppImages mount through FUSE 2, which recent Ubuntu releases leave out.
    # ldconfig sits in /sbin, which is not on every user's PATH.
    { ldconfig -p || /sbin/ldconfig -p; } 2> /dev/null | grep -q libfuse.so.2 || printf 'If the app does not start, install FUSE 2: sudo apt install libfuse2t64\n'
    # nohup keeps the app running once this terminal closes.
    nohup "$app" > /dev/null 2>&1 &
  fi
}

main "$@"
