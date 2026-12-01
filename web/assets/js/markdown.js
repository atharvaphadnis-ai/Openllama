/* OpenLlama — markdown rendering with syntax highlighting and copy buttons */
(function () {
  "use strict";

  function configure() {
    if (typeof marked === "undefined") return;
    marked.setOptions({
      gfm: true,
      breaks: true
    });

    const renderer = new marked.Renderer();
    renderer.code = function (codeOrToken, infoLang) {
      // marked v15 passes a token object; older versions pass (code, lang).
      let code, lang;
      if (typeof codeOrToken === "object" && codeOrToken !== null) {
        code = codeOrToken.text;
        lang = codeOrToken.lang;
      } else {
        code = codeOrToken;
        lang = infoLang;
      }
      const language = (lang || "").trim().split(/\s+/)[0];
      let highlighted = "";
      let shownLang = language;
      try {
        if (language && window.hljs && hljs.getLanguage(language)) {
          highlighted = hljs.highlight(code, { language }).value;
        } else if (window.hljs) {
          const auto = hljs.highlightAuto(code);
          highlighted = auto.value;
          shownLang = shownLang || (auto.language || "");
        } else {
          highlighted = escapeHtml(code);
        }
      } catch (_) {
        highlighted = escapeHtml(code);
      }
      const b64 = btoa(unescape(encodeURIComponent(code)));
      return '<div class="code-block" data-code="' + b64 + '">' +
        '<div class="code-block-header">' +
          '<span class="code-lang">' + escapeHtml(shownLang || "text") + '</span>' +
          '<button class="code-copy" type="button">' +
            Icons.svgMarkup("copy") + '<span>Copy</span>' +
          '</button>' +
        '</div>' +
        '<pre><code class="hljs">' + highlighted + '</code></pre>' +
      '</div>';
    };
    marked.use({ renderer: renderer });
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function render(text) {
    if (typeof marked === "undefined") return escapeHtml(text);
    let html;
    try {
      html = marked.parse(text || "");
    } catch (_) {
      return "<p>" + escapeHtml(text || "") + "</p>";
    }
    if (typeof DOMPurify !== "undefined") {
      html = DOMPurify.sanitize(html, { ADD_ATTR: ["data-code"] });
    }
    return html;
  }

  function decorate(container) {
    // Wire copy buttons inside rendered markdown.
    container.querySelectorAll(".code-block").forEach(block => {
      if (block.dataset.wired) return;
      block.dataset.wired = "1";
      const btn = block.querySelector(".code-copy");
      if (!btn) return;
      btn.addEventListener("click", async () => {
        let code = "";
        try { code = decodeURIComponent(escape(atob(block.dataset.code || ""))); } catch (_) {}
        const label = btn.querySelector("span");
        try {
          await navigator.clipboard.writeText(code);
        } catch (_) {
          const ta = document.createElement("textarea");
          ta.value = code;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        if (label) {
          const old = label.textContent;
          label.textContent = "Copied";
          setTimeout(() => { label.textContent = old; }, 1200);
        }
      });
    });
  }

  window.MD = { render, decorate, configure, escapeHtml };
  document.addEventListener("DOMContentLoaded", configure);
})();
