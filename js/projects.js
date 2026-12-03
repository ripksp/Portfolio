/**
 * CASE NOTES & TOPIC FILTER LOGIC (js/projects.js)
 * Renders window.PORTFOLIO_DATA.projects with interactive topic filtering
 * (`all`, `menus-pos`, `storefronts-apps`, `loyalty-retention`, `tracking-pixels`)
 * so both today's 4 cases and incoming anonymized DoorDash cases filter cleanly.
 */

(function () {
  "use strict";

  const escapeHtml = (str) =>
    window.JD && window.JD.escapeHtml
      ? window.JD.escapeHtml(str)
      : String(str == null ? "" : str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#039;");

  const TOPIC_META = {
    all: "All Cases",
    "menus-pos": "Menus & POS",
    "storefronts-apps": "Storefronts & Apps",
    "loyalty-retention": "Loyalty & Retention",
    "tracking-pixels": "Tracking & Pixels"
  };

  function normalizeTopic(raw) {
    const key = String(raw || "")
      .trim()
      .toLowerCase();
    return Object.prototype.hasOwnProperty.call(TOPIC_META, key) && key !== "all" ? key : "menus-pos";
  }

  function initProjects() {
    const data = window.PORTFOLIO_DATA || {};
    const container = document.getElementById("projects-container");
    const toolbar = document.getElementById("projects-topic-toolbar");
    const statusEl = document.getElementById("projects-topic-status");
    const heroLead = document.getElementById("projects-hero-lead");
    if (!container) return;

    const projects = Array.isArray(data.projects) ? data.projects : [];
    const filterBtns = toolbar ? Array.from(toolbar.querySelectorAll("[data-project-topic]")) : [];

    if (!projects.length) {
      if (toolbar) toolbar.hidden = true;
      container.innerHTML = `
        <article class="project-card reveal is-visible">
          <div class="project-head">
            <div>
              <span class="mono-eyebrow">Live on jacobdavis.tech</span>
              <h2 class="project-name">What's Built &amp; Running Here Today</h2>
              <div class="project-cat">Practical tools designed to make tough technical moments feel simple</div>
            </div>
            <span class="status-pill">Shipped in Repo</span>
          </div>

          <div class="grid-2">
            <div class="sop-card">
              <span class="mono-eyebrow">01 · Plain-English Checkup</span>
              <h3 class="health-title">Human-First Domain &amp; HTTPS Inspector</h3>
              <p class="health-copy">
                Connects to a hardened PHP endpoint (<code>/api/dns-lookup.php</code>) that checks live DNS records and port 443 certificates, then translates them into three calm answers a busy restaurant owner can understand immediately.
              </p>
              <div><a href="/tools" class="btn btn-secondary btn-sm">Open Website Checkup →</a></div>
            </div>

            <div class="sop-card">
              <span class="mono-eyebrow">02 · Single Source of Truth</span>
              <h3 class="health-title">One Profile File → Web &amp; 1-Page PDF</h3>
              <p class="health-copy">
                Every story, career chapter, and recognition card lives once in <code>data/profile.js</code>, updating the homepage, the interactive Living Resume, and a Python ReportLab 1-page PDF compiler automatically.
              </p>
              <div><a href="/resume" class="btn btn-secondary btn-sm">View Living Resume →</a></div>
            </div>
          </div>
        </article>
      `;
      return;
    }

    if (heroLead) {
      heroLead.textContent = `${projects.length} real, anonymized online ordering cases that took extra digging—filter by workstream below to see what went wrong, how we worked through it together, and what helped the partner move forward.`;
    }

    const params = new URLSearchParams(window.location.search || "");
    const initialParam = String(params.get("topic") || "all")
      .trim()
      .toLowerCase();
    let activeTopic = Object.prototype.hasOwnProperty.call(TOPIC_META, initialParam) ? initialParam : "all";

    function countForTopic(topicKey) {
      if (topicKey === "all") return projects.length;
      return projects.filter((p) => normalizeTopic(p.topic) === topicKey).length;
    }

    function syncTopicButtons() {
      filterBtns.forEach((btn) => {
        const key = btn.getAttribute("data-project-topic") || "all";
        const baseLabel = TOPIC_META[key] || key;
        const count = countForTopic(key);
        btn.textContent = `${baseLabel} (${count})`;
        btn.setAttribute("aria-pressed", String(key === activeTopic));
      });
    }

    const colophonHtml = `
      <article class="panel panel--compact reveal is-visible">
        <span class="mono-eyebrow">Also built &amp; running on jacobdavis.tech</span>
        <h2 class="panel-title">Want to test a live domain or view my 1-page resume?</h2>
        <p class="panel-sub">
          Try the plain-English Website Checkup tool, inspect interactive before-and-after storefront snags, or open my single-source 1-Page Resume.
        </p>
        <div class="hero-cta-row">
          <a href="/tools" class="btn btn-primary">Open Website Checkup <span class="arrow" aria-hidden="true">→</span></a>
          <a href="/resume" class="btn btn-secondary">1-Page Resume</a>
          <a href="/" class="btn btn-ghost">← Back to Home</a>
        </div>
      </article>`;

    function renderTopic(topicKey, animateImmediately) {
      activeTopic = topicKey;
      syncTopicButtons();

      const filtered =
        topicKey === "all" ? projects : projects.filter((p) => normalizeTopic(p.topic) === topicKey);

      if (statusEl) {
        const topicName = TOPIC_META[topicKey] || "Selected";
        statusEl.textContent =
          topicKey === "all"
            ? `Showing all ${projects.length} anonymized case notes`
            : `Showing ${filtered.length} of ${projects.length} in ${topicName}`;
      }

      if (!filtered.length) {
        const topicName = TOPIC_META[topicKey] || "this category";
        container.innerHTML =
          `<article class="project-card reveal is-visible" id="empty-topic-card">
            <div class="project-head">
              <div>
                <span class="mono-eyebrow">${escapeHtml(topicName.toUpperCase())}</span>
                <h2 class="project-name">Additional anonymized ${escapeHtml(topicName)} notes incoming</h2>
                <div class="project-cat">Storefront builds, custom domains/TLS, Google ordering links, and branded App Store / Google Play launches make up ~25%+ of my day-to-day DoorDash queue.</div>
              </div>
              <span class="status-pill">Sanitizing Cases</span>
            </div>
            <p class="panel-sub">
              More sanitized merchant case notes in this bucket are being added next. Meanwhile, test a live custom domain &amp; HTTPS padlock checkup on <code>/tools</code> or view all current case notes!
            </p>
            <div class="hero-cta-row">
              <button type="button" class="btn btn-primary btn-sm" id="reset-topic-filter-btn">Show All ${projects.length} Cases</button>
              <a href="/tools" class="btn btn-secondary btn-sm">Try Website Checkup →</a>
            </div>
          </article>` + colophonHtml;

        const resetBtn = document.getElementById("reset-topic-filter-btn");
        if (resetBtn) {
          resetBtn.addEventListener("click", () => renderTopic("all", true));
        }
        return;
      }

      const caseCardsHtml = filtered
        .map((p, idx) => {
          const pTopic = normalizeTopic(p.topic);
          const topicBadge = TOPIC_META[pTopic] || "Case Note";
          return `
        <article class="project-card ${animateImmediately ? "is-visible" : "reveal"}" id="${escapeHtml(p.id)}" data-topic="${escapeHtml(pTopic)}" data-stagger="${(idx % 4) + 1}">
          <div class="project-head">
            <div>
              <div class="project-eyebrow-row">
                ${p.eyebrow ? `<span class="mono-eyebrow">${escapeHtml(p.eyebrow)}</span>` : ""}
                <span class="case-topic-tag">${escapeHtml(topicBadge)}</span>
              </div>
              <h2 class="project-name">${escapeHtml(p.name)}</h2>
              <div class="project-cat">${escapeHtml(p.category)}</div>
            </div>
            ${p.badge ? `<span class="status-pill">${escapeHtml(p.badge)}</span>` : ""}
          </div>
          <div class="grid-2">
            <div class="project-block">
              <div class="mono-eyebrow">${escapeHtml(p.challengeLabel || "The Situation & Stakes")}</div>
              <h3>${escapeHtml(p.challengeTitle || "Challenge")}</h3>
              <p>${escapeHtml(p.challenge)}</p>
            </div>
            <div class="project-block">
              <div class="mono-eyebrow">${escapeHtml(p.solutionLabel || "How I Stepped In & Solved It")}</div>
              <h3>${escapeHtml(p.solutionTitle || "Solution")}</h3>
              <p>${escapeHtml(p.solution)}</p>
              ${
                Array.isArray(p.highlights) && p.highlights.length
                  ? `<ul class="bullets">${p.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}</ul>`
                  : ""
              }
            </div>
          </div>
          ${
            Array.isArray(p.stack) && p.stack.length
              ? `<div class="tag-row journey-tags">${p.stack.map((s) => `<span class="tech-tag">${escapeHtml(s)}</span>`).join("")}</div>`
              : ""
          }
        </article>`;
        })
        .join("");

      container.innerHTML = caseCardsHtml + colophonHtml;

      if (!animateImmediately && window.JD && typeof window.JD.observeReveals === "function") {
        window.JD.observeReveals(container);
      }
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTopic = btn.getAttribute("data-project-topic") || "all";
        if (nextTopic !== activeTopic) {
          renderTopic(nextTopic, true);
        }
      });
    });

    renderTopic(activeTopic, false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initProjects);
  } else {
    initProjects();
  }
})();
