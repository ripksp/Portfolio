/**
 * INTERACTIVE "5:45 PM CHAOS -> CALM" TACTILE DESK BOARD (js/hero3d.js)
 * Inspired by tactile storyboards on killerportfolio.com:
 * - 3 interactive desk states: Rush -> Calm & Sorted -> Team Guide
 * - Tactile card spotlighting + HTML5 Canvas connecting pinboard thread
 * - Opt-in horse reaction sticky note (plus window.toggleJuanMode hook for Carl)
 * - 100% Strict CSP compliant: CSS classes, data-* attributes, and Canvas 2D only
 */

(function () {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function initTactileDesk() {
    const board = document.getElementById("tactile-desk");
    const stackEl = document.getElementById("desk-cards-stack");
    const badgeEl = document.getElementById("desk-mode-badge");
    const captionEl = document.getElementById("desk-mode-caption");
    const polaroidNoteEl = document.getElementById("desk-polaroid-note");
    const panelEl = document.getElementById("desk-panel");
    const nextBtn = document.getElementById("desk-next-btn");
    const canvas = document.getElementById("desk-canvas");

    const horseBtn = document.getElementById("desk-horse-btn");
    const horseSticky = document.getElementById("horse-sticky");
    const horseTitle = document.getElementById("horse-sticky-title");
    const horseCopy = document.getElementById("horse-sticky-copy");
    const horseNextBtn = document.getElementById("horse-next-btn");
    const horseCloseBtn = document.getElementById("horse-close-btn");

    if (!board || !stackEl) return;

    const data = window.PORTFOLIO_DATA || {};
    const deskModes = (data.hero && data.hero.deskModes) || {};
    const horseReactions =
      (data.hero && Array.isArray(data.hero.horseReactions) && data.hero.horseReactions) || [
        {
          label: "Side-Eye Horse",
          line: "Watching a domain registrar replace a pizzeria's Friday menu with a parking page at 5:44 PM."
        }
      ];

    const modeOrder = ["rush", "calm", "guide"];
    const nextLabels = {
      rush: "Calm the rush →",
      calm: "Turn into team guide →",
      guide: "Replay 5:45 PM rush ↻"
    };

    let currentMode = "rush";
    let focusIndex = 0;
    let horseIndex = 0;

    const tabs = Array.from(board.querySelectorAll(".desk-tab[data-mode]"));

    function drawBoardThreads() {
      if (!canvas || typeof canvas.getContext !== "function") return;
      const rect = board.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const polaroid = board.querySelector(".desk-polaroid");
      const cards = board.querySelectorAll(".desk-card");
      if (!polaroid || !cards.length) return;

      const pRect = polaroid.getBoundingClientRect();
      const targetCard = cards[focusIndex] || cards[0];
      const cRect = targetCard.getBoundingClientRect();

      // Only draw connecting thread when side-by-side on tablet/desktop
      if (Math.abs(pRect.top - cRect.top) > 190 && rect.width < 520) return;

      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      let stroke = isDark ? "rgba(52, 211, 153, 0.34)" : "rgba(11, 122, 85, 0.28)";
      if (currentMode === "rush") {
        stroke = isDark ? "rgba(252, 165, 165, 0.34)" : "rgba(180, 35, 24, 0.24)";
      } else if (currentMode === "guide") {
        stroke = isDark ? "rgba(245, 197, 107, 0.34)" : "rgba(166, 75, 8, 0.26)";
      }

      const startX = pRect.right - rect.left - 8;
      const startY = pRect.top - rect.top + pRect.height * 0.42;
      const endX = cRect.left - rect.left + 4;
      const endY = cRect.top - rect.top + cRect.height * 0.5;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.75;
      ctx.setLineDash(currentMode === "rush" ? [5, 5] : []);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(
        startX + (endX - startX) * 0.45,
        startY - 12,
        startX + (endX - startX) * 0.55,
        endY + 10,
        endX,
        endY
      );
      ctx.stroke();

      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(startX, startY, 3.5, 0, Math.PI * 2);
      ctx.arc(endX, endY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function renderMode(mode, focusTab) {
      if (!deskModes[mode]) return;
      currentMode = mode;
      const cfg = deskModes[mode];

      board.setAttribute("data-desk-mode", mode);
      board.setAttribute("data-focus-card", String(focusIndex));

      tabs.forEach((t) => {
        const active = t.getAttribute("data-mode") === mode;
        t.setAttribute("aria-selected", String(active));
        t.setAttribute("tabindex", active ? "0" : "-1");
        if (active && panelEl) {
          panelEl.setAttribute("aria-labelledby", t.id);
        }
        if (active && focusTab) {
          t.focus();
        }
      });

      if (badgeEl) badgeEl.textContent = cfg.badge || "";
      if (captionEl) captionEl.textContent = cfg.caption || "";
      if (polaroidNoteEl) polaroidNoteEl.textContent = cfg.polaroidNote || "";
      if (nextBtn) nextBtn.textContent = nextLabels[mode] || "Next stage →";

      stackEl.innerHTML = (cfg.cards || [])
        .map(
          (c, idx) => `
          <button type="button" class="desk-card" data-card-idx="${idx}" aria-pressed="${idx === focusIndex}">
            <div class="desk-card-top">
              <span class="desk-card-tag">${esc(c.tag)}</span>
            </div>
            <div class="desk-card-title">${esc(c.title)}</div>
            <p class="desk-card-body">${esc(c.body)}</p>
            <div class="desk-card-foot">${esc(c.foot)}</div>
          </button>`
        )
        .join("");

      Array.from(stackEl.querySelectorAll(".desk-card")).forEach((cardBtn) => {
        cardBtn.addEventListener("click", () => {
          focusIndex = Number(cardBtn.getAttribute("data-card-idx") || 0);
          board.setAttribute("data-focus-card", String(focusIndex));
          Array.from(stackEl.querySelectorAll(".desk-card")).forEach((b, i) => {
            b.setAttribute("aria-pressed", String(i === focusIndex));
          });
          window.requestAnimationFrame(drawBoardThreads);
        });
      });

      window.requestAnimationFrame(drawBoardThreads);
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => {
        renderMode(tab.getAttribute("data-mode"), false);
      });

      tab.addEventListener("keydown", (e) => {
        if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        let nextIdx = idx;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        if (e.key === "Home") nextIdx = 0;
        if (e.key === "End") nextIdx = tabs.length - 1;
        renderMode(tabs[nextIdx].getAttribute("data-mode"), true);
      });
    });

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        const nextMode = modeOrder[(modeOrder.indexOf(currentMode) + 1) % modeOrder.length];
        renderMode(nextMode, false);
      });
    }

    function updateHorseNote() {
      const item = horseReactions[horseIndex % horseReactions.length];
      if (horseTitle) horseTitle.textContent = `🐴 ${item.label}`;
      if (horseCopy) horseCopy.textContent = item.line;
    }

    function setHorseOpen(open, restoreFocus) {
      if (!horseSticky || !horseBtn) return;
      horseSticky.hidden = !open;
      horseBtn.setAttribute("aria-expanded", String(open));
      if (open) {
        updateHorseNote();
      } else if (restoreFocus) {
        horseBtn.focus();
      }
      window.requestAnimationFrame(drawBoardThreads);
    }

    if (horseBtn && horseSticky) {
      horseBtn.addEventListener("click", () => {
        if (horseSticky.hidden) {
          setHorseOpen(true, false);
        } else {
          horseIndex = (horseIndex + 1) % horseReactions.length;
          updateHorseNote();
        }
      });
    }

    if (horseNextBtn) {
      horseNextBtn.addEventListener("click", () => {
        horseIndex = (horseIndex + 1) % horseReactions.length;
        updateHorseNote();
      });
    }

    if (horseCloseBtn) {
      horseCloseBtn.addEventListener("click", () => setHorseOpen(false, true));
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && horseSticky && !horseSticky.hidden) {
        setHorseOpen(false, true);
      }
    });

    // Support Carl's optional easter-egg trigger cleanly
    window.toggleJuanMode = function (enabled) {
      setHorseOpen(Boolean(enabled), false);
      if (enabled) {
        board.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };

    if (sessionStorage.getItem("juan_pending") === "1") {
      sessionStorage.removeItem("juan_pending");
      setHorseOpen(true, false);
    }

    window.addEventListener("resize", () => window.requestAnimationFrame(drawBoardThreads));
    document.addEventListener("jd:themechange", () => window.requestAnimationFrame(drawBoardThreads));

    renderMode("rush", false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTactileDesk);
  } else {
    initTactileDesk();
  }
})();
