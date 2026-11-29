/**
 * PLAIN-ENGLISH WEBSITE CHECKUP & UNIFIED WORKBENCH (js/tools.js)
 * - Queries /api/dns-lookup.php and renders 3 warm human health cards above the fold.
 * - Renders a unified 2-tab Support Workbench:
 *   Tab 1: Master-Detail Team Scribe Runbook Binder (4 playbooks)
 *   Tab 2: Interactive Before & After Snag Inspector (2 sandboxes)
 * - Honors deep hashes (#scribe-guides-grid, #sop-01..#sop-04, #sandbox-menu, #sandbox-dns).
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

  function cleanDomainInput(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#:]/)[0]
      .toLowerCase();
  }

  function renderCheckupPayload(payload, isOfflineSnapshot) {
    const pill = document.getElementById("dns-status-pill");
    const timing = document.getElementById("dns-timing");
    const healthGrid = document.getElementById("human-health-grid");
    const dnsTableEl = document.getElementById("dns-records-table");
    const sslTableEl = document.getElementById("ssl-cert-table");

    if (!pill || !timing || !healthGrid || !dnsTableEl || !sslTableEl) return;

    const domain = payload.domain || "website";
    const recs = payload.records || payload.dns || {};
    const aList = Array.isArray(recs.a) ? recs.a : [];
    const aaaaList = Array.isArray(recs.aaaa) ? recs.aaaa : [];
    const cnameList = Array.isArray(recs.cname) ? recs.cname : [];
    const nsList = Array.isArray(recs.ns) ? recs.ns : [];
    const mxList = Array.isArray(recs.mx) ? recs.mx : [];
    const txtList = Array.isArray(recs.txt) ? recs.txt : [];
    const ssl = payload.ssl || {};

    if (isOfflineSnapshot) {
      pill.className = "status-pill warn";
      pill.textContent = `SAVED SNAPSHOT · ${domain}`;
      timing.textContent = "Live lookup active on jacobdavis.tech";
    } else {
      pill.className = "status-pill";
      pill.textContent = `✓ Checked ${domain}`;
      timing.textContent = `${payload.query_time_ms ?? "—"} ms · Live lookup`;
    }

    // 1. Human Health Card: Reachability
    const hasWebAddress = aList.length > 0 || aaaaList.length > 0 || cnameList.length > 0;
    const reachTone = hasWebAddress ? "good" : "warn";
    const reachBadge = hasWebAddress ? "✓ Front Door Open" : "⚠ Needs Attention";
    const reachCopy = hasWebAddress
      ? cnameList.length > 0
        ? `Visitors typing ${domain} connect smoothly to ${cnameList[0].target}. No parked-domain loop detected.`
        : `Visitors typing ${domain} reach a live web server (${aList[0] ? aList[0].ip : aaaaList[0].ipv6}) right away.`
      : `No active website address (A or CNAME) came back—visitors may hit a "site can't be reached" screen.`;

    // 2. Human Health Card: Security Padlock
    const sslActive = ssl.status === "ACTIVE";
    const sslTone = sslActive ? "good" : "warn";
    const daysText =
      typeof ssl.days_remaining === "number" ? ` (${ssl.days_remaining}d left)` : "";
    const sslBadge = sslActive ? "✓ Padlock Trusted" : `⚠ ${ssl.status || "No Lock"}`;
    const sslCopy = sslActive
      ? `Customers see a trusted HTTPS lock from ${ssl.issuer || "a certificate authority"}${daysText}—zero browser warnings.`
      : ssl.status === "EXPIRED"
        ? `The security lock expired on ${ssl.valid_to || "recently"}, warning hungry customers away until renewed.`
        : `No active HTTPS security lock answered on port 443 (${ssl.status || "NONE"}).`;

    // 3. Human Health Card: Team Email
    const hasMx = mxList.length > 0;
    const hasSpf = txtList.some((t) => /v=spf1/i.test(String(t.txt || "")));
    const mailTone = hasMx ? "good" : "warn";
    const mailBadge = hasMx ? (hasSpf ? "✓ Email & Spam-Safe" : "✓ Email Routed") : "○ No Mail Server";
    const mailCopy = hasMx
      ? `Staff email routes to ${mxList[0].target}${
          hasSpf ? " with SPF sender protection active." : "."
        }`
      : `No inbox records (MX) set on ${domain}—fine for a redirect domain, or worth checking if staff expect mail.`;

    healthGrid.innerHTML = `
      <div class="health-card" data-health="${reachTone}">
        <span class="health-badge">${escapeHtml(reachBadge)}</span>
        <h2 class="health-title">Can customers reach the site?</h2>
        <p class="health-copy">${escapeHtml(reachCopy)}</p>
      </div>
      <div class="health-card" data-health="${sslTone}">
        <span class="health-badge">${escapeHtml(sslBadge)}</span>
        <h2 class="health-title">Is the browser padlock healthy?</h2>
        <p class="health-copy">${escapeHtml(sslCopy)}</p>
      </div>
      <div class="health-card" data-health="${mailTone}">
        <span class="health-badge">${escapeHtml(mailBadge)}</span>
        <h2 class="health-title">Where does staff email go?</h2>
        <p class="health-copy">${escapeHtml(mailCopy)}</p>
      </div>
    `;

    const formatRecs = (arr, fn) =>
      arr && arr.length ? arr.map(fn).join("<br>") : '<span class="muted">None</span>';

    dnsTableEl.querySelector("tbody").innerHTML = `
      <tr><th>A</th><td>${formatRecs(aList, (r) => `${escapeHtml(r.ip)} (TTL ${escapeHtml(r.ttl)})`)}</td></tr>
      <tr><th>AAAA</th><td>${formatRecs(aaaaList, (r) => `${escapeHtml(r.ipv6)} (TTL ${escapeHtml(r.ttl)})`)}</td></tr>
      <tr><th>CNAME</th><td>${formatRecs(cnameList, (r) => `${escapeHtml(r.target)} (TTL ${escapeHtml(r.ttl)})`)}</td></tr>
      <tr><th>NS</th><td>${formatRecs(nsList, (r) => escapeHtml(r.target))}</td></tr>
      <tr><th>MX</th><td>${formatRecs(mxList, (r) => `[${escapeHtml(r.pri)}] ${escapeHtml(r.target)}`)}</td></tr>
      <tr><th>TXT</th><td>${formatRecs(txtList, (r) => escapeHtml(r.txt))}</td></tr>
    `;

    const badgeClass = ssl.status === "ACTIVE" ? "" : "warn";
    const sans = Array.isArray(ssl.san) && ssl.san.length ? ssl.san.map(escapeHtml).join(", ") : "None";
    sslTableEl.querySelector("tbody").innerHTML = `
      <tr><th>Status</th><td><span class="status-pill ${badgeClass}">${escapeHtml(ssl.status || "NONE")}</span></td></tr>
      <tr><th>Issuer</th><td>${escapeHtml(ssl.issuer || "N/A")}</td></tr>
      <tr><th>Subject</th><td>${escapeHtml(ssl.subject || "N/A")}</td></tr>
      <tr><th>Valid</th><td>${escapeHtml(ssl.valid_from || "—")} → ${escapeHtml(ssl.valid_to || "—")} (${escapeHtml(ssl.days_remaining ?? "?")} days left)</td></tr>
      <tr><th>SANs</th><td>${sans}</td></tr>
    `;
  }

  window.runLiveDnsLookup = async function (domainInput) {
    const domain = cleanDomainInput(domainInput) || "jacobdavis.tech";
    const input = document.getElementById("dns-domain-input");
    const pill = document.getElementById("dns-status-pill");
    const timing = document.getElementById("dns-timing");

    if (input) input.value = domain;
    if (pill) {
      pill.className = "status-pill";
      pill.textContent = `Checking ${domain}...`;
    }
    if (timing) timing.textContent = "";

    try {
      const res = await fetch(`/api/dns-lookup.php?domain=${encodeURIComponent(domain)}`);
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Non-JSON response");
      }
      const data = await res.json();

      if (!res.ok || data.status !== "success") {
        if (pill) {
          pill.className = "status-pill warn";
          pill.textContent = data.message || data.error || "Could not check that domain";
        }
        return;
      }

      renderCheckupPayload(data, false);
    } catch (_err) {
      const snapshots =
        (window.PORTFOLIO_DATA &&
          window.PORTFOLIO_DATA.tools &&
          window.PORTFOLIO_DATA.tools.offlineSnapshots) ||
        {};
      const snap = snapshots[domain] || snapshots["jacobdavis.tech"];
      if (snap) {
        renderCheckupPayload(
          Object.assign({}, snap, { domain: snap.domain === domain ? domain : `${snap.domain} (sample)` }),
          true
        );
      } else if (pill) {
        pill.className = "status-pill warn";
        pill.textContent = "SAVED SNAPSHOT · Live lookup runs on jacobdavis.tech";
      }
    }
  };

  function renderScribeBinder() {
    const binder = document.getElementById("scribe-binder");
    const guides =
      window.PORTFOLIO_DATA &&
      window.PORTFOLIO_DATA.tools &&
      window.PORTFOLIO_DATA.tools.scribeFieldGuides;
    if (!binder || !Array.isArray(guides) || !guides.length) return null;

    let activeSopIdx = 0;

    binder.innerHTML = `
      <div class="binder-nav" role="tablist" aria-label="Scribe runbooks">
        ${guides
          .map(
            (g, idx) => `
          <button
            type="button"
            class="binder-nav-btn"
            role="tab"
            id="btab-${escapeHtml(g.id)}"
            data-sop-id="${escapeHtml(g.id)}"
            data-sop-idx="${idx}"
            aria-controls="${escapeHtml(g.id)}"
            aria-selected="${idx === 0 ? "true" : "false"}"
            tabindex="${idx === 0 ? "0" : "-1"}"
          >
            <span class="binder-nav-code">${escapeHtml(g.code.split("//")[0].trim())}</span>
            <span class="binder-nav-title">${escapeHtml(g.shortTitle || g.title)}</span>
          </button>`
          )
          .join("")}
      </div>
      <div class="binder-detail">
        ${guides
          .map(
            (g, idx) => `
          <article
            class="binder-sheet"
            role="tabpanel"
            id="${escapeHtml(g.id)}"
            aria-labelledby="btab-${escapeHtml(g.id)}"
            ${idx === 0 ? "" : "hidden"}
          >
            <span class="mono-eyebrow">${escapeHtml(g.code)}</span>
            <h3 class="binder-sheet-title">${escapeHtml(g.title)}</h3>
            <p class="health-copy">${escapeHtml(g.humanSummary)}</p>
            <div class="teammate-tip"><strong>Teammate tip:</strong> ${escapeHtml(g.teammateNote)}</div>
            <ol class="steps binder-steps">
              ${(g.steps || [])
                .map((s) => {
                  const formatted = escapeHtml(s).replace(/`([^`]+)`/g, "<code>$1</code>");
                  return `<li><div>${formatted}</div></li>`;
                })
                .join("")}
            </ol>
          </article>`
          )
          .join("")}
      </div>
    `;

    const navBtns = Array.from(binder.querySelectorAll(".binder-nav-btn"));
    const sheets = Array.from(binder.querySelectorAll(".binder-sheet"));

    function selectSop(idx, focusBtn) {
      activeSopIdx = idx;
      navBtns.forEach((b, i) => {
        b.setAttribute("aria-selected", String(i === activeSopIdx));
        b.setAttribute("tabindex", i === activeSopIdx ? "0" : "-1");
        if (i === activeSopIdx && focusBtn) b.focus();
      });
      sheets.forEach((s, i) => {
        s.hidden = i !== activeSopIdx;
      });
    }

    navBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => selectSop(idx, false));
      btn.addEventListener("keydown", (e) => {
        if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        let next = idx;
        if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (idx + 1) % navBtns.length;
        if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (idx - 1 + navBtns.length) % navBtns.length;
        if (e.key === "Home") next = 0;
        if (e.key === "End") next = navBtns.length - 1;
        selectSop(next, true);
      });
    });

    return {
      selectById(id) {
        const foundIdx = guides.findIndex((g) => g.id === id);
        if (foundIdx >= 0) {
          selectSop(foundIdx, false);
          return true;
        }
        return false;
      }
    };
  }

  function renderSandboxes() {
    const grid = document.getElementById("sandboxes-grid");
    const sb =
      window.PORTFOLIO_DATA &&
      window.PORTFOLIO_DATA.tools &&
      window.PORTFOLIO_DATA.tools.diagnosticSandboxes;
    if (!grid || !sb) return;

    const menuSb = sb.menuPayloadInspector;
    const dnsSb = sb.dnsCutoverSimulator;

    let html = "";
    if (menuSb) {
      html += `
        <div class="sandbox-card" id="sandbox-menu">
          <span class="mono-eyebrow">Menu Sync Detective</span>
          <h3 class="health-title">${escapeHtml(menuSb.title)}</h3>
          <p class="health-copy">${escapeHtml(menuSb.humanIntro)}</p>
          <div class="sandbox-toggle-row" role="group" aria-label="Menu state">
            <button type="button" class="sandbox-btn" data-sb="menu" data-state="broken" aria-pressed="true">Before: Combo Blocked</button>
            <button type="button" class="sandbox-btn" data-sb="menu" data-state="fixed" aria-pressed="false">After: Dinner Live</button>
          </div>
          <div class="teammate-tip" id="sb-menu-human">${escapeHtml(menuSb.cases.broken.humanExplanation)}</div>
          <pre class="artifact" id="sb-menu-code">${escapeHtml(menuSb.cases.broken.payload)}</pre>
        </div>
      `;
    }

    if (dnsSb) {
      html += `
        <div class="sandbox-card" id="sandbox-dns">
          <span class="mono-eyebrow">Launch Padlock Check</span>
          <h3 class="health-title">${escapeHtml(dnsSb.title)}</h3>
          <p class="health-copy">${escapeHtml(dnsSb.humanIntro)}</p>
          <div class="sandbox-toggle-row" role="group" aria-label="Domain state">
            <button type="button" class="sandbox-btn" data-sb="dns" data-state="broken" aria-pressed="true">Before: Warning Screen</button>
            <button type="button" class="sandbox-btn" data-sb="dns" data-state="fixed" aria-pressed="false">After: Green Padlock</button>
          </div>
          <div class="teammate-tip" id="sb-dns-human">${escapeHtml(dnsSb.zones.broken.humanExplanation)}</div>
          <pre class="artifact" id="sb-dns-code">${escapeHtml(dnsSb.zones.broken.records)}</pre>
        </div>
      `;
    }

    grid.innerHTML = html;

    grid.querySelectorAll(".sandbox-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.getAttribute("data-sb");
        const state = btn.getAttribute("data-state");
        grid
          .querySelectorAll(`.sandbox-btn[data-sb="${kind}"]`)
          .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));

        if (kind === "menu" && menuSb && menuSb.cases[state]) {
          document.getElementById("sb-menu-human").textContent = menuSb.cases[state].humanExplanation;
          document.getElementById("sb-menu-code").textContent = menuSb.cases[state].payload;
        }
        if (kind === "dns" && dnsSb && dnsSb.zones[state]) {
          document.getElementById("sb-dns-human").textContent = dnsSb.zones[state].humanExplanation;
          document.getElementById("sb-dns-code").textContent = dnsSb.zones[state].records;
        }
      });
    });
  }

  function setupWorkbenchTabs(binderCtrl) {
    const tabBtns = Array.from(document.querySelectorAll(".wb-tab[data-wb-tab]"));
    const panelPlaybooks = document.getElementById("wbpanel-playbooks");
    const panelSandboxes = document.getElementById("wbpanel-sandboxes");
    if (!tabBtns.length || !panelPlaybooks || !panelSandboxes) return;

    function activateTab(tabKey, focusTab) {
      tabBtns.forEach((btn) => {
        const selected = btn.getAttribute("data-wb-tab") === tabKey;
        btn.setAttribute("aria-selected", String(selected));
        btn.setAttribute("tabindex", selected ? "0" : "-1");
        if (selected && focusTab) btn.focus();
      });
      panelPlaybooks.hidden = tabKey !== "playbooks";
      panelSandboxes.hidden = tabKey !== "sandboxes";
    }

    tabBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => activateTab(btn.getAttribute("data-wb-tab"), false));
      btn.addEventListener("keydown", (e) => {
        if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
        e.preventDefault();
        const next = tabBtns[(idx + 1) % tabBtns.length];
        activateTab(next.getAttribute("data-wb-tab"), true);
      });
    });

    function syncHash() {
      const rawHash = (window.location.hash || "").replace(/^#/, "");
      if (!rawHash) return;
      if (rawHash === "sandboxes-grid" || rawHash === "sandbox-menu" || rawHash === "sandbox-dns") {
        activateTab("sandboxes", false);
        const el = document.getElementById(rawHash);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (rawHash === "scribe-guides-grid" || rawHash.startsWith("sop-")) {
        activateTab("playbooks", false);
        if (binderCtrl && rawHash.startsWith("sop-")) {
          binderCtrl.selectById(rawHash);
        }
        const wrap = document.getElementById("scribe-guides-grid");
        if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    window.addEventListener("hashchange", syncHash);
    syncHash();
  }

  function initTools() {
    const form = document.getElementById("dns-lookup-form");
    const input = document.getElementById("dns-domain-input");
    if (form && input) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        window.runLiveDnsLookup(input.value);
      });
    }

    document.querySelectorAll("[data-quick-domain]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.runLiveDnsLookup(btn.getAttribute("data-quick-domain"));
      });
    });

    const binderCtrl = renderScribeBinder();
    renderSandboxes();
    setupWorkbenchTabs(binderCtrl);

    const params = new URLSearchParams(window.location.search);
    const initialDomain = params.get("domain") || (input && input.value) || "jacobdavis.tech";
    window.runLiveDnsLookup(initialDomain);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTools);
  } else {
    initTools();
  }
})();
