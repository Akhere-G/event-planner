# Naming round 3b: evocative names (23 Dec 2026)

This round looked for names that tell the story straight away and are still odd enough to register as a trade mark: real words with a twist, two short words joined, or playful British phrasing. Each name points at the group saying yes (aye, nod, yea, vote), the group itself (mates, round, lark), or the shared money pot (pot, kitty, round, quid).

Raw lookups: `naming_round3b_raw_lookups.txt` (same folder). It has 753 lines covering every WHOIS line, the clash-check output and the lookup times.

## Method

1. I read the round 1 and round 2 raw lookup files and pulled out 679 names already checked. None of them were checked again.
2. I generated 409 new candidates in three batches (222 + 130 + 57), avoiding the banned roots (flock, trip, travel, wander, way, roam, jet, plan, squad, hive, folk, jaunt, voyage, crew, gang) and the named competitors.
3. .co.uk: Nominet WHOIS for all 409. **227 free** and 182 taken, with no errors and no throttling.
4. .com: Verisign WHOIS for all 227 free .co.uk names. **85 have .com free too.**
5. Clash checks on 59 shortlisted names:
   - a Companies House search page (fetched with curl)
   - the iTunes Search API (GB store)
   - a Google Play search (en_GB)
   - web searches for the strongest 25 or so.

### Process incident (please read)
The scratchpad was shared with the round 3a researcher, and both of us had a script called `check_couk.sh`. Their version, which writes to `naming_round3a_raw_lookups.txt`, overwrote mine. So my batch 2 (130 names) and the first 16 names of batch 3 were logged to the **round 3a file**, mixed in with their lines. About 146 of those lines are mine. Four names (ayelot, okayo, okido, sayaye) appear there twice because they checked them too.

I did not edit or delete anything in the 3a file. I copied my lines from it into the 3b raw file and did the remaining checks with a separately named script in my own folder. The lookups are real and were made today. The 3a file just holds extra rows that are not theirs.

## What each check showed

### Clear clashes (dropped)
- **Divvo**: there is a live "Divvo: Trip Expense Splitter" app on Google Play and iOS. It is a direct competitor, and Companies House also lists DIVVOW LTD (dissolved).
- **Whoseshout**: an iOS app called "Whose Shout" exists. (yourshout and myshout .co.uk are taken anyway.)
- **Shoalr**: an iOS app called "Shoalr" exists.
- **Clinkly**: there is an iOS app "Clinkly – Discover Happy Hours" and a Play app "Clinkly: Party Game for TV".
- **Cheersy**: a crowded space (Cheers apps, CHEERSYS LTD) and the .com is taken.
- **Ayeso**: Companies House lists AYESO LIMITED, and the .com is taken.
- **Toast-based names** (toastpot, ayetoast, toastaye, toastlot): Toast, Inc. holds TOAST marks for software and the App Store is full of Toast apps. The domains are free but I dropped these on trade mark risk.
- **Kitty-based names** (kittyround, kittylot, kittynod): the App Store results are swamped by cat games and Hello Kitty, and Sanrio defends its marks hard. I kept only kittyvote, as a low-ranked option.

### Risk notes by root (for the trade mark reviewer)
- **AYE**: Companies House has an AYE SOFTWARE LIMITED. "Aye" is an ordinary word, so each AYE compound needs checking as a whole. I found no AYE app for group planning or voting.
- **NOD**: NODORA is already a registered mark for software (that is why round 3 exists), and ESET's NOD32 antivirus mark sits in class 9. There are also live apps called "Nod – Meet People Near You" and "The Nod App". So NOD compounds start out weaker; Nodwink and Nodpot are the most distinctive of them.
- **HUDDLE**: there are many HUDDLE software marks and apps (Huddle collaboration, Huddl, 1Huddle). **Huddlo** is high risk.
- **CHORUS**: there are many CHORUS software marks and apps (Chorus AI, Chorus Connection, "Chorus – Group Collab"). **Chorusly** is medium to high risk.
- **PACT**: PACT is used by group fitness and goal apps (Pact, PACT: Train together). **Pactr** is medium risk, and Companies House lists PACTRAK LTD.
- **POT**: in the US, "pot" means cannabis. That is fine for a UK launch but worth weighing before going global.
- **ALL IN** + **POT** (Allinpot): this reads as poker talk and could bring a gambling association.
- **YEA**: Yaysay (a yay/nay shopping app) and YeaNay are close in sound, so there is some risk for Yeasays.
- **GROUP + AYE**: Groupaye sounds like Grouppay and Groupay, which are bill-splitting apps in the same space. Use with care.

