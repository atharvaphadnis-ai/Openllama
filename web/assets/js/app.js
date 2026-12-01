/* OpenLlama — main application */
(function () {
  "use strict";

  const S = {
    chats: [],
    currentChatId: null,   // null = welcome / unsent draft
    draftMessages: [],     // messages of the not-yet-created chat (unused, kept for clarity)
    caps: null,
    model: null,
    settings: null,
    generating: false,
    genChatId: null,
    searchQuery: "",
    theme: "dark",
    composerMain: null,
    composerWelcome: null
  };

  const $ = (id) => document.getElementById(id);
  const appEl = $("app");

  // ---------- theme ----------
  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  function applyTheme(v) {
    S.theme = v || "dark";
    const resolved = S.theme === "system" ? systemTheme() : S.theme;
    document.documentElement.setAttribute("data-theme", resolved);
    const dark = resolved === "dark";
    $("hljs-theme-dark").disabled = !dark;
    $("hljs-theme-light").disabled = dark;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = resolved;
  }
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (S.theme === "system") applyTheme("system");
  });

  // ---------- toasts / confirm ----------
  function toast(message, kind) {
    const t = document.createElement("div");
    t.className = "toast " + (kind || "info");
    t.appendChild(Icons.iconEl(kind === "error" ? "alert-circle" : "info"));
    const span = document.createElement("span");
    span.textContent = message;
    t.appendChild(span);
    $("toasts").appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transition = "opacity 0.25s ease";
      setTimeout(() => t.remove(), 300);
    }, kind === "error" ? 6500 : 3200);
  }

  let confirmCb = null;
  function confirm(title, text, cb) {
    confirmCb = cb;
    let modal = $("confirm-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "confirm-modal";
      modal.className = "modal-overlay";
      modal.innerHTML = `<div class="modal">
        <h3></h3><p></p>
        <div class="modal-actions">
          <button class="btn" id="confirm-cancel">Cancel</button>
          <button class="btn danger" id="confirm-ok">Delete</button>
        </div>
      </div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => { if (e.target === modal) hideConfirm(); });
      $("confirm-cancel").addEventListener("click", hideConfirm);
      $("confirm-ok").addEventListener("click", () => {
        const cb = confirmCb; hideConfirm();
        if (cb) cb();
      });
    }
    modal.querySelector("h3").textContent = title;
    modal.querySelector("p").textContent = text;
    modal.classList.add("show");
  }
  function hideConfirm() { const m = $("confirm-modal"); if (m) m.classList.remove("show"); }

  // ---------- model / status ----------
  function statusDotClass() {
    const st = S.model && S.model.status ? S.model.status : null;
    if (!st) return "";
    if (st.loaded) return "ok";
    if (st.loading) return "loading";
    return "error";
  }
  function statusText() {
    const st = S.model && S.model.status ? S.model.status : null;
    if (!st) return "Connecting…";
    if (st.loaded) return "Model loaded";
    if (st.loading) return "Loading model…" + (st.progress && st.progress > 0 && st.progress < 1 ? " " + Math.round(st.progress * 100) + "%" : "");
    return "Model not loaded";
  }
  function modelMetaText() {
    if (!S.model) return "";
    const q = S.model.quantization || "—";
    const ctx = S.model.ctx_size || "—";
    const parts = [q, "ctx " + ctx];
    if (S.model.architecture) parts.push(S.model.architecture);
    return parts.join(" · ");
  }
  async function refreshModelAndCaps() {
    try {
      const [m, c] = await Promise.all([API.model(), API.capabilities()]);
      S.model = m; S.caps = c;
    } catch (_) { /* server restarting */ }
    renderModelCard();
    if (S.composerMain) S.composerMain.refreshCaps();
    if (S.composerWelcome) S.composerWelcome.refreshCaps();
    renderWelcomeChip();
  }
  function renderModelCard() {
    const dot = $("status-dot");
    dot.className = "status-dot " + statusDotClass();
    $("status-text").textContent = statusText();
    $("backend-badge").textContent = (S.model && S.model.backend || "").split(" ")[0] || "";
    $("model-name").textContent = S.model ? (S.model.name || "—") : "—";
    $("model-meta").textContent = modelMetaText();
    $("model-card").title = S.model ? `${S.model.file_name || ""} · ${S.model.backend || ""}` : "";
  }
  function renderWelcomeChip() {
    const dot = $("welcome-status-dot");
    dot.className = "status-dot " + statusDotClass();
    const text = $("welcome-model-text");
    if (!S.model) { text.textContent = "Connecting…"; return; }
    const st = S.model.status || {};
    if (st.loaded) {
      text.textContent = `${S.model.name || S.model.file_name} · ${S.model.quantization || ""} · ${S.model.backend || "CPU"}`;
      text.title = text.textContent;
    } else if (st.loading) {
      text.textContent = "Loading model…";
    } else {
      text.textContent = "Model not loaded — see the terminal";
    }
  }

  // ---------- sidebar ----------
  function renderChatList() {
    const list = $("chat-list");
    list.innerHTML = "";
    const chats = S.searchQuery ? S.chats : S.chats; // search already applied server-side

    if (S.searchQuery) {
      if (!chats.length) {
        list.appendChild(el2(`<div class="chat-empty">No conversations match “${escapeHtml(S.searchQuery)}”</div>`));
      } else {
        const label = el2(`<div class="chat-section-label">Results</div>`);
        list.appendChild(label);
        chats.forEach(c => list.appendChild(chatItem(c)));
      }
      return;
    }

    const pinned = chats.filter(c => c.pinned);
    const recent = chats.filter(c => !c.pinned);
    if (!pinned.length && !recent.length) {
      list.appendChild(el2(`<div class="chat-empty">No conversations yet.<br>Start a new chat below.</div>`));
      return;
    }
    if (pinned.length) {
      list.appendChild(el2(`<div class="chat-section-label">Pinned</div>`));
      pinned.forEach(c => list.appendChild(chatItem(c)));
    }
    if (recent.length) {
      list.appendChild(el2(`<div class="chat-section-label">Recent</div>`));
      recent.forEach(c => list.appendChild(chatItem(c)));
    }
  }

  function chatItem(c) {
    const item = document.createElement("div");
    item.className = "chat-item" + (c.id === S.currentChatId ? " active" : "");
    if (c.pinned) {
      const pin = Icons.iconEl("pin", "chat-item-pin");
      item.appendChild(pin);
    }
    const title = document.createElement("span");
    title.className = "chat-item-title";
    title.textContent = c.title || "New chat";
    title.title = c.title || "New chat";
    item.appendChild(title);
    const menuBtn = document.createElement("button");
    menuBtn.className = "chat-item-menu";
    menuBtn.setAttribute("aria-label", "Conversation options");
    menuBtn.appendChild(Icons.iconEl("more-horizontal"));
    menuBtn.addEventListener("click", (e) => { e.stopPropagation(); openChatMenu(e, c); });
    item.appendChild(menuBtn);
    item.addEventListener("click", () => openChat(c.id));
    return item;
  }

  async function refreshChats() {
    try {
      if (S.searchQuery) {
        S.chats = await API.searchChats(S.searchQuery);
      } else {
        S.chats = await API.chats();
      }
    } catch (_) {
      return;
    }
    renderChatList();
  }

  // ---------- menus ----------
  let menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  document.addEventListener("click", closeMenu);

  function openChatMenu(e, c) {
    closeMenu();
    menuEl = document.createElement("div");
    menuEl.className = "menu show";
    const items = [
      ["Open", "message-square", () => openChat(c.id)],
      [c.pinned ? "Unpin" : "Pin", c.pinned ? "pin-off" : "pin", () => togglePin(c)],
      ["Rename", "pen", () => { openChat(c.id).then(() => startRename()); }],
      ["Export JSON", "download", () => { window.location.href = "/api/chats/" + c.id + "/export"; }],
      ["Delete", "trash", () => deleteChat(c), "danger"]
    ];
    items.forEach(([label, icon, fn, cls]) => {
      const b = document.createElement("button");
      b.className = "menu-item " + (cls || "");
      b.appendChild(Icons.iconEl(icon));
      const s = document.createElement("span");
      s.textContent = label;
      b.appendChild(s);
      b.addEventListener("click", (ev) => { ev.stopPropagation(); closeMenu(); fn(); });
      menuEl.appendChild(b);
    });
    document.body.appendChild(menuEl);
    const rect = e.currentTarget.getBoundingClientRect();
    const mw = 170;
    let x = rect.right + 6;
    if (x + mw > window.innerWidth) x = rect.left - mw - 6;
    menuEl.style.left = Math.max(6, x) + "px";
    menuEl.style.top = Math.min(rect.top, window.innerHeight - menuEl.offsetHeight - 12) + "px";
  }

  // ---------- chat operations ----------
  function el2(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function escapeHtml(s) { return MD.escapeHtml(s || ""); }

  async function newChat() {
    S.currentChatId = null;
    appEl.dataset.view = "welcome";
    $("chat-title").textContent = "New chat";
    renderMessages([], { keepView: true });
    closeSidebar();
    S.composerMain.setText("");
    S.composerWelcome.setText("");
    setTimeout(() => S.composerMain.focus(), 50);
    refreshChats();
  }

  async function openChat(id) {
    try {
      const data = await API.chat(id);
      S.currentChatId = id;
      appEl.dataset.view = "chat";
      $("chat-title").textContent = data.chat.title || "New chat";
      renderMessages(data.messages);
      closeSidebar();
      S.composerMain.refreshSendState();
      setTimeout(() => S.composerMain.focus(), 50);
      renderChatList();
    } catch (err) {
      toast("Could not open conversation: " + err.message, "error");
    }
  }

  async function togglePin(c) {
    try {
      await API.patch("/api/chats/" + c.id, { pinned: !c.pinned });
      refreshChats();
    } catch (err) { toast(err.message, "error"); }
  }

  async function deleteChat(c) {
    confirm("Delete conversation?", `"${c.title || "New chat"}" and all its messages will be permanently removed.`, async () => {
      try {
        await API.del("/api/chats/" + c.id);
        if (S.currentChatId === c.id) await newChat();
        refreshChats();
        toast("Conversation deleted.", "info");
      } catch (err) { toast(err.message, "error"); }
    });
  }

  async function renameChat(newTitle) {
    if (!S.currentChatId || !newTitle.trim()) return;
    try {
      const c = await API.patch("/api/chats/" + S.currentChatId, { title: newTitle.trim() });
      $("chat-title").textContent = c.title;
      refreshChats();
    } catch (err) { toast(err.message, "error"); }
  }

  function startRename() {
    const h1 = $("chat-title");
    if (h1.querySelector("input")) return;
    const current = h1.textContent;
    const input = document.createElement("input");
    input.className = "chat-title-input";
    input.value = current;
    h1.textContent = "";
    h1.appendChild(input);
    input.focus();
    input.select();
    const finish = (save) => {
      const v = input.value.trim();
      h1.textContent = v || current;
      if (save && v && v !== current) renameChat(v);
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { e.preventDefault(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
  }

  // ---------- message rendering ----------
  function renderMessages(messages, opts) {
    const box = $("chat-messages");
    box.innerHTML = "";
    (messages || []).forEach(m => box.appendChild(messageEl(m)));
    scrollToBottom(true);
  }

  function attachmentChips(m) {
    const wrap = document.createElement("div");
    wrap.className = "msg-attachments";
    if (m.attachments && m.attachments.length) {
      m.attachments.forEach(a => {
        const chip = el2(`<div class="att-chip"></div>`);
        if (a.kind === "image") {
          const img = el2(`<img class="att-thumb" alt="${escapeHtml(a.name)}" src="/api/attachments/${a.id}/content">`);
          chip.appendChild(img);
        } else {
          chip.appendChild(Icons.iconEl(a.kind === "image" ? "image" : "file-text"));
        }
        const s = document.createElement("span");
        s.className = "att-name";
        s.textContent = a.name;
        chip.appendChild(s);
        wrap.appendChild(chip);
      });
    }
    return wrap;
  }

  function messageEl(m) {
    const wrap = el2(`<div class="msg msg-${m.role}"></div>`);

    if (m.role === "user") {
      if (m.attachments && m.attachments.length) wrap.appendChild(attachmentChips(m));
      const bubble = el2(`<div class="msg-bubble"></div>`);
      bubble.textContent = m.content;
      wrap.appendChild(bubble);
      const actions = el2(`<div class="msg-actions"></div>`);
      actions.appendChild(actionBtn("edit", "Edit message", () => startEdit(m)));
      wrap.appendChild(actions);
      return wrap;
    }

    // assistant
    const body = el2(`<div class="msg-body"></div>`);
    if (m.reasoning && m.reasoning.length) {
      const det = el2(`<details class="reasoning"><summary></summary><div class="reasoning-content"></div></details>`);
      det.querySelector("summary").appendChild(Icons.iconEl("sparkles"));
      det.querySelector("summary").appendChild(el2(`<span>Reasoning</span>`));
      det.querySelector(".reasoning-content").textContent = m.reasoning;
      body.appendChild(det);
    }
    body.insertAdjacentHTML("beforeend", MD.render(m.content));
    MD.decorate(body);
    if (m.stopped) body.appendChild(el2(`<div class="notice">Generation was stopped.</div>`));
    wrap.appendChild(body);

    if (m.citations && m.citations.length) wrap.appendChild(sourcesEl(m.citations));

    const actions = el2(`<div class="msg-actions"></div>`);
    actions.appendChild(actionBtn("copy", "Copy", (btn) => copyText(m.content, btn)));
    actions.appendChild(actionBtn("refresh", "Regenerate", () => regenerate()));
    wrap.appendChild(actions);
    return wrap;
  }

  function actionBtn(icon, title, fn) {
    const b = document.createElement("button");
    b.className = "icon-btn";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.appendChild(Icons.iconEl(icon));
    b.addEventListener("click", (e) => fn(b, e));
    return b;
  }

  function copyText(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      if (btn) {
        btn.innerHTML = "";
        btn.appendChild(Icons.iconEl("check"));
        setTimeout(() => {
          btn.innerHTML = "";
          btn.appendChild(Icons.iconEl("copy"));
        }, 1200);
      }
    }).catch(() => toast("Copy failed", "error"));
  }

  function sourcesEl(citations) {
    const wrap = el2(`<div class="sources"><div class="sources-title">Sources</div></div>`);
    citations.forEach(c => {
      const item = el2(`<div class="source-item"><span class="src-idx">[${c.index}]</span><a target="_blank" rel="noopener noreferrer"></a></div>`);
      const a = item.querySelector("a");
      a.href = c.url;
      a.textContent = (c.title || c.url).replace(/^https?:\/\//, "");
      a.title = c.title || c.url;
      wrap.appendChild(item);
    });
    return wrap;
  }

  // ---------- scroll ----------
  let autoScroll = true;
  function wireScroll() {
    const sc = $("chat-scroll");
    sc.addEventListener("scroll", () => {
      const nearBottom = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80;
      autoScroll = nearBottom;
      $("btn-scroll-bottom").classList.toggle("show", !nearBottom && sc.scrollHeight > sc.clientHeight + 200);
    });
    $("btn-scroll-bottom").addEventListener("click", () => {
      autoScroll = true;
      scrollToBottom();
    });
  }
  function scrollToBottom(force) {
    if (!force && !autoScroll) return;
    const sc = $("chat-scroll");
    sc.scrollTop = sc.scrollHeight;
  }

  // ---------- generation ----------
  function setGenerating(on, chatId) {
    S.generating = on;
    S.genChatId = on ? chatId : null;
    if (S.composerMain) S.composerMain.setGenerating(on);
    if (S.composerWelcome) S.composerWelcome.setGenerating(on);
  }

  function appendAssistantShell(messageId) {
    const box = $("chat-messages");
    const wrap = el2(`<div class="msg msg-assistant" id="${messageId}"></div>`);
    const body = el2(`<div class="msg-body"><span class="cursor-blink"></span></div>`);
    wrap.appendChild(body);
    box.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function updateAssistantBody(wrap, html, reasoningText) {
    const body = wrap.querySelector(".msg-body");
    if (!body) return;
    body.innerHTML = "";
    if (reasoningText) {
      const det = el2(`<details class="reasoning"><summary></summary><div class="reasoning-content"></div></details>`);
      det.querySelector("summary").appendChild(Icons.iconEl("sparkles"));
      det.querySelector("summary").appendChild(el2(`<span>Reasoning</span>`));
      det.querySelector(".reasoning-content").textContent = reasoningText;
      body.appendChild(det);
    }
    body.insertAdjacentHTML("beforeend", html);
    body.appendChild(el2(`<span class="cursor-blink"></span>`));
    MD.decorate(body);
  }

  function finalizeAssistant(wrap, m) {
    if (!wrap) return;
    const fresh = messageEl(m);
    wrap.replaceWith(fresh);
    scrollToBottom();
  }

  async function handleSend({ text, attachments, metas, web_search }) {
    if (S.generating) return;

    const isWelcome = appEl.dataset.view === "welcome";
    const metasList = metas || [];

    // Optimistic UI: show the user's message immediately.
    const box = $("chat-messages");
    const userWrap = el2(`<div class="msg msg-user"></div>`);
    if (metasList.length) {
      const chipsWrap = el2(`<div class="msg-attachments"></div>`);
      metasList.forEach(a => {
        const chip = el2(`<div class="att-chip"></div>`);
        if (a.kind === "image") {
          const img = el2(`<img class="att-thumb" alt="" src="/api/attachments/${a.id}/content">`);
          chip.appendChild(img);
        } else {
          chip.appendChild(Icons.iconEl("file"));
        }
        const s = document.createElement("span");
        s.className = "att-name";
        s.textContent = a.name || "attachment";
        chip.appendChild(s);
        chipsWrap.appendChild(chip);
      });
      userWrap.appendChild(chipsWrap);
    }
    const bubble = el2(`<div class="msg-bubble"></div>`);
    bubble.textContent = text;
    userWrap.appendChild(bubble);

    if (isWelcome) {
      appEl.dataset.view = "chat";
      $("chat-title").textContent = text ? (text.slice(0, 60)) : "New chat";
      box.innerHTML = "";
    }
    box.appendChild(userWrap);
    scrollToBottom(true);

    const placeholderId = "assistant-" + Math.random().toString(36).slice(2);
    const wrap = appendAssistantShell(placeholderId);
    setGenerating(true, S.currentChatId);

    let acc = "";
    let reasoning = "";
    let lastRender = 0;
    let citations = null;

    const rerender = (force) => {
      const now = performance.now();
      if (!force && now - lastRender < 50) return;
      lastRender = now;
      updateAssistantBody(wrap, MD.render(acc), reasoning);
      scrollToBottom();
    };

    try {
      await API.streamChatCompletion({
        chat_id: S.currentChatId || undefined,
        content: text || "",
        mode: "new",
        attachment_ids: attachments || [],
        web_search: !!web_search
      }, {
        onEvent: (ev) => {
          switch (ev.type) {
            case "start":
              S.currentChatId = ev.chat_id;
              if (ev.chat && ev.chat.title) $("chat-title").textContent = ev.chat.title;
              refreshChats();
              break;
            case "delta":
              acc += ev.text || "";
              rerender();
              break;
            case "reasoning":
              reasoning += ev.text || "";
              rerender();
              break;
            case "sources":
              citations = ev.sources || [];
              const src = sourcesEl(citations);
              wrap.insertBefore(src, wrap.querySelector(".msg-actions"));
              break;
            case "notice":
              const n = el2(`<div class="notice"></div>`);
              n.textContent = ev.message;
              wrap.insertBefore(n, wrap.querySelector(".msg-actions"));
              break;
            case "done":
              citations = ev.citations && ev.citations.length ? ev.citations : citations;
              finalizeAssistant(wrap, ev.message);
              refreshChats();
              break;
            case "error":
              if (wrap) wrap.remove();
              if (!acc) {
                toast(ev.message, "error");
                // remove optimistic user message if nothing was generated and no chat exists
                if (!S.currentChatId) {
                  userWrap.remove();
                  if (!$("chat-messages").children.length) {
                    appEl.dataset.view = "welcome";
                  }
                }
              } else {
                const n = el2(`<div class="notice"></div>`);
                n.textContent = "Stream error: " + ev.message;
                wrap.appendChild(n);
              }
              break;
          }
        }
      });
    } catch (err) {
      if (wrap) wrap.remove();
      toast(err.message || "Generation failed", "error");
    } finally {
      setGenerating(false);
      rerender(true);
      refreshChats();
      refreshModelAndCaps();
    }
  }

  async function stopGeneration() {
    if (!S.generating) return;
    try {
      await API.stop(S.genChatId || S.currentChatId || "");
    } catch (_) { /* the done event will still arrive or the stream closes */ }
  }

  async function regenerate() {
    if (S.generating || !S.currentChatId) return;
    // switch to chat view if needed
    appEl.dataset.view = "chat";
    try {
      const data = await API.chat(S.currentChatId);
      // remove last assistant message from the UI
      const msgs = data.messages;
      while (msgs.length && msgs[msgs.length - 1].role === "assistant") msgs.pop();
      renderMessages(msgs);

      const wrap = appendAssistantShell("assistant-regen-" + Date.now());
      setGenerating(true, S.currentChatId);
      let acc = "", reasoning = "", citations = null, lastRender = 0;
      const rerender = (force) => {
        const now = performance.now();
        if (!force && now - lastRender < 50) return;
        lastRender = now;
        updateAssistantBody(wrap, MD.render(acc), reasoning);
        scrollToBottom();
      };
      try {
        await API.streamChatCompletion({ chat_id: S.currentChatId, mode: "regenerate" }, {
          onEvent: (ev) => {
            if (ev.type === "delta") { acc += ev.text || ""; rerender(); }
            else if (ev.type === "reasoning") { reasoning += ev.text || ""; rerender(); }
            else if (ev.type === "sources") { citations = ev.sources || []; wrap.insertBefore(sourcesEl(citations), wrap.querySelector(".msg-actions")); }
            else if (ev.type === "done") { citations = ev.citations && ev.citations.length ? ev.citations : citations; finalizeAssistant(wrap, ev.message); }
            else if (ev.type === "notice") {
              const n = el2(`<div class="notice"></div>`); n.textContent = ev.message;
              wrap.insertBefore(n, wrap.querySelector(".msg-actions"));
            }
            else if (ev.type === "error") {
              if (wrap) wrap.remove();
              toast(ev.message, "error");
            }
          }
        });
      } catch (err) {
        if (wrap) wrap.remove();
        toast(err.message, "error");
      } finally {
        setGenerating(false);
        rerender(true);
        refreshChats();
      }
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function startEdit(m) {
    const composer = appEl.dataset.view === "chat" ? S.composerMain : S.composerWelcome;
    composer.setText(m.content);
    composer.focus();
    // remember the edit target
    S.editTarget = m.id;
    // change send behavior: intercept next send
    composer.el.dataset.editMode = "1";
    toast("Editing — send to apply. The rest of the conversation will be regenerated.", "info");
  }

  // patch handleSend to route edits
  const origHandleSend = handleSend;
  handleSend = async function (payload) {
    if (composerInEditMode() && S.editTarget) {
      await sendEdit(payload);
      return;
    }
    return origHandleSend(payload);
  };

  function composerInEditMode() {
    return (S.composerMain.el.dataset.editMode === "1");
  }
  function clearEditMode() {
    delete S.composerMain.el.dataset.editMode;
    S.editTarget = null;
  }

  async function sendEdit({ text, attachments }) {
    const editId = S.editTarget;
    clearEditMode();
    if (!S.currentChatId || !editId) return;
    try {
      const data = await API.chat(S.currentChatId);
      // update the user message in place, drop everything after
      const msgs = data.messages;
      const idx = msgs.findIndex(x => x.id === editId);
      if (idx < 0) return;
      msgs[idx].content = text;
      const kept = msgs.slice(0, idx + 1);
      renderMessages(kept);

      const wrap = appendAssistantShell("assistant-edit-" + Date.now());
      setGenerating(true, S.currentChatId);
      let acc = "", reasoning = "", lastRender = 0;
      const rerender = (force) => {
        const now = performance.now();
        if (!force && now - lastRender < 50) return;
        lastRender = now;
        updateAssistantBody(wrap, MD.render(acc), reasoning);
        scrollToBottom();
      };
      await API.streamChatCompletion({
        chat_id: S.currentChatId,
        mode: "edit",
        edit_message_id: editId,
        content: text,
        attachment_ids: attachments || []
      }, {
        onEvent: (ev) => {
          if (ev.type === "delta") { acc += ev.text || ""; rerender(); }
          else if (ev.type === "reasoning") { reasoning += ev.text || ""; rerender(); }
          else if (ev.type === "done") { finalizeAssistant(wrap, ev.message); }
          else if (ev.type === "error") { if (wrap) wrap.remove(); toast(ev.message, "error"); }
        }
      });
      setGenerating(false);
      rerender(true);
      refreshChats();
    } catch (err) {
      toast(err.message, "error");
      clearEditMode();
    }
  }

  // ---------- composer wiring ----------
  function composerApp() {
    return {
      get caps() { return S.caps; },
      get webSearchDefault() {
        return S.caps && S.caps.web_search ? S.caps.web_search.enabled : false;
      },
      toast,
      get onSend() { return handleSend; },
      get onStop() { return stopGeneration; }
    };
  }

  // ---------- sidebar mobile ----------
  function openSidebar() {
    $("sidebar").classList.add("open");
    $("sidebar-overlay").classList.add("show");
  }
  function closeSidebar() {
    $("sidebar").classList.remove("open");
    $("sidebar-overlay").classList.remove("show");
  }

  // ---------- welcome composer ----------
  function renderExamplePrompts() {
    document.querySelectorAll(".example-prompt").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.prompt;
        const composer = S.composerWelcome;
        composer.setText(p);
        composer.focus();
      });
    });
  }

  // ---------- search input ----------
  let searchTimer = null;
  function wireSearch() {
    const input = $("chat-search");
    input.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        S.searchQuery = input.value.trim();
        refreshChats();
      }, 220);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        input.value = "";
        S.searchQuery = "";
        refreshChats();
        input.blur();
      }
    });
  }

  // ---------- boot ----------
  async function boot() {
    Icons.hydrate(document);
    MD.configure();

    S.composerMain = Composer.create($("composer-chat"), composerApp());
    S.composerWelcome = Composer.create($("composer-welcome"), composerApp());
    S.composerMain.textarea.id = "composer-text-chat";
    S.composerWelcome.textarea.id = "composer-text-welcome";

    SettingsPanel.init({
      toast,
      confirm,
      applyTheme,
      onSettingsSaved: (s) => { S.settings = s; renderWelcomeChip(); },
      onHistoryCleared: async () => {
        await newChat();
        refreshChats();
      },
      get onModelReloaded() { return refreshModelAndCaps; }
    });

    wireScroll();
    wireSearch();
    renderExamplePrompts();

    // top-level buttons
    $("btn-new-chat").addEventListener("click", newChat);
    $("btn-mobile-new").addEventListener("click", newChat);
    $("btn-menu").addEventListener("click", openSidebar);
    $("btn-sidebar-close").addEventListener("click", closeSidebar);
    $("sidebar-overlay").addEventListener("click", closeSidebar);
    $("btn-settings").addEventListener("click", () => {});

    $("btn-pin").addEventListener("click", async () => {
      if (!S.currentChatId) return;
      const c = S.chats.find(x => x.id === S.currentChatId);
      if (!c) return;
      await togglePin(c);
      const now = S.chats.find(x => x.id === S.currentChatId);
      if (now) $("btn-pin").title = now.pinned ? "Unpin" : "Pin";
    });
    $("btn-export").addEventListener("click", () => {
      if (S.currentChatId) window.location.href = "/api/chats/" + S.currentChatId + "/export";
      else toast("Open a conversation first.", "info");
    });
    $("btn-delete").addEventListener("click", () => {
      const c = S.chats.find(x => x.id === S.currentChatId);
      if (c) deleteChat(c);
    });
    $("chat-title").addEventListener("click", () => {
      if (S.currentChatId) startRename();
    });

    // Esc stops generation globally
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && S.generating) stopGeneration();
    });

    try {
      const s = await API.settings();
      S.settings = s;
      applyTheme(s.theme);
    } catch (_) { applyTheme("dark"); }

    await refreshModelAndCaps();
    await refreshChats();

    // periodic status refresh
    setInterval(refreshModelAndCaps, 5000);
    setInterval(() => {
      if (!S.generating) refreshChats();
    }, 30000);
  }

  document.addEventListener("DOMContentLoaded", boot);

  // expose for settings panel hooks
  window.OpenLlama = { applyTheme, toast, confirm };
})();
