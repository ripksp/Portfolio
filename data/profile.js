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
    eyebrow: "Online Ordering Support at DoorDash · Omaha, NE",
    headline: "When technology gets loud, I help people breathe easy again.",
    lead: "Heyyo! I'm Jacob. I help restaurant owners—from neighborhood spots to 90+ location brands—launch and run their direct websites, branded mobile apps, POS menus, and loyalty programs, staying with the tough, 50-message cases until they're right.",
    subheadline: "Calm under Friday-rush pressure, warm on remote teams, and patient with the hard cases.",
    deskModes: {
      rush: {
        badge: "5:45 PM · FRIDAY DINNER RUSH",
        caption: "Three urgent pings just landed at once. Click 'Calm & Sorted' to step in.",
        polaroidNote: "Taking a breath & opening the first chat warmly",
        cards: [
          {
            id: "card-app",
            tag: "URGENT · MOBILE APP",
            tone: "rush",
            title: "Branded iOS app says we're closed at 5:45 PM!",
            body: "Patio tables are full, yet regulars see 'Closed for Dinner' on mobile.",
            foot: "GM on chat · Friday rush starting"
          },
          {
            id: "card-menu",
            tag: "QUEUE HEATING UP",
            tone: "rush",
            title: "Weekend family combos fail at checkout",
            body: "Updated dinner specials reject orders whenever guests pick two sides.",
            foot: "Teammates asking in Slack if it's widespread"
          },
          {
            id: "card-kitchen",
            tag: "PEAK SERVICE",
            tone: "rush",
            title: "Online orders aren't printing on the line",
            body: "Tablets show orders arriving, yet the kitchen printer stays silent.",
            foot: "Servers hand-writing tickets"
          }
        ]
      },
      calm: {
        badge: "6:02 PM · CALM & SORTED",
        caption: "Panic lowered, snags untangled, dinner orders flowing.",
        polaroidNote: "Heyyo! Dinner is flowing across web, app & kitchen",
        cards: [
          {
            id: "card-app",
            tag: "SORTED · APP LIVE",
            tone: "calm",
            title: "Cleared holiday hours overriding Friday dinner",
            body: "Spotted a leftover holiday-hours override, synced mobile hours, and reassured the GM.",
            foot: "App orders flowing in under 4 minutes"
          },
          {
            id: "card-menu",
            tag: "TEAM SYNCED",
            tone: "calm",
            title: "Found the sold-out side blocking combos",
            body: "Fixed one sold-out side dish still requiring two picks and shared notes in Slack.",
            foot: "Web & mobile menus matching cleanly"
          },
          {
            id: "card-kitchen",
            tag: "QUIETLY RELIABLE",
            tone: "calm",
            title: "Gave kitchen printers their own lane",
            body: "Separated packed patio guest Wi-Fi from kitchen printers so tickets print instantly.",
            foot: "Zero missed tickets all weekend"
          }
        ]
      },
      guide: {
        badge: "FOLLOW-THROUGH · MAKING SURE IT STICKS",
        caption: "Checking sister locations, confirming with engineering, and leaving clear notes.",
        polaroidNote: "Double-checking sister stores before closing",
        cards: [
          {
            id: "card-app",
            tag: "STEP 01 · WIDER CHECK",
            tone: "guide",
            title: "Checked sister locations for the same snag",
            body: "Made sure none of the partner's other stores quietly had the same menu or hours mismatch.",
            foot: "No store left behind"
          },
          {
            id: "card-menu",
            tag: "STEP 02 · CLEAN HANDOFF",
            tone: "guide",
            title: "Gave engineering a $2.15 live test receipt",
            body: "Ran a real test swipe on the phone with the store so engineering had exact timestamps, not guesses.",
            foot: "Real evidence, faster fix"
          },
          {
            id: "card-kitchen",
            tag: "STEP 03 · QUICK TEAM NOTE",
            tone: "guide",
            title: "Shared a quick note in Slack",
            body: "Dropped a short heads-up in the team channel in case another specialist runs into the same quirk.",
            foot: "Helpful context for the queue"
          }
        ]
      }
    },
    horseReactions: [
      {
        label: "Balcony Horse Energy",
        line: "A stray setting breaking checkout at 5:44 PM is like spotting a horse on a balcony—nobody knows how it got up there, so you smile, stay calm, and guide it safely down."
      },
      {
        label: "Side-Eye Horse",
        line: "Watching a leftover holiday-hours toggle convince a packed Friday patio that the restaurant is 'Closed Until Tuesday.'"
      },
      {
        label: "Suit-and-Tie Horse",
        line: "Pitching in on a Culture Committee icebreaker ahead of training so remote teammates actually get to laugh together."
      },
      {
        label: "Proud Clipboard Horse",
        line: "Running a real $2.15 test order over the phone after a mystery bug dodged everyone for six weeks—and watching it finally click."
      }
    ]
  },

  summary: {
    resumeSummary: "People-first Online Ordering Support Specialist with 8+ years helping independent restaurants, multi-unit groups, and enterprise teams through high-stakes technical moments across SaaS, POS, fintech, and broadband. At DoorDash, owns 1,200+ full-lifecycle ordering cases—pairing calm partner calls and retention rescues with custom domain/TLS & App Store launches, Toast/SpotOn/Qu/Givex POS sync diagnostics, Snowflake SQL triage, and loyalty & GTM/CSP troubleshooting.",
    philosophyParagraphs: [
      "Eight-plus years in support taught me that the best part of the job is never sounding like a manual—it's that audible sigh of relief when a stressed restaurant owner or teammate realizes someone genuinely has their back.",
      "I'm not the loudest voice in the room, and I don't pretend to have every answer off the top of my head. What I do bring is patience for the tangled, multi-week tickets nobody wants, a friendly presence in team huddles, and clean notes for the next person."
    ]
  },

  pillars: [
    {
      id: "pillar-calm",
      code: "01 // CALM UNDER PRESSURE",
      title: "Lowering the Room's Heart Rate",
      description: "When an ordering site stalls before dinner or an escalation gets tense, I lead with steady warmth and ownership so people feel heard first.",
      keepsakeStamp: "Toast · \"Lead with Humility Toasty\" Award · 2022",
      keepsakeNote: "Peer-voted recognition for composure on live dining-room outages and frontline coaching."
    },
    {
      id: "pillar-culture",
      code: "02 // REMOTE TEAM CONNECTION",
      title: "Warmth on Remote Queues",
      description: "Remote queues feel lighter when people stay connected—I pitch in on team activities and share quick triage notes whenever a tough case teaches us something useful.",
      keepsakeStamp: "DoorDash · Culture Committee Contributor",
      keepsakeNote: "Pitching in on pre-training team icebreakers and sharing quick triage notes when a tough case teaches us something new."
    },
    {
      id: "pillar-collab",
      code: "03 // CROSS-TEAM COLLABORATION",
      title: "Steady on Hard Escalations",
      description: "Whether pairing with a teammate on a stubborn multi-week mystery or packaging clean test evidence for engineering, every queue is a team sport.",
      keepsakeStamp: "PayPal · 2× Collaboration & Inclusion Spot Awards",
      keepsakeNote: "Recognized twice (2019 & 2020) for helping peers navigate complex disputes and sharing notes."
    },
    {
      id: "dospace",
      code: "04 // NEIGHBOR-FIRST PATIENCE",
      title: "Clarity Practiced Offline",
      description: "Six years volunteering at Omaha's community tech library taught me how to explain any snag with patience, respect, and everyday clarity.",
      keepsakeStamp: "Do Space Omaha · 6 Years Volunteer Tech Mentor",
      keepsakeNote: "Hosted Tech Help Tuesdays (2018–2024) helping neighbors troubleshoot devices and Wi-Fi."
    }
  ],

  /* Six Real, Anonymized Rescue Stories across Featured (3), DoorDash Cases (4), and Prior POS & Kiosk (2) */
  caseStudies: [
    {
      id: "case-dual-menu",
      featured: true,
      topic: "menus-pos",
      groups: ["featured", "doordash"],
      organization: "DoorDash · Online Ordering",
      stamp: "Urgent · 90+ Locations",
      category: "90+ Location Menu & Pricing Rescue",
      title: "90+ locations, wrong prices, and a missed first call.",
      humanMoment: "A 90+ location fast-casual brand lost its dual-menu sync and was charging guests wrong prices after an earlier phone call hadn't caught the snag.",
      humanAction: "Took ownership, traced the break to a recent dual-menu integration update, partnered with engineering, and audited sister stores.",
      humanOutcome: "Dual menus restored ~10 hrs from intake + pricing verified.",
      problem: "90+ location brand lost POS dual-storefront menu sync, serving wrong prices.",
      diagnostics: "Traced break to a recent dual-menu integration update and audited sister locations.",
      resolution: "Partnered with engineering to restore dual-menu pulls and followed up on prevention.",
      receiptCode: "SYNC: Dual-menu integration break isolated\nAUDIT: Sister stores verified ~10h from intake",
      metrics: "Dual menus restored ~10 hours from intake, pricing confirmed with partner, and engineering follow-up completed",
      tags: ["Dual-Menu POS", "90+ Store Audit", "Eng Escalation"]
    },
    {
      id: "case-loyalty",
      featured: true,
      topic: "loyalty-retention",
      groups: ["featured", "doordash"],
      organization: "DoorDash · Online Ordering",
      stamp: "6-Wk Stall · $2.15 Test",
      category: "Live Test Call & Loyalty Rescue",
      title: "The $2.15 test call that saved a 6-week loyalty launch.",
      humanMoment: "After six weeks of failing loyalty points since launch, a frustrated regional restaurant group owner was ready to shut the program down.",
      humanAction: "Called the store directly to run a live $2.15 test swipe, handed exact details to engineering, and isolated one misconfigured location.",
      humanOutcome: "Engineering shipped the fix—saving the loyalty program.",
      problem: "Loyalty points failed for 6+ weeks post-launch, putting partner rollout at risk.",
      diagnostics: "Ran live $2.15 test-card transaction with store staff; isolated single-location config gap.",
      resolution: "Handed deterministic transaction evidence to engineering and audited guest reports after fix.",
      receiptCode: "LIVE: $2.15 test-card swipe -> exact tx ID\nFIX: Single-store config isolated; points live",
      metrics: "Rescued partner loyalty program after 6-week stall with deterministic live test evidence",
      tags: ["Live Test Call", "Loyalty Triage", "Partner Trust"]
    },
    {
      id: "case-network",
      featured: true,
      topic: "menus-pos",
      groups: ["featured", "pos"],
      organization: "Toast, Inc. · POS Support",
      stamp: "Packed Patio · Kitchen",
      category: "Peak-Hour Calm",
      title: "A packed dining room and a silent kitchen printer.",
      humanMoment: "Every Friday at 6 PM—right as tables filled—orders stopped printing while staff hand-wrote tickets.",
      humanAction: "Used the chef's timing clue to spot patio Wi-Fi crowding kitchen printers and gave POS its own lane.",
      humanOutcome: "Zero dropped Friday tickets—adopted as a peer coaching guide.",
      problem: "Restaurant dropped thermal kitchen tickets exclusively during Friday dinner peaks.",
      diagnostics: "Checked switch ports, ARP, and DHCP—guest phones exhausted the flat subnet.",
      resolution: "Isolated POS terminals and Epson printers onto VLAN 20 with reserved DHCP.",
      receiptCode: "LAN: Guest Wi-Fi exhausted shared DHCP\nPOS: Isolated printers onto VLAN 20",
      metrics: "Zero dropped Friday dinner tickets & shared as a peer coaching reference for Tier I/II teammates",
      tags: ["VLAN Isolation", "POS Printers", "Peer Coaching"]
    },
    {
      id: "case-menu-split",
      featured: false,
      topic: "menus-pos",
      groups: ["doordash"],
      organization: "DoorDash · Online Ordering",
      stamp: "Live Call · Multi-Store",
      category: "Multi-Store Menu Decoupling",
      title: "Stepping off email-only to split locked store menus.",
      humanMoment: "A multi-unit restaurant group's website pulled directly from delivery, locking in-store and delivery prices together while an internal tool snag slowed setup.",
      humanAction: "Stepped outside an email-only queue for a live partner call, ingested every store menu one by one, and cleared duplicate categories.",
      humanOutcome: "Clean website vs. delivery pricing + grateful partner note.",
      problem: "Website menu pulled from delivery, locking pricing across locations amid an internal tool snag.",
      diagnostics: "Ingested each location's menu individually on a live call and spotted duplicate category pulls.",
      resolution: "Re-ingested affected store to clear duplicates, decoupled pricing, and guided photo updates.",
      receiptCode: "MENU: Decoupled web vs. delivery pricing\nQA: Re-ingested store to clear duplicate cats",
      metrics: "Cleanly separated website and delivery menus across all locations and cleared duplicate categories",
      tags: ["Menu Ingestion", "High-Touch Call", "Multi-Location"]
    },
    {
      id: "case-pixels",
      featured: false,
      topic: "tracking-pixels",
      groups: ["doordash"],
      organization: "DoorDash · Online Ordering",
      stamp: "Multi-Brand · GTM & CSP",
      category: "Ad Pixel, GTM & CSP Triage",
      title: "Untangling 'ours vs. yours' on blocked ad pixels.",
      humanMoment: "Two multi-location dining groups couldn't track ad conversions and weren't sure whether storefront security rules or their own tags were to blame.",
      humanAction: "Spotted a mismatched GTM container ID on one brand, coordinated pixel allowlisting with engineering on the other, and guided a Meta currency fix.",
      humanOutcome: "Clean attribution flowing within SLA: 'We have what we need.'",
      problem: "Ad conversion pixels failed across two restaurant groups due to CSP blocks and tag mismatches.",
      diagnostics: "Separated storefront CSP allowlist blocks from a mismatched GTM ID and Meta currency warning.",
      resolution: "Coordinated engineering pixel allowlist and walked merchant through GTM/Meta tag fixes.",
      receiptCode: "GTM: Caught container ID mismatch + Meta warn\nCSP: Coordinated third-party pixel allowlist",
      metrics: "Restored ad conversion tracking within SLA across both multi-location restaurant groups",
      tags: ["GTM & Ad Pixels", "CSP Security", "Clear Guidance"]
    },
    {
      id: "case-api",
      featured: false,
      topic: "menus-pos",
      groups: ["pos"],
      organization: "365 Retail Markets · Kiosks",
      stamp: "Lunch Rush · Checkout",
      category: "Checkout & Partner Trust",
      title: "Lunch rush self-checkout—and cards kept freezing.",
      humanMoment: "Breakroom shoppers tapped cards for lunch, watched kiosks spin, and left with duplicate holds.",
      humanAction: "Recovered kiosks remotely for site managers and traced a catalog punctuation timeout with engineering.",
      humanOutcome: "Smooth lunch lines and zero repeat card-hold headaches.",
      problem: "Self-service kiosks froze on payment auth during lunch, causing duplicate holds.",
      diagnostics: "Recovered via remote CLI, reconciled cloud ledgers, and replayed JSON in Postman.",
      resolution: "Isolated unescaped catalog punctuation causing timeouts and shipped validation.",
      receiptCode: "CLI: Remote service recovery + log pull\nAPI: Postman replay isolated 504 timeout",
      metrics: "Eliminated peak-hour payment freezes & duplicate card holds across affected breakrooms",
      tags: ["Postman API", "Remote CLI", "Ledger Sync"]
    }
  ],

  /* 5-Layer Experience Arc: Canonical bullets for Resume/ATS + Crisp highlights for Homepage */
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
      summary: "Helping independent restaurants, multi-unit groups, and enterprise brands own their commission-free digital ordering—from first website or mobile app launch to long-term retention.",
      humanHighlights: [
        "Take ownership of complex, multi-week threads (~half running 50+ exchanges) and internal escalations from Sales, Onboarding, and Account Directors.",
        "Rebuild trust with frustrated or churn-risk restaurant owners—hopping on live calls, walking through their sales data, and staying with every case to close.",
        "Connect the dots across Web, Mobile App, Onboarding, and Engineering teams while pitching in on Culture Committee sessions and shared case notes."
      ],
      bullets: [
        "Own 1,200+ direct-ordering cases across single-unit, multi-location, and enterprise restaurants—managing custom websites, DNS/TLS domains, Google ordering links, and end-to-end App Store & Google Play mobile app launches.",
        "Troubleshoot POS and menu integrations across Toast, SpotOn, Qu, and Givex, querying Snowflake (Mode SQL) and running live test transactions to resolve pricing syncs, loyalty programs, and promo rules.",
        "Partner with Sales, Onboarding, Account Directors, and Engineering on complex, 50+ message escalations and churn-risk accounts—using merchant sales data and live calls to rebuild partner trust.",
        "Untangle Google Tag Manager (GTM), ad pixel, and storefront CSP issues, share clear triage notes and Scribe guides with teammates, and contribute actively to Culture Committee sessions."
      ],
      journeyScopes: [
        "Storefronts & Websites (~25% of cases): custom builds, domains/HTTPS, menu pages & Google ordering links.",
        "POS, Menus & Loyalty: Toast, SpotOn, Qu & Givex syncs, promo stacking rules, and digital rewards.",
        "Branded Mobile Apps & Pixels: end-to-end App Store / Google Play launches plus GTM & ad pixel triage."
      ],
      skills: ["Storefronts & Custom Domains", "Toast · SpotOn · Qu · Givex", "App Store & Play Launches", "Loyalty & Retention Saves"]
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
        "Recovered frozen self-checkout kiosks remotely in minutes—saving technician visits and lunch-rush headaches.",
        "Untangled duplicate card holds and refund questions with clear answers backed by ledger verification.",
        "Partnered with payment and firmware engineers whenever recurring checkout hiccups pointed to a deeper bug."
      ],
      bullets: [
        "Debugged payment gateway REST integrations in Postman—validating request/response JSON schemas, HTTP status codes, and webhook timeout behavior.",
        "Executed remote CLI OS recovery, peripheral service restarts, and local network diagnostics across unattended self-service kiosks and EMV card readers.",
        "Reconciled local kiosk transaction logs against cloud settlement ledgers to resolve duplicate authorization holds, refund states, and catalog sync discrepancies."
      ],
      journeyScopes: [
        "Debugged payment gateway REST APIs and webhook timeouts in Postman.",
        "Executed remote CLI OS recovery and peripheral restarts across kiosks and EMV card readers.",
        "Reconciled local kiosk logs against cloud settlement ledgers to clear duplicate holds."
      ],
      skills: ["Self-Service Kiosks", "Postman REST API", "Remote CLI Recovery", "Ledger Reconciliation"]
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
        "Calm escalation partner when a busy restaurant's card readers, handhelds, or kitchen printers went down mid-shift.",
        "Coached Tier I peers side-by-side on restaurant networking—earning the peer-voted 'Lead with Humility Toasty' Award.",
        "Translated messy live symptoms into clean, repeatable evidence so engineering could ship permanent fixes."
      ],
      bullets: [
        "Owned escalated Tier II technical incidents for single- and multi-unit restaurant groups experiencing live order-routing, payment, or LAN outages during peak service.",
        "Diagnosed complex network topologies across managed switches, routers, DHCP lease scopes, custom subnets, VLAN segmentation, Android POS terminals, and Epson thermal printers.",
        "Coached Tier I specialists on structured network isolation workflows and supplied engineering squads with packet and log evidence for reproducible firmware/app defects."
      ],
      journeyScopes: [
        "Owned escalated Tier II live order-routing, payment, and LAN outages during peak restaurant service.",
        "Diagnosed managed switches, DHCP scopes, VLAN segmentation, Android POS terminals, and thermal printers.",
        "Coached Tier I peers on network isolation and supplied packet/log evidence to engineering."
      ],
      skills: ["Tier II Escalations", "VLAN & POS Networking", "Teammate Coaching", "Outage Ownership"]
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
        "Earned 2× Spot Awards for Collaboration & Inclusion for helping teammates untangle tricky edge cases."
      ],
      bullets: [
        "Investigated escalated payment disputes, chargeback lifecycles, and account-takeover (ATO) risk signals within strict banking, Regulation E, and PII compliance standards.",
        "Traced authorization, settlement, and ACH/card ledger states across internal risk tools to separate legitimate merchant/buyer claims from fraudulent activity."
      ],
      journeyScopes: [
        "Investigated escalated disputes, chargebacks, and ATO risk signals under strict Reg E & PII compliance.",
        "Traced authorization, settlement, and ACH/card ledger states across internal risk tools.",
        "Authored repeatable edge-case triage notes shared across operations queues."
      ],
      skills: ["Dispute & Risk Operations", "Reg E Compliance", "Ledger Tracing", "2x Collaboration Awards"]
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
      summary: "Where my habit of translating technical mysteries into neighborly, everyday clarity began—helping homes and small businesses stay connected.",
      humanHighlights: [
        "Guided families and local business owners step-by-step to restore Wi-Fi and phones with zero condescension.",
        "Saved unnecessary technician waits by spotting outside line issues early and coaching newer teammates."
      ],
      bullets: [
        "Executed DOCSIS modem provisioning, upstream/downstream RF power and SNR diagnostics, and commercial/residential gateway routing and NAT troubleshooting.",
        "Isolated outside-plant node impairments from customer LAN faults prior to field dispatch and coached teammates on internal RF diagnostic utilities."
      ],
      journeyScopes: [
        "Executed DOCSIS modem provisioning, RF power/SNR diagnostics, and gateway NAT routing.",
        "Isolated outside-plant node impairments from customer LAN faults prior to field dispatch.",
        "Coached fellow specialists on internal RF diagnostic workflows."
      ],
      skills: ["DOCSIS & RF Triage", "Gateway & NAT Routing", "Pre-Dispatch Isolation", "Peer Coaching"]
    }
  ],

  skillsCategories: [
    {
      category: "Team & Customer Craft",
      code: "stack.people_leadership",
      items: [
        "Sales/Onboarding Escalations & Retention",
        "High-Touch Multi-Unit Partner Calls",
        "Calm Peak-Hour De-Escalation",
        "Clear Case Notes & Scribe Guides",
        "Specialist Onboarding & Peer Coaching",
        "Culture Committee Contributor"
      ]
    },
    {
      category: "Storefronts, Web & Apps",
      code: "stack.web_dns",
      items: [
        "App Store & Google Play Launches",
        "Custom Domains (DNS, CAA & TLS 1.3)",
        "Google Ordering Links & Menu Builds",
        "GTM, Ad Pixels & Storefront CSP Triage",
        "Multi-Unit Storefront Mapping"
      ]
    },
    {
      category: "POS, Loyalty & Data",
      code: "stack.data_apis",
      items: [
        "Toast, SpotOn, Qu & Givex POS Sync",
        "Snowflake SQL (Mode Analytics)",
        "Promotions, Stacking & Loyalty Rules",
        "Postman REST API & Webhook Debugging",
        "Payment Ledger Reconciliation"
      ]
    },
    {
      category: "POS Hardware & Networks",
      code: "stack.network_pos",
      items: [
        "Android POS Terminals & Self-Service Kiosks",
        "Epson Thermal Kitchen Printers",
        "DHCP, Custom Subnets & VLAN Segmentation",
        "Remote CLI OS & Peripheral Recovery",
        "EMV Card Readers & DOCSIS Routing"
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
      type: "Team Culture & Notes",
      stamp: "DoorDash · Present",
      title: "Culture Committee Contributor & Team Notes",
      org: "DoorDash",
      period: "2026 – Present",
      description: "Active contributor to team Culture Committee sessions ahead of department trainings, helping keep remote queues connected and sharing helpful triage notes."
    },
    {
      id: "dospace-mentor",
      type: "Omaha Community",
      stamp: "Do Space · 6 Years",
      title: "Volunteer Technology Mentor",
      org: "Do Space · Omaha, NE",
      period: "2018 – 2024 (Pre-pandemic)",
      description: "Hosted Tech Help Tuesdays helping Omaha neighbors troubleshoot hardware, home networking, and foundational web skills with patience."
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
      id: "chk-guide",
      label: "Digging into stubborn, multi-week mysteries until we find the real cause",
      checked: true
    },
    {
      id: "chk-team",
      label: "Bringing warmth, levity, and real connection to remote queues",
      checked: true
    },
    {
      id: "chk-bridge",
      label: "Packaging clean reproductions that save engineering hours",
      checked: false
    }
  ],

  /* Real, Anonymized DoorDash Case File Deep-Dives (STAR Storytelling · Topic-Filterable for Incoming Cases) */
  projects: [
    {
      id: "case-file-dual-menu",
      topic: "menus-pos",
      eyebrow: "CASE FILE 01 // DOORDASH ONLINE ORDERING",
      name: "Urgent 90+ Location Menu & Pricing Outage",
      category: "Multi-Unit POS Dual-Menu Sync & Sister-Store Audit",
      badge: "~10 Hr Full Recovery",
      challengeLabel: "The Situation & Stakes",
      challengeTitle: "90+ stores charging wrong prices after an earlier call missed it",
      challenge: "A 90+ location fast-casual restaurant brand lost its POS dual-storefront menu sync and started charging guests inaccurate prices online. The escalation arrived marked urgent, and an earlier support phone call hadn't resolved the underlying break.",
      solutionLabel: "How I Stepped In & Solved It",
      solutionTitle: "End-to-end ownership, root-cause isolation & sister-store sweep",
      solution: "I took full ownership of the thread, traced the sync break to a recent update in the dual-menu integration affecting menu pulls, partnered directly with engineering on the fix, and proactively audited sister locations so no store was left behind.",
      highlights: [
        "Restored accurate dual-storefront menus roughly 10 hours from intake",
        "Confirmed live pricing accuracy directly with the restaurant partner",
        "Followed up with engineering post-fix to help prevent repeat sync breaks"
      ],
      stack: ["POS Dual-Menu Sync", "90+ Location Audit", "Engineering Escalation", "Partner Reassurance"]
    },
    {
      id: "case-file-loyalty",
      topic: "loyalty-retention",
      eyebrow: "CASE FILE 02 // DOORDASH ONLINE ORDERING",
      name: "The $2.15 Live Test Call That Saved a Loyalty Rollout",
      category: "Deterministic Live Reproduction & Partner Trust Recovery",
      badge: "6-Week Stall Rescued",
      challengeLabel: "The Situation & Stakes",
      challengeTitle: "Six weeks of missing loyalty points had the owner ready to cancel",
      challenge: "Loyalty points for a multi-location Italian kitchen group had been failing since launch. After more than six weeks without a working resolution, partner trust was frayed and the owner was ready to shut the loyalty program down altogether.",
      solutionLabel: "How I Stepped In & Solved It",
      solutionTitle: "Picked up the phone for a live $2.15 test-card swipe with the store",
      solution: "Instead of sending another back-and-forth email, I called the restaurant directly to run a live $2.15 transaction on a test card, handed exact transaction details to engineering, narrowed the failure to a single location's configuration, kept the owner warmly updated, and audited guest reports afterward.",
      highlights: [
        "Captured deterministic live transaction evidence so engineering could ship the fix",
        "Restored linked-card loyalty points earning cleanly across locations",
        "Saved a multi-location loyalty program the owner had been ready to abandon"
      ],
      stack: ["Live Test-Card Reproduction", "Single-Store Isolation", "Executive Partner Updates", "Post-Fix Audit"]
    },
    {
      id: "case-file-menu-split",
      topic: "menus-pos",
      eyebrow: "CASE FILE 03 // DOORDASH ONLINE ORDERING",
      name: "Separating In-Store & Delivery Menus Across Locations",
      category: "Email-Queue Call Exception & Store-by-Store Menu Decoupling",
      badge: "Multi-Unit Menu Split",
      challengeLabel: "The Situation & Stakes",
      challengeTitle: "Website and delivery pricing locked together across every store",
      challenge: "A multi-unit restaurant group's branded website was pulling its menu directly from delivery, locking in-store pickup and delivery pricing together across locations—just as an internal tooling snag complicated standard setup.",
      solutionLabel: "How I Stepped In & Solved It",
      solutionTitle: "Stepped outside an email-only queue for a live hands-on call",
      solution: "Recognizing a long email chain would only frustrate the partner, I worked around the internal tooling snag, made a thoughtful exception on an email-only queue to hop on a live call, ingested each location's menu one by one, re-ingested a store when duplicate categories appeared, and guided them on menu photo fixes.",
      highlights: [
        "Cleanly decoupled website and delivery pricing across every store location",
        "Caught and cleared duplicate menu categories before guests ever saw them",
        "Closed the loop with photo guidance and a genuinely grateful partner thank-you"
      ],
      stack: ["Menu Ingestion", "Thoughtful Call Exception", "Duplicate Category QA", "Partner Enablement"]
    },
    {
      id: "case-file-pixels",
      topic: "tracking-pixels",
      eyebrow: "CASE FILE 04 // DOORDASH ONLINE ORDERING",
      name: "Untangling a 5-Week, 160-Message Ad Pixel & CSP Thread",
      category: "Platform CSP Rules vs. Merchant Marketing Tag Alignment",
      badge: "Tracking Live in SLA",
      challengeLabel: "The Situation & Stakes",
      challengeTitle: "Five weeks of back-and-forth across two multi-location dining groups",
      challenge: "Across long, multi-week threads (including one 160+ message chain spanning five weeks), two multi-location dining groups had ad conversion tracking failing or throwing errors on their ordering sites, with storefront Content Security Policies (CSP) and merchant tag settings tangled together.",
      solutionLabel: "How I Stepped In & Solved It",
      solutionTitle: "Separated platform security rules from merchant tag setup clearly",
      solution: "I read through the full history and audited both storefronts end to end—spotting a mismatched Google Tag Manager (GTM) container ID on one account, coordinating with engineering to allowlist blocked third-party ad pixels on the other, and walking the merchant through fixing a currency-format warning in their own Meta tag.",
      highlights: [
        "Restored clean conversion attribution within SLA ('Tracking is flowing and we have what we need')",
        "Gave marketing teams a clear, blame-free breakdown of platform CSP vs. merchant tag settings",
        "Closed out a tangled multi-week back-and-forth without bouncing the merchant between teams"
      ],
      stack: ["Google Tag Manager (GTM)", "Storefront CSP Allowlisting", "Meta Pixel Triage", "Clear Attribution"]
    }
  ],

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
    diagnosticSandboxes: {
      menuPayloadInspector: {
        title: "Menu Sync Detective: Why did the Friday combo fail?",
        humanIntro: "Toggle between the broken combo rule and the clean fix when a popular side sells out.",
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
        humanIntro: "Compare a tangled post-move domain setup with the clean setup customers expect.",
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
