# Rename research, round 2: short coined and unusual-word names (checked 23 Dec 2026)

All domain statuses come from live lookups run on 23 Dec 2026, between about 12:55 and 13:19 UK time:
- **.co.uk and .uk**: Nominet WHOIS (`whois -h whois.nic.uk`)
- **.com**: Verisign WHOIS (`whois -h whois.verisign-grs.com`)
- **.app**: Google Registry RDAP (`https://pubapi.registry.google/rdap/domain/<name>.app`). HTTP 404 with "<name>.app not found" means unregistered. I spot-checked that an RDAP 200 is a real registration: covoy.app returns a full record with a Hostinger registrar entity, and nodda.app has a registration date of 2025-11-25.

The raw output of every lookup is in `naming_round2_raw_lookups.txt` in this folder. Nothing was registered or bought. No name already looked up in round 1 was checked again: the candidate list was de-duplicated by script against the 285 names in `naming_domains_raw_lookups.txt`.

Firecrawl search ran out of credits partway through, so the web clash checks used WebSearch instead. See the gaps under each section.

## 1. Which short coined or unusual-word names have a free .co.uk?

### Takeaway
I generated and looked up **395 new names** at Nominet in five batches, and **143 have a free .co.uk**. Almost every real short word is taken, whether English, nautical, bird, chorus or foreign: parea, pamoja, mazi, tutti, waggle, turas, rumbo, cairn, aweigh, bimble, pootle, godwit, moot, parley, kith, wend, sayso and more. The free names are coined blends, plus a few longer foreign words such as Synodia, Comitiva, Brigata, Kafila, Twende, Periplo, Jornada and Entente. The "-voy" family (voyage/convoy) and the "Aye-"/"Nod-" families were the most open.

### Cited Findings (all from Nominet WHOIS, 23 Dec 2026; see raw log)
- **Styles generated.** All avoid Trip, Travel, Wander, Way, Roam, Jet, Plan, Squad, Hive, Folk and Jaunt:
  - **Coined blends:** covoy, cojourn, nodda, nodora, ayevo, ayevoy, allvoy, ourvoy, unavoy, wevoy, allaboo, wendful, murmury, kunevo, togeth, ensemo
  - **Foreign roots:**
    - Latin: una, simul, iter, comita, viator
    - Greek: parea, mazi, synodia, hodos, koino
    - Swahili: pamoja, twende, sawa
    - Swedish: allihop
    - Japanese: issho, tabito, minna
    - Gaelic and Welsh: turas, taith, ymlaen
    - Arabic and Urdu: rihla, kafila, safar
    - Italian: tutti, gita, brigata, comitiva
    - Spanish and Portuguese: rumbo, jornada, abordo, partiu
    - Esperanto: kune, kunevo
  - **Unusual real words:**
    - Nautical: aweigh, bosun, halyard, bowline, regatta
    - Maps: cairn, rhumb, sextant, lodestar
    - Birds: godwit, volery, skein, starling
    - Music: tutti, chorale, cadenza
    - British trip verbs: bimble, pootle, tootle, mosey, mooch
    - Agreement words: assent, concur, quorum, wilco, deffo, sayso, moot, parley, entente
- **Taken real words** (Nominet shows a registrar). A sample:
  - abreast, afield, ahoy, armada, assent, aweigh, bimble, bosun, cairn (registered 21 Dec 2025), caravan, comity, conga, coterie, deffo, foray, godwit, haya, kith, mazi, moot, mosey, parea, parley, pamoja, paseo, pootle, quorum, rumbo, sayso, simul, taith, tandem, turas, tutti, waggle, wend, wilco and yalla
  - Short coined forms are mostly taken too: ayeo, aylo, ayoo, buddo, groop, huddl (registered 3 Nov 2026), kova, kovo, komo, kumi, nodo, unio, unisa and voyo.
