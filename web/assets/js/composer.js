/* OpenLlama — chat composer (shared by welcome screen and chat view) */
(function () {
  "use strict";

  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function humanSize(n) {
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }

  const docExt = "pdf txt md markdown py js ts tsx jsx go html htm css json xml csv yml yaml toml sh bat ps1 sql rs java c h cpp hpp rb php kt swift ini log cfg conf env r lua diff";
  const imgExt = "png jpg jpeg webp";

  /**
   * create(container, app)
   *  app: shared application context {caps, generating, toast, onSend, onStop, webSearchDefault}
   */
  function create(container, app) {
    const root = el(`
      <div class="composer-inner">
        <div class="attach-row"></div>
        <div class="composer-input-row">
          <button class="tool-btn attach-btn" type="button" title="Attach files"></button>
          <textarea id="composer-text" rows="1" placeholder="Message OpenLlama…" spellcheck="true"></textarea>
          <div class="composer-tools">
            <button class="tool-btn web-btn" type="button" title="Web search"></button>
            <button class="send-btn" type="button" title="Send"></button>
          </div>
        </div>
        <input type="file" multiple class="file-input" style="display:none">
      </div>
    `);
    container.innerHTML = "";
    container.appendChild(root);

    const textarea = root.querySelector("#composer-text");
    const attachRow = root.querySelector(".attach-row");
    const attachBtn = root.querySelector(".attach-btn");
    const webBtn = root.querySelector(".web-btn");
    const sendBtn = root.querySelector(".send-btn");
    const fileInput = root.querySelector(".file-input");

    attachBtn.appendChild(Icons.iconEl("paperclip"));
    webBtn.appendChild(Icons.iconEl("globe"));
    sendBtn.appendChild(Icons.iconEl("arrow-up"));

    const attachments = [];
    let webSearch = !!(app.webSearchDefault);
    let generating = false;

    function refreshWebBtn() {
      webBtn.classList.toggle("active", webSearch);
      const provider = app.caps && app.caps.web_search ? app.caps.web_search.provider : "";
      const configured = app.caps && app.caps.web_search ? app.caps.web_search.configured : false;
      webBtn.title = "Web search" + (webSearch ? " (on" : " (off") +
        (provider ? " — " + provider : "") +
        (configured ? "" : " — not configured") + ")";
    }

    function refreshAttachBtn() {
      const vision = app.caps && app.caps.vision;
      attachBtn.title = vision
        ? "Attach images or documents"
        : "Attach documents (image input unavailable: this model has no vision support)";
      fileInput.accept = vision
        ? ".png,.jpg,.jpeg,.webp," + extList(docExt)
        : extList(docExt);
    }

    function extList(s) { return s.split(/\s+/).map(e => "." + e).join(","); }

    function autosize() {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
    }

    function renderAttachments() {
      attachRow.innerHTML = "";
      attachments.forEach((a, i) => {
        const chip = el(`<div class="attach-preview" data-id="${a.id}"></div>`);
        if (a.kind === "image" && a.previewUrl) {
          chip.appendChild(el(`<img class="ap-thumb" src="${a.previewUrl}" alt="">`));
        } else {
          const ic = el(`<span class="ap-icon"></span>`);
          ic.appendChild(Icons.iconEl(a.kind === "image" ? "image" : "file"));
          chip.appendChild(ic);
        }
        chip.appendChild(el(`<div class="ap-info">
          <div class="ap-name"></div>
          <div class="ap-meta">${a.kind === "image" ? "image" : "document"} · ${humanSize(a.size)}</div>
        </div>`));
        chip.querySelector(".ap-name").textContent = a.name;
        const rm = el(`<button class="ap-remove" type="button" title="Remove"></button>`);
        rm.appendChild(Icons.iconEl("x"));
        rm.addEventListener("click", async () => {
          attachments.splice(i, 1);
          renderAttachments();
          if (a.uploaded) { try { await API.removeAttachment(a.id); } catch (_) {} }
        });
        chip.appendChild(rm);
        attachRow.appendChild(chip);
      });
    }

    async function handleFiles(files) {
      const vision = app.caps && app.caps.vision;
      for (const f of files) {
        const ext = (f.name.split(".").pop() || "").toLowerCase();
        if (!vision && imgExt.split(" ").includes(ext)) {
          app.toast("Image input is disabled: the loaded model has no vision support (no mmproj projector). Text and document attachments still work.", "error");
          continue;
        }
        const local = { id: "tmp-" + Math.random().toString(36).slice(2), name: f.name, kind: imgExt.split(" ").includes(ext) ? "image" : "document", size: f.size, previewUrl: null, uploading: true };
        if (local.kind === "image") {
          try { local.previewUrl = URL.createObjectURL(f); } catch (_) {}
        }
        attachments.push(local);
        renderAttachments();
        try {
          const res = await API.uploadFiles([f]);
          const saved = res.attachments && res.attachments[0];
          if (saved) {
            local.id = saved.id;
            local.uploaded = true;
            local.size = saved.size;
            if (saved.kind === "image") {
              local.previewUrl = "/api/attachments/" + saved.id + "/content";
            }
          }
          if (res.errors && res.errors.length) app.toast(res.errors.join("; "), "error");
        } catch (err) {
          const idx = attachments.indexOf(local);
          if (idx >= 0) attachments.splice(idx, 1);
          renderAttachments();
          app.toast(err.message || "Upload failed", "error");
        }
        renderAttachments();
      }
      refreshAttachBtn();
    }

    attachBtn.addEventListener("click", () => {
      if (generating) return;
      fileInput.value = "";
      fileInput.click();
    });
    fileInput.addEventListener("change", () => {
      handleFiles(Array.from(fileInput.files || []));
    });

    webBtn.addEventListener("click", () => {
      webSearch = !webSearch;
      refreshWebBtn();
    });

    function setGenerating(on) {
      generating = on;
      sendBtn.innerHTML = "";
      if (on) {
        sendBtn.appendChild(Icons.iconEl("stop"));
        sendBtn.classList.add("stop-mode");
        sendBtn.title = "Stop generating";
        textarea.placeholder = "Generating… press Escape to stop";
      } else {
        sendBtn.appendChild(Icons.iconEl("arrow-up"));
        sendBtn.classList.remove("stop-mode");
        sendBtn.title = "Send";
        textarea.placeholder = "Message OpenLlama…";
      }
      refreshSendState();
    }

    function refreshSendState() {
      sendBtn.disabled = !generating && textarea.value.trim() === "" && attachments.length === 0;
    }

    async function doSend() {
      if (generating) {
        if (app.onStop) app.onStop();
        return;
      }
      const text = textarea.value.trim();
      if (!text && attachments.length === 0) return;
      const uploaded = attachments.filter(a => a.uploaded);
      const payload = {
        text,
        attachments: uploaded.map(a => a.id),
        metas: uploaded.map(a => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))
      };
      textarea.value = "";
      autosize();
      attachments.length = 0;
      renderAttachments();
      refreshSendState();
      if (app.onSend) await app.onSend({ ...payload, web_search: webSearch });
      refreshWebBtn();
      textarea.focus();
    }

    sendBtn.addEventListener("click", doSend);

    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        doSend();
      } else if (e.key === "Escape" && generating) {
        e.preventDefault();
        if (app.onStop) app.onStop();
      }
    });
    textarea.addEventListener("input", autosize);
    textarea.addEventListener("paste", (e) => {
      const files = Array.from(e.clipboardData.files || []);
      if (files.length) {
        e.preventDefault();
        handleFiles(files);
      }
    });

    // drag & drop
    container.addEventListener("dragover", (e) => { e.preventDefault(); container.classList.add("dragging"); });
    container.addEventListener("dragleave", () => container.classList.remove("dragging"));
    container.addEventListener("drop", (e) => {
      e.preventDefault();
      container.classList.remove("dragging");
      if (generating) return;
      handleFiles(Array.from(e.dataTransfer.files || []));
    });

    // sync two composers of the same kind is handled by app via setText()
    refreshWebBtn();
    refreshAttachBtn();
    setGenerating(false);
    autosize();

    return {
      el: root,
      textarea,
      setGenerating,
      refreshSendState,
      refreshCaps: () => { refreshWebBtn(); refreshAttachBtn(); },
      setWebSearch: (v) => { webSearch = !!v; refreshWebBtn(); },
      setText: (t) => { textarea.value = t; autosize(); refreshSendState(); },
      focus: () => textarea.focus(),
      isGenerating: () => generating
    };
  }

  window.Composer = { create };
})();
