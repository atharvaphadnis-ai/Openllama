# Building and packaging OpenLlama (developer guide)

## Prerequisites

- **Go 1.24 or newer** — the build is pure Go (`CGO_ENABLED=0` works); SQLite
  is provided by `modernc.org/sqlite` so no C toolchain is required.
- **A llama.cpp runtime** for the target platform. OpenLlama pins release
  **b12864** (`llama-b12864-bin-win-cpu-x64.zip` for Windows,
  `llama-b12864-bin-ubuntu-x64.tar.gz` for Linux). Other builds from the same
  release page work as long as `llama-server` is included; GPU builds (CUDA,
  Vulkan, ROCm, SYCL) also work — drop their DLLs/shared libraries into
  `runtime/` and OpenLlama will detect and report the backend.

## Fetch dependencies

```bash
go mod tidy
```

## Build

```bash
# Linux / macOS
go build -o openllama ./cmd/openllama

# Windows (cross-compile from anywhere)
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -o openllama.exe ./cmd/openllama
```

The web UI is embedded via `go:embed all:web` — no build step for the
frontend, and no loose `web/` folder is required at runtime. If a `web/`
directory exists next to the executable (or in the working directory), its
files are served in place of the embedded ones.

## Assemble a distributable folder (Windows example)

```text
OpenLlama/
  openllama.exe                 <- built above
  runtime/
    llama-server.exe            <- from the llama.cpp release zip
    llama-server-impl.dll
    llama.dll  ggml.dll  ggml-base.dll  ggml-cpu-*.dll
    mtmd.dll  ggml-rpc.dll  libomp.dll  …  (all DLLs from the zip)
    LICENSE                     <- llama.cpp license from the zip
  web/                          (optional; overrides the embedded UI)
  data/                         created on first run (database lives here)
  models/                       (optional; --list-models scans this folder)
  README.md
  LICENSE
  THIRD_PARTY_NOTICES.md
```

The `data/` and `models/` folders do not need to exist in advance —
`--data-dir` is created on startup and `--list-models` explains when the
folder is missing. Do **not** bundle GGUF model weights; the user supplies
their own models.

Then archive:

```powershell
Compress-Archive -Path OpenLlama -DestinationPath OpenLlama-1.0.0-windows-x64.zip
```

## Verify a packaged build

```powershell
cd OpenLlama
.\openllama.exe --version
.\openllama.exe --list-models
.\openllama.exe --model path\to\small-test-model.gguf --verbose
```

`--verbose` prints GGUF metadata facts (file, version, data dir) and model
loading progress. If the runtime folder is misplaced the startup error names
the exact expected path (`runtime/llama-server.exe`).

## Test suites

Two Python suites run against a live server (they start nothing themselves —
launch OpenLlama first):

```bash
python scripts/test_api.py        # 60 checks
python scripts/test_lifecycle.py  # 26 checks (restart, Ctrl+C, ports, CLI, PDF)
```

`test_api.py` expects the server on `localhost:8000` with a small model
loaded (e.g. SmolLM2-135M-Instruct Q4_K_M, ~100 MB). `test_lifecycle.py`
spawns its own instances on ports 8017/8099 and manages their lifetime.

## Useful dev commands

```bash
# serve a custom frontend from disk (embedded copy overridden)
go build -o dev-server ./cmd/openllama && ./dev-server --model model.gguf --data-dir /tmp/oll-dev

# reload the model with new runtime settings after changing them in the UI
curl -X POST http://localhost:8000/api/model/reload
```