- **Many short names were registered very recently**: covia.co.uk (10 Sep 2026), coroute.co.uk (7 Oct 2026), fareo.co.uk (23 Oct 2026), huddl.co.uk (3 Nov 2026), iter.co.uk (14 Aug 2026), convoya.co.uk (19 Jul 2026).
- **Free .co.uk** (exact Nominet line: `No match for "<name>.co.uk".`), grouped by family:
  - **Aye/Nod:** agreo, ayevo, ayeva, ayelo, ayeli, ayevoy, nodda, noddo, nodsy, nodora, nodaro, votey
  - **-voy:** covoy, covoyo, kovoy, allvoy, alvoy, alivoy, ourvoy, unavoy, wevoy, bandvoy, synvoy, univoy
  - **-hop:** allihop, allyhop, alleyhop, allihoop, allhop, wehop, ourhop, kinhop, matehop, palhop, hoptoo, hopaboard
  - **"Aboard":** allabo, allaboo, aboarda, aborda, abordo, anbord, ombord, onbord, goaboard, getaboard, embarca
  - **Foreign:** synodia, synodo, comita, comitiva, brigata, kafila, kafilah, qafila, twende, tuende, beraber, balade, juntas, partiu, jornada, periplo, peripla, travesia, viatica, viatico, kunevo, kunveno, kumpel, pamojo, pareya, parela, tabito, entente, zusa, zusam, convivo
  - **Birds:** volery, murmury, murmuri, murmurly, skeino, skeinly, veeline, veeform, swarmo, ternly, flokka, flokky
  - **Other:** cojourn, cojaunt, cotour, cofare, cohop, cosail, cowend, covista, wendful, wendora, togeth, ensem, ensemo, everyo, merryo, omnibo, amityo, unaway, unavia, unavo, joinda, joinry, grupa, gither, tuttio, tuttly, tuttigo, mappamo, mapmob, pinmates, lesgo, wereon, rondevu, parleyo, allezo, comora, gamly, tuggle, saysy, usly, itiner, wagglo, wagla, concora, accordi, andamo, odosa, pilgra, embarky
- Nominet's banner repeats the round-1 warning: "WHOIS service for .UK will cease on 11th of May 2027". — Nominet WHOIS output, 23 Dec 2026 (raw log)

### Inferences
- Four-letter and real five-letter words are effectively gone at .co.uk. A short name that's free has to be coined, usually six or seven letters.
- The 2026 registration dates on short names (covia, coroute, fareo, huddl, iter, convoya) suggest that short brandables are being taken fast this year. Any name chosen should be registered promptly.

### Gaps
- Price wasn't checked. WHOIS shows only whether a name is registered, not whether a registrar charges a premium price.
- A few lookups were spent on defensive variants (allyhop, alleyhop, eyevoy, aivoy, nadora, nodorah). They're not candidates in their own right.

## 2. Which free names survive the .uk/.com/.app check and the clash checks?

### Takeaway
.com is the binding constraint. Of the 143 free .co.uk names, only **six are also free at .com**: ayevoy, allaboo, unavoy, wendful, cojaunt and cowend, plus mappamo. All of these also have a free .app. Cojaunt sits in the excluded Jaunt family, and "cowend" reads as "cow end", so neither goes forward. The clash checks eliminate the most meaningful foreign-word names, because travel apps already use them: Synodia, Periplo, Tabito, Comitiva, Abordo, Twende, Kafila and Embarca. Names that come through clean or nearly clean are Nodora, Ayevoy, Allaboo, Unavoy, Wendful, Ourvoy, Allvoy and Kunevo. Allihop and Covoy also survive, each with one soundalike problem.