### Short notes on the main survivors
- **Ayepot**: no web, app or Companies House hits for the exact word. Both domains are free. It covers approval and the shared kitty in 6 letters.
- **Allaye**: no hits (only unrelated Allae and Allē apps). The .com was registered on 12-Aug-2026, so someone holds it.
- **Ayelark**: no hits, both domains free. A "lark" is a fun outing in British English, and larks are songbirds.
- **Votaye**: no exact hits. Nearby names are VoteMeApp and Votey, which are general voting apps. Both domains free.
- **Ayeround**: no hits, both domains free. "Aye" plus a pub round: everyone's in, and it hints at taking turns to pay.
- **Allsayaye**: no hits, both domains free. It says exactly what it does but is 9 letters.
- **Nodwink**: no hits. It plays on the British saying "a nod's as good as a wink". The .com was registered on 22-Apr-2025.
- **Charabang**: no hits, both domains free. A charabanc was the classic British group-outing coach. People may spell it "charabanc".

## Full list of candidates checked (409)
Batch 1: hearhear, herehere, allaye, allayes, ayeall, ayeso, ayemates, ayemate, ayepot, ayekitty, ayemap, ayeah, ayebunch, ayeround, ayetab, ayeyay, yayaye, nodpot, nodkit, allnod, bignod, groupnod, thenod, gotthenod, nodfest, nodabout, noddit, nodsome, nodin, nodkin, nodround, nodtab, noddable, yessa, yesall, yesyall, yesgo, yesyes, yeskit, yespot, yesround, yesly, yessir, chorusly, korus, choruz, chorr, choro, chorusmap, pactly, pakt, pactr, paktly, pactful, pactee, pactpot, pactmap, pactpals, allinly, allinn, allyn, allinz, allinpot, cmein, countin, countusin, werein, getin, inners, inly, inzy, handzup, handraise, raisly, huddlo, huddly, huddleup, huddlepot, konvoy, convoly, caravvy, carvan, caravo, harbr, harbo, kompass, compasso, kyte, kitely, kiteful, migro, murmr, murma, relaya, relai, rounda, roundsy, myround, whoseround, yourround, rallio, rallyo, rallee, rallie, rallyround, rallyup, rallypot, toastly, toasto, toastr, toastee, toastpot, cheersy, cheerso, cheerz, chinchin, chinly, kittie, kittyup, kittypot, kitto, kitti, kittl, kittyvote, whipround, whiprnd, whippo, pottle, potly, potsy, potmates, tabbo, tabsy, tabsup, tabmate, tabmates, roundmates, rallymates, shoaly, shoalr, troopa, troopr, charmly, charmo, parly, klutch, kohort, kohorta, sortd, sortedly, chuffd, brilly, propr, crackin, bangon, spoton, oioi, letsdo, shallwe, goonthen, whynot, dealio, donedeal, shakeonit, agreeda, motioncarried, allinfavour, thumbsup, soundo, hurrah, hoorah, hurra, bravvo, harmo, konkord, kompact, treatly, chartr, bondo, handshayk, shookit, kittyfund, jarful, jamjar, piggo, pursy, poolio, poolup, chipinn, divvyup, divvi, divvo, splitsy, halvsies, gohalves, evenstevens, evensy, quitsy, settly, settlr, tallyup, tallo, fleetly, wagonly, waggon, charabang, charabanc, chara, outting, expedo, beakon, lanterne, kipp, togga, mobbo, mobly, bunchy, clubbo, cheerio, toodles, lushly, natterly.

