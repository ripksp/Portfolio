/**
 * CARL — WARM, PEOPLE-FIRST SUPPORT SIDEKICK (js/assistant.js)
 * Connects to /api/chat.php with multi-turn memory, human starter chips,
 * Carl's own illustrated botanical SVG badge (keeping Jacob's portrait exclusively Jacob's),
 * compact 46x46 mobile FAB, strict priority allowlist, and graceful fallback notes.
 */

(function () {
  "use strict";

  const chatHistory = [];

  const CARL_BADGE_SVG = `
    <svg class="carl-badge-svg" viewBox="0 0 36 36" width="28" height="28" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="17" class="carl-svg-bg" />
      <path d="M10 19a8 8 0 0 1 16 0" class="carl-svg-stroke" fill="none" stroke-width="2.2" stroke-linecap="round" />
      <rect x="8.2" y="17.5" width="3.8" height="6.5" rx="1.9" class="carl-svg-fill" />
      <rect x="24" y="17.5" width="3.8" height="6.5" rx="1.9" class="carl-svg-fill" />
      <path d="M25.8 23.5c0 2.6-2.4 4.2-6.2 4.2h-2" class="carl-svg-stroke" fill="none" stroke-width="2" stroke-linecap="round" />
      <path d="M18 11.5l1.1 2.5 2.5 1.1-2.5 1.1-1.1 2.5-1.1-2.5-2.5-1.1 2.5-1.1z" class="carl-svg-spark" />
    </svg>
  `;

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function randomTicketId() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `JD-${code}`;
  }

  function localHelpfulReply(text) {
    const q = text.toLowerCase();
    if (/check|dns|ssl|healthy|website|domain/i.test(q)) {
      const m = text.match(/([a-z0-9-]+\.[a-z]{2,})/i);
      const dom = m ? m[1].toLowerCase() : "jacobdavis.tech";
      return {
        reply: `On it! Let's check ${dom} right here—plain-English summary below.`,
        tool: { name: "run_dns_audit", args: { domain: dom } }
      };
    }
    if (/team|culture|manager|work with|show up|star|rating/i.test(q)) {
      return {
        reply:
          "Teammates and restaurant owners count on Jacob for staying calm under pressure and sticking with long, multi-week threads (~half of his 1,200+ DoorDash cases run 50+ exchanges) until they're genuinely fixed. He's consistently rated 4–5 stars by merchants, pitches in on the DoorDash Culture Committee, and earned Toast's peer-voted 'Lead with Humility' award!"
      };
    }
    if (/scope|workstream|day to day|what does jacob do|pillars|pos|spoton|givex|app store|google play/i.test(q)) {
      return {
        reply:
          "At DoorDash, Jacob helps restaurants own their direct digital ordering across 5 main areas: (1) Storefronts, custom domains/HTTPS & Google ordering links (~25% of cases), (2) Toast, SpotOn, Qu & Givex POS menu syncs, (3) Branded iOS App Store & Google Play launches, (4) Promos, stacking rules & loyalty rewards, and (5) ~1-in-5 internal escalations & retention rescues with Sales, Onboarding, and Account Directors."
      };
    }
    if (/doordash|loyalty|90\+|90 |menu|friday|story|rush|dinner|restaurant/i.test(q)) {
      if (/loyalty|\$2\.15|points/i.test(q)) {
        return {
          reply:
            "One favorite DoorDash rescue: loyalty points had been failing for six weeks and the restaurant group owner was ready to cancel the program. Jacob called the store directly to run a live $2.15 test swipe, handed exact details to engineering, isolated one misconfigured store, and helped save the rollout!"
        };
      }
      return {
        reply:
          "Across 1,200+ direct-ordering cases at DoorDash, Jacob handles everything from custom websites and App Store launches to Toast/SpotOn/Qu/Givex syncs and retention escalations. One standout: a 90+ location fast-casual brand lost its dual-menu sync and charged wrong prices—Jacob traced the integration break, partnered with engineering, and audited sister stores to restore menus ~10 hours from intake!"
      };
    }
    if (/horse|balcony|juan/i.test(q)) {
      return {
        reply:
          "Every support team needs a little levity! A stray website setting ten minutes before dinner rush feels like spotting a horse on a balcony—nobody knows how it got up there, so you smile, stay calm, and guide it safely down.",
        tool: { name: "toggle_juan_mode", args: { enabled: true } }
      };
    }
    if (/note|escalate|email|contact|message|reach/i.test(q)) {
      return {
        reply:
          "Happy to pass a note straight to Jacob! Fill out the quick card below or email jacobdavissupport@gmail.com anytime.",
        tool: {
          name: "escalate_to_jacob",
          args: {
            reason: "Quick Note for Jacob",
            priority: "Normal",
            summary: text
          }
        }
      };
    }
    return {
      reply:
        "I'm answering from my offline notes right now—ask about Jacob's 5 DoorDash workstreams, what he's like on a team, a real hard-case story, or check any domain (like jacobdavis.tech)!"
    };
  }

  function createAssistantUI() {
    if (document.getElementById("ai-assistant-fab")) return;

    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "ai-assistant-fab";
    fab.className = "ai-fab";
    fab.setAttribute("aria-label", "Ask Carl");
    fab.setAttribute("aria-expanded", "false");
    fab.setAttribute("aria-controls", "ai-assistant-drawer");
    fab.innerHTML = `
      <span class="ai-fab-avatar-wrap">
        ${CARL_BADGE_SVG}
        <span class="ai-online-dot" aria-hidden="true"></span>
      </span>
      <span class="ai-fab-label">Ask Carl</span>
    `;

    const drawer = document.createElement("aside");
    drawer.id = "ai-assistant-drawer";
    drawer.className = "ai-drawer";
    drawer.setAttribute("aria-label", "Chat with Carl");
    drawer.innerHTML = `
      <div class="ai-drawer-header">
        <div class="ai-drawer-brand">
          <div class="ai-avatar-wrap ai-avatar-wrap--lg">
            ${CARL_BADGE_SVG}
            <span class="ai-online-dot" aria-hidden="true"></span>
          </div>
          <div>
            <div class="ai-drawer-title">Carl</div>
            <div class="ai-drawer-sub">Jacob's support sidekick</div>
          </div>
        </div>
        <div class="ai-header-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="ai-reset-btn" title="Reset chat">Reset</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ai-close-btn">Close</button>
        </div>
      </div>
      <div class="ai-messages" id="ai-messages"></div>
      <div class="ai-suggestions" id="ai-suggestions" aria-label="Quick prompts">
        <button type="button" class="ai-chip" data-prompt="What does Jacob work on day to day at DoorDash?">DoorDash day-to-day</button>
        <button type="button" class="ai-chip" data-prompt="What is Jacob like on a team?">Team style</button>
        <button type="button" class="ai-chip" data-prompt="Tell me a real DoorDash rescue story">Rescue story</button>
        <button type="button" class="ai-chip" data-prompt="Check if jacobdavis.tech is healthy">Check jacobdavis.tech</button>
      </div>
      <form class="ai-input-form" id="ai-input-form">
        <label for="ai-input-field" class="visually-hidden">Message Carl</label>
        <input type="text" class="text-input" id="ai-input-field" placeholder="Ask anything..." autocomplete="off" />
        <button type="submit" class="btn btn-primary btn-sm" id="ai-send-btn">Send</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(drawer);

    const closeBtn = document.getElementById("ai-close-btn");
    const resetBtn = document.getElementById("ai-reset-btn");
    const form = document.getElementById("ai-input-form");
    const input = document.getElementById("ai-input-field");
    const messagesEl = document.getElementById("ai-messages");
    const suggestionsEl = document.getElementById("ai-suggestions");

    function setOpen(open, restoreFocus) {
      drawer.classList.toggle("open", open);
      fab.setAttribute("aria-expanded", String(open));
      if (open) {
        input.focus();
      } else if (restoreFocus) {
        fab.focus();
      }
    }

    function renderWelcome() {
      messagesEl.innerHTML = "";
      appendMessage(
        "model",
        "Hi there! 👋 I'm Carl. Ask me what Jacob is like on a team, hear a real DoorDash rescue story, or run a live checkup on any website."
      );
    }

    renderWelcome();

    fab.addEventListener("click", () => {
      setOpen(!drawer.classList.contains("open"), false);
    });

    closeBtn.addEventListener("click", () => {
      setOpen(false, true);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) {
        setOpen(false, true);
      }
    });

    resetBtn.addEventListener("click", () => {
      chatHistory.length = 0;
      renderWelcome();
      input.focus();
    });

    suggestionsEl.querySelectorAll("[data-prompt]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const promptText = chip.getAttribute("data-prompt");
        if (promptText) sendMessage(promptText);
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      sendMessage(text);
    });

    function appendMessage(role, text) {
      const div = document.createElement("div");
      div.className = `ai-msg ${role}`;
      div.textContent = text;
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function appendCard(cardEl) {
      messagesEl.appendChild(cardEl);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return cardEl;
    }

    async function sendMessage(text) {
      appendMessage("user", text);
      const thinkingEl = appendMessage("model", "...");

      try {
        const res = await fetch("/api/chat.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: chatHistory.slice(-8),
            currentPage: window.location.pathname || "/"
          })
        });

        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error("Static fallback");
        }

        const payload = await res.json();
        if (!res.ok || payload.error) {
          const local = localHelpfulReply(text);
          thinkingEl.textContent = local.reply;
          if (local.tool) {
            handleToolCalls([local.tool], appendMessage, appendCard);
          }
          return;
        }

        const reply = payload.reply || "Got it!";
        thinkingEl.textContent = reply;
        chatHistory.push({ role: "user", text });
        chatHistory.push({ role: "model", text: reply });

        if (Array.isArray(payload.tool_calls)) {
          handleToolCalls(payload.tool_calls, appendMessage, appendCard);
        }
      } catch (_err) {
        const local = localHelpfulReply(text);
        thinkingEl.textContent = local.reply;
        if (local.tool) {
          handleToolCalls([local.tool], appendMessage, appendCard);
        }
      }
    }
  }

  function buildEscalationCard(args) {
    const ticketId = randomTicketId();
    const reason = args.reason || "Note for Jacob";
    const priorityMap = { normal: "Normal", high: "High", escalation: "Escalation" };
    const priorityKey = String(args.priority || "normal").trim().toLowerCase();
    const priority = priorityMap[priorityKey] || "Normal";
    const summary = args.summary || "Visitor left a note for Jacob Davis.";

    const card = document.createElement("div");
    card.className = "ai-ticket-card";
    card.innerHTML = `
      <div class="ai-ticket-top">
        <span class="ai-ticket-id">#${esc(ticketId)}</span>
        <span class="ai-ticket-badge ai-ticket-badge--${priority.toLowerCase()}">${esc(priority)}</span>
      </div>
      <div class="ai-ticket-title">${esc(reason)}</div>
      <p class="ai-ticket-summary">${esc(summary)}</p>
      <div class="ai-ticket-fields">
        <input type="text" class="text-input ai-ticket-name" placeholder="Your name (optional)" aria-label="Your name" />
        <input type="email" class="text-input ai-ticket-email" placeholder="Your email for Jacob's reply" aria-label="Your email" />
        <textarea class="text-input ai-ticket-notes" rows="2" placeholder="Anything else to share..." aria-label="Additional notes"></textarea>
      </div>
      <div class="ai-ticket-actions">
        <button type="button" class="btn btn-primary btn-sm ai-ticket-send">Send to Jacob</button>
        <button type="button" class="btn btn-secondary btn-sm ai-ticket-copy">Copy</button>
        <a class="btn btn-ghost btn-sm ai-ticket-mailto" href="#">Open Email</a>
      </div>
      <div class="ai-ticket-status" aria-live="polite"></div>
    `;

    const nameEl = card.querySelector(".ai-ticket-name");
    const emailEl = card.querySelector(".ai-ticket-email");
    const notesEl = card.querySelector(".ai-ticket-notes");
    const sendBtn = card.querySelector(".ai-ticket-send");
    const copyBtn = card.querySelector(".ai-ticket-copy");
    const mailtoLink = card.querySelector(".ai-ticket-mailto");
    const statusEl = card.querySelector(".ai-ticket-status");

    function buildPayloadText() {
      return [
        `Note ID: #${ticketId}`,
        `Priority: ${priority}`,
        `Topic: ${reason}`,
        `From: ${nameEl.value.trim() || "Portfolio Visitor"} (${emailEl.value.trim() || "No email provided"})`,
        `Summary: ${summary}`,
        notesEl.value.trim() ? `Notes: ${notesEl.value.trim()}` : ""
      ]
        .filter(Boolean)
        .join("\n");
    }

    function updateMailto() {
      const subject = encodeURIComponent(`[#${ticketId}] ${reason}`);
      const body = encodeURIComponent(buildPayloadText());
      mailtoLink.href = `mailto:jacobdavissupport@gmail.com?subject=${subject}&body=${body}`;
    }

    updateMailto();
    [nameEl, emailEl, notesEl].forEach((el) => el.addEventListener("input", updateMailto));

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(buildPayloadText());
        copyBtn.textContent = "✓ Copied";
        setTimeout(() => (copyBtn.textContent = "Copy"), 2000);
      } catch (_e) {
        statusEl.textContent = "Copy blocked — use Open Email.";
      }
    });

    sendBtn.addEventListener("click", async () => {
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending...";
      statusEl.textContent = "";
      try {
        const res = await fetch("/api/escalate.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId,
            priority,
            reason,
            summary,
            visitorName: nameEl.value.trim(),
            visitorEmail: emailEl.value.trim(),
            notes: notesEl.value.trim()
          })
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          statusEl.textContent = data.error || "Could not send automatically — use Open Email or Copy.";
          sendBtn.disabled = false;
          sendBtn.textContent = "Send to Jacob";
          return;
        }
        statusEl.textContent = data.delivered
          ? `✓ Sent #${ticketId} to Jacob!`
          : `✓ Logged #${ticketId} — use Open Email or Copy to send directly.`;
        sendBtn.textContent = data.delivered ? "✓ Sent" : "Logged ✓";
      } catch (_err) {
        statusEl.textContent = "Use Open Email or Copy above to reach Jacob directly.";
        sendBtn.disabled = false;
        sendBtn.textContent = "Send to Jacob";
      }
    });

    return card;
  }

  function renderDnsCardBody(bodyEl, payload, isOffline) {
    const recs = payload.records || payload.dns || {};
    const aList = (recs.a || []).slice(0, 2).map((r) => r.ip).join(", ") || "—";
    const mxList = (recs.mx || []).slice(0, 2).map((r) => r.target).join(", ") || "—";
    const nsList = (recs.ns || []).slice(0, 2).map((r) => r.target).join(", ") || "—";
    const ssl = payload.ssl || {};
    const sslText =
      ssl.status === "ACTIVE"
        ? `✓ Healthy lock (${ssl.issuer || "TLS"}${ssl.days_remaining != null ? ` · ${ssl.days_remaining}d left` : ""})`
        : `${ssl.status || "NONE"}`;

    bodyEl.innerHTML = `
      ${isOffline ? '<div class="mono-eyebrow">SAVED SNAPSHOT</div>' : ""}
      <div class="ai-dns-grid">
        <span><strong>Reachable (A):</strong> ${esc(aList)}</span>
        <span><strong>Padlock (SSL):</strong> ${esc(sslText)}</span>
        <span><strong>Email (MX):</strong> ${esc(mxList)}</span>
        <span><strong>Host (NS):</strong> ${esc(nsList)}</span>
      </div>
    `;
  }

  function buildDnsCard(rawDomain) {
    const domain = String(rawDomain || "jacobdavis.tech")
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#:]/)[0]
      .toLowerCase();

    const card = document.createElement("div");
    card.className = "ai-tool-card";
    card.innerHTML = `
      <div class="ai-tool-head">
        <span class="mono-eyebrow">WEBSITE CHECKUP</span>
        <span class="ai-tool-domain">${esc(domain)}</span>
      </div>
      <div class="ai-tool-body">Checking website reachability &amp; security lock...</div>
      <div class="ai-tool-foot">
        <a href="/tools?domain=${encodeURIComponent(domain)}" class="ai-tool-link">Open Full Checkup →</a>
      </div>
    `;

    const bodyEl = card.querySelector(".ai-tool-body");
    fetch(`/api/dns-lookup.php?domain=${encodeURIComponent(domain)}`)
      .then((r) => {
        const ct = r.headers.get("content-type") || "";
        if (!ct.includes("application/json")) throw new Error("Static fallback");
        return r.json().then((d) => ({ ok: r.ok, d }));
      })
      .then(({ ok, d }) => {
        if (!ok || d.status !== "success") {
          bodyEl.textContent = d.message || d.error || "Could not check that domain.";
          return;
        }
        renderDnsCardBody(bodyEl, d, false);
      })
      .catch(() => {
        const snaps =
          (window.PORTFOLIO_DATA &&
            window.PORTFOLIO_DATA.tools &&
            window.PORTFOLIO_DATA.tools.offlineSnapshots) ||
          {};
        const snap = snaps[domain] || snaps["jacobdavis.tech"];
        if (snap) {
          renderDnsCardBody(bodyEl, snap, true);
        } else {
          bodyEl.textContent = "Open /tools below to run a full domain checkup!";
        }
      });

    return card;
  }

  function buildSkillXrayCard(args) {
    const card = document.createElement("div");
    card.className = "ai-tool-card";
    const matches = Array.isArray(args.matches) ? args.matches : [];
    const rows = matches
      .map(
        (m) => `
        <button type="button" class="ai-xray-row" data-evidence-id="${esc(m.evidenceId || "")}">
          <span class="ai-xray-comp">${esc(m.competency || "")}</span>
          <span class="ai-xray-score">${esc(m.score || 95)}%</span>
        </button>`
      )
      .join("");

    card.innerHTML = `
      <div class="ai-tool-head">
        <span class="mono-eyebrow">TEAM FIT HIGHLIGHT</span>
        <span class="ai-xray-overall">${esc(args.overallScore || 96)}%</span>
      </div>
      <div class="ai-tool-domain">${esc(args.targetRole || "Support & Operations")}</div>
      <div class="ai-xray-list">${rows}</div>
    `;

    function findOrRevealEvidence(id) {
      if (!id) return null;
      if (window.JD && typeof window.JD.revealWorkCard === "function") {
        const revealed = window.JD.revealWorkCard(id);
        if (revealed) return revealed;
      }
      return document.getElementById(id === "case-dns" ? "case-dual-menu" : id);
    }

    card.querySelectorAll(".ai-xray-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-evidence-id");
        const el = findOrRevealEvidence(id);
        if (el) {
          document.querySelectorAll(".xray-highlight").forEach((node) => node.classList.remove("xray-highlight"));
          el.classList.add("xray-highlight");
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });

    return card;
  }

  function handleToolCalls(toolCalls, appendMessage, appendCard) {
    toolCalls.forEach((tc) => {
      const name = tc.name;
      const args = tc.args || {};

      if (name === "escalate_to_jacob") {
        if (appendCard) appendCard(buildEscalationCard(args));
      } else if (name === "toggle_juan_mode") {
        if (typeof window.toggleJuanMode === "function") {
          window.toggleJuanMode(Boolean(args.enabled));
        } else {
          sessionStorage.setItem("juan_pending", args.enabled ? "1" : "0");
          window.location.href = "/#top";
        }
      } else if (name === "navigate_portfolio") {
        const target = args.section || args.target || "";
        const map = {
          hero: "/#top",
          story: "/#story",
          work: "/#work",
          experience: "/#experience",
          projects: "/projects",
          skills: "/#experience",
          resume: "/resume",
          tools: "/tools",
          contact: "/#contact"
        };
        const dest = map[target];
        if (dest) {
          if (dest.startsWith("/#") && window.location.pathname === "/") {
            const el = document.querySelector(dest.slice(1));
            if (el) el.scrollIntoView({ behavior: "smooth" });
          } else {
            window.location.href = dest;
          }
        }
      } else if (name === "run_dns_audit") {
        const domain = args.domain || "jacobdavis.tech";
        if (typeof window.runLiveDnsLookup === "function") {
          window.runLiveDnsLookup(domain);
        }
        if (appendCard) {
          appendCard(buildDnsCard(domain));
        }
      } else if (name === "evaluate_skill_match") {
        const matches = Array.isArray(args.matches) ? args.matches : [];
        document.querySelectorAll(".xray-highlight").forEach((el) => {
          el.classList.remove("xray-highlight");
        });
        let firstHighlighted = null;
        matches.forEach((m) => {
          const rawId = m.evidenceId || "";
          const id = rawId === "case-dns" ? "case-dual-menu" : rawId;
          const el =
            window.JD && typeof window.JD.revealWorkCard === "function"
              ? window.JD.revealWorkCard(id) || document.getElementById(id)
              : document.getElementById(id);
          if (el) {
            el.classList.add("xray-highlight");
            if (!firstHighlighted) firstHighlighted = el;
          }
        });
        if (appendCard) appendCard(buildSkillXrayCard(args));
        if (firstHighlighted) {
          firstHighlighted.scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (appendMessage && args.summary) {
          appendMessage("model", args.summary);
        }
      }
    });
  }

  document.addEventListener("DOMContentLoaded", createAssistantUI);
})();
