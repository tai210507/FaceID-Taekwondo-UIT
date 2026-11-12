<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/graph.svg?title=TKU+Face+ID&subtitle=Face+ID+attendance+for+Taekwondo+UIT+club&logo=https%3A%2F%2Fassets.giabao.dev%2Ftku-face-id%2Flogo.png&width=1200&height=300&mode=dark" />
    <img width="100%" alt="TKU Face ID" src="https://shieldcn.dev/header/graph.svg?title=TKU+Face+ID&subtitle=Face+ID+attendance+for+Taekwondo+UIT+club&logo=https%3A%2F%2Fassets.giabao.dev%2Ftku-face-id%2Flogo.png&width=1200&height=300&mode=light" />
  </picture>
</p>

<div align="center">

[![React](https://shieldcn.dev/badge/React-087EA4.svg?size=xs&logo=react&logoColor=white&variant=branded)](https://react.dev)
[![TanStack Router](https://shieldcn.dev/badge/TanStack_Router-0092B8.svg?size=xs&logo=tanstack&logoColor=white&variant=branded)](https://tanstack.com/router)
[![Tailwind CSS](https://shieldcn.dev/badge/Tailwind_CSS-38BDF8.svg?size=xs&logo=tailwindcss&logoColor=white&variant=branded)](https://tailwindcss.com)
[![shadcn/ui](https://shieldcn.dev/badge/shadcn%2Fui-000000.svg?size=xs&logo=shadcnui&logoColor=white&variant=branded)](https://ui.shadcn.com)
[![Convex](https://shieldcn.dev/badge/Convex-EE342F.svg?size=xs&logo=convex&logoColor=white&variant=branded)](https://convex.dev)
[![Electrobun](https://assets.giabao.dev/badges/electrobun-badge.svg?t=1793589789)](https://electrobun.dev)

</div>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a>
  &nbsp;•&nbsp;
  <a href="./DEVELOPMENT.md"><strong>Local setup</strong></a>
</p>

---

## Overview

Face ID attendance for Taekwondo UIT club. A manager registers each member's face once. After that, a camera session recognizes members as they arrive and marks them present in the club's Google Sheet.

## Features

- Face detection and recognition run on the device. The backend stores face embeddings, never photos.
- Attendance goes straight into the club's existing Google Sheet.
- Managers register faces and manage members. Attendance staff only take attendance.
- Face IDs from the legacy app carry over without re-registering anyone.
- The interface is available in Vietnamese and English.

## Quick start

The app is available on Windows, macOS and Linux.

On macOS or Linux, run this in a terminal:

```bash
curl -fsSL https://faceid.tku.io.vn/install.sh | sh
```

On Windows, run this in PowerShell:

```powershell
irm https://faceid.tku.io.vn/install.ps1 | iex
```

The app updates itself after that. To install the nightly build instead, set `FACEID_CHANNEL=nightly` first.

- On macOS or Linux, that is `curl -fsSL https://faceid.tku.io.vn/install.sh | FACEID_CHANNEL=nightly sh`.
- In PowerShell, run `$env:FACEID_CHANNEL = 'nightly'` before the install command.

## Development

See [DEVELOPMENT.md](./DEVELOPMENT.md) for local setup, club deployment, testing, and releases.
