/* 投影片控制器：離線可用，所有內容隨包提供；不使用追蹤、第三方字型或登入。 */
(() => {
  const stage = document.querySelector(".stage"),
    theme = document.documentElement.dataset.theme;
  const slides = SLIDES.map((data, index) => {
    const el = document.createElement("section");
    el.className = "slide" + (data.cover ? " cover" : "");
    el.id = `slide-${index + 1}`;
    el.setAttribute(
      "aria-label",
      `${index + 1} / ${SLIDES.length}：${data.title.replace(/<[^>]+>/g, "")}`,
    );
    el.hidden = true;
    el.innerHTML = `${data.cover ? "" : `<header><p class="eyebrow">${data.chapter} / MyPad Windows</p><h2>${data.title}</h2><p class="lead">${data.lead}</p></header>`}<div class="body">${data.body}</div>${data.foot || data.source ? `<p class="footnote">${data.foot || ""}${data.source ? "　參考：" + data.source : ""}</p>` : ""}`;
    stage.append(el);
    return el;
  });
  const outline = document.querySelector("#outline"),
    lightbox = document.querySelector("#lightbox"),
    qrDialog = document.querySelector("#qr-dialog");
  let current = -1;
  const fromHash = () =>
    Math.max(
      0,
      Math.min(
        SLIDES.length - 1,
        Math.floor(Number(location.hash.slice(1)) || 1) - 1,
      ),
    );
  function go(index) {
    index = Math.max(0, Math.min(SLIDES.length - 1, index));
    if (index === current) return;
    if (current >= 0) {
      slides[current].hidden = true;
      slides[current].classList.remove("active");
    }
    current = index;
    slides[current].hidden = false;
    slides[current].classList.add("active");
    slides[current].scrollTop = 0;
    document.querySelector("#counter").textContent =
      `${String(current + 1).padStart(2, "0")} / ${SLIDES.length}`;
    document.querySelector("#progress").style.width =
      `${(100 * (current + 1)) / SLIDES.length}%`;
    document.querySelector("#chapter").textContent = SLIDES[current].chapter;
    document.querySelector("#prev").disabled = current === 0;
    document.querySelector("#next").disabled = current === SLIDES.length - 1;
    document.querySelector("#theme-link").href =
      (theme === "blue" ? "forest.html" : "blue.html") + `#${current + 1}`;
    history.replaceState(null, "", `#${current + 1}`);
    document.title = `${current + 1}. ${SLIDES[current].title.replace(/<[^>]+>/g, "")}｜MyPad 安裝教學`;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  for (let i = 0; i < SLIDES.length; i++) {
    const b = document.createElement("button");
    b.textContent = `${String(i + 1).padStart(2, "0")}　${SLIDES[i].title.replace(/<[^>]+>/g, "")}`;
    b.onclick = () => {
      outline.close();
      go(i);
    };
    document.querySelector("#outline-list").append(b);
  }
  document.querySelector("#prev").onclick = () => go(current - 1);
  document.querySelector("#next").onclick = () => go(current + 1);
  document.querySelector("#open-outline").onclick = () => outline.showModal();
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      document.querySelector("#status").textContent =
        "此瀏覽器不支援全螢幕；可使用瀏覽器的全螢幕功能。";
    }
  }
  document.querySelector("#fullscreen").onclick = fullscreen;
  document.addEventListener(
    "fullscreenchange",
    () =>
      (document.querySelector("#fullscreen").textContent =
        document.fullscreenElement ? "縮回正常" : "全螢幕"),
  );
  document
    .querySelectorAll("[data-close]")
    .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
  for (const d of [outline, lightbox, qrDialog])
    d.addEventListener("click", (e) => {
      if (e.target === d) {
        const r = d.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          d.close();
      }
    });
  async function copy(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "已複製";
    } catch {
      // 離線 file:// 若剪貼簿 API 不可用，提供可選取的文字，不顯示誤導的成功訊息。
      const input = document.createElement("textarea");
      input.value = text;
      button.after(input);
      input.focus();
      input.select();
      button.textContent = "請按 Ctrl+C 複製";
      input.addEventListener("blur", () => input.remove(), { once: true });
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-copy")) copy(b.dataset.copy, b);
    if (b.hasAttribute("data-qr")) qrDialog.showModal();
    if (b.hasAttribute("data-image")) {
      // 直式流程圖以可捲動的原圖顯示，避免投影時縮得太小。
      const panel = lightbox.querySelector(".image-space");
      const flow = b.dataset.image === "login-flow.png";
      lightbox.classList.toggle("flow-view", flow);
      lightbox.querySelector("h2").textContent = flow ? "MyPad 登入資料流向圖" : "操作畫面";
      panel.removeAttribute("tabindex");
      if (flow) {
        panel.replaceChildren(b.querySelector("img").cloneNode());
        panel.tabIndex = 0;
        lightbox.showModal();
        panel.scrollTop = 0;
        panel.focus({ preventScroll: true });
        return;
      }
      const full = b.cloneNode(true);
      full.className = "screen";
      full.removeAttribute("data-image");
      full.setAttribute("tabindex", "-1");
      panel.replaceChildren(full);
      lightbox.showModal();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      document.querySelector("dialog[open]") ||
      e.target.closest("input,textarea,select,[contenteditable]")
    )
      return;
    if (e.key === " " && e.target.closest("button,a")) return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) {
      e.preventDefault();
      go(current + 1);
    }
    if (["ArrowLeft", "PageUp"].includes(e.key)) {
      e.preventDefault();
      go(current - 1);
    }
    if (e.key === "Home") {
      e.preventDefault();
      go(0);
    }
    if (e.key === "End") {
      e.preventDefault();
      go(SLIDES.length - 1);
    }
    if (e.key.toLowerCase() === "f") fullscreen();
  });
  window.addEventListener("hashchange", () => go(fromHash()));
  go(fromHash());
})();
