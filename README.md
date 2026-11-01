<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/graph.svg?title=TKU+Face+ID&subtitle=Face+ID+attendance+for+CLB+Taekwondo+UIT&logo=lu:ScanFace&width=1200&height=300&mode=dark" />
    <img width="100%" alt="TKU Face ID" src="https://shieldcn.dev/header/graph.svg?title=TKU+Face+ID&subtitle=Face+ID+attendance+for+CLB+Taekwondo+UIT&logo=lu:ScanFace&width=1200&height=300&mode=light" />
  </picture>
</p>

<div align="center">

[![React](https://shieldcn.dev/badge/React-087EA4.svg?logo=react&logoColor=white&variant=branded)](https://react.dev)
[![TanStack Router](https://shieldcn.dev/badge/TanStack_Router-0092B8.svg?logo=tanstack&logoColor=white&variant=branded)](https://tanstack.com/router)
[![Tailwind CSS](https://shieldcn.dev/badge/Tailwind_CSS-38BDF8.svg?logo=tailwindcss&logoColor=white&variant=branded)](https://tailwindcss.com)
[![shadcn/ui](https://shieldcn.dev/badge/shadcn%2Fui-000000.svg?logo=shadcnui&logoColor=white&variant=branded)](https://ui.shadcn.com)
[![Convex](https://shieldcn.dev/badge/Convex-EE342F.svg?logo=convex&logoColor=white&variant=branded)](https://convex.dev)
[![Electrobun](https://shieldcn.dev/badge/Electrobun-000000.svg?variant=branded)](https://electrobun.dev)

</div>

<p align="center">
  <a href="https://github.com/tai210507/FaceID-Taekwondo-UIT/releases"><strong>Download</strong></a>
  &nbsp;•&nbsp;
  <a href="./DEVELOPMENT.md"><strong>Local setup</strong></a>
</p>

---

## Overview

Face ID attendance for CLB Taekwondo UIT. A manager registers each member's face once. After that, a camera session recognizes members as they arrive and marks them present in the club's Google Sheet.

It runs in a browser and as a desktop app. It replaces the club's earlier Python app. [docs/migration-plan.md](docs/migration-plan.md) explains the decisions behind the port.

## Features

- Face detection and recognition run on the device. The backend stores face embeddings, never photos.
- Attendance goes straight into the club's existing Google Sheet.
- Managers register faces and manage members. Attendance staff only take attendance.
- Face IDs from the legacy app carry over without re-registering anyone.
- The interface is available in Vietnamese and English.

## Development

See [DEVELOPMENT.md](./DEVELOPMENT.md) for local setup, club deployment, testing, and releases.
