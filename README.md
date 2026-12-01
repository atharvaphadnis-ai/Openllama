# OpenLlama

**Local AI. Your hardware. Your models.**

OpenLlama is a self-hosted, local AI chat application. Run GGUF language models
directly from your terminal with a single executable — OpenLlama starts a local
web server, loads the model with its bundled llama.cpp runtime, opens a polished
chat interface at `http://localhost:8000`, and keeps every conversation private
on your machine.

No Python. No Node.js. No cloud. No telemetry. Your prompts never leave your
computer unless you explicitly turn on web search.

---

## Highlights

- **Single executable** — `openllama.exe` bundles the web UI and drives the
  bundled llama.cpp runtime. Nothing else to install.
- **Real local inference** — powered by llama.cpp (pinned build `b12864`) with
  CPU inference out of the box; GPU offloading is available when the runtime
  build supports it.
- **Polished chat UI** — dark & light themes, streaming responses, Markdown and
  syntax-highlighted code blocks, copy buttons, regenerate, edit-and-resend,
  stop generation, and a fully responsive layout with a mobile drawer.
- **Persistent history** — conversations, messages, pinned state and settings
  are stored in SQLite. Restart OpenLlama and everything is still there.
- **Attachments** — images for vision models (with automatic capability
  detection), plus PDF, Markdown and source-code documents that are converted
  to text and passed to the model as context.
- **Optional web search** — SearXNG, Brave Search API or Tavily. The local
  model always writes the answer; search results are only used as context and
  cited as sources.
- **Honest capability reporting** — model architecture, quantization, context
  length, backend and vision support are read from the actual GGUF file and the
  actual runtime. OpenLlama never claims features your hardware or build
  cannot deliver.

---

## Quick start (Windows)

1. Extract the `OpenLlama` folder anywhere.
2. Put a GGUF model file somewhere on disk, for example `models\qwen3.5.gguf`.
   OpenLlama does **not** download models — you bring your own `.gguf` files.
3. Run:

   ```powershell
   cd C:\path\to\OpenLlama
   .\openllama.exe --model qwen3.5.gguf
   ```

4. Your browser opens at `http://localhost:8000`. Chat.
5. Press `Ctrl+C` in the terminal to stop. OpenLlama shuts down the model and
   saves everything.

Relative model paths resolve against the **current working directory**, so
`--model qwen3.5.gguf` works from any folder that contains the model.

### Example session

```text
OpenLlama
Local AI. Your hardware. Your models.

Loading model: qwen3.5.gguf
Initializing llama.cpp runtime...

Model loaded successfully.

Model:        Qwen3.5 7B
Size:         4.4 GB
Architecture: qwen2
Quantization: Q4_K_M
Context:      4096 (model supports 32768)
Backend:      CPU
Multimodal:   text only

Server running at http://localhost:8000

Press Ctrl+C to stop OpenLlama.
```

---

## Command-line reference

```text
openllama.exe --help
openllama.exe --version
openllama.exe --server --model qwen3.5.gguf
openllama.exe --model qwen3.5.gguf
openllama.exe --model qwen3.5.gguf --port 8080
openllama.exe --model qwen3.5.gguf --host 127.0.0.1
openllama.exe --model qwen3.5.gguf --no-browser
openllama.exe --list-models
openllama.exe --model qwen3.5.gguf --web-search
```

| Flag | Default | Description |
|---|---|---|
| `--model PATH` | — | GGUF model file (relative or absolute path) |
| `--server` | on | Start server mode (default when a model is given) |
| `--port N` | `8000` | HTTP port for the local server |
| `--host ADDR` | `127.0.0.1` | Bind address (keep loopback unless you understand the risk) |
| `--no-browser` | off | Do not open the browser automatically |
| `--list-models` | — | List `.gguf` files found in `--models-dir` and exit |
| `--models-dir DIR` | `models` | Directory scanned by `--list-models` |
| `--web-search` | off | Enable the web-search toggle by default |
| `--mmproj PATH` | — | Multimodal projector for vision models |
| `--ctx-size N` | `4096` | Context window (tokens); also settable in Settings |
| `--threads N` | auto | CPU threads |
| `--n-gpu-layers N` | `0` | GPU layers (needs a GPU-enabled runtime build) |
| `--batch-size N` | auto | Logical batch size |
| `--data-dir DIR` | `data` | Database, settings, attachments, runtime log |
| `--load-timeout S` | `600` | Seconds to wait for the model to load |
| `--verbose` | off | Verbose startup output incl. loading progress |

### Model discovery

`--list-models` scans `--models-dir` (one nested level) and prints file name,
size, architecture, quantization and context length — all read from the GGUF
metadata, without loading the model:

```text
Models in models:

  FILE                    SIZE       ARCH       QUANT     CONTEXT
  qwen3.5.gguf            4.4 GB     qwen2      Q4_K_M    32768
  smollm2-135m.gguf       100.6 MB   llama      Q4_K_M    8192
```

