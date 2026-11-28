/**
 * SINGLE SOURCE OF TRUTH — LIVING RESUME & PORTFOLIO DATA
 * ========================================================
 * Edit this file to update the main portfolio (index.html), /resume,
 * /projects, /tools, /stellar, and the printable 1-page PDF automatically.
 *
 * IMPORTANT: Keep all values static literals (no template strings with ${...})
 * so scripts/generate_resume_pdf.py parses this file cleanly in both Node & Python modes.
 */

window.PORTFOLIO_DATA = {
  meta: {
    name: "Jacob Davis",
    title: "Online Ordering Support Specialist · Storefront & Systems Operations",
    tagline: "Calm under Friday-rush pressure, warm with teammates, and thorough behind the scenes.",
    location: "Omaha, NE",
    availability: "Remote",
    domain: "jacobdavis.tech",
    websiteUrl: "https://jacobdavis.tech",
    email: "jacobdavissupport@gmail.com",
    githubUrl: "https://github.com/ripksp",
    githubHandle: "github.com/ripksp",
    githubLabel: "github.com/ripksp",
    linkedinLabel: "linkedin.com/in/jacobdavistech",
    linkedinUrl: "https://www.linkedin.com/in/jacobdavistech",
    resumePdfPath: "/assets/Jacob_Davis_Resume.pdf",
    portraitPath: "/assets/jacob-davis.png",
    portraitAlt: "Jacob Davis smiling at his desk in Omaha, Nebraska",
    lastUpdated: "2026"
  },

  hero: {
    eyebrow: "Online Ordering Support Specialist at DoorDash · Omaha, NE",
    headline: "When technology gets loud, I help people breathe easy again.",
    lead: "Heyyo! I'm Jacob — an Online Ordering Support Specialist at DoorDash in Omaha, NE. When a local restaurant's website goes sideways ten minutes before the Friday dinner rush, I bring a friendly voice, untangle the snag behind the scenes, and leave behind a simple guide so the whole team wins next time.",
    subheadline: "Calm under Friday-rush pressure, warm on remote teams, and curious until the real fix sticks.",
    deskModes: {
      rush: {
        badge: "5:45 PM · FRIDAY DINNER RUSH",
        caption: "Three urgent pings just landed at once. Click 'Calm & Sorted' to step in.",
        polaroidNote: "Taking a breath & opening the first chat warmly",
        cards: [
          {
            id: "card-domain",
            tag: "URGENT · 4 LOCATIONS",
            tone: "rush",
            title: "Regulars can't reach our dinner menu!",
            body: "A restaurant group just moved their website address—and hungry customers are seeing a scary browser security warning instead of checkout.",
            foot: "Owner on the line · Patio filling up"
          },
          {
            id: "card-menu",
            tag: "QUEUE HEATING UP",
            tone: "rush",
            title: "Two stores show last month's prices",
            body: "Weekend specials updated in the dining room, but mobile ordering is rejecting dinner combos at checkout.",
            foot: "Teammates asking in Slack if it's widespread"
          },
          {
            id: "card-kitchen",
            tag: "PEAK SERVICE",
            tone: "rush",
            title: "Online orders aren't printing on the line",
            body: "Tablets show orders arriving, yet the kitchen printer goes silent right as Friday service hits full speed.",
            foot: "Servers hand-writing tickets"
          }
        ]
      },
      calm: {
        badge: "6:02 PM · CALM & SORTED",
        caption: "Panic lowered, snags untangled in plain English, dinner orders flowing.",
        polaroidNote: "Heyyo! Dinner is flowing again across all 4 stores",
        cards: [
          {
            id: "card-domain",
            tag: "SORTED · ZERO JARGON",
            tone: "calm",
            title: "Lowered the panic in the first 60 seconds",
            body: "Reassured the owner in plain human English, cleared the leftover web-address loop behind the scenes, and got their green security lock live.",
            foot: "All 4 storefronts welcoming Friday regulars"
          },
          {
            id: "card-menu",
            tag: "TEAM SYNCED",
            tone: "calm",
            title: "Found the sold-out side blocking combos",
            body: "Spotted one sold-out side dish that still required two picks, fixed the rule with the manager, and gave product engineering a clean summary.",
            foot: "Mobile & web menus matching in real time"
          },
          {
            id: "card-kitchen",
            tag: "QUIETLY RELIABLE",
            tone: "calm",
            title: "Gave kitchen printers their own lane",
            body: "Realized packed patio guest Wi-Fi was crowding out the printers at 6 PM—separated guest phones from kitchen gear for good.",
            foot: "Zero missed tickets for the rest of the weekend"
          }
        ]
      },
      guide: {
        badge: "MONDAY · SHARED TEAM GUIDE",
        caption: "One tough Friday fix turned into a visual 3-step shortcut for 20+ teammates.",
        polaroidNote: "Sharing the Scribe guide before team huddles",
        cards: [
          {
            id: "card-domain",
            tag: "STEP 01 · SPOT IT FAST",
            tone: "guide",
            title: "2-minute pre-launch website check",
            body: "Screenshots showing exactly where hidden old web addresses hide—so any specialist can spot the snag in two minutes flat.",
            foot: "Saved in shared Scribe playbook"
          },
          {
            id: "card-menu",
            tag: "STEP 02 · HUMAN REPLY",
            tone: "guide",
            title: "Copy-ready, reassuring owner message",
            body: "Warm, plain-language note explaining what happened and what's fixed—no confusing acronyms forwarded to a busy chef.",
            foot: "Keeps merchant trust high"
          },
          {
            id: "card-kitchen",
            tag: "STEP 03 · PAY IT FORWARD",
            tone: "guide",
            title: "Onboarding shortcut for newer teammates",
            body: "Dropped into the team channel with a friendly GIF so the next specialist facing the same curveball finishes before lunch.",
            foot: "Used across the support queue"
          }
        ]
      }
    },
    horseReactions: [
      {
        label: "Side-Eye Horse",
        line: "Watching a domain company quietly replace a busy pizzeria's Friday menu with a 'Buy This Website!' page at 5:44 PM."
      },
      {
        label: "Polite Suit-and-Tie Horse",
        line: "Showing up to co-lead DoorDash Culture Committee with an icebreaker ready so remote teammates actually get to laugh together."
      },
      {
        label: "Calm Pasture Horse",
        line: "Staying steady and unhurried on the call while untangling four storefront settings behind the curtain."
      },
      {
        label: "Proud Clipboard Horse",
        line: "Turning a weird three-hour mystery into a clean 4-step Scribe visual guide so nobody else has to suffer twice."
      }
    ]
  },

  summary: {
    resumeSummary: "People-first Online Ordering Support Specialist with 8+ years helping restaurant partners, enterprise teams, and neighbors through high-stakes technical moments across SaaS, POS, fintech, and broadband. At DoorDash, pairs calm merchant communication and Culture Committee leadership with custom domain/SSL lifecycles, Snowflake (Mode SQL) menu payload diagnostics, engineering escalations, and visual Scribe SOP runbooks.",
    philosophyParagraphs: [
      "Heyyo! For the past eight-plus years, my favorite part of support has never been sounding like a textbook—it's that audible sigh of relief when a stressed restaurant owner or teammate realizes someone genuinely has their back.",
      "On remote teams, energy matters. At DoorDash, I co-lead Culture Committee sessions ahead of department trainings and love breaking the ice with warmth and humor so teammates feel connected instead of siloed. When something breaks, I bring that same steady, ego-free calm—listening carefully, translating tech snags into plain English, and staying curious until the real cause is solved.",
      "Best of all, I never keep a good fix to myself. Whether I was sitting beside retirees at Omaha's Do Space or writing visual Scribe guides for fellow specialists today, my goal is simple: leave every person calmer and every workflow clearer than I found it."
    ]
  },

  pillars: [
    {
      id: "pillar-calm",
      code: "01 // CALM UNDER PRESSURE",
      title: "Lowering the Room's Heart Rate",
      description: "When a restaurant's ordering site stalls before dinner or an escalation gets tense, I lead with warmth and steady ownership first—so people feel heard before we touch a single setting.",
      inPractice: "Earned Toast's peer-nominated \"Lead with Humility Toasty\" Award for staying composed on live dining-room outages and helping teammates through tough calls.",
      tags: ["De-escalation", "Ego-Free Ownership", "Merchant Empathy"]
    },
    {
      id: "pillar-culture",
      code: "02 // REMOTE TEAM ENERGY",
      title: "Culture Committee Warmth",
      description: "Remote support queues work better when people actually know and enjoy each other. I co-lead Culture Committee sessions at DoorDash to bring genuine connection, humor, and energy to team gatherings.",
      inPractice: "Known for opening tough threads with a friendly \"Heyyo!\", celebrating teammates' wins, and keeping morale light when queues get busy.",
      tags: ["DoorDash Culture Committee", "Psychological Safety", "Team Morale"]
    },
    {
      id: "scribe-docs",
      code: "03 // MULTIPLYING THE TEAM",
      title: "Leaving Clear Trails Behind",
      description: "Solving a tricky snag once helps one merchant; turning it into a visual step-by-step Scribe guide helps twenty teammates breeze through it in five minutes next week.",
      inPractice: "Authored visual onboarding and triage guides at DoorDash and earned two Collaboration & Inclusion Spot Awards at PayPal for sharing repeatable notes.",
      tags: ["Visual Scribe Guides", "Onboarding Support", "Knowledge Sharing"]
    },
    {
      id: "dospace",
      code: "04 // PLAIN-ENGLISH CLARITY",
      title: "Patience Practiced Offline",
      description: "Years of volunteering at Omaha's Do Space taught me how to explain tricky technology to anyone—from first-time computer users to busy chefs—with zero condescension or jargon.",
      inPractice: "Six years hosting Tech Help Tuesdays in Omaha, translating scary error messages into calm, everyday human language.",
      tags: ["Zero-Jargon Communication", "Omaha Community", "6 Yrs Mentoring"]
    }
  ],

  /* Three Human Rescue Stories: People-first front + concise nerdy receipt on the flip back */
  caseStudies: [
    {
      id: "case-dns",
      organization: "DoorDash · Online Ordering",
      stamp: "Friday Launch · 4 Locations",
      category: "Storefront Launch Rescue",
      title: "Four restaurants, Friday dinner rush, and a locked front door.",
      humanMoment: "A local restaurant group switched website providers right before the weekend—and suddenly hungry regulars hit a scary security warning instead of the dinner menu.",
      humanAction: "Kept the owner reassured in plain English, cleared the leftover address loop behind the scenes, and turned the fix into a visual launch checklist for our team.",
      humanOutcome: "All 4 locations welcomed Friday dinner orders on time—and future launches got a 2-minute pre-check.",
      problem: "Multi-unit SMB restaurant storefronts hit SSL certificate warnings and menu sync drops across web and white-label mobile apps right after a domain move.",
      diagnostics: "Audited authoritative DNS (A, CNAME, TXT, MX) and root CAA policies while querying Snowflake via Mode Analytics to verify store UUID mappings and menu sync status.",
      resolution: "Removed conflicting legacy parking A-records, aligned unproxied edge CNAMEs, authorized Let's Encrypt CAA issuance, and documented a repeatable Scribe SOP.",
      receiptCode: "DNS: Removed stale parking A-record loop\nTLS: Added CAA allow -> Let's Encrypt active\nSQL: Reconciled 4 storefront_uuid mappings",
      metrics: "100% storefront availability restored before peak Friday dinner + shared Scribe launch guide",
      tags: ["Custom Domains & SSL", "Snowflake SQL", "Scribe Playbook"]
    },
    {
      id: "case-api",
      organization: "365 Retail Markets · Kiosk Support",
      stamp: "Lunch Rush · Self-Checkout",
      category: "Checkout & Partner Trust",
      title: "Lunch rush at the self-checkout—and cards kept freezing.",
      humanMoment: "Everyday breakroom shoppers were tapping their cards for lunch, watching the kiosk screen spin, and walking away frustrated with duplicate pending holds.",
      humanAction: "Gave site managers fast remote relief, partnered with engineering to trace one tiny punctuation quirk in the item list, and cleared the bottleneck across sites.",
      humanOutcome: "Smooth lunch lines, relieved site operators, and zero repeat card-hold headaches.",
      problem: "Unattended self-service kiosks intermittently froze on payment authorization screens during peak lunch rush, creating duplicate authorization holds.",
      diagnostics: "Recovered affected terminals via remote CLI, reconciled local logs against cloud settlement ledgers, and replayed the REST payment payload in Postman.",
      resolution: "Isolated an unescaped special character in catalog item data causing gateway parsing timeouts on specific card-reader firmware and shipped validation rules.",
      receiptCode: "CLI: Remote service recovery + log pull\nAPI: Postman replay isolated 504 timeout\nFIX: Input sanitization + ledger reconciliation",
      metrics: "Eliminated peak-hour payment freezes & duplicate card holds across affected breakrooms",
      tags: ["Postman REST API", "Remote Recovery", "Cross-Team Fix"]
    },
    {
      id: "case-network",
      organization: "Toast, Inc. · Restaurant Support",
      stamp: "Packed Patio · Kitchen Line",
      category: "Peak-Hour Calm",
      title: "A packed dining room and a silent kitchen printer.",
      humanMoment: "Every Friday around 6 PM—just as every table filled up—online orders stopped printing on the kitchen line while staff scrambled to copy tickets by hand.",
      humanAction: "Listened closely to the chef's timing clue, spotted patio guest Wi-Fi crowding out the kitchen printers at peak hour, and gave kitchen gear its own dedicated lane.",
      humanOutcome: "Stress-free Friday kitchen service—and a simple checklist shared with fellow specialists.",
      problem: "High-volume multi-station restaurant experienced silent ticket drops on Epson thermal kitchen printers exclusively during Friday and Saturday dinner peaks.",
      diagnostics: "Inspected managed switch ports, ARP tables, and router DHCP leases—discovering guest Wi-Fi phones exhausting the flat subnet pool and colliding with static printer IPs.",
      resolution: "Segmented Android POS terminals and Epson thermal printers onto dedicated VLAN 20 with reserved DHCP bindings, isolating them from guest VLAN 99 traffic.",
      receiptCode: "LAN: Guest Wi-Fi exhausted shared DHCP pool\nPOS: Isolated terminals & printers on VLAN 20\nSOP: Adopted as Tier II network isolation guide",
      metrics: "Zero dropped Friday dinner tickets & adopted as a coaching playbook for Tier I/II peers",
      tags: ["POS Network Isolation", "Kitchen Printers", "Peer Coaching"]
    }
  ],

  /* 5-Layer Experience Arc: Canonical bullets for Resume/ATS + Plain-English human highlights for Homepage */
  experience: [
    {
      id: "doordash",
      shortLabel: "DoorDash",
      yearBadge: "2026 – Now",
      role: "Online Ordering Support Specialist",
      company: "DoorDash",
      location: "Remote",
      period: "Jan 2026 – Present",
      current: true,
      summary: "Helping independent restaurants and multi-location groups keep their branded websites and mobile ordering apps welcoming, accurate, and stress-free.",
      humanHighlights: [
        "First calm, friendly point of contact when a restaurant's online menu, checkout, or custom website hits a snag before service.",
        "Co-lead Culture Committee sessions ahead of department trainings so remote teammates connect, laugh, and feel part of one crew.",
        "Turn tricky one-off fixes into visual step-by-step Scribe guides that help newer specialists ramp faster and solve tickets with confidence.",
        "Bridge the gap between busy restaurant owners and product engineering squads—translating technical findings into clear, human updates."
      ],
      bullets: [
        "Query Snowflake via Mode Analytics to inspect raw menu ingestion JSON payloads, validate modifier and pricing constraints, and reconcile multi-unit merchant storefront mappings.",
        "Manage end-to-end custom domain lifecycles (DNS A, CNAME, TXT, MX, CAA, and TLS 1.3 certificates) and troubleshoot white-label iOS and Android storefront synchronization.",
        "Partner with product engineering squads via Slack threads and Intercom side-conversations—packaging payload diffs, store UUIDs, and deterministic reproductions to isolate platform defects.",
        "Standardize team workflows by authoring step-by-step Scribe technical SOP runbooks for menu triage and specialist onboarding, while co-leading Culture Committee sessions."
      ],
      skills: ["Custom Domains & HTTPS", "Menu Sync & SQL", "Visual Scribe Guides", "Engineering Partnership", "Culture Committee"]
    },
    {
      id: "365retail",
      shortLabel: "365 Retail",
      yearBadge: "2024 – 2025",
      role: "Technical Support Specialist",
      company: "365 Retail Markets",
      location: "Remote",
      period: "2024 – 2025",
      current: false,
      summary: "Kept everyday breakroom and workplace self-checkout kiosks running smoothly for site operators and hungry commuters.",
      humanHighlights: [
        "Helped on-site operators recover frozen self-checkout kiosks remotely in minutes—saving costly technician visits and lunch-rush headaches.",
        "Untangled confusing duplicate card holds and refund questions with clear, reassuring answers backed by ledger verification.",
        "Partnered closely with payment and firmware engineers whenever a recurring checkout hiccup pointed to a deeper bug."
      ],
      bullets: [
        "Debugged payment gateway REST integrations in Postman—validating request/response JSON schemas, HTTP status codes, and webhook timeout behavior.",
        "Executed remote CLI OS recovery, peripheral service restarts, and local network diagnostics across unattended self-service kiosks and EMV card readers.",
        "Reconciled local kiosk transaction logs against cloud settlement ledgers to resolve duplicate authorization holds, refund states, and catalog sync discrepancies."
      ],
      skills: ["Self-Service Kiosks", "Payment Flows", "Remote Recovery", "Postman API"]
    },
    {
      id: "toast",
      shortLabel: "Toast",
      yearBadge: "2021 – 2024",
      role: "Tier II Technical Support Engineer / POS Specialist",
      company: "Toast, Inc.",
      location: "Omaha, NE",
      period: "2021 – 2024",
      current: false,
      summary: "Three years stepping into live dining-room emergencies—helping chefs, GMs, and fellow support specialists untangle tough point-of-sale and kitchen outages.",
      humanHighlights: [
        "Stepped in as the calm escalation partner when a busy restaurant's card readers, handhelds, or kitchen printers went down mid-shift.",
        "Coached Tier I teammates side-by-side so they felt supported learning how restaurant networks fit together—earning the peer-voted 'Lead with Humility Toasty' Award.",
        "Translated messy live symptoms into clean, repeatable evidence so engineering teams could ship permanent fixes."
      ],
      bullets: [
        "Owned escalated Tier II technical incidents for single- and multi-unit restaurant groups experiencing live order-routing, payment, or LAN outages during peak service.",
        "Diagnosed complex network topologies across managed switches, routers, DHCP lease scopes, custom subnets, VLAN segmentation, Android POS terminals, and Epson thermal printers.",
        "Coached Tier I specialists on structured network isolation workflows and supplied engineering squads with packet and log evidence for reproducible firmware/app defects."
      ],
      skills: ["Tier II Escalations", "Teammate Coaching", "Restaurant POS & Wi-Fi", "Calm Outage Ownership"]
    },
    {
      id: "paypal",
      shortLabel: "PayPal",
      yearBadge: "2019 – 2021",
      role: "Customer Operations Specialist",
      company: "PayPal",
      location: "Omaha, NE",
      period: "2019 – 2021",
      current: false,
      summary: "Protected people's accounts and livelihoods during stressful payment disputes and unauthorized-access scares.",
      humanHighlights: [
        "Brought patience and empathy to people stressed about missing funds, disputed charges, or locked accounts.",
        "Recognized twice with Spot Awards for Collaboration & Inclusion for helping teammates untangle tricky edge cases and sharing clear triage notes."
      ],
      bullets: [
        "Investigated escalated payment disputes, chargeback lifecycles, and account-takeover (ATO) risk signals within strict banking, Regulation E, and PII compliance standards.",
        "Traced authorization, settlement, and ACH/card ledger states across internal risk tools to separate legitimate merchant/buyer claims from fraudulent activity."
      ],
      skills: ["Customer Trust & Safety", "Dispute Resolution", "2x Collaboration Awards", "Account Protection"]
    },
    {
      id: "cox",
      shortLabel: "Cox",
      yearBadge: "2017 – 2019",
      role: "Technical Support Specialist",
      company: "Cox Communications",
      location: "Omaha, NE",
      period: "2017 – 2019",
      current: false,
      summary: "Where my habit of translating technical mysteries into plain, neighborly English began—helping homes and small businesses stay connected.",
      humanHighlights: [
        "Guided families and local business owners step-by-step to get Wi-Fi and phones working without making anyone feel talked down to.",
        "Saved customers unnecessary technician wait times by spotting neighborhood line issues early and coaching newer teammates on diagnostic tools."
      ],
      bullets: [
        "Executed DOCSIS modem provisioning, upstream/downstream RF power and SNR diagnostics, and commercial/residential gateway routing and NAT troubleshooting.",
        "Isolated outside-plant node impairments from customer LAN faults prior to field dispatch and coached teammates on internal RF diagnostic utilities."
      ],
      skills: ["Home & SMB Connectivity", "Plain-Language Guidance", "Pre-Dispatch Triage", "Peer Support"]
    }
  ],

  skillsCategories: [
    {
      category: "Team & Customer Craft",
      code: "stack.people_leadership",
      items: [
        "Calm Peak-Hour De-Escalation",
        "Scribe Visual SOP Runbooks",
        "Specialist Onboarding & Peer Coaching",
        "Cross-Squad Slack & Intercom Escalations",
        "Culture Committee Facilitation",
        "Plain-Language Customer Communication"
      ]
    },
    {
      category: "Storefronts, Web & Domains",
      code: "stack.web_dns",
      items: [
        "Custom Domain Lifecycles (A, CNAME, MX, TXT, CAA)",
        "SSL / TLS 1.3 Certificate Provisioning",
        "White-Label iOS & Android Storefronts",
        "Multi-Unit Storefront Mapping",
        "cPanel, Registrars & GitHub",
        "Knowledge Base Curation"
      ]
    },
    {
      category: "Data, Menus & APIs",
      code: "stack.data_apis",
      items: [
        "Snowflake SQL (Mode Analytics)",
        "Menu Ingestion JSON Payload Triage",
        "Postman REST API & Webhook Debugging",
        "Payment Ledger Reconciliation",
        "AI-Assisted & HITL Support Workflows",
        "Python & HTML/CSS/JS"
      ]
    },
    {
      category: "POS, Kiosks & Networks",
      code: "stack.network_pos",
      items: [
        "Android POS Terminals & Self-Service Kiosks",
        "Epson Thermal Kitchen Printers",
        "DHCP, Custom Subnets & VLAN Segmentation",
        "Remote CLI OS & Peripheral Recovery",
        "EMV Card Readers & Gateways",
        "DOCSIS & Gateway Routing"
      ]
    }
  ],

  recognitionAndCommunity: [
    {
      id: "toast-award",
      type: "Peer-Voted Recognition",
      stamp: "Toast · 2022",
      title: "\"Lead with Humility Toasty\" Award",
      org: "Toast, Inc.",
      period: "2022",
      description: "Peer-nominated award recognizing calm execution during high-severity restaurant outages, ego-free escalation ownership, and frontline mentorship."
    },
    {
      id: "paypal-awards",
      type: "Team Collaboration (2×)",
      stamp: "PayPal · 2019 & 2020",
      title: "Spot Awards for Collaboration & Inclusion (2x)",
      org: "PayPal",
      period: "2019 & 2020",
      description: "Recognized twice for helping teammates navigate complex dispute and risk edge cases and sharing repeatable triage notes across queues."
    },
    {
      id: "doordash-culture",
      type: "Culture & Enablement",
      stamp: "DoorDash · Present",
      title: "Culture Committee Co-Lead & Scribe Enablement",
      org: "DoorDash",
      period: "2026 – Present",
      description: "Co-leading team Culture Committee sessions ahead of department-wide MSO training and authoring shared Scribe runbooks that shorten triage time."
    },
    {
      id: "dospace-mentor",
      type: "Omaha Community",
      stamp: "Do Space · 6 Years",
      title: "Volunteer Technology Mentor",
      org: "Do Space · Omaha, NE",
      period: "2018 – 2024 (Pre-pandemic)",
      description: "Hosted Tech Help Tuesdays helping Omaha neighbors troubleshoot hardware, home networking, and foundational web skills in plain language."
    }
  ],

  education: [
    {
      institution: "University of Nebraska at Omaha & Metropolitan Community College",
      location: "Omaha, NE",
      credential: "Information Technology & Cybersecurity Coursework",
      detail: "Systems, Networking & Security Foundations"
    }
  ],

  checklistItems: [
    {
      id: "chk-calm",
      label: "Turning a stressful Friday-night snag into a calm, human win",
      checked: true
    },
    {
      id: "chk-team",
      label: "Making remote teammates laugh, connect, and feel supported",
      checked: true
    },
    {
      id: "chk-guide",
      label: "Writing the visual 4-step guide we all wished existed yesterday",
      checked: false
    },
    {
      id: "chk-plain",
      label: "Explaining tricky tech in warm, zero-jargon English (with a good GIF)",
      checked: false
    }
  ],

  faq: [
    {
      q: "What is Jacob like to work with day-to-day?",
      a: "Warm, steady, and ego-free. Whether a merchant is stressed before dinner service or a teammate pings with a tricky edge case, I bring a calm voice, zero condescension, and a genuine habit of sharing whatever I learn."
    },
    {
      q: "What do you focus on at DoorDash right now?",
      a: "I'm an Online Ordering Support Specialist (Jan 2026 – Present) helping restaurant partners with their branded websites, mobile ordering apps, domains, and menus—while authoring Scribe team guides and co-leading Culture Committee sessions."
    },
    {
      q: "Why does this portfolio lead with plain English instead of tech acronyms?",
      a: "Because a restaurant owner at 5:45 PM on a Friday doesn't want a lecture on network protocols—they want dinner orders flowing and a human who has their back! If you enjoy the technical receipts, just flip any story card or peek inside the Website Checkup tool.",
      link: { href: "/tools", label: "Try the Plain-English Website Checkup" }
    },
    {
      q: "How do you help a whole support team move faster?",
      a: "Whenever I untangle a confusing issue, I capture it as a clean, visual Scribe step-by-step guide so twenty teammates can solve it in minutes next time instead of starting from scratch."
    },
    {
      q: "Wait—what's the story behind the horse reaction button on the desk?",
      a: "Every support team needs a little levity! A stray website setting showing up ten minutes before dinner rush feels a lot like seeing a horse on a balcony—nobody knows how it got up there, so you smile, stay calm, and guide it safely down."
    }
  ],

  /* Keep empty until sanitized real-world workflow examples are ready to publish.
   * Drop-in schema when ready:
   * {
   *   id: "workflow-slug",
   *   name: "Workflow Title",
   *   category: "Support Enablement",
   *   badge: "Team Playbook",
   *   challengeTitle: "The Human Bottleneck",
   *   challenge: "Plain-English description of what slowed the team down.",
   *   solutionTitle: "How It Helps",
   *   solution: "How the workflow simplifies triage and keeps quality high.",
   *   highlights: ["Outcome 1", "Outcome 2"],
   *   stack: ["Scribe", "Claude", "Mode SQL"]
   * }
   */
  projects: [],

  tools: {
    defaultDomain: "jacobdavis.tech",
    quickDomains: ["jacobdavis.tech", "doordash.com", "toasttab.com", "github.com"],
    offlineSnapshots: {
      "jacobdavis.tech": {
        domain: "jacobdavis.tech",
        query_time_ms: 18.4,
        records: {
          a: [{ ip: "162.241.225.108", ttl: 14400 }],
          aaaa: [],
          cname: [],
          ns: [
            { target: "ns1.bluehost.com", ttl: 86400 },
            { target: "ns2.bluehost.com", ttl: 86400 }
          ],
          mx: [{ target: "mail.jacobdavis.tech", pri: 0, ttl: 14400 }],
          txt: [{ txt: "v=spf1 a mx include:websitewelcome.com ~all", ttl: 14400 }]
        },
        ssl: {
          status: "ACTIVE",
          verified: true,
          issuer: "Let's Encrypt",
          subject: "jacobdavis.tech",
          valid_from: "2026-10-01",
          valid_to: "2026-12-30",
          days_remaining: 64,
          san: ["jacobdavis.tech", "www.jacobdavis.tech"]
        }
      },
      "doordash.com": {
        domain: "doordash.com",
        query_time_ms: 14.2,
        records: {
          a: [
            { ip: "104.18.38.120", ttl: 300 },
            { ip: "172.64.149.136", ttl: 300 }
          ],
          aaaa: [],
          cname: [],
          ns: [
            { target: "ns-142.awsdns-17.com", ttl: 86400 },
            { target: "ns-912.awsdns-50.net", ttl: 86400 }
          ],
          mx: [{ target: "aspmx.l.google.com", pri: 1, ttl: 300 }],
          txt: [{ txt: "v=spf1 include:_spf.google.com ~all", ttl: 300 }]
        },
        ssl: {
          status: "ACTIVE",
          verified: true,
          issuer: "Google Trust Services",
          subject: "doordash.com",
          valid_from: "2026-09-15",
          valid_to: "2026-12-14",
          days_remaining: 48,
          san: ["doordash.com", "*.doordash.com"]
        }
      }
    },
    scribeFieldGuides: [
      {
        id: "sop-01",
        code: "SOP-01 // DOMAIN CUTOVER",
        title: "Custom Ordering Website Pre-Flight & Launch Check",
        humanSummary: "Helps a specialist verify in two minutes why a restaurant's new web address isn't loading—without accidentally breaking their staff email.",
        teammateNote: "Always reassure the owner first that their email (MX records) stays untouched while we point the ordering address cleanly.",
        steps: [
          "Check active nameservers (`dig NS`) so edits happen at the live DNS host, not an old registrar.",
          "Inspect `A` and `CNAME` records to clear leftover 'parked domain' loops blocking the ordering page.",
          "Confirm `MX` and `TXT` records remain untouched so restaurant email keeps flowing.",
          "Verify clean HTTPS redirect (`curl -sIL`) before messaging the owner the good news."
        ]
      },
      {
        id: "sop-02",
        code: "SOP-02 // TLS & CAA LIFECYCLE",
        title: "Clearing Stuck 'Not Secure' Padlock Warnings",
        humanSummary: "Turns scary browser security warnings after a domain switch into a quick, predictable checklist.",
        teammateNote: "Explain to the merchant in plain language: 'We just need to add a one-line permission slip so your security lock can renew automatically.'",
        steps: [
          "Inspect live port 443 certificate (`openssl s_client -servername`) to see which certificate is answering.",
          "Check both the ordering subdomain and root domain for restrictive `CAA` issuer rules.",
          "Confirm the `.well-known/acme-challenge` verification path isn't blocked by a proxy page.",
          "Add an additive `CAA 0 issue \"letsencrypt.org\"` entry and confirm `TLS 1.3` goes active."
        ]
      },
      {
        id: "sop-03",
        code: "SOP-03 // SNOWFLAKE & MENU JSON",
        title: "Untangling Missing Menu Items & Sold-Out Combo Rules",
        humanSummary: "Shows teammates how to spot when a single sold-out side dish quietly blocks a whole dinner combo from syncing to mobile apps.",
        teammateNote: "Send the manager the exact item and modifier group name in plain English so they can fix it in 30 seconds.",
        steps: [
          "Reconcile active `storefront_uuid` in Mode / Snowflake SQL so multi-location stores aren't cross-wired.",
          "Check `raw_payload:validation_errors` for modifier groups requiring more picks than in-stock options (`min_selections > active_options_count`).",
          "Adjust modifier bounds with the merchant or package a clean before/after payload diff for engineering."
        ]
      },
      {
        id: "sop-04",
        code: "SOP-04 // POS VLAN & PRINTERS",
        title: "Keeping Kitchen Printers Online During Friday Rush",
        humanSummary: "Separates crowded guest Wi-Fi traffic from kitchen ticket printers so Friday dinner service stays quiet and reliable.",
        teammateNote: "Ask the chef *when* tickets drop—if it only happens when the dining room is packed, guest Wi-Fi crowding is clue #1.",
        steps: [
          "Confirm whether the POS tablet received the order (`ACKNOWLEDGED_BY_POS`) to separate cloud from local kitchen Wi-Fi/LAN.",
          "Check local router DHCP leases and `arp -a` printer MAC addresses for guest phone IP collisions.",
          "Place POS terminals and Epson printers (`port 9100`) on dedicated `VLAN 20 POS_PROD` away from `VLAN 99 Guest`."
        ]
      }
    ],
    diagnosticSandboxes: {
      menuPayloadInspector: {
        title: "Menu Sync Detective: Why did the Friday combo fail?",
        humanIntro: "Toggle between the broken combo rule and the clean fix to see what happens behind the curtain when a side dish sells out.",
        sqlQuery: "SELECT store_name, storefront_uuid, sync_status, raw_payload:validation_errors AS errors\nFROM storefront_menu_ingestion\nWHERE merchant_group_id = 'mg_omaha_bistro'\nORDER BY ingested_at DESC LIMIT 2;",
        cases: {
          broken: {
            badge: "BEFORE · CHECKOUT BLOCKED",
            humanExplanation: "The 'Choose any 2 sides' combo only has 1 side left in stock tonight—so the ordering app refuses to publish an impossible rule.",
            payload: "{\n  \"location\": \"Downtown Bistro (#04)\",\n  \"status\": 422,\n  \"item\": \"Friday Ribeye Dinner\",\n  \"problem_rule\": \"Pick 2 sides (only 1 side currently in stock)\",\n  \"error_code\": \"MODIFIER_MIN_EXCEEDS_ACTIVE_OPTIONS\"\n}"
          },
          fixed: {
            badge: "AFTER · DINNER LIVE",
            humanExplanation: "Updated the rule to allow repeats or 1 available side—and all web and mobile menus synced cleanly in seconds.",
            payload: "{\n  \"location\": \"Downtown Bistro (#04)\",\n  \"status\": 200,\n  \"item\": \"Friday Ribeye Dinner\",\n  \"updated_rule\": \"Pick up to 2 available sides\",\n  \"sync_state\": \"PUBLISHED_WEB_AND_MOBILE\"\n}"
          }
        }
      },
      dnsCutoverSimulator: {
        title: "Website Launch Check: Clearing the 'Not Secure' Warning",
        humanIntro: "Compare a tangled post-move domain setup with the clean, welcoming setup customers expect.",
        zones: {
          broken: {
            badge: "BEFORE · BROWSER WARNING",
            humanExplanation: "An old 'parked website' address was left behind next to the new ordering link, confusing browsers and blocking the security padlock.",
            records: "order.bistro.com   CNAME  edge.ordering-host.com (proxied)\nbistro.com         A      198.51.100.42  <-- Old parking page loop!\nbistro.com         CAA    0 issue \"digicert.com\" <-- Blocks new lock!"
          },
          fixed: {
            badge: "AFTER · GREEN PADLOCK",
            humanExplanation: "Cleared the leftover parking address, added permission for the security certificate, and kept staff email completely safe.",
            records: "order.bistro.com   CNAME  edge.ordering-host.com (direct)\nbistro.com         CAA    0 issue \"letsencrypt.org\" <-- Lock active!\nbistro.com         MX     10 mail.bistro.com <-- Team email safe!"
          }
        }
      }
    }
  },

  stellar: {
    name: "Stellar Industries",
    title: "Stellar Industries",
    subtitle: "Mobile Aerospace Tycoon & Systems Simulation",
    eyebrow: "ANDROID NATIVE RELEASE · BUILD V1.0.6 · OFFLINE READY",
    version: "Build v1.0.6",
    requirements: "Android 7.0+ (API 24+)",
    minAndroid: "Android 7.0+ (API 24+)",
    size: "8.3 MB",
    apkSize: "8.3 MB",
    statusBadge: "Android 7.0+ (API 24+) · Signed & Offline Ready",
    apkPath: "/stellar/StellarIndustries.apk",
    description: "Stellar Industries is a native Android aerospace simulation and tycoon game that blends industrial manufacturing, resource logistics, and space exploration into a single cohesive experience. Step into the role of an aerospace founder—managing shop-floor tooling, precision fabrication, orbital launch operations, and deep-space missions.",
    features: [
      {
        title: "Precision Manufacturing",
        detail: "Fabricate aerospace-grade hardware, upgrade production machinery, and fulfill high-value commercial contracts."
      },
      {
        title: "Fleet & Modular Staging",
        detail: "Configure modular rocket stages (tri-core chassis, strap-on boosters, vacuum engines, and crew capsules) and station persistent orbital assets."
      },
      {
        title: "Exploration & Research",
        detail: "Establish orbital research stations, deploy planetary surface outposts, and advance next-generation propulsion science."
      }
    ],
    stack: ["Kotlin 1.9", "Jetpack Compose", "Room SQLite", "Kotlinx.Serialization", "Compose Canvas 2D", "Offline Progression"],
    installSteps: [
      {
        step: "1",
        title: "Download the APK",
        detail: "Tap Download for Android (.APK) above on your Android phone or tablet."
      },
      {
        step: "2",
        title: "Open the File",
        detail: "Tap the completed download in notifications or your device's Files / Downloads folder."
      },
      {
        step: "3",
        title: "Allow Installation",
        detail: "If prompted, tap Settings -> Allow from this source and tap Install."
      }
    ]
  }
};
