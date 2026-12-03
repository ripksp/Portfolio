/**
 * WORKSHOP & WORKFLOW NOTES LOGIC (js/projects.js)
 * Renders window.PORTFOLIO_DATA.projects when populated, or a warm, honest
 * breakdown of the real shipped architecture inside jacobdavis.tech + reserved
 * space for upcoming sanitized Claude support workflows.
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

  function initProjects() {
    const data = window.PORTFOLIO_DATA || {};
    const container = document.getElementById("projects-container");
    if (!container) return;

    const projects = Array.isArray(data.projects) ? data.projects : [];

    if (projects.length) {
      const caseCardsHtml = projects
        .map(
          (p, idx) => `
        <article class="project-card reveal" id="${escapeHtml(p.id)}" data-stagger="${(idx % 4) + 1}">
          <div class="project-head">
            <div>
              ${p.eyebrow ? `<span class="mono-eyebrow">${escapeHtml(p.eyebrow)}</span>` : ""}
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
        </article>`
        )
        .join("");

      const colophonHtml = `
        <article class="panel panel--compact reveal">
          <span class="mono-eyebrow">Also built &amp; running on jacobdavis.tech</span>
          <h2 class="panel-title">Want to test a live domain or browse my 4 Scribe team playbooks?</h2>
          <p class="panel-sub">
            Try the plain-English Website Checkup tool, flip through interactive before-and-after snag sandboxes, or open my single-source 1-Page Resume.
          </p>
          <div class="hero-cta-row">
            <a href="/tools" class="btn btn-primary">Open Website Checkup <span class="arrow" aria-hidden="true">→</span></a>
            <a href="/resume" class="btn btn-secondary">1-Page Resume</a>
            <a href="/" class="btn btn-ghost">← Back to Home</a>
          </div>
        </article>`;

      container.innerHTML = caseCardsHtml + colophonHtml;
    } else {
      container.innerHTML = `
        <article class="project-card reveal">
          <div class="project-head">
            <div>
              <span class="mono-eyebrow">Live on jacobdavis.tech</span>
              <h2 class="project-name">What's Built &amp; Running Here Today</h2>
              <div class="project-cat">Practical tools designed to make tough technical moments feel simple</div>
            </div>
            <span class="status-pill">Shipped in Repo</span>
          </div>

          <div class="grid-3">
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

            <div class="sop-card">
              <span class="mono-eyebrow">03 · Team Shortcuts</span>
              <h3 class="health-title">Visual Scribe Triage Playbooks</h3>
              <p class="health-copy">
                Four structured support guides pairing plain-language customer reassurance notes with step-by-step checks for domain launches, security locks, sold-out menu combos, and kitchen printers.
              </p>
              <div><a href="/tools#scribe-guides-grid" class="btn btn-secondary btn-sm">Browse 4 Playbooks →</a></div>
            </div>
          </div>
        </article>

        <article class="panel reveal">
          <span class="mono-eyebrow">Saved space on the workbench</span>
          <h2 class="panel-title">Upcoming: Sanitized AI &amp; Support Workflow Examples</h2>
          <p class="panel-sub">
            I'm putting together sanitized write-ups on how I use Claude and structured Scribe templates to speed up ticket summaries, payload comparisons, and specialist onboarding—without ever sharing private merchant or internal company data.
          </p>
          <div class="hero-cta-row">
            <a href="/#work" class="btn btn-primary">Read 3 Friday-Rush Stories <span class="arrow" aria-hidden="true">→</span></a>
            <a href="/tools" class="btn btn-secondary">Try Website Checkup</a>
            <a href="/" class="btn btn-ghost">← Back to Home</a>
          </div>
        </article>
      `;
    }

    if (window.JD && typeof window.JD.observeReveals === "function") {
      window.JD.observeReveals(container);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initProjects);
  } else {
    initProjects();
  }
})();