---

## Vision (image input)

Image input requires a **multimodal projector** (`mmproj` GGUF file) next to
your model, or an explicit `--mmproj path\to\mmproj-*.gguf` flag. When a
projector is present OpenLlama enables image attachments and routes them
through llama.cpp's multimodal path. When it is absent:

- the image button is disabled with a clear tooltip, and
- attempting an image upload shows an explanation instead of a silent failure.

Document attachments (PDF, TXT, MD, code) work with **every** model.

---

## Web search

Toggle the globe icon in the composer, then configure a provider in
**Settings → Web Search**:

| Provider | Needs |
|---|---|
| SearXNG | Base URL of your instance with JSON output enabled (`format=json`) |
| Brave Search API | API key from brave.com/search/api |
| Tavily API | API key from tavily.com |

Keys are stored locally in SQLite and are never exposed to the frontend or
sent anywhere except the provider you configured. When search fails
(unconfigured provider, network error, rate limit) OpenLlama says so plainly
and answers without pretending a search happened. Sources used are shown as
citations under the response.

---

## Settings

Everything lives in **Settings** (gear icon, bottom of the sidebar):

- **General** — app/runtime versions, data directory, open-browser behavior,
  default port, export all data, clear chat history.
- **Appearance** — dark / light / system theme.
- **Model** — current model facts; generation parameters (temperature, top-p,
  top-k, repeat penalty, max tokens) applied to the next message; runtime
  parameters (context size, threads, batch size, GPU layers) applied via
  *Apply & restart model*.
- **Web Search** — provider selection, keys, SearXNG endpoint, result count,
  timeout, and a connection test.

## Data locations

All user data lives under `--data-dir` (default `data/` next to the
executable):

```text
data/
  openllama.db        SQLite: conversations, messages, settings, attachments
  attachments/        uploaded files + extracted document text
  llama-server.log    llama.cpp runtime log
```

Deleting the folder deletes your history. Use **Settings → General → Export
all data** for a JSON backup first.

---

## Building from source (developers)

Requirements: Go 1.24+ (pure-Go build, CGO not required) and a llama.cpp
runtime for your target platform.

```powershell
git clone <your-repo> openllama
cd openllama

# Windows (from any OS with Go installed)
$env:GOOS="windows"; $env:GOARCH="amd64"; $env:CGO_ENABLED=0
go build -o openllama.exe ./cmd/openllama

# Linux / macOS
go build -o openllama ./cmd/openllama
```

Fetch a prebuilt llama.cpp release (matching your platform) and place
`llama-server(.exe)` plus its DLLs/shared libraries into `runtime/` next to the
binary — see `docs/BUILDING.md` for the full recipe, the pinned version, and
how to assemble a distributable folder.

The frontend is embedded into the executable at build time
(`go:embed all:web`). A `web/` directory next to the executable overrides the
embedded copy, which makes UI customization possible without rebuilding.

### Running tests

```bash
# start a dev server with a small model
go build -o openllama-test ./cmd/openllama
./openllama-test --model /path/to/smollm2-135m-instruct-q4_k_m.gguf --port 8000 --no-browser

# API + lifecycle suites (python 3.9+)
python scripts/test_api.py        # 60 checks: CRUD, SSE, stop, busy, settings, security…
python scripts/test_lifecycle.py  # 26 checks: restart persistence, Ctrl+C, port conflicts, CLI, PDF
```

Both suites run **real inference** against a live model — no mocks.

---

## Project layout

```text
openllama/
  cmd/openllama/          CLI entry point
  internal/cli/           flags, startup output, browser launch, signals
  internal/config/        runtime options and defaults
  internal/gguf/          GGUF v2/v3 metadata parser + model discovery
  internal/llama/         llama.cpp runtime manager (process lifecycle, health)
  internal/store/         SQLite persistence + migrations + settings
  internal/attach/        attachment validation, image inspection, text/PDF extraction
  internal/search/        SearXNG / Brave / Tavily clients
  internal/server/        HTTP API, SSE bridge, static serving
  web/                    frontend (embedded at build time)
  scripts/                end-to-end test suites
  docs/BUILDING.md        developer build & packaging guide
```

## Performance notes

- One generation at a time: concurrent chat requests receive a clear
  "model is busy" response instead of corrupting model state.
- The model is loaded once at startup and reused; prompt caching is enabled
  for follow-up turns.
- Context size drives memory usage. If loading fails on your machine, reduce
  `--ctx-size`, pick a smaller quantization, or lower `--max-tokens`.

## License

OpenLlama is MIT licensed — see `LICENSE`. Third-party components and their
licenses are listed in `THIRD_PARTY_NOTICES.md`. llama.cpp is MIT licensed;
GGUF model files are provided by you and remain under their own licenses.