Batches 2 and 3: the remaining 187 aye-, nod-, yes-, yea-, yup-, pact-, kitty-, round-, toast-, clink- and shout- compounds, plus British phrases (hearya, oyezo, alrighto, gowan, werewego, nodwink, yeasay, kittiwake, jampot, whippet, yourshout, whoseshout and others). Every one is listed with its result in the raw file.

Free .co.uk names: 227. Of those, .com is also free for 85.

## Survivors
ayepot | co.uk free | com free | Say "aye", chip in to the pot: the group's approval and the shared kitty in one short word | No app, web or Companies House hit for the exact word. AYE SOFTWARE LTD exists (different name). "Pot" means cannabis in the US.
allaye | co.uk free | com taken | "All say aye": nothing is final until the whole group says yes | No app or company hit (only unrelated Allae/Allē). The .com was registered Aug 2026.
ayelark | co.uk free | com free | Say aye to a lark: the group signs up for a fun outing (larks also gather in flocks) | No hits anywhere.
votaye | co.uk free | com free | Vote + aye: everyone votes and the ayes carry it | No exact hit. General voting apps VoteMeApp and Votey are nearby.
ayeround | co.uk free | com free | Aye + a round: everyone's in, and it hints at taking turns to pay | No hits.
allsayaye | co.uk free | com free | The literal "all say aye" of group approval | No hits. 9 letters, a bit long.
nodwink | co.uk free | com taken | "A nod's as good as a wink": the group gives it the nod | No app or company hit. NOD root sits near NODORA and NOD32. The .com was registered Apr 2025.
ayemates | co.uk free | com free | Your mates say aye | No hits. "Mates" is a common word.
yeasays | co.uk free | com free | The yea-sayers: the group says yea to the plan | No exact hit. Sounds close to Yaysay (shopping) and YeaNay apps.
nodpot | co.uk free | com taken | Nod + pot: approve the plan and pay into the kitty | No app or company hit. An old GitHub project called "Nodepot" exists. NOD root risk. The .com was registered Dec 2024.
charabang | co.uk free | com free | A charabanc, the classic British group-outing coach, with a bang | No hits. People may spell it "charabanc".
nodround | co.uk free | com free | The nod goes round the group until everyone has given it | No hits. NOD root risk.
nodsgood | co.uk free | com free | The nod's good, the plan's on | No hits. NOD root risk. Weak as a spoken name.
ayeyay | co.uk free | com free | Aye + yay: the moment the group agrees | No hits. Hard to spell from hearing it.
ayeplease | co.uk free | com free | "Aye, please": the polite British yes | No hits. 9 letters.
potnod | co.uk free | com free | The pot gets the nod: approve and settle up | No hits. NOD root risk.
roundnod | co.uk free | com free | A nod all round | No hits. NOD root risk.
clinkpot | co.uk free | com free | Clink glasses, share the pot | No exact hit. An iOS "clink box" app and other CLINK apps exist.
kittyvote | co.uk free | com free | Vote on it, pay from the shared kitty | No exact hit. App Store search is swamped by cat and Hello Kitty apps (Sanrio).
saysaye | co.uk free | com free | Everyone says aye | No exact hit. SaySay apps exist (translator, counting game).
allinpot | co.uk free | com free | All in, all paying into the one pot | No hits. Poker sound (all-in, pot), so a possible gambling association.
pactr | co.uk free | com taken | Pact with a Flickr-style twist: the group makes a pact | No exact hit. PACT fitness/goal apps and PACTRAK LTD exist. Medium trade mark risk. The .com was registered 2010.
chorusly | co.uk free | com taken | The group speaks in chorus | No exact hit. Many CHORUS software marks and apps. Medium to high risk.
groupaye | co.uk free | com free | The group says aye | No exact hit. Sounds like Grouppay/Groupay (bill-splitting apps), so use with care.

Top 5: **Ayepot, Allaye, Ayelark, Votaye, Ayeround**. If the owner wants to keep a "nod": **Nodwink**.
