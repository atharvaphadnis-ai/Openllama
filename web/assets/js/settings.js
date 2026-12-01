/* OpenLlama — settings panel */
(function () {
  "use strict";

  let app = null;
  let settings = null;
  let caps = null;
  let activeTab = "general";

  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function init(appCtx) {
    app = appCtx;

    document.getElementById("btn-settings").addEventListener("click", open);
    document.getElementById("btn-settings-close").addEventListener("click", close);
    document.getElementById("settings-overlay").addEventListener("click", close);

    document.querySelectorAll(".settings-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        activeTab = tab.dataset.tab;
        renderTabs();
      });
    });
  }

  async function open() {
    const panel = document.getElementById("settings-panel");
    panel.classList.add("open");
    document.getElementById("settings-overlay").classList.add("show");
    panel.setAttribute("aria-hidden", "false");
    await refresh();
  }

  function close() {
    const panel = document.getElementById("settings-panel");
    panel.classList.remove("open");
    document.getElementById("settings-overlay").classList.remove("show");
    panel.setAttribute("aria-hidden", "true");
  }

  async function refresh() {
    [settings, caps] = await Promise.all([API.settings(), API.capabilities()]);
    renderTabs();
  }

  function renderTabs() {
    document.querySelectorAll(".settings-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === activeTab));
    const body = document.getElementById("settings-body");
    body.innerHTML = "";
    body.classList.add("active");
    if (activeTab === "general") body.appendChild(renderGeneral());
    if (activeTab === "appearance") body.appendChild(renderAppearance());
    if (activeTab === "model") body.appendChild(renderModel());
    if (activeTab === "search") body.appendChild(renderSearch());
  }

  // ---------- building blocks ----------

  function sectionTitle(text) { return el(`<div class="settings-section-title">${text}</div>`); }

  function row(label, help, control) {
    const r = el(`<div class="setting-row"></div>`);
    const l = el(`<div class="setting-label">${label}</div>`);
    if (help) l.appendChild(el(`<span class="setting-help">${help}</span>`));
    const c = el(`<div class="setting-control"></div>`);
    c.appendChild(control);
    r.appendChild(l); r.appendChild(c);
    return r;
  }

  function select(options, value, onChange) {
    const s = el(`<select></select>`);
    options.forEach(([v, label]) => {
      const o = el(`<option value="${v}">${label}</option>`);
      s.appendChild(o);
    });
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  }

  function numberInput(value, min, max, onChange) {
    const i = el(`<input type="number" min="${min}" max="${max}" step="any">`);
    i.value = value;
    i.addEventListener("change", () => {
      let v = parseFloat(i.value);
      if (isNaN(v)) v = min;
      v = Math.min(max, Math.max(min, v));
      i.value = v;
      onChange(v);
    });
    return i;
  }

  function switchEl(checked, onChange) {
    const w = el(`<label class="switch"><input type="checkbox"><span class="track"><span class="knob"></span></span></label>`);
    const input = w.querySelector("input");
    input.checked = !!checked;
    input.addEventListener("change", () => onChange(input.checked));
    return w;
  }

  async function save(patch, quiet) {
    try {
      const merged = await API.saveSettings(patch);
      settings = merged;
      if (app.onSettingsSaved) app.onSettingsSaved(merged);
      if (!quiet) app.toast("Settings saved.", "info");
    } catch (err) {
      app.toast("Could not save settings: " + err.message, "error");
    }
  }

  // ---------- tabs ----------

  function renderGeneral() {
    const wrap = el(`<div></div>`);
    wrap.appendChild(sectionTitle("About"));
    const info = el(`<div class="kv-table">
      <div class="kv-row"><span class="kv-key">Application</span><span class="kv-val">OpenLlama ${settings.app_version}</span></div>
      <div class="kv-row"><span class="kv-key">Inference runtime</span><span class="kv-val">llama.cpp ${settings.llama_cpp}</span></div>
      <div class="kv-row"><span class="kv-key">Data directory</span><span class="kv-val" title="${settings.data_dir}">${settings.data_dir}</span></div>
      <div class="kv-row"><span class="kv-key">Database</span><span class="kv-val" title="${settings.db_path}">${settings.db_path}</span></div>
    </div>`);
    wrap.appendChild(info);

    wrap.appendChild(sectionTitle("General"));
    wrap.appendChild(row("Open browser on start", "Automatically open the web interface when OpenLlama starts.", switchEl(settings.open_browser, v => save({ open_browser: v }))));
    wrap.appendChild(row("Default port", "Used on the next launch (CLI --port overrides).", numberInput(settings.default_port, 1, 65535, v => save({ default_port: v }, true))));
    wrap.appendChild(row("Title conversations automatically", "Name new chats from the first message.", switchEl(settings.auto_title_from_chat, v => save({ auto_title_from_chat: v }))));

    wrap.appendChild(sectionTitle("Data"));
    const dataBtns = el(`<div style="display:flex;gap:8px;flex-wrap:wrap"></div>`);
    const exportBtn = el(`<button class="btn">${""}Export all data</button>`);
    exportBtn.insertBefore(Icons.iconEl("download"), exportBtn.firstChild);
    exportBtn.addEventListener("click", () => { window.location.href = "/api/export"; });
    const clearBtn = el(`<button class="btn danger">Clear chat history</button>`);
    clearBtn.addEventListener("click", () => {
      app.confirm("Delete all conversations?", "This permanently removes every conversation and its messages. Attachments on disk are kept.", async () => {
        try {
          await API.del("/api/chats");
          app.onHistoryCleared();
          app.toast("Chat history cleared.", "info");
        } catch (err) {
          app.toast(err.message, "error");
        }
      });
    });
    dataBtns.appendChild(exportBtn);
    dataBtns.appendChild(clearBtn);
    wrap.appendChild(dataBtns);
    return wrap;
  }

  function renderAppearance() {
    const wrap = el(`<div></div>`);
    wrap.appendChild(sectionTitle("Theme"));

    const seg = el(`<div class="seg"></div>`);
    [["dark", "moon", "Dark"], ["light", "sun", "Light"], ["system", "monitor", "System"]].forEach(([v, icon, label]) => {
      const b = el(`<button data-v="${v}"><span>${label}</span></button>`);
      b.insertBefore(Icons.iconEl(icon), b.firstChild);
      if (settings.theme === v) b.classList.add("active");
      b.addEventListener("click", async () => {
        seg.querySelectorAll("button").forEach(x => x.classList.remove("active"));
        b.classList.add("active");
        await save({ theme: v }, true);
        app.applyTheme(v);
      });
      seg.appendChild(b);
    });
    const themeRow = el(`<div class="setting-row"></div>`);
    themeRow.appendChild(el(`<div class="setting-label">Color theme<span class="setting-help">Choose between the dark and light interface, or follow your system setting.</span></div>`));
    themeRow.appendChild(seg);
    wrap.appendChild(themeRow);

    wrap.appendChild(sectionTitle("Chat"));
    wrap.appendChild(row("Auto-scroll while generating", "Follow the response unless you scroll up manually.", el(`<span class="setting-help">Always enabled; pauses when you scroll up.</span>`)));
    return wrap;
  }

  function renderModel() {
    const wrap = el(`<div></div>`);

    wrap.appendChild(sectionTitle("Current model"));
    const info = el(`<div class="kv-table" id="model-kv"></div>`);
    wrap.appendChild(info);
    API.model().then(m => {
      const rows = [];
      rows.push(["File", m.file_name || "—"]);
      rows.push(["Size", m.size_human || "—"]);
      rows.push(["Architecture", m.architecture || "unknown"]);
      rows.push(["Quantization", m.quantization || "unknown"]);
      if (m.context_length) rows.push(["Model context", m.context_length]);
      rows.push(["Backend", m.backend || "—"]);
      rows.push(["Runtime", "llama.cpp " + (m.llama_cpp || "")]);
      info.innerHTML = rows.map(([k, v]) => `<div class="kv-row"><span class="kv-key">${k}</span><span class="kv-val">${MD.escapeHtml(String(v))}</span></div>`).join("");
    }).catch(() => {
      info.innerHTML = `<div class="kv-row"><span class="kv-key">Model</span><span class="kv-val">unavailable</span></div>`;
    });

    wrap.appendChild(sectionTitle("Generation (applied to the next message)"));
    wrap.appendChild(row("Temperature", "Higher values make output more creative.", numberInput(settings.temperature, 0, 2, v => save({ temperature: v }, true))));
    wrap.appendChild(row("Top P", "Nucleus sampling probability mass.", numberInput(settings.top_p, 0.01, 1, v => save({ top_p: v }, true))));
    wrap.appendChild(row("Top K", "Sample from the K most likely tokens (0 = off).", numberInput(settings.top_k, 0, 200, v => save({ top_k: v }, true))));
    wrap.appendChild(row("Repeat penalty", "Penalizes repeating earlier tokens.", numberInput(settings.repeat_penalty, 1, 2, v => save({ repeat_penalty: v }, true))));
    wrap.appendChild(row("Max generated tokens", "Upper bound for each response.", numberInput(settings.max_tokens, 16, 32768, v => save({ max_tokens: v }, true))));

    wrap.appendChild(sectionTitle("Runtime (applied when the model restarts)"));
    wrap.appendChild(row("Context size", "Tokens kept in context. Larger values use more memory.", numberInput(settings.ctx_size, 256, 131072, v => save({ ctx_size: v }, true))));
    wrap.appendChild(row("CPU threads", "0 uses the runtime default (all cores).", numberInput(settings.threads, 0, 256, v => save({ threads: v }, true))));
    wrap.appendChild(row("Batch size", "0 uses the runtime default.", numberInput(settings.batch_size, 0, 8192, v => save({ batch_size: v }, true))));
    const gpuOk = caps && caps.gpu_backend;
    wrap.appendChild(row("GPU layers", gpuOk
      ? "Layers to offload to the GPU (0 = CPU only)."
      : "No GPU backend is available in the bundled runtime — layers run on CPU.",
      numberInput(settings.n_gpu_layers, 0, 999, v => save({ n_gpu_layers: v }, true))));

    const reloadBtn = el(`<button class="btn primary">Apply & restart model</button>`);
    reloadBtn.appendChild(Icons.iconEl("refresh"));
    reloadBtn.addEventListener("click", async () => {
      reloadBtn.disabled = true;
      app.toast("Restarting model with new runtime settings…", "info");
      try {
        await API.reloadModel();
        app.toast("Model reloaded.", "info");
        if (app.onModelReloaded) app.onModelReloaded();
      } catch (err) {
        app.toast("Model reload failed: " + err.message, "error");
      }
      reloadBtn.disabled = false;
    });
    wrap.appendChild(reloadBtn);
    return wrap;
  }

  function renderSearch() {
    const wrap = el(`<div></div>`);

    wrap.appendChild(sectionTitle("Web search"));
    wrap.appendChild(row("Enable web search by default", "Adds a search toggle to the composer.", switchEl(settings.web_search_enabled, v => save({ web_search_enabled: v }))));

    wrap.appendChild(row("Provider", "Where OpenLlama searches the web. The local model always writes the answer.",
      select([["searxng", "SearXNG"], ["brave", "Brave Search API"], ["tavily", "Tavily API"]], settings.search_provider, v => {
        save({ search_provider: v }, true).then(renderTabs);
      })));

    wrap.appendChild(row("Results per search", "Number of sources passed to the model.", numberInput(settings.max_results, 1, 20, v => save({ max_results: v }, true))));
    wrap.appendChild(row("Timeout (seconds)", "", numberInput(settings.search_timeout, 2, 60, v => save({ search_timeout: v }, true))));

    wrap.appendChild(sectionTitle("Provider settings"));
    const urlInput = el(`<input type="text" placeholder="https://searx.example.com">`);
    urlInput.value = settings.searxng_url || "";
    urlInput.addEventListener("change", () => save({ searxng_url: urlInput.value.trim() }, true));
    wrap.appendChild(row("SearXNG endpoint", "Base URL of your SearXNG instance with JSON output enabled.", urlInput));

    const braveInput = el(`<input type="password" placeholder="${settings.brave_key_set ? "Key saved — enter to replace" : "Paste Brave API key"}">`);
    braveInput.addEventListener("change", () => {
      if (braveInput.value.trim()) {
        save({ brave_api_key: braveInput.value.trim() }, true).then(() => {
          braveInput.value = "";
          braveInput.placeholder = "Key saved — enter to replace";
        });
      }
    });
    wrap.appendChild(row("Brave API key", "Stored locally only; never sent to the browser.", braveInput));

    const tavilyInput = el(`<input type="password" placeholder="${settings.tavily_key_set ? "Key saved — enter to replace" : "Paste Tavily API key"}">`);
    tavilyInput.addEventListener("change", () => {
      if (tavilyInput.value.trim()) {
        save({ tavily_api_key: tavilyInput.value.trim() }, true).then(() => {
          tavilyInput.value = "";
          tavilyInput.placeholder = "Key saved — enter to replace";
        });
      }
    });
    wrap.appendChild(row("Tavily API key", "Stored locally only; never sent to the browser.", tavilyInput));

    const testBtn = el(`<button class="btn">Test connection</button>`);
    testBtn.insertBefore(Icons.iconEl("globe"), testBtn.firstChild);
    const result = el(`<div class="test-result"></div>`);
    testBtn.addEventListener("click", async () => {
      testBtn.disabled = true;
      result.className = "test-result";
      result.textContent = "Testing…";
      result.classList.add("ok");
      try {
        const res = await API.testSearch();
        result.className = "test-result ok";
        result.textContent = res.message || "Search provider is working.";
      } catch (err) {
        result.className = "test-result err";
        result.textContent = err.message;
      }
      testBtn.disabled = false;
    });
    wrap.appendChild(testBtn);
    wrap.appendChild(result);

    const note = el(`<p class="setting-help" style="margin-top:14px">
      SearXNG requires the JSON format (<code>format=json</code>) enabled on your instance.
      Brave and Tavily need API keys from their developer portals. Search results are
      passed to your local model as context — your conversation is never sent to an
      external AI service.
    </p>`);
    wrap.appendChild(note);
    return wrap;
  }

  window.SettingsPanel = { init, open, close, refresh };
})();
