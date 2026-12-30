# Competitor growth tactics: how travel-planning apps acquired users

Research date: 23 Dec 2026. "Verified" means a primary source (the company, a reputable trade outlet or first-party data I collected). "Estimate" means third-party analytics or aggregator claims. Social Growth Engineers (SGE) article pages returned HTTP 500 when fetched, so SGE details come from search-result summaries only and should be checked before anyone quotes them.

## Wanderlog: SEO, programmatic pages, App Store rankings, launches

### Takeaway
Wanderlog's main engine is massive programmatic SEO. Its sitemap index lists 4,167 sitemap files of about 50,000 URLs each, so roughly 200M URLs at most. They cover city trip-planner pages, "best X in Y" lists in about 30 languages, road-trip "drive between" pages, weather pages and millions of place pages. Most traffic now arrives as direct or brand search, which suggests SEO-acquired users came back as repeat users. Product Hunt launches were a small early boost, not the engine.

### Cited Findings
- **First-party sitemap analysis (fetched 23 Dec 2026).** `wanderlog.com/sitemap.xml` lists 4,167 child sitemaps. Every one I sampled (0, 5, 10, 25, 40, 50, 100, 200, 1000, 2500, 4100) had about 49,999 URLs, and the last (4166) had 1,479. That puts the upper bound near 208M URLs. URL types by sitemap: sitemap0 holds about 49,776 `/tp/{id}/{city}-trip-planner` pages (e.g. `/tp/1/tokyo-trip-planner`). Sitemaps 10–100 are `/list/geoCategory/{id}/best-bakeries-in-dijon`-style lists, each repeated across about 30 language prefixes (el, tl, ro, ru, zh, tr, pt, pl, nl…). Sitemap5 is `/drive/between/...` road-trip pages, sitemap200 is `/weather/...` pages, sitemaps 1000–4100 are `/place/details/...` pages in many languages, and 4166 is `/placePageGeos/...`. robots.txt blocks private `/plan/`, `/plans/` and `/refer/` paths, so user trip plans are not indexed. Only the curated templates are. — [wanderlog.com/sitemap.xml](https://wanderlog.com/sitemap.xml), [wanderlog.com/robots.txt](https://wanderlog.com/robots.txt). A URL in a sitemap is not necessarily indexed by Google, so the count is a ceiling.
- **Similarweb estimate, Nov 2026.** About 4.9M visits a month (+24.6% MoM), global rank #13,496. Traffic sources: Direct 48.13%, Organic Search second, Referrals third, Paid 0%. Top social referrers are YouTube, WhatsApp Web and Reddit. Top countries: US 43.78%, Singapore 10.94%, Australia 7.38%, Canada 4.48%, UK 3.27%. 273.1K ranking keywords, with brand terms on top ("wanderlog", "wonderlog"). Closest competitors by affinity: TripIt, Rome2Rio, Tripadvisor, Polarsteps. — [Similarweb](https://www.similarweb.com/website/wanderlog.com/)
- **Semrush estimates.** 7.49M visits in Aug 2025, with organic traffic +30.23% MoM ([Semrush, Aug 2025](https://cw.semrush.com/website/wanderlog.com/overview)). 6.16M visits in a July 2026 snapshot ([Semrush competitors](https://www.semrush.com/website/wanderlog.com/competitors/)). A search snippet citing Similarweb said "7.2M over three months" for Sept 2026, which conflicts with the monthly figures. Read the panel tools as giving roughly 5–7.5M visits a month.
- **Company claims.** Wanderlog says it is the top-ranked Play Store app for "itinerary" and "trip planner", and ranks on Google for "travel planner" and "itinerary planner". It also says its user base kept growing through COVID. — [Wanderlog jobs page](https://wanderlog.com/blog/jobs/full-stack-engineer/)
- **Funding and traction.** $1.5M seed from General Catalyst and Abstract Ventures (Sept 2021). The founders declined to share metrics but said the app handles "thousands of trips per week". — [TechCrunch, 1 Sep 2021](https://techcrunch.com/2021/09/01/general-catalyst-abstract-back-wanderlogs-1-5m-round-for-collaborative-travel/amp/)
- **Pre-YC demand test (late 2018).** The founders posted on Facebook asking friends for their itineraries (Google Docs, Sheets, emails) in exchange for free boba. They used the responses for user research, not acquisition. The post gives no numbers. — [Wanderlog blog, Apr 2019](https://wanderlog.com/blog/2019/04/15/how-we-went-from-bootstrapping-to-y-combinator/)
- **Product Hunt history.** "Google Docs for planning your trips with friends" launched 14 Mar 2019 with 242 points, #6 of the day. The Chrome extension (Southwest fares on Google Flights, Airbnb total price) launched Nov 2022 with 115 points, #33. "Wanderlog AI Travel Assistant – ChatGPT with a map" launched 23 May 2023 with 96 points, #27. Six launches in total. — [Product Hunt](https://www.producthunt.com/products/wanderlog)
- **Revenue estimate, unverified.** About $1M ARR, about 120% YoY growth (Dec 2024 claims). — [startupfounderstories](https://startupfounderstories.com/stories/peter-harry-yu-wanderlog-trip-planner), [Getlatka](https://getlatka.com/companies/wanderlog.com). The secondary sites also disagree on the founders' names. Product Hunt lists Peter Xu, Harry Yu and Namphuong Van as makers.

### Inferences
- The ranking pages are templates built from a places database (lists, city planners, drive-between, weather), not user-generated public itineraries. A solo developer can copy the pattern at small scale with destination × intent pages ("3-day Lisbon itinerary for a group", "Lisbon to Porto drive") generated from the AI drafting pipeline, as long as each page carries enough unique content to avoid thin-content penalties.
- Direct traffic around 48% and brand-led keywords point to strong retention and word of mouth from shared trip links (WhatsApp shows up as a top social referrer). A group app recruits people through each invite.
- The Chrome extension worked as an acquisition side-project that targeted a different keyword and audience.
- The Singapore share (11%) suggests strong word of mouth in some markets.

### Gaps
- No primary founder interview gave channel-level attribution or Reddit tactics.
- Google's actual indexed-page count for wanderlog.com was not obtainable. A `site:` count is unreliable and I did not run it.
- No Appfigures or Sensor Tower download data for Wanderlog was found.

## Polarsteps: tracking, shared trip pages, printed Travel Books, word of mouth

### Takeaway
Polarsteps grew to 15M users (July 2025) and then 20M (company post, March 2026) on €0 marketing spend in its first eight years. It used NPS as the north-star metric, built in a follower loop (travellers invite family and friends to follow the trip), and monetised later with printed Travel Books, which make over €10M a year.

### Cited Findings
- **Milestones.** First 1M users in 2019, 15M announced July 2025, and "20 million travelers" in a March 2026 post. — [Polarsteps 15M](https://www.polarsteps.com/news/polarsteps-hits-15-million-users-as-travelers-embrace-authentic-storytelling), [Polarsteps 20M](https://www.polarsteps.com/news/20-million-travelers-and-counting-tech-success-story-polarsteps-celebrates-its-fast-growing-community). Third-party pieces cite 17–18M in between. — [startuprad.io](https://www.startuprad.io/post/polarsteps-growth-privacy-first-travel-app-at-18m-users-startuprad-io)
- **Founder Koen Droste's playbook.** NPS was tracked above signups, retention and revenue for the first two years, and every Monday update asked whether NPS had improved. NPS was +40 at launch and above 60 within two years. Marketing spend in the first eight years was €0. The team spent about a year building and tested design prototypes with travellers before launching on iOS only in March 2015, and held back social sharing for a year. NPS comments streamed into a company-wide Slack channel. Most partnerships were rejected; one European travel brand deal brought about 5,000 signups plus distraction. Droste favours tiny product gains that compound daily organic signups. Printed photo books launched in 2017, after users were already copying Polarsteps maps into books ordered elsewhere, and now earn over €10M a year. COVID cost about 90% of active users within days, yet 2020 revenue nearly matched 2019. — [PMF Show](https://www.pmf.show/blog/polarsteps-10m-arr-nps-organic-growth-koen-droste)
- **Follower loop.** Growth was mostly word of mouth. One report says each new user invites about five friends to follow their travels. — [search summary of Polarsteps and third-party coverage](https://www.polarsteps.com/news/from-dutch-startup-to-global-sensation-polarsteps-captures-international-headlines) (exact attribution unverified)
- **Revenue model.** Profitable in 2024, with Travel Books as the main revenue plus some booking affiliate revenue. — [startuprad.io](https://www.startuprad.io/post/polarsteps-growth-privacy-first-travel-app-at-18m-users-startuprad-io)

### Inferences
- The viewer side of the loop needs no account: followers see a live map and trip page, then become travellers on their own next trip. For a group planner, the equivalent is a public, read-only trip page or map for people who aren't on the trip (parents, partners, friends at home).
- Physical or keepsake output (books) is a monetisation path that also markets the app, because books get shown and gifted. A post-trip "trip recap" export (map, calendar, shared expenses summary) is a cheap analogue.

### Gaps
- No public, dated breakdown of TikTok or Instagram tactics. The PMF Show article does not mention social channels.
- The "five friends invited" stat could not be traced to a primary source.

## AI-first planners: Layla / Roam Around, Mindtrip, Wanderboat (plus Roamy as the 2025–26 breakout)

### Takeaway
The AI planners grew through four routes: viral one-shot web tools in the ChatGPT era (Roam Around), creator-content and TikTok reach (Layla, now Roamy's creator-account network), Product Hunt top-5 launches as credibility events (Mindtrip, Wanderboat), and B2B or strategic partnerships with tourism boards, airlines and card issuers (Mindtrip). The 2025–26 standout is Roamy: about 540K downloads and about $170K revenue in a month within four months, driven almost entirely by a network of short-form creator accounts using one repeatable hook.

### Cited Findings
- **Roam Around.** A one-prompt AI itinerary builder from the ChatGPT era, founded by Shie Gabbai. It claimed over 10M itineraries created and about 0.5M monthly site visitors, and Layla acquired it in Feb 2024. — [TechCrunch, 12 Feb 2024](https://techcrunch.com/2024/02/12/travel-startup-layla-acquires-flyr-backed-ai-itinerary-building-bot), [Travolution](https://www.travolution.com/en/article/travel-startup-layla-acquires-ai-powered-itinerary-builder-roam-around)
- **Layla's founding.** Berlin-based, $3M seed (Nov 2023) backed by Paris Hilton among others. Co-founders are Saad Saeed (ex-Flink) and Jeremy Jauncey, who runs Beautiful Destinations, a large travel media brand. Its "huge bank of content" was pitched as the differentiator. The product began as an Instagram DM chatbot that pushed users into the app after a few exchanges, with Booking.com and Skyscanner tie-ups. — [TechCrunch, 29 Nov 2023](https://techcrunch.com/2023/11/29/layla-taps-into-ai-and-creator-content-to-build-a-travel-recommendation-app/), [tech.eu](https://tech.eu/2023/11/29/paris-hilton-backs-berlin-based-traveltech-startup-layla-in-3-million-seed-round)
- **Layla's scale and monetisation.** About 5M users have come through the platform, and the company claims over $1B in trips planned (July 2026 press). — [Muzamil Hasan podcast](https://www.muzamilhasan.com/podcast/beyond-the-bubble/saad-saeed-from-europes-fastest-unicorn-to-building-laylaai-beyond-the-bubble-ep-1), [IPS/press release, Jul 2026](https://ipsnews.net/business/2026/07/17/layla-ai-crosses-1-billion-in-trips-planned-building-on-belief-that-ai-works-best-alongside-humans/?amp=1). It has about 30,000 paying subscribers at roughly €50 a year (single source, unverified). — [PhocusWire](https://www.phocuswire.com/news/startups/autobahn-dreams-ai-travel-saad-saeed-escaping-startup-graveyard)
- **Layla on TikTok.** The @layla.tripplanner account showed about 2.4M followers and 65.6M likes, with top videos at 32.3M and 26.1M views (cached snapshot, date unknown). — [TikTok](https://www.tiktok.com/@layla.tripplanner). SGE reports the account went quiet in late 2024, restarted in late 2025 with little momentum, and began copying Roamy's format. — [SGE](https://www.socialgrowthengineers.com/travel-website-grows-on-the-back-of-viral-hook-from-competitor) (search summary only)
- **Roamy (turns saved reels into trips).** App Store launch 28 Oct 2025, over 100K downloads in two weeks — [SGE "100K downloads in 2 weeks"](https://www.socialgrowthengineers.com/100k-downloads-in-2-weeks). Appfigures (28 Mar 2026) estimated about $170K revenue in Feb 2026 and about 540K downloads with a 4.7★ rating, about four months after launch. — [Ariel Michaeli, Appfigures, on X](https://x.com/arielmichaeli/status/2037983727511285821). Its pricing is Roamy Pro at $12.99 a month or $39.99 a year. Its engine is nearly 100 tracked creator or brand accounts, about 48M views in a month, all using a repeated "panic setup → shocked reaction → app reveal" format, plus about 30 new accounts spun up around a new hook. — [SGE](https://www.socialgrowthengineers.com/one-new-hook-30-new-accounts-roamys-empire-keeps-growing), [SGE copycat at 30K downloads in 30 days](https://www.socialgrowthengineers.com/travel-app-borrows-proven-hook-and-hits-30k-downloads-in-30-days) (search summaries only)
- **Mindtrip.** Launched on Product Hunt 1 May 2024 with 370 points, #5 of the day — [Product Hunt](https://www.producthunt.com/products/mindtrip). $12M Series A (Sept 2024), then strategic investment from Amex Ventures, Capital One Ventures and United Airlines Ventures (announced 8 Dec 2025, $22.5M total raised). That announcement reported more than 35 destination partnerships (tourism boards) and audience growth of over 10× in a year. — [Business Wire, 8 Dec 2025](https://www.businesswire.com/news/home/20251208469469/en/Mindtrip-Unveils-New-AI-Travel-and-Events-Features-Announces-Investments-From-Amex-Ventures-Capital-One-Ventures-and-United-Airlines-Ventures), [PhocusWire](https://www.phocuswire.com/mindtrip-ai-travel-planning-capital-one-ventures-united-airlines-ventures). Meet Boston was the first destination to launch Mindtrip on WhatsApp — [Stellagent](https://stellagent.ai/insights/mindtrip-meet-boston-whatsapp-ai-trip-planning). Hotel booking runs through Priceline, Expedia, Agoda, Booking.com and others, and flights launched May 2026 with Sabre and PayPal — [vidtrip review](https://vidtrip.app/blog/mindtrip-review) (secondary; dates should be checked).
- **Wanderboat (ex-Bing team, $24M raised incl. Sequoia).** Two Product Hunt launches, both #2 of the day: 2 Jul 2024 with 479 points and "Wanderboat 2.0" on 29 Aug 2025 with 496 points. — [Product Hunt](https://www.producthunt.com/products/wanderboat-ai)
- **Other AI planners' Product Hunt results.** Copilot2trip #1 (Jul 2023, 438 points), Wonderplan.ai 2.0 #6 (Apr 2024, 193 points), PLAN by ixigo #6 (May 2023, 124 points), Guide.com #13 (Feb 2024, 149 points). The newest group planner, Ableten ("Get your group on the same map"), reached #29 with 81 points (19 Nov 2026). — [Product Hunt search](https://www.producthunt.com/products/ableten-source-library)

### Inferences
- In 2025–26 the AI itself stopped being the hook, because every planner has it. What wins is a single emotionally legible problem shown in about three seconds ("I saved 200 reels and have no plan", "group chat chaos"). Roamy's creator-account network shows that one hook, run across many accounts, beats one polished brand account.
- B2B and DMO partnerships (Mindtrip) need funding and a sales team. For a solo developer the cheaper version is small affiliate deals and embeddable or shareable trip pages, not tourism-board contracts.
- Product Hunt top-5 finishes for travel planners land around 370–500 points. They are good for backlinks and credibility, but no planner reported a lasting user spike from them.

### Gaps
- No primary download or revenue data for Layla, Mindtrip or Wanderboat.
- No documented ChatGPT-plugin-era (2023) metrics for any planner were found, apart from Roam Around's itinerary count.
- The SGE case studies couldn't be read in full (HTTP 500), so the hook and view counts should be checked on SGE directly.

## TripIt: email-forwarding loop and the SAP Concur channel

### Takeaway
TripIt's loop was frictionless setup: forward any confirmation email to plans@tripit.com and an itinerary appears. Each shared itinerary exposed non-users to the product. After Concur bought it (2011, up to about $120M), corporate travel became a distribution channel, with Concur sharing on by default and TripIt Pro bundled through Concur TripLink.

### Cited Findings
- **Mechanic and acquisition.** Users forward confirmation emails to build itineraries. TripIt had at least 2M users before Concur acquired it in 2011 for as much as $120M. — [Xconomy](https://legacy.xconomy.com/?p=119136), [Fortune, Jan 2011](https://fortune.com/2011/01/19/can-tripit-and-concur-travel-well-together/)
- **Concur channel.** Sharing with SAP Concur is on by default for connected email addresses. TripIt Pro is free when the employer buys Concur TripLink. Travel arrangers can add plans for travellers via plans@tripit.com. — [TripIt help](https://help.tripit.com/en/support/solutions/articles/103000063294-sap-concur-travel-arrangers), [Concur blog](https://www.concur.com/blog/article/manage-your-business-and-personal-trips-tripit-heres-how)
- **Scale.** 22M+ users and 58M business trips shared with SAP Concur (secondary, unverified). — [yespress](https://yespress.io/tripit)

### Inferences
- The idea worth taking is zero-effort import. An "email your booking to trip@…" or "paste a confirmation" step that creates accommodation and events, with two-way Google Calendar sync, gives each group member a reason to be in the app and spreads the trip to their calendars.
- The B2B bundling route (sold through an expense platform) isn't open to a solo developer. Small-scale versions are partnerships with stag/hen-do organisers or university societies.

### Gaps
- No primary data on how many TripIt signups came from shared itineraries versus email forwarding.

## Group-trip apps and Splitwise: invite loops and network effects

### Takeaway
In group products every user is also the recruiter. Splitwise reached tens of millions of users with almost no paid marketing, because the free product was useful enough that people invited friends to settle debts. Howbout (a social calendar) reached about 5M downloads on the same "share with friends" loop. Data on Troupe, Let's Jetty and SquadTrip is thin.

### Cited Findings
- **Splitwise.** Founded 2011 by Jonathan Bittner, Marshall Weir and Ryan Laughlin. Its strategy was to make the free experience good enough that users invite friends, with little paid marketing, so it raised little capital. Users had recorded over $1B of expenses by 2014, when the company had two engineers and raised a $1.4M seed. In 2021 Insight Partners led a $20M Series A; Splitwise then had tens of millions of registered users and about $90B of expenses managed. Pro costs $3 a month. — [TechCrunch, 28 Apr 2021](https://techcrunch.com/2021/04/28/splitwise-raises-20m-series-a-to-help-everyone-in-the-world-divvy-expenses), [Wikipedia](https://en.wikipedia.org/wiki/Splitwise)
- **Howbout.** A social calendar for friend groups with about 5M downloads in over 150 countries. It raised an $8M Series A led by Goodwater, about $13M in total. Over 75% of its Gen Z users share their full calendar with at least one friend. — [Startups 100 2025](https://startups.co.uk/startups-100/2025/howbout/), [CTOL](https://www.ctol.digital/news/howbout-raises-8m-in-funding-for-social-calendar-app/)
- **Frienzy** (large-group travel app, Dallas). About $500K pre-seed and 15,000 users (Jul 2024). — [D CEO](https://www.dmagazine.com/business-economy/2024/07/james-mcelroy-asher-wabrek-frienzy-app-startup/)
- **WeRoad** (organised group trips for Gen Z). $58M Series C led by Airbnb (2026). — [Forbes, Aug 2026](https://www.forbes.com/sites/jefffromm/2026/08/03/weroad-is-making-group-adventure-travel-accessible-to-gen-z/)
- **Friction removal as positioning.** Small group planners on Product Hunt lead with "no login required" (Join Travels) and "real-time sync for the whole group" (Voyei, Trivel). — [Product Hunt: Join Travels](https://www.producthunt.com/p/join-travels-group-trip-planner), [Voyei](https://www.producthunt.com/p/voyei)

### Inferences
- The expense-splitting feature is the strongest loop in this product. It is what Splitwise proved: debts give people a reason to come back after the trip and to invite holdouts. An invited member who can see the itinerary and add an expense without creating an account removes the main drop-off.
- Each trip brings in about 4–8 people. If even one invitee starts their own trip later, the loop compounds as Polarsteps' did. The metrics to track are invites accepted per trip and new trips created by invitees.

### Gaps
- Found nothing citable on Troupe's, Let's Jetty's or SquadTrip's growth channels, user numbers or invite rates.
- Splitwise's exact invite conversion and K-factor are not public.

## Short-form social formats (TikTok, Instagram Reels, YouTube Shorts) that work for travel apps, 2025–26

### Takeaway
The documented winning format in 2025–26 is not polished brand content. It is a network of creator-style or faceless accounts that repeat one proven hook (problem panic → reaction → app reveal), copied and remixed across accounts. Roamy (about 48M views a month across about 100 accounts) and Layla's earlier 32M-view videos are the evidence. Destination-inspiration content alone doesn't sell planning apps; the planning pain point does.

### Cited Findings
- **Roamy's format and scale.** A "panic setup, shocked reaction, app reveal" format repeated across nearly 100 tracked accounts drew 48M views in a month. One new hook led to about 30 new accounts. A copycat travel app using the same hook reached 30K downloads in 30 days. — [SGE](https://www.socialgrowthengineers.com/one-new-hook-30-new-accounts-roamys-empire-keeps-growing), [SGE](https://www.socialgrowthengineers.com/travel-app-borrows-proven-hook-and-hits-30k-downloads-in-30-days) (search summaries)
- **Layla's account.** About 2.4M followers, with top videos at 32.3M and 26.1M views. — [TikTok](https://www.tiktok.com/@layla.tripplanner)
- **"Turn TikTok or reels into a trip" niche.** TripSpire, ReelTravel and WAYBZ each pull places out of saved social posts into itineraries. — [TripSpire](https://apps.apple.com/app/6753126737), [ReelTravel](https://apps.apple.com/us/app/id6755888482)

### Inferences
- Content to test for a group planner: (1) "POV: you're the friend who always plans the group trip" with a group-chat-chaos screen recording, then the app turning the chat into a shared map and calendar; (2) "AI drafts the itinerary, the group approves the changes" as a before/after; (3) "who owes who after the trip" expense-settling reveal, the Splitwise moment; (4) itinerary carousels or slideshows per destination that double as programmatic SEO pages.
- The Roamy model (many accounts, one hook) is possible for a solo developer with faceless screen-recording plus captions, but it needs volume: dozens of posts a week across 3–5 accounts.

### Gaps
- No case study with metrics was found specifically for group-trip apps on TikTok.
- No YouTube Shorts-specific data was found.

## Launch platforms: Product Hunt, Hacker News, Reddit

### Takeaway
Travel planners regularly reach Product Hunt's daily top 10 (roughly 120–500 points), but none of the sources found reports durable signups from it. Hacker News can reward an indie travel planner (Ikuyo's Show HN got about 301 points). No reliable Reddit launch case studies were found, though Reddit appears among Wanderlog's top social referrers.

### Cited Findings
- **Product Hunt results.** Wanderlog #6 (2019, 242 points); Mindtrip #5 (2024, 370); Wanderboat #2 twice (479 and 496); Copilot2trip #1 (438); Wonderplan #6 (193); ixigo PLAN #6 (124); Ableten group planner #29 (Nov 2026, 81). — [Product Hunt (via PH data)](https://www.producthunt.com/products/wanderlog)
- **Hacker News.** "Show HN: Ikuyo, a travel planning web application" reached about 301 points. — [HN mirror](https://hn.svelte.dev/item/44247029)
- **Reddit as a referrer.** Similarweb lists Reddit among Wanderlog's top social referrers, along with YouTube and WhatsApp. — [Similarweb](https://www.similarweb.com/website/wanderlog.com/)

### Inferences
- For a UK solo developer the realistic sequence is Show HN (the realtime collaboration and human-approved AI edits are a technical angle HN responds to), then Product Hunt (for backlinks and credibility), then ongoing helpful participation in r/solotravel, r/travel, r/digitalnomad, r/HENS / stag-do communities and city subreddits. That last channel needs care, because self-promotion rules are strict.

### Gaps
- No travel planner reported signups from a Product Hunt or HN launch that I could find.
- No documented Reddit growth case for a travel planner.

## Affiliate monetisation (Booking.com, GetYourGuide, Viator, Travelpayouts)

### Takeaway
Most planners pair a free product with affiliate links (hotels, activities, flights) and a Pro subscription (Layla about €50 a year, Roamy $39.99 a year, Splitwise $3 a month). Affiliate rates are low (Booking.com via Travelpayouts 4%, Viator and GetYourGuide about 8%), so affiliate revenue only matters at Wanderlog or Mindtrip traffic levels. Subscriptions or keepsake products (Polarsteps books, over €10M a year) bring in more money per user.

### Cited Findings
- **Booking.com via Travelpayouts.** 4% of the total booking price, flat. Booking.com direct offers a 25–40% share of Booking's own commission. Booking uses no cookie, so the booking must happen in the same session. — [Travelpayouts](https://travelpayouts.com/blog/selecting-hotel-affiliate-program/), [Half Half Travel](https://www.halfhalftravel.com/blogging-advice/travelpayouts-review.html)
- **Viator.** About 8% base commission with a 30-day window (from aggregators; Viator's own page states a "standard commission" without a figure) — [Viator partner resources](https://partnerresources.viator.com/travel-commerce/affiliate/), [Affilimate](https://affilimate.com/programs/viator-affiliate-program/). **GetYourGuide:** about 8% (some sources say 7%). — [track360](https://track360.io/blog/viator-getyourguide-affiliate-programs-operator-teardown-2026). These are separate from the 20–30% commissions suppliers pay. — [Arival](https://arival.travel/article/getyourguide-commission-increasing-for-some-operators)
- **Planner models.** Mindtrip books via Priceline, Expedia, Agoda, Booking.com and others — [vidtrip](https://vidtrip.app/blog/mindtrip-review). Layla has Booking.com and Skyscanner tie-ups — [TechCrunch](https://techcrunch.com/2023/11/29/layla-taps-into-ai-and-creator-content-to-build-a-travel-recommendation-app/). Polarsteps earns some affiliate revenue on top of books — [startuprad.io](https://www.startuprad.io/post/polarsteps-growth-privacy-first-travel-app-at-18m-users-startuprad-io).

### Inferences
- The maths at 4–8%: a group of 6 booking a £1,200 accommodation via Booking (Travelpayouts) earns about £48, and £300 of activities via GetYourGuide earns about £24. Affiliate links belong where the group is already choosing an accommodation or an event inside the app. They supplement a Pro tier; they won't fund a solo developer before there are thousands of trips a month.
- Group trips have a high booking value per trip, which makes affiliate income per trip better than for solo planners.

### Gaps
- Wanderlog's affiliate revenue split and partners were not found.
- Viator's and GetYourGuide's official rates are only visible in their partner dashboards.
