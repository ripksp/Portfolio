/**
 * JACOB DAVIS — PEOPLE-FIRST PORTFOLIO APPLICATION LOGIC (js/app.js)
 * Renders from window.PORTFOLIO_DATA (data/profile.js) so a single file edit
 * updates index.html, /resume, and shared UI across all routes.
 *
 * Strict CSP Note: Toggle CSS classes and data-* attributes only (no inline styling).
 */

(function () {
  "use strict";

  document.documentElement.classList.add("js");

  const data = window.PORTFOLIO_DATA || null;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  const tags = (list) =>
    (list || []).map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join("");

  /* ------------------------------------------------------------------------
     1. HOMEPAGE SECTIONS (5 CRISP ACTS)
     ------------------------------------------------------------------------ */
  let revealWorkCard = null;

  const TOPIC_LABELS = {
    all: "All Topics",
    "menus-pos": "Menus & POS",
    "storefronts-apps": "Storefronts & Apps",
    "loyalty-retention": "Loyalty & Retention",
    "tracking-pixels": "Tracking & Pixels"
  };

  function renderWorkStories() {
    const grid = $("#work-grid");
    if (!grid || !data || !Array.isArray(data.caseStudies)) return;

    const filterBtns = $$("[data-work-filter]");
    const subfilterRow = $("#work-subfilter-row");
    const moreRow = $("#work-more-row");
    const flipAllBtn = $("#flip-all-stories-btn");
    const PAGE_LIMIT = 6;

    let activeFilter = "featured";
    let activeTopic = "all";
    let showAllCards = false;

    function isCaseInFilter(cs, filterKey) {
      if (filterKey === "featured") {
        if (typeof cs.featured === "boolean") return cs.featured;
        return Array.isArray(cs.groups) && cs.groups.includes("featured");
      }
      const groups = Array.isArray(cs.groups) ? cs.groups : [];
      return groups.includes(filterKey);
    }

    function getFilteredCases(filterKey, topicKey) {
      let list = data.caseStudies.filter((cs) => isCaseInFilter(cs, filterKey));
      if (filterKey === "featured") {
        list = list.slice(0, 3);
      } else if (topicKey && topicKey !== "all") {
        list = list.filter((cs) => (cs.topic || "menus-pos") === topicKey);
      }
      return list;
    }

    function syncFilterButtonCounts() {
      const labelMap = {
        featured: "Featured",
        doordash: "DoorDash Cases",
        pos: "Prior POS & Kiosk"
      };
      filterBtns.forEach((btn) => {
        const key = btn.getAttribute("data-work-filter") || "";
        if (!labelMap[key]) return;
        const count =
          key === "featured"
            ? Math.min(3, data.caseStudies.filter((cs) => isCaseInFilter(cs, "featured")).length)
            : data.caseStudies.filter((cs) => isCaseInFilter(cs, key)).length;
        btn.textContent = `${labelMap[key]} (${count})`;
      });
    }

    function renderSubfilterBar(filterKey) {
      if (!subfilterRow) return;
      const allInGroup = data.caseStudies.filter((cs) => isCaseInFilter(cs, filterKey));
      if (filterKey !== "doordash" || allInGroup.length <= 4) {
        subfilterRow.hidden = true;
        subfilterRow.innerHTML = "";
        return;
      }

      const topicKeys = ["all", "menus-pos", "storefronts-apps", "loyalty-retention", "tracking-pixels"];
      const pills = topicKeys
        .map((tKey) => {
          const count =
            tKey === "all"
              ? allInGroup.length
              : allInGroup.filter((c) => (c.topic || "menus-pos") === tKey).length;
          if (tKey !== "all" && count === 0) return "";
          const label = TOPIC_LABELS[tKey] || tKey;
          return `<button type="button" class="work-subfilter-chip" data-work-topic="${escapeHtml(tKey)}" aria-pressed="${activeTopic === tKey ? "true" : "false"}">${escapeHtml(label)} (${count})</button>`;
        })
        .filter(Boolean)
        .join("");

      subfilterRow.hidden = false;
      subfilterRow.innerHTML = `<span class="work-subfilter-label">Filter by area:</span><div class="work-subfilter-pills" role="group" aria-label="Filter DoorDash cases by topic">${pills}</div>`;

      $$("[data-work-topic]", subfilterRow).forEach((chip) => {
        chip.addEventListener("click", () => {
          activeTopic = chip.getAttribute("data-work-topic") || "all";
          showAllCards = false;
          renderGrid(activeFilter, true);
        });
      });
    }

    function setCardFlipped(card, flipped, focusTarget) {
      card.setAttribute("data-flipped", String(flipped));
      const front = $(".story-face--front", card);
      const back = $(".story-face--back", card);
      const frontBtn = $(".story-face--front [data-flip-toggle]", card);
      const backBtn = $(".story-face--back [data-flip-toggle]", card);

      if (front) front.setAttribute("aria-hidden", String(flipped));
      if (back) back.setAttribute("aria-hidden", String(!flipped));
      if (frontBtn) frontBtn.setAttribute("aria-expanded", String(flipped));

      if (focusTarget) {
        const btnToFocus = flipped ? backBtn : frontBtn;
        if (btnToFocus) btnToFocus.focus();
      }
    }

    function syncFlipAllButton() {
      if (!flipAllBtn) return;
      const cards = $$(".story-flip-card", grid);
      const allFlipped = cards.length > 0 && cards.every((c) => c.getAttribute("data-flipped") === "true");
      flipAllBtn.setAttribute("aria-pressed", String(allFlipped));
      flipAllBtn.textContent = allFlipped ? "↻ Flip back" : "↻ Flip all";
    }

    function renderGrid(filterKey, animateIn) {
      activeFilter = filterKey;
      syncFilterButtonCounts();
      renderSubfilterBar(filterKey);

      const allMatching = getFilteredCases(filterKey, activeTopic);
      const needsPagination = filterKey !== "featured" && allMatching.length > PAGE_LIMIT;
      const visibleCases = needsPagination && !showAllCards ? allMatching.slice(0, PAGE_LIMIT) : allMatching;

      grid.setAttribute("data-story-count", String(visibleCases.length));
      grid.classList.toggle("stories-grid--dense", visibleCases.length >= 6);

      filterBtns.forEach((btn) => {
        const isMatch = btn.getAttribute("data-work-filter") === filterKey;
        btn.setAttribute("aria-pressed", String(isMatch));
      });

      grid.innerHTML = visibleCases
        .map(
          (cs, idx) => `
        <article class="story-flip-card ${animateIn ? "is-visible" : "reveal"}" id="${escapeHtml(cs.id)}" data-flipped="false" data-stagger="${(idx % 4) + 1}">
          <div class="story-flip-inner">
            <!-- People-First Human Story Front -->
            <div class="story-face story-face--front">
              <div class="story-card-top">
                <span class="story-org">${escapeHtml(cs.organization)}</span>
                <span class="story-stamp">${escapeHtml(cs.stamp || cs.category)}</span>
              </div>
              <h3 class="story-card-title">${escapeHtml(cs.title)}</h3>
              <div class="story-moments">
                <div class="story-moment-block">
                  <strong>The human moment</strong>
                  <p>${escapeHtml(cs.humanMoment || cs.problem)}</p>
                </div>
                <div class="story-moment-block">
                  <strong>How we solved it</strong>
                  <p>${escapeHtml(cs.humanAction || cs.resolution)}</p>
                </div>
              </div>
              <div class="story-outcome-pill">✓ ${escapeHtml(cs.humanOutcome || cs.metrics)}</div>
              <button type="button" class="story-flip-btn" data-flip-toggle aria-expanded="false">
                <span>↻ Flip for technical receipt</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            <!-- Concise Technical Receipt Back -->
            <div class="story-face story-face--back" aria-hidden="true">
              <div class="story-card-top">
                <span class="story-org">UNDER THE HOOD</span>
                <span class="story-stamp">Technical Receipt</span>
              </div>
              <h3 class="story-card-title">${escapeHtml(cs.category)}</h3>
              <ul class="receipt-list">
                <li><strong>Symptom:</strong>${escapeHtml(cs.problem)}</li>
                <li><strong>Triage:</strong>${escapeHtml(cs.diagnostics)}</li>
                <li><strong>Fix:</strong>${escapeHtml(cs.resolution)}</li>
              </ul>
              ${cs.receiptCode ? `<pre class="receipt-pre">${escapeHtml(cs.receiptCode)}</pre>` : ""}
              <div class="tag-row">${tags(cs.tags)}</div>
              <button type="button" class="story-flip-btn" data-flip-toggle>
                <span>↻ Back to the human story</span>
                <span aria-hidden="true">←</span>
              </button>
            </div>
          </div>
        </article>`
        )
        .join("");

      if (moreRow) {
        if (needsPagination) {
          moreRow.hidden = false;
          const remaining = allMatching.length - PAGE_LIMIT;
          moreRow.innerHTML = showAllCards
            ? `<button type="button" class="btn btn-secondary btn-sm" id="work-toggle-more-btn">Show compact view (first ${PAGE_LIMIT}) ↑</button>
               <a href="/projects" class="btn btn-ghost btn-sm">Read full Case Notes (${Array.isArray(data.projects) ? data.projects.length : allMatching.length}) →</a>`
            : `<button type="button" class="btn btn-secondary btn-sm" id="work-toggle-more-btn">Show all ${allMatching.length} cases (+${remaining} more) ↓</button>
               <a href="/projects" class="btn btn-ghost btn-sm">Browse by topic in Case Notes →</a>`;
          const toggleMoreBtn = $("#work-toggle-more-btn", moreRow);
          if (toggleMoreBtn) {
            toggleMoreBtn.addEventListener("click", () => {
              showAllCards = !showAllCards;
              renderGrid(activeFilter, true);
            });
          }
        } else {
          moreRow.hidden = true;
          moreRow.innerHTML = "";
        }
      }

      $$(".story-flip-card", grid).forEach((card) => {
        $$("[data-flip-toggle]", card).forEach((btn) => {
          btn.addEventListener("click", () => {
            const next = card.getAttribute("data-flipped") !== "true";
            setCardFlipped(card, next, true);
            syncFlipAllButton();
          });
        });
      });

      syncFlipAllButton();
      if (!animateIn) {
        observeReveals(grid);
      }
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextFilter = btn.getAttribute("data-work-filter") || "featured";
        if (nextFilter !== activeFilter) {
          activeTopic = "all";
          showAllCards = false;
          renderGrid(nextFilter, true);
        }
      });
    });

    if (flipAllBtn) {
      flipAllBtn.addEventListener("click", () => {
        const cards = $$(".story-flip-card", grid);
        const target = !cards.every((c) => c.getAttribute("data-flipped") === "true");
        cards.forEach((c) => setCardFlipped(c, target, false));
        syncFlipAllButton();
      });
    }

    revealWorkCard = function (caseId) {
      const normalizedId = caseId === "case-dns" ? "case-dual-menu" : caseId;
      let existing = document.getElementById(normalizedId);
      if (existing) return existing;

      const found = data.caseStudies.find((c) => c.id === normalizedId);
      if (!found || !Array.isArray(found.groups) || !found.groups.length) return null;

      const targetFilter = isCaseInFilter(found, "featured") ? "featured" : found.groups[0];
      activeTopic = "all";
      showAllCards = true;
      renderGrid(targetFilter, true);
      return document.getElementById(normalizedId);
    };

    renderGrid("featured", false);
  }

  function renderStory() {
    const el = $("#philosophy-paragraphs");
    if (!el || !data) return;
    el.innerHTML = (data.summary.philosophyParagraphs || [])
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");
  }

  function renderPillars() {
    const el = $("#pillars-grid");
    if (!el || !data) return;
    el.innerHTML = (data.pillars || [])
      .map((p, idx) => {
        return `
        <article class="ledger-item reveal" id="${escapeHtml(p.id)}" data-stagger="${(idx % 4) + 1}">
          <span class="pillar-num">${escapeHtml(p.code)}</span>
          <h3 class="pillar-title">${escapeHtml(p.title)}</h3>
          <p class="pillar-desc">${escapeHtml(p.description)}</p>
          ${
            p.keepsakeStamp
              ? `<div class="keepsake-stamp-block">
                   <span class="keepsake-stamp-badge">✦ ${escapeHtml(p.keepsakeStamp)}</span>
                   ${p.keepsakeNote ? `<p class="keepsake-stamp-note">${escapeHtml(p.keepsakeNote)}</p>` : ""}
                 </div>`
              : ""
          }
        </article>`;
      })
      .join("");
  }

  function renderJourneyPass() {
    const tabsWrap = $("#journey-tabs");
    const panelsWrap = $("#journey-panels");
    if (!tabsWrap || !panelsWrap || !data || !Array.isArray(data.experience)) return;

    let activeIdx = 0;

    tabsWrap.innerHTML = data.experience
      .map(
        (exp, idx) => `
        <button
          type="button"
          class="journey-tab"
          role="tab"
          id="jtab-${escapeHtml(exp.id)}"
          aria-controls="${escapeHtml(exp.id)}"
          aria-selected="${idx === 0 ? "true" : "false"}"
          tabindex="${idx === 0 ? "0" : "-1"}"
          data-exp-idx="${idx}"
        >
          <span>${escapeHtml(exp.shortLabel || exp.company)}</span>
          <span class="journey-tab-year">${escapeHtml(exp.yearBadge || exp.period)}</span>
        </button>`
      )
      .join("");

    panelsWrap.innerHTML = data.experience
      .map(
        (exp, idx) => `
        <article
          class="journey-panel"
          role="tabpanel"
          id="${escapeHtml(exp.id)}"
          aria-labelledby="jtab-${escapeHtml(exp.id)}"
          ${idx === 0 ? "" : "hidden"}
        >
          <div class="journey-panel-head">
            <div>
              <h3 class="journey-role">${escapeHtml(exp.role)}</h3>
              <div class="journey-company"><strong>${escapeHtml(exp.company)}</strong> · ${escapeHtml(exp.location)}</div>
            </div>
            <span class="status-pill">${escapeHtml(exp.period)}</span>
          </div>

          <p class="journey-summary">${escapeHtml(exp.summary)}</p>

          <div class="journey-columns">
            <div class="journey-col">
              <div class="journey-box-title">${exp.current ? "How I show up for partners &amp; teams" : "How I showed up for people &amp; peers"}</div>
              <ul class="bullets">
                ${(exp.humanHighlights || exp.bullets).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
              </ul>
            </div>

            <div class="journey-col journey-col--scope">
              <div class="journey-box-title">${exp.current ? "What I work on day to day" : "Systems &amp; technical ownership"}</div>
              <ul class="bullets">
                ${(exp.journeyScopes || (exp.bullets || []).slice(0, 3)).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
              </ul>
              <div class="tag-row journey-tags">${tags(exp.skills)}</div>
            </div>
          </div>
        </article>`
      )
      .join("");

    const tabBtns = $$(".journey-tab", tabsWrap);
    const panels = $$(".journey-panel", panelsWrap);

    function updateJourney(idx, focusTab) {
      activeIdx = idx;
      tabBtns.forEach((btn, i) => {
        btn.setAttribute("aria-selected", String(i === activeIdx));
        btn.setAttribute("tabindex", i === activeIdx ? "0" : "-1");
        if (i === activeIdx && focusTab) btn.focus();
      });

      panels.forEach((panel, i) => {
        panel.hidden = i !== activeIdx;
      });
    }

    tabBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => updateJourney(idx, false));

      btn.addEventListener("keydown", (e) => {
        if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        let next = idx;
        if (e.key === "ArrowRight") next = (idx + 1) % tabBtns.length;
        if (e.key === "ArrowLeft") next = (idx - 1 + tabBtns.length) % tabBtns.length;
        if (e.key === "Home") next = 0;
        if (e.key === "End") next = tabBtns.length - 1;
        updateJourney(next, true);
      });
    });
  }

  function renderChecklist() {
    const wrap = $("#lights-up-checklist");
    const meter = $("#checklist-meter");
    const foot = $("#checklist-foot");
    if (!wrap || !data || !Array.isArray(data.checklistItems)) return;

    const state = data.checklistItems.map((item) => Boolean(item.checked));

    function syncCopy() {
      const count = state.filter(Boolean).length;
      const total = state.length;
      if (meter) meter.textContent = `${count} / ${total} checked`;
      if (!foot) return;
      if (count === total) {
        foot.textContent = "All 4 checked — stubborn cases, calm calls, and good team energy are what I enjoy most.";
      } else if (count >= 2) {
        foot.textContent = "Working on stubborn escalations, multi-location puzzles, or remote team connection? Always glad to say hello.";
      } else {
        foot.textContent = "Toggle any habit above—always glad to swap support notes or say hello.";
      }
    }

    wrap.innerHTML = data.checklistItems
      .map(
        (item, idx) => `
        <button
          type="button"
          class="check-row"
          role="checkbox"
          aria-checked="${state[idx] ? "true" : "false"}"
          data-check-idx="${idx}"
        >
          <span class="check-box" aria-hidden="true">✓</span>
          <span>${escapeHtml(item.label)}</span>
        </button>`
      )
      .join("");

    $$(".check-row", wrap).forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-check-idx") || 0);
        state[idx] = !state[idx];
        btn.setAttribute("aria-checked", String(state[idx]));
        syncCopy();
      });
    });

    syncCopy();
  }

  /* ------------------------------------------------------------------------
     2. LIVING RESUME (/resume)
     ------------------------------------------------------------------------ */
  function renderLivingResume() {
    const target = $("#resume-sheet-content");
    if (!target || !data) return;
    const m = data.meta;

    const skills = data.skillsCategories
      .map(
        (cat) => `
        <div class="resume-skill-cat">${escapeHtml(cat.category)}</div>
        <div class="resume-skill-items">${cat.items.map(escapeHtml).join(" · ")}</div>`
      )
      .join("");

    const experience = data.experience
      .map(
        (exp) => `
        <div class="resume-exp-item">
          <div class="resume-exp-top">
            <div>
              <span class="resume-exp-title">${escapeHtml(exp.role)}</span>
              <span class="resume-exp-org"> — ${escapeHtml(exp.company)} (${escapeHtml(exp.location)})</span>
            </div>
            <span class="resume-exp-dates">${escapeHtml(exp.period)}</span>
          </div>
          <ul class="resume-exp-bullets">${exp.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
        </div>`
      )
      .join("");

    const awards = data.recognitionAndCommunity
      .map(
        (r) =>
          `<li><strong>${escapeHtml(r.title)} (${escapeHtml(r.org)}, ${escapeHtml(r.period)}):</strong> ${escapeHtml(r.description)}</li>`
      )
      .join("");

    const education = data.education
      .map(
        (ed) =>
          `<li><strong>${escapeHtml(ed.institution)}</strong> (${escapeHtml(ed.location)}) — ${escapeHtml(ed.credential)} · ${escapeHtml(ed.detail)}</li>`
      )
      .join("");

    target.innerHTML = `
      <header class="resume-sheet-header">
        <div>
          <h1 class="resume-name">${escapeHtml(m.name)}</h1>
          <div class="resume-role-title">${escapeHtml(m.title)}</div>
        </div>
        <div class="resume-contact-list">
          <div>${escapeHtml(m.location)} · ${escapeHtml(m.availability)}</div>
          <div><a href="${escapeHtml(m.websiteUrl)}">${escapeHtml(m.domain)}</a> · <a href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a></div>
          <div><a href="${escapeHtml(m.linkedinUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.linkedinLabel)}</a> · <a href="${escapeHtml(m.githubUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.githubHandle)}</a></div>
        </div>
      </header>
      <section class="resume-section">
        <h2 class="resume-section-heading">Professional Summary</h2>
        <p class="resume-summary-text">${escapeHtml(data.summary.resumeSummary)}</p>
      </section>
      <section class="resume-section">
        <h2 class="resume-section-heading">Core Competencies</h2>
        <div class="resume-skills-table">${skills}</div>
      </section>
      <section class="resume-section">
        <h2 class="resume-section-heading">Professional Experience</h2>
        ${experience}
      </section>
      <section class="resume-section">
        <h2 class="resume-section-heading">Peer Recognition &amp; Community Leadership</h2>
        <ul class="resume-exp-bullets">${awards}</ul>
      </section>
      <section class="resume-section">
        <h2 class="resume-section-heading">Education</h2>
        <ul class="resume-exp-bullets">${education}</ul>
      </section>`;

    const printBtn = $("#resume-print-btn");
    if (printBtn) printBtn.addEventListener("click", () => window.print());
  }

  /* ------------------------------------------------------------------------
     3. SHARED UI (Theme Toggle, Header, Mobile Nav, ScrollSpy, Copy Email)
     ------------------------------------------------------------------------ */
  function setupThemeToggle() {
    const buttons = $$("[data-theme-toggle]");
    if (!buttons.length) return;

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      const isDark = theme === "dark";
      buttons.forEach((b) => {
        b.setAttribute("aria-pressed", String(isDark));
        b.setAttribute(
          "aria-label",
          isDark ? "Switch to sunlit paper theme" : "Switch to night studio theme"
        );
      });
      const metaTheme = $('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute("content", isDark ? "#080e0b" : "#f7f3ea");
      }
      try {
        localStorage.setItem("jd_theme", theme);
      } catch (_e) {
        // Ignore storage errors in private browsing
      }
      document.dispatchEvent(new CustomEvent("jd:themechange", { detail: { theme } }));
    }

    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(current === "dark")));

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        applyTheme(next);
      });
    });
  }

  function setupHeader() {
    const header = $("[data-header]");
    if (!header) return;
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function setupMobileNav() {
    const toggle = $("[data-menu-toggle]");
    const panel = $("#mobile-nav");
    if (!toggle || !panel) return;

    const setOpen = (open) => {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      panel.hidden = !open;
      document.body.classList.toggle("nav-open", open);
      const header = $("[data-header]");
      if (header) header.classList.toggle("is-solid", open);
    };

    toggle.addEventListener("click", () => setOpen(panel.hidden));
    $$("a", panel).forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 940 && !panel.hidden) setOpen(false);
    });
  }

  function setupScrollSpy() {
    const links = $$(".nav-link[data-spy]");
    if (!links.length || !("IntersectionObserver" in window)) return;
    const byId = new Map(links.map((l) => [l.dataset.spy, l]));

    const clearTopIfNeeded = () => {
      if (window.scrollY < 220) {
        links.forEach((l) => l.classList.remove("is-active"));
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 220) {
          links.forEach((l) => l.classList.remove("is-active"));
          return;
        }
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          links.forEach((l) => l.classList.remove("is-active"));
          const link = byId.get(entry.target.id);
          if (link) link.classList.add("is-active");
        });
      },
      { rootMargin: "-42% 0px -50% 0px" }
    );

    byId.forEach((_l, id) => {
      const section = document.getElementById(id);
      if (section) io.observe(section);
    });

    window.addEventListener("scroll", clearTopIfNeeded, { passive: true });
    clearTopIfNeeded();
  }

  let revealObserver = null;

  function observeReveals(root = document) {
    const items = $$(".reveal:not(.is-visible)", root);
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -5% 0px", threshold: 0.04 }
      );
    }
    items.forEach((el) => revealObserver.observe(el));
  }

  function setupEmailCopy() {
    const email = (data && data.meta && data.meta.email) || "jacobdavissupport@gmail.com";
    $$("[data-copy-email]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const original = btn.textContent;
        try {
          await navigator.clipboard.writeText(email);
          btn.textContent = "✓ Copied!";
          setTimeout(() => (btn.textContent = original), 2200);
        } catch (_err) {
          window.location.href = `mailto:${email}`;
        }
      });
    });
  }

  function setupAssistantOpeners() {
    $$("[data-open-assistant]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fab = document.getElementById("ai-assistant-fab");
        const drawer = document.getElementById("ai-assistant-drawer");
        if (fab && drawer && !drawer.classList.contains("open")) fab.click();
      });
    });
  }

  function setupYear() {
    $$("[data-year]").forEach((el) => (el.textContent = String(new Date().getFullYear())));
  }

  function syncCaseNoteCountLinks() {
    if (!data || !Array.isArray(data.projects) || !data.projects.length) return;
    const count = data.projects.length;
    const wbLink = $("#wb-case-notes-link");
    if (wbLink) wbLink.textContent = `📂 Read ${count} Hard-Case Notes →`;
    const toolsLink = $("#tools-case-notes-link");
    if (toolsLink) toolsLink.textContent = `Read ${count} Real Case Notes →`;
  }

  function init() {
    if (data) {
      renderWorkStories();
      renderStory();
      renderPillars();
      renderJourneyPass();
      renderChecklist();
      renderLivingResume();
      syncCaseNoteCountLinks();
    } else {
      console.error("PORTFOLIO_DATA not found. Check data/profile.js.");
    }
    setupThemeToggle();
    setupHeader();
    setupMobileNav();
    setupScrollSpy();
    setupEmailCopy();
    setupAssistantOpeners();
    setupYear();
    observeReveals(document);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.JD = Object.assign(window.JD || {}, {
    escapeHtml,
    observeReveals,
    revealWorkCard: (id) => (typeof revealWorkCard === "function" ? revealWorkCard(id) : document.getElementById(id))
  });
})();
