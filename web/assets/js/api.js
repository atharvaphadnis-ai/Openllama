/* OpenLlama — API client */
(function () {
  "use strict";

  async function req(method, path, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    let data = null;
    try { data = await res.json(); } catch (_) { /* empty body */ }
    if (!res.ok) {
      const msg = (data && data.error) ? data.error : ("HTTP " + res.status);
      const err = new Error(msg);
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  /**
   * Stream a chat completion. Yields event objects of shape {type, ...}.
   * Returns when the server closes the stream.
   */
  async function streamChatCompletion(payload, handlers) {
    const res = await fetch("/api/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: handlers.signal
    });
    if (!res.ok) {
      let msg = "HTTP " + res.status;
      try {
        const data = await res.json();
        if (data && data.error) msg = data.error;
      } catch (_) {}
      throw new Error(msg);
    }
    if (!res.body) throw new Error("Streaming is not supported by this browser.");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n\n")) >= 0) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        for (const line of raw.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6).trim();
          if (!dataStr) continue;
          let ev;
          try { ev = JSON.parse(dataStr); } catch (_) { continue; }
          if (handlers.onEvent) handlers.onEvent(ev);
        }
      }
    }
  }

  async function uploadFiles(fileList) {
    const form = new FormData();
    for (const f of fileList) form.append("files", f);
    const res = await fetch("/api/attachments", { method: "POST", body: form });
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      const msg = (data && data.error) ? data.error : ("HTTP " + res.status);
      const err = new Error(msg);
      if (data && data.errors && data.errors.length) err.detail = data.errors;
      throw err;
    }
    return data;
  }

  window.API = {
    req,
    get: (p) => req("GET", p),
    post: (p, b) => req("POST", p, b),
    put: (p, b) => req("PUT", p, b),
    patch: (p, b) => req("PATCH", p, b),
    del: (p) => req("DELETE", p),
    streamChatCompletion,
    uploadFiles,

    health: () => req("GET", "/api/health"),
    model: () => req("GET", "/api/model"),
    capabilities: () => req("GET", "/api/capabilities"),
    chats: () => req("GET", "/api/chats"),
    chat: (id) => req("GET", "/api/chats/" + id),
    settings: () => req("GET", "/api/settings"),
    saveSettings: (s) => req("PUT", "/api/settings", s),
    reloadModel: () => req("POST", "/api/model/reload", {}),
    stop: (chatId) => req("POST", "/api/chat/stop", { chat_id: chatId }),
    removeAttachment: (id) => req("DELETE", "/api/attachments/" + id),
    searchChats: (q) => req("GET", "/api/chats/search?q=" + encodeURIComponent(q)),
    testSearch: () => req("POST", "/api/settings/search/test", {})
  };
})();
