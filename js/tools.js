/**
 * PLAIN-ENGLISH WEBSITE CHECKUP & TEAM PLAYBOOKS (js/tools.js)
 * - Queries /api/dns-lookup.php and parses exact lowercase records (a, aaaa, cname, ns, mx, txt)
 *   and snake_case ssl fields (status, verified, issuer, subject, valid_from, valid_to, days_remaining, san).
 * - Translates live diagnostics into 3 warm, plain-English health cards first, with raw tables inside
 *   an optional drawer + clearly badged OFFLINE SNAPSHOT fallback if PHP is unreachable.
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
      pill.textContent = `OFFLINE SNAPSHOT · ${domain}`;
      timing.textContent = "Showing saved snapshot (live PHP endpoint runs on jacobdavis.tech)";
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
        ? `Visitors typing ${domain} are smoothly connected to ${cnameList[0].target}. No dead-end address loop detected.`
        : `Visitors typing ${domain} reach a live web server (${aList[0] ? aList[0].ip : aaaaList[0].ipv6}) right away.`
      : `No active website address (A or CNAME) came back yet—visitors may hit a "site can't be reached" screen.`;

    // 2. Human Health Card: Security Padlock
    const sslActive = ssl.status === "ACTIVE";
    const sslTone = sslActive ? "good" : "warn";
    const daysText =
      typeof ssl.days_remaining === "number" ? ` (${ssl.days_remaining} days left before auto-renewal)` : "";
    const sslBadge = sslActive ? "✓ Padlock Trusted" : `⚠ ${ssl.status || "No Lock"}`;
    const sslCopy = sslActive
      ? `Customers see a safe HTTPS security lock issued by ${ssl.issuer || "a trusted authority"}${daysText}—zero scary browser warnings.`
      : ssl.status === "EXPIRED"
        ? `The security lock expired on ${ssl.valid_to || "recently"}, so browsers will warn hungry customers away until renewed.`
        : `We couldn't verify an active HTTPS security lock on port 443 (${ssl.status || "NONE"}).`;

    // 3. Human Health Card: Team Email
    const hasMx = mxList.length > 0;
    const hasSpf = txtList.some((t) => /v=spf1/i.test(String(t.txt || "")));
    const mailTone = hasMx ? "good" : "warn";
    const mailBadge = hasMx ? (hasSpf ? "✓ Email & Spam-Safe" : "✓ Email Routed") : "○ No Mail Server";
    const mailCopy = hasMx
      ? `Team email routes to ${mxList[0].target}${
          hasSpf ? ", and sender protection (SPF) is active so order receipts stay out of spam." : "."
        }`
      : `No email inbox records (MX) are set on ${domain}—totally fine for a redirect domain, or worth checking if staff expect email here.`;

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

    // Raw Technical Tables inside collapsible drawer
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
        throw new Error("Non-JSON response in static preview");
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
        pill.textContent = "OFFLINE SNAPSHOT · Live PHP check runs on jacobdavis.tech";
      }
    }
  };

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

  function renderScribeGuides() {
    const grid = document.getElementById("scribe-guides-grid");
    const guides =
      window.PORTFOLIO_DATA &&
      window.PORTFOLIO_DATA.tools &&
      window.PORTFOLIO_DATA.tools.scribeFieldGuides;
    if (!grid || !Array.isArray(guides)) return;

    grid.innerHTML = guides
      .map(
        (g) => `
        <article class="sop-card" id="${escapeHtml(g.id)}">
          <span class="mono-eyebrow">${escapeHtml(g.code)}</span>
          <h3 class="health-title">${escapeHtml(g.title)}</h3>
          <p class="health-copy">${escapeHtml(g.humanSummary)}</p>
          <div class="teammate-tip"><strong>Teammate tip:</strong> ${escapeHtml(g.teammateNote)}</div>
          <details class="journey-tech-details">
            <summary>Show step-by-step runbook ▾</summary>
            <ul class="bullets">
              ${(g.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
            </ul>
          </details>
        </article>`
      )
      .join("");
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

    renderSandboxes();
    renderScribeGuides();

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