### Cited Findings
**Eliminated (clash in or near the category):**
- **Synodia**: "Synodia: Places You Go [Travel]" is on iOS UK, and SYNODIA GROUP LTD was incorporated on 1 Dec 2026. — [iTunes](https://itunes.apple.com/search?term=synodia&entity=software&country=gb), [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=synodia)
- **Periplo**: "Periplo: AI Trip Planner [Travel]" is on iOS UK, alongside Periplo geography games. — [iTunes](https://itunes.apple.com/search?term=periplo&entity=software&country=gb)
- **Tabito**: "Tabito: Japan Trip Planner [Travel]" is on iOS UK. — [iTunes](https://itunes.apple.com/search?term=tabito&entity=software&country=gb)
- **Comitiva**: "Comitiva [Travel]" is on iOS UK. — [iTunes](https://itunes.apple.com/search?term=comitiva&entity=software&country=gb)
- **Twende**:
  - Ride-hailing apps such as "Twende Ride [Travel]" are on iOS UK. — [iTunes](https://itunes.apple.com/search?term=twende&entity=software&country=gb)
  - TWENDE LTD was incorporated on 6 May 2026. — [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=twende)
  - twende.uk is taken (Cloudflare). — raw log
- **Kafila**: KAFILA HAJJ & UMRAH TOURS LTD is active (inc. 2019), and "Kafila Loyalty Program" is on iOS. — [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=kafila), [iTunes](https://itunes.apple.com/search?term=kafila&entity=software&country=gb)
- **Abordo**: "Abordo [Travel]" and "Abordo: Guía de transporte" are on iOS, "Abordo" is on Google Play, and ABORDO LTD exists (in liquidation). — [iTunes](https://itunes.apple.com/search?term=abordo&entity=software&country=gb), [Google Play](https://play.google.com/store/search?q=abordo&c=apps&hl=en_GB&gl=GB)
- **Embarca**: "Embarca: Boating Navigation" is on iOS. — [iTunes](https://itunes.apple.com/search?term=embarca&entity=software&country=gb)
- **Convivo**: a "Convivo [Lifestyle]" app is on iOS, and CONVIVO LTD was incorporated on 2 May 2025. — [iTunes](https://itunes.apple.com/search?term=convivo&entity=software&country=gb), [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=convivo)
- **Volery**: "Volery – Private On-Device AI" is on Google Play, and VOLERY TECHNOLOGY LTD was incorporated on 23 Feb 2026. — [Google Play](https://play.google.com/store/search?q=volery&c=apps&hl=en_GB&gl=GB), [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=volery)
- **Veeline**: "V-LINE" (the Victoria, Australia rail operator's app) is on Google Play. — [Google Play](https://play.google.com/store/search?q=veeline&c=apps&hl=en_GB&gl=GB)
- **Entente**: .uk, .com and .app are all taken, and ENTENTE ASSET HOLDINGS LTD was incorporated in Sept 2025. — raw log; [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=entente)

**Survivors with a caution:**
- **Allihop**:
  - The word: Swedish "allihop" means "everybody, everyone". It comes from all + i + hop ("heap, bunch") and is related to *ihop* ("together"). — [Wiktionary](https://en.wiktionary.com/wiki/allihop)
  - The clash: **Allihoop**, a Stockholm co-living operator (Allihoop Group AB), has an "Allihoop Community" resident app on iOS and Google Play. — [App Store](https://apps.apple.com/cd/app/allihoop-community/id1639312103), [Google Play search](https://play.google.com/store/search?q=allihop&c=apps&hl=en_GB&gl=GB)
  - ALLIHOP LTD existed but was dissolved on 21 Jan 2025. — [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=allihop)
- **Covoy**: there's no exact match, but iOS and Play are full of "Convoy" group-driving apps. Examples: "Convoy・Drive with Friends", "Convoy: Drive Together" and "Convoy: Group Map & Voice Chat". A web search for "Covoy" app returned only Convoy apps. — [iTunes](https://itunes.apple.com/search?term=covoy&entity=software&country=gb), [Google Play](https://play.google.com/store/search?q=covoy&c=apps&hl=en_GB&gl=GB), [App Store: Convoy app](https://apps.apple.com/za/app/convoy-app/id1458512270)
- **Ayevoy**: there's no exact match. The closest is **Ayvoo**, a UC San Diego student project for an AI vacation planner (formerly "Magellan"). I only saw it in a search snippet, because the page returned 404 when fetched. — [UCSD The Basement](https://thebasement.ucsd.edu/portfolio/current/ayvoo.html)
- **Allvoy**: the US trademark "ALLVOI" (telecoms) is close in sound. — [Justia](https://trademark.justia.com/owners/tsoutiev-rouslan-3512676)
- **Murmury**: no exact match, but iOS and Play are full of "Murmur" apps ("Murmur: Bluetooth Group Calls" and others). — [Google Play](https://play.google.com/store/search?q=murmury&c=apps&hl=en_GB&gl=GB)
- **Pareya**: PARÉYA PROPERTIES LTD was incorporated on 20 Jan 2026. — [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=pareya)

**Clean on every check run:**
- **Nodora**:
  - iOS UK: no results — [iTunes](https://itunes.apple.com/search?term=nodora&entity=software&country=gb)
  - Companies House: no results — [Companies House](https://find-and-update.company-information.service.gov.uk/search/companies?q=nodora)
  - Google Play: only unrelated "No…" apps — [Google Play](https://play.google.com/store/search?q=nodora&c=apps&hl=en_GB&gl=GB)
  - Web: no page uses the exact spelling. The nearest hits are the moth genus *Neodora* and the nematode genus *Nudora*. — [WebSearch result: Neodora](https://wiki.privacytools.io/wiki/Neodora?lang=ceb), [GBIF: Nudora](https://gbif.org/species/4347862)
- **Ayevoy, Unavoy, Ourvoy, Allaboo, Wendful, Kunevo**: no iOS-UK, Companies House or web match for the exact spelling. Allaboo's nearest Companies House result was ALLA BOOM LTD, dissolved in 2021. — raw log; [WebSearch: Wendful/Ourvoy/Unavoy/Murmury](https://wowhead.com/wotlk/npc=18708) (the only results were unrelated "Murmur" game pages)

**Multi-TLD status of the shortlist (final pass, 13:17–13:19 UK time, 23 Dec 2026):**

| Name | .co.uk | .uk | .com | .app |
|-|-|-|-|-|
| nodora | `No match for "nodora.co.uk".` | `No match for "nodora.uk".` | TAKEN (`Domain Name: NODORA.COM`, created 2014-05-18) | TAKEN (RDAP 200) |
| ayevoy | `No match for "ayevoy.co.uk".` | `No match for "ayevoy.uk".` | `No match for domain "AYEVOY.COM".` | 404 `"ayevoy.app not found"` |
| allihop | `No match for "allihop.co.uk".` | `No match for "allihop.uk".` | TAKEN (`ALLIHOP.COM`, created 2010-10-28) | 404 `"allihop.app not found"` |
| covoy | `No match for "covoy.co.uk".` | `No match for "covoy.uk".` | TAKEN (`COVOY.COM`, created 2014-03-27) | TAKEN (RDAP 200) |
| allaboo | `No match for "allaboo.co.uk".` | `No match for "allaboo.uk".` | `No match for domain "ALLABOO.COM".` | 404 `"allaboo.app not found"` |
| allvoy | `No match for "allvoy.co.uk".` | `No match for "allvoy.uk".` | TAKEN (`ALLVOY.COM`, created 2026-02-22) | 404 `"allvoy.app not found"` |
| ourvoy | `No match for "ourvoy.co.uk".` | `No match for "ourvoy.uk".` | TAKEN (`OURVOY.COM`, created 2024-05-06) | 404 `"ourvoy.app not found"` |
| unavoy | `No match for "unavoy.co.uk".` | `No match for "unavoy.uk".` | `No match for domain "UNAVOY.COM".` | 404 `"unavoy.app not found"` |
| wendful | `No match for "wendful.co.uk".` | `No match for "wendful.uk".` | `No match for domain "WENDFUL.COM".` | 404 `"wendful.app not found"` |
| murmury | `No match for "murmury.co.uk".` | `No match for "murmury.uk".` | TAKEN (`MURMURY.COM`, created 2026-07-30) | TAKEN (RDAP 200) |
| kunevo | `No match for "kunevo.co.uk".` | `No match for "kunevo.uk".` | TAKEN (`KUNEVO.COM`, created 2024-07-29) | 404 `"kunevo.app not found"` |
| pareya | `No match for "pareya.co.uk".` | `No match for "pareya.uk".` | TAKEN (`PAREYA.COM`, created 2026-01-23) | 404 `"pareya.app not found"` |
| skeino | `No match for "skeino.co.uk".` | `No match for "skeino.uk".` | TAKEN (`SKEINO.COM`, created 2013-12-09) | 404 `"skeino.app not found"` |

**Fallback and defensive domains** (same pass):
- Free:
  - getnodora.com: `No match for domain "GETNODORA.COM".`
  - nodoraapp.com: `No match for domain "NODORAAPP.COM".`
  - getayevoy.com: `No match for domain "GETAYEVOY.COM".`
  - eyevoy.co.uk and aivoy.co.uk: no match
  - nadora.co.uk and nodorah.co.uk: no match
- Taken: trynodora.com and ivoy.co.uk (Cloudflare). — raw log

### Inferences
- **Allihop's soundalike is a real but limited risk.** Allihoop is a different sector (co-living) and works mainly in Sweden. But the names are almost identical in sound, and Sweden is a natural early market for group travel. Swedish users would also read "allihop" as an ordinary word, which makes it hard to own there.
- **Covoy's risk is phonetic.** Spoken aloud, "Covoy" will be heard and typed as "convoy", and that lands users on group-driving apps in the same "travel together" space.
- **Allaboo has a misreading risk.** Its first syllables, "Alla-", could be read as "Allah" followed by "boo". That's a possible offence risk in Muslim-majority markets during the global phase. This is my judgement; I found no source that discusses it.
- **What "-voy" suggests.** "voy" is Spanish for "I'm going". So Ayevoy can be read in Spanish as "¡ay, voy!" ("oh, I'm coming!"), and Allvoy as "all, I go". Both are harmless or positive. This comes from my general knowledge of Spanish, not from a looked-up source.

### Gaps
- I didn't check UKIPO, EUIPO or TMview for any name. Those search pages need JavaScript, as in round 1. **Check by hand before committing**, in classes 9, 39 and 42.
- Google Play was checked by parsing the public search page's HTML. Ayevoy returned nothing that could be parsed, so its Play status is **unverified**.
- I clash-checked Skeino and Murmuri only for domains and on the web, not on iOS or Companies House.
- I didn't check social handles (Instagram, TikTok, X), because they sit behind login walls.
- I didn't check meanings in other languages systematically, for example with native speakers. Notes on meanings come only from Wiktionary (allihop) and general knowledge.

## 3. Ranked shortlist, top 3, and how it compares with round 1

### Takeaway
**Round-2 top 3:** 1) **Nodora**, 2) **Ayevoy**, 3) **Allihop**.
- Nodora is the cleanest name, with no clashes anywhere I looked. It's 6 letters, easy to say, and carries the "everyone nods yes" story. But .com and .app are taken.
- Ayevoy is the only strong-story name free on all four TLDs. Its weak point is spelling after hearing ("eye-voy").
- Allihop has the best ready-made meaning ("everyone", plus "all hop on"). Its weak points are the Allihoop soundalike and a taken .com.

**Overall recommendation:** compared with round 1's Gangaboard, Flockaboard and Gangaway, **Nodora is the best brand name of either round**. Use it if a non-exact .com such as getnodora.com is acceptable (free today) and if the UK trade mark search comes back clean. If owning the exact .com matters more than shortness, **Flockaboard** (round 1) remains the safest choice: all four TLDs are free and the meaning is instant. Ayevoy is the compromise if you want both a short coined name and all four TLDs.

### Cited Findings
Every domain status here is from the 23 Dec 2026 final pass (raw log, "Final verification pass"). The clash evidence is cited in section 2.

| # | Name | Letters | Story | Clash check | .co.uk / .uk / .com / .app |
|-|-|-|-|-|-|
| 1 | **Nodora** | 6 | "Nod" (the group nods it through, which mirrors "AI drafts, everyone approves"), with a soft -ora ending. Said "no-DOR-uh". | None found on iOS UK, Play, Companies House or the web. | Free / Free / Taken / Taken |
| 2 | **Ayevoy** | 6 | "Aye" (yes, as in "the ayes have it", which fits group voting) + "voy" (voyage, convoy, envoy; Spanish "voy" = "I'm going"). Said "eye-voy". | Nothing exact. Ayvoo, a student AI-travel project, sounds similar. | Free / Free / Free / Free |
| 3 | **Allihop** | 7 | Swedish for "everybody" (all + i + hop, a bunch) + English "all hop on". Said "alley-hop". | Allihoop, a Stockholm co-living app (Allihoop Group AB). ALLIHOP LTD dissolved in 2025. | Free / Free / Taken / Free |
| 4 | **Covoy** | 5 | Co- (together) + voyage, a nod to convoy. The shortest name. | Heard as "convoy", a crowded group-driving app space. | Free / Free / Taken / Taken |
| 5 | **Allaboo** | 7 | "All aboard" + "hullabaloo": turn the group-chat hullabaloo into all aboard. Fun and British. | None found. Risk of misreading "Alla-" as "Allah". | Free / Free / Free / Free |
| 6 | **Unavoy** | 6 | Latin "una" (together, as one) + voy(age). | None found. Could be read "un-avoy", and the stress isn't obvious. | Free / Free / Free / Free |
| 7 | **Allvoy** | 6 | "All on the voyage". Spelled as heard. | Sounds like the US mark ALLVOI (telecoms). Looks like "Alloy". | Free / Free / Taken (2026) / Free |
| 8 | **Ourvoy** | 6 | "Our voyage". Warm, plural. | None found. "Our" is said differently in different accents. | Free / Free / Taken / Free |
| 9 | **Wendful** | 7 | "Wend our way" (to go on a journey) + -ful. | None found. "Wend" is archaic and could be misheard as "windful". There's no group element. | Free / Free / Free / Free |
| 10 | **Murmury** | 7 | Starling murmuration: thousands moving as one. | Crowded with "Murmur" apps. .com registered in Jul 2026. | Free / Free / Taken / Taken |
| 11 | **Skeino** | 6 | A skein is geese flying together in a V. | Domain and web checks only. Pronunciation is ambiguous ("skay-no" or "skee-no"). | Free / Free / Taken / Free |
| 12 | **Kunevo** | 6 | Esperanto "kune" (together) + -vo. | None found. Obscure root, so the story needs explaining. | Free / Free / Taken / Free |
| 13 | **Pareya** | 6 | From Greek *parea*, a close group of friends who spend time together. | PARÉYA PROPERTIES LTD (2026). Spelling is ambiguous (parea, pareia). | Free / Free / Taken / Free |

**Round 1 top 3, for comparison** (from `naming_and_domains.md`, same-day lookups):
- **Gangaboard** (10 letters): all four TLDs free. Risk: "gang" connotations.
- **Flockaboard** (11 letters): all four TLDs free.
- **Gangaway** (8 letters): .com taken. Can be confused with "gangway".

### Inferences
**Head-to-head against the brief's criteria (4–8 letters, say it and spell it on first hearing, globally safe, clear story):**

| Criterion | Nodora | Ayevoy | Allihop | Gangaboard (R1 #1) | Flockaboard (R1 #2) | Gangaway (R1 #3) |
|-|-|-|-|-|-|-|
| Length 4–8 | ✅ 6 | ✅ 6 | ✅ 7 | ❌ 10 | ❌ 11 | ✅ 8 |
| Spell after hearing | Good (minor: Nadora) | Weak (eye-voy → Ivoy?) | Weak (alley-hop → Allyhop?) | Good | Good | Weak (gangway) |
| Globally safe | ✅ | ✅ | ✅ (Swedish word) | ⚠️ "gang" | ✅ | ⚠️ "gang" |
| Instant meaning | Medium ("nod") | Medium ("aye") | Low outside Sweden | High | High | High (pun) |
| Distinctive in app stores | ✅ none found | ✅ near none | ⚠️ Allihoop | ✅ | ✅ | ✅ |
| Exact .com | ❌ | ✅ | ❌ | ✅ | ✅ | ❌ |
| .co.uk + .uk | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Reasons for each pick:**
- **Why Nodora ranks first:**
  - It's the only name in either round that is short, has no clash found anywhere, and is easy to say.
  - Its story maps onto the product's distinctive mechanic: AI proposes, and the group gives the nod.
  - Tagline ideas: "Get the nod." / "Everyone's nodding." / "Plans the whole group nods to."
  - Downsides: no exact .com or .app. A modifier .com is available today (getnodora.com, nodoraapp.com), and its UK-first launch would run on nodora.co.uk and nodora.uk.
- **Why Ayevoy ranks second:** it's the only meaningful short name with all four TLDs free. But hearers may spell it Ivoy or Eyevoy, which fails the spell-it-once test. Registering eyevoy.co.uk and aivoy.co.uk defensively would help; both were free today and ivoy.co.uk is taken.
- **Why Allihop ranks third:** it has the richest real meaning ("everyone" plus "all hop on"). Sharing a name with a Swedish co-living brand is the main drag.

**Overall verdict:**
- Round 2 produced a better brand name (Nodora) than any name in round 1.
- Round 1 still has the best *domain portfolio* (Flockaboard, Gangaboard). For a UK-first product, where .co.uk and .uk matter most and global .com can come later, Nodora is the recommended pick.

**Before committing to Nodora:**
1. Search UKIPO and EUIPO for "NODORA", plus near forms such as "NADORA" and "NODORAH", in classes 9, 39 and 42.
2. Check the @nodora handles on Instagram and TikTok.
3. Run a 5-person "hear it, spell it" test against Ayevoy and Flockaboard.
4. If it passes, register nodora.co.uk, nodora.uk and getnodora.com on the same day, and consider nadora.co.uk defensively. All were free at 13:17–13:19 on 23 Dec 2026.

### Gaps
- The ranking is my judgement against the brief's criteria. It hasn't been tested with consumers.
- nodora.com (registered 2014) returned HTTP 403 to a plain request on 23 Dec 2026, so I couldn't see what is on it. I didn't look up its owner, so I don't know if it could be bought or whether a live site would confuse people.
- I didn't run trade mark register searches for any name, so trade mark risk is judged only from app stores, Companies House and the web.
