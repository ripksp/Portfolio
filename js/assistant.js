/**
 * CARL — WARM, PEOPLE-FIRST SUPPORT SIDEKICK (js/assistant.js)
 * Connects to /api/chat.php with multi-turn memory, human starter chips,
 * Escape-to-close focus restoration, fixed lowercase DNS/SSL card schema,
 * and helpful offline fallback answers when Gemini API isn't configured.
 */

(function () {
  "use strict";

  const chatHistory = [];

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
    if (/team|culture|manager|work with|show up/i.test(q)) {
      return {
        reply:
          "Teammates count on Jacob for two things: lowering the room's heart rate when a Friday queue gets loud, and turning tricky fixes into visual Scribe guides so everyone wins next time. He also co-leads Culture Committee sessions at DoorDash and earned Toast's peer-voted 'Lead with Humility' award!"
      };
    }
    if (/friday|story|rush|dinner|restaurant/i.test(q)) {
      return {
        reply:
          "One classic Friday moment: a 4-location restaurant group moved their website right before dinner rush and regulars hit a scary browser security warning. Jacob kept the owner calm in plain English, cleared a leftover address loop behind the scenes, and turned it into a 2-minute launch checklist for the whole team!"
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
        "Heyyo! Live AI chat isn't active in this preview environment, so I'm running on local notes—try asking what Jacob is like on a team, hear a Friday-rush story, check jacobdavis.tech, or send Jacob a note at jacobdavissupport@gmail.com!"
    };
  }

  function createAssistantUI() {
    if (document.getElementById("ai-assistant-fab")) return;

    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "ai-assistant-fab";
    fab.className = "ai-fab";
    fab.setAttribute("aria-label", "Chat with Carl");
    fab.setAttribute("aria-expanded", "false");
    fab.setAttribute("aria-controls", "ai-assistant-drawer");
    fab.innerHTML = `
      <span class="ai-fab-avatar-wrap">
        <img src="/assets/jacob-davis.png" alt="" class="ai-fab-avatar" width="28" height="28" />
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
          <div class="ai-avatar-wrap">
            <img src="/assets/jacob-davis.png" alt="Carl" class="ai-avatar" width="38" height="38" />
            <span class="ai-online-dot" aria-hidden="true"></span>
          </div>
          <div>
            <div class="ai-drawer-title">Carl</div>
            <div class="ai-drawer-sub">Jacob's friendly support sidekick</div>
          </div>
        </div>
        <div class="ai-header-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="ai-reset-btn" title="Reset chat">Reset</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ai-close-btn">Close</button>
        </div>
      </div>
      <div class="ai-messages" id="ai-messages"></div>
      <div class="ai-suggestions" id="ai-suggestions" aria-label="Quick prompts">
        <button type="button" class="ai-chip" data-prompt="What is Jacob like on a team?">What is Jacob like on a team?</button>
        <button type="button" class="ai-chip" data-prompt="Tell me a Friday dinner rush story">Friday rush story</button>
        <button type="button" class="ai-chip" data-prompt="Check if jacobdavis.tech is healthy">Check jacobdavis.tech</button>
        <button type="button" class="ai-chip" data-prompt="Leave a note for Jacob">Leave a note</button>
      </div>
      <form class="ai-input-form" id="ai-input-form">
        <label for="ai-input-field" class="visually-hidden">Message Carl</label>
        <input type="text" class="text-input" id="ai-input-field" placeholder="Ask anything in plain English..." autocomplete="off" />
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
        "Heyyo! 👋 I'm Carl. Ask me what Jacob is like on a team, hear a Friday-rush story, or run a plain-English checkup on any website."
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
          throw new Error("Static environment");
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
    const rawPriority = String(args.priority || "Normal");
    const priority = rawPriority.toLowerCase() === "hiring" ? "Escalation" : rawPriority;
    const summary = args.summary || "Visitor left a note for Jacob Davis.";

    const card = document.createElement("div");
    card.className = "ai-ticket-card";
    card.innerHTML = `
      <div class="ai-ticket-top">
        <span class="ai-ticket-id">#${esc(ticketId)}</span>
        <span class="ai-ticket-badge ai-ticket-badge--${esc(priority.toLowerCase())}">${esc(priority)}</span>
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
        statusEl.textContent = "Preview mode — click Open Email or Copy to reach Jacob directly.";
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
      ${isOffline ? '<div class="mono-eyebrow">OFFLINE SNAPSHOT</div>' : ""}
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
        <a href="/tools?domain=${encodeURIComponent(domain)}" class="ai-tool-link">Open Plain-English Checkup →</a>
      </div>
    `;

    const bodyEl = card.querySelector(".ai-tool-body");
    fetch(`/api/dns-lookup.php?domain=${encodeURIComponent(domain)}`)
      .then((r) => {
        const ct = r.headers.get("content-type") || "";
        if (!ct.includes("application/json")) throw new Error("Static preview");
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
          bodyEl.textContent = "Live check runs on jacobdavis.tech — click below to open /tools!";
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

    card.querySelectorAll(".ai-xray-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-evidence-id");
        const el = id ? document.getElementById(id) : null;
        if (el) {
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
          const id = m.evidenceId || "";
          const el = document.getElementById(id);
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
