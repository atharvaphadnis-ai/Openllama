# Third-party notices

OpenLlama depends on the following excellent open-source projects. This file
summarizes what is included and under which license. Full license texts are
reproduced where the component ships as a file inside this distribution.

## llama.cpp (bundled inference runtime)

- Version: **b12864** (reported by `llama-server --version` as
  `1.1.0-dev (build 12864, commit 2924a0e26)`)
- Source: https://github.com/ggml-org/llama.cpp
- License: **MIT License** (Copyright (c) 2013-2026 Georgi Marinov / ggml
  contributors). The distribution ships the prebuilt release archive
  `llama-b12864-bin-win-cpu-x64.zip`, which includes llama.cpp's own LICENSE
  file inside `runtime/`.
- The CPU build uses dispatching CPU kernels (`ggml-cpu-*.dll`) selected at
  runtime by CPU feature detection. No GPU backend is included in the CPU
  runtime; OpenLlama reports "CPU" unless a GPU backend is actually present.
- The Windows runtime also ships `libomp.dll` (LLVM OpenMP runtime, included
  because the release build links it for CPU parallelism); its license is
  provided as `runtime/LICENSE-LLVM-OpenMP`.

## Go modules

| Module | Used for | License |
|---|---|---|
| modernc.org/sqlite v1.63.0 | SQLite driver in pure Go (no CGO) | BSD-3-Clause ("The Sqlite Authors"); bundles SQLite (public domain) — see LICENSE-3RD-PARTY.md in the module |
| github.com/ledongthuc/pdf v0.3.0 | PDF text extraction | BSD-3-Clause (The Go Authors) |
| golang.org/x/sys | Process/syscall helpers | BSD-3-Clause (The Go Authors) |

## Frontend libraries (bundled in `web/assets/vendor/`)

| Library | Version | Used for | License |
|---|---|---|---|
| marked | 15.0.12 | Markdown rendering | MIT |
| DOMPurify | 3.5.0 | HTML sanitization | Apache-2.0 / MPL-2.0 |
| highlight.js | 11.x | Syntax highlighting | BSD-3-Clause |

## Fonts (bundled in `web/assets/fonts/`)

| Font | License |
|---|---|
| Inter (variable) | SIL Open Font License 1.1 |
| JetBrains Mono (variable) | SIL Open Font License 1.1 |

## Icons

Interface icons are hand-inlined Lucide-style SVG path data (ISC-licensed
upstream icon set, https://lucide.dev). No icon font is loaded.

## Trademarks

"OpenLlama" is a product name for this distribution. llama.cpp, GGUF and the
model providers named in the documentation are the property of their
respective owners.
