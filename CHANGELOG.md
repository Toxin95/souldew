# Changelog

`npm run release` takes the release notes from the section of the version being released.

## 3.3.2

- **Game Boy games in other languages are tracked live again** (ticket #101): German, French, Spanish and Italian Red,
  Blue, Yellow, Gold, Silver and Crystal were recognised since 3.3.0, but the team was never read. The check that
  confirms where the game keeps its team didn't reach the live reader. Game Boy ROM hacks that moved the game's memory
  (Crystal Legacy and others) are read at the right place again too.
- **Emerald Seaglass and other expanded ROM hacks find your team** (ticket #97): souldew could stay on "Looking for your
  team …" for good when a Pokémon in the PC happened to look like a team of one. It now finds your real team.
- **"Create SoulLink" says why it failed:** when building the game failed (for example, the randomizer couldn't handle
  the file), the button seemed to do nothing – the message was at the very top of the page. It now shows right under
  the button, and all your settings stay so you can try another preset or turn the randomizer off (ticket #104).
- **Randomizer, 3DS:** some games (modded Omega Ruby/Alpha Sapphire, Ultra Moon hacks) no longer stop with a randomizer
  error when a Pokémon appears in a form the randomizer doesn't know (ticket #104, #119).
- **Half tilt in Sun/Moon and Ultra Sun/Ultra Moon:** the half-tilt key/button now pushes the Circle Pad to 60 % in
  these games – at 40 % the character didn't walk at all (#112). Omega Ruby/Alpha Sapphire keep sneaking at 40 %.
- **Already-patched ROM hacks: import a save.** A hack ROM that was patched before you added it now has "Save as file"
  on its page, with "Save ROM" and "Import a save file …", like every other game.
- **Cheats menu:** when the run's rules allow cheats this game doesn't offer yet (Master Balls, healing items and more
  in X/Y and Omega Ruby/Alpha Sapphire), the menu now says so instead of leaving them out silently (ticket #103).

## 3.3.1

- **No more freeze after a linked death with Random link** (ticket #99): with the Random link challenge mode on, two
  draws could claim the same Pokémon after a few deaths, and the app locked up while the game kept running underneath –
  and again at every start. The newer draw now wins, and a safety brake stops the repairs before they could ever block
  the window. Runs that were stuck open again, with nothing lost.
- **Revive works while the Pokémon is still fainted:** live tracking saw it at 0 HP right after you picked Revive and put
  it back in the graveyard. Now it stays alive until it has HP again; a new faint after that counts as usual.
- **Sun/Moon and Ultra Sun/Ultra Moon: one place, one area.** Route 1, Hau'oli City, Malie City and other places have
  several parts inside the game, and souldew made a separate area of the same name for each – so partners catching in
  different parts of the same route never got linked. They are one area now, also in runs that already exist (where
  both parts hold a catch of the same player, the first one counts and the log says so).
- **Fast-forward always offers 2×.** souldew hid 2× and 3× when it measured that your computer can't reach them, so
  some games only went 1× or 4×. 2× is always there now, the top step says "max" when it means "as fast as it goes",
  and old measurements expire after a week.
- **3DS on NVIDIA graphics cards:** when Vulkan crashed under 3.0.1, souldew switched that card to the slow software
  renderer for good, so later fixes never got a chance (#97, #98). The fallback is now remembered per souldew version:
  after an update Vulkan gets tried again, and falls back again only if it really crashes.
- **.cia files** go to Azahar (File › Install CIA…) instead of the built-in 3DS player, which can't start them and only
  showed a black screen with a hint about security software.
- **"No picture" says what's likely:** first the game file (a decrypted .3ds, .cci or .cxi), then the 3DS renderer and
  the graphics driver (Settings › About › 3DS renderer), security software last. An incomplete 3DS file now tells you to
  add the same file again, which replaces the broken copy.
- **Randomizer: Alpha Sapphire / Omega Ruby black screen** (ticket #89): a randomized Kyogre (Groudon in Omega Ruby) in
  the Cave of Origin left the scene black. That one legendary now stays as it is; every other static encounter is still
  randomized.
- **German Yellow is tracked live** (ticket #101), with the US Yellow memory layout – only when the game's own code
  confirms it, otherwise it stays unsupported as before.

## 3.3.0

- **The game in the middle again.** The big play view puts the game exactly in the middle: left the place with every
  player's catch status, the level cap & rules and the battle helper; right who is playing, the linked pairs and your
  partners' streams. DS and 3DS side by side (and other wide pictures): the game on top over the whole width, the cards
  under it – left ones left, right ones right. Narrow windows fall back to that by themselves.
- **Arrange it your way.** "Arrange" lets you drag the cards between left, right and bottom, hide them, and drag the
  column edges (keyboard works too). souldew keeps one layout per screen arrangement (DS stacked, DS side by side, GBA,
  Game Boy, 3DS) and switches with the screens; save named layouts of your own. The game never reloads while you do.
- **Second monitor.** Send everything but the game to a companion window laid out for its screen, or single areas
  (partners, battle helper, linked pairs, place & rules) to windows of their own. Each window remembers where it was.
  Partner streams go over without re-encoding, so three partners in a window cost almost nothing extra.
- **Shared World in Diamond and Pearl.** Players of Diamond, Pearl and Platinum see each other walking in their game when
  they're on the same map (US versions). Before souldew draws anyone it checks that what it reads agrees with itself –
  if it can't confirm where you stand, it draws nobody rather than someone in the wrong place.
- **The Shared World switch is never just gone.** In a SoulLink or Play together run with partners it stays visible and,
  when it can't work, says why: another language, a ROM hack, a 3DS or Gen 5 game, the browser player, a trade or battle
  running, a partner offline or playing a game with other maps. Cheats say why they're missing too.
- **Save states after the fast player didn't start** (ticket #64): when an antivirus kept the fast player from starting
  and the game ran in the browser emulator, every save state only said "another emulator core". Now it says what
  happened, where to switch the fast player back on, and that the in-game save is fine – start the game and pick Continue.
- Library: a link inside a library folder that points somewhere else is refused when a game is opened, as it already was
  on import (#87, thanks Never-lab).
- **One question: may souldew count you?** Since 3.2.0 the anonymous daily usage statistics are off unless you switch
  them on – and almost nobody found the switch. souldew now asks once, after the welcome tour or after this update:
  "Yes, count me in" or "No thanks". Closing the question is no answer: the statistics stay off and souldew asks at
  most once more, a week later. Settings › Online keeps the switch. What is sent is unchanged (no name, no games, no IP).
- **Update checks go through api.souldew.app first.** The app fetches the same signed update file from souldew's own
  address and only falls back to GitHub when that doesn't answer or doesn't verify – an update never depends on it. The
  checks are counted as daily totals only (version, system, processor, whether it was the check at start) – no IP, no
  id. The privacy policy describes both.

- **"Checked in this game" or "Recognised, not checked yet".** The library now says per game which of the things souldew
  reads were seen working in that very game (the test matrix in docs/TESTED_GAMES.md) and which it recognises but
  nobody has seen it read there yet. No new badges – two short lines.
- **Never wrong, only unsure.** Every reading checks itself while you play: Game Boy teams get every stat recalculated
  from base stats, DVs and stat experience, from Gen 3 on every Pokémon passes its checksum, the place must be one of the
  ROM's own maps. When the checks keep failing, nothing is counted and the play view says "Not sure – please enter it by
  hand" (the reason goes into the diagnostics). It costs a few microseconds per read.
- **Game Boy games in other languages are no longer read with the English addresses unchecked.** A German Red is "POKEMON
  RED" like the English one; souldew now tells them apart by the cart's region, checksum and the catalog, reads another
  language only with the addresses its own code confirms (no cheats there) and never reads a Japanese cart with an
  English table.
- **Sun/Moon and Ultra Sun/Ultra Moon: the team is searched for when it isn't where version 1.0 keeps it** (update 1.2),
  as X/Y and Omega Ruby/Alpha Sapphire already were. Not tried in a real game yet – built and tested from the game's
  data format.
- German Ruby/Sapphire: badges and level caps are read. Korean Black/White and Black 2/White 2 get their curated level
  caps.

## 3.2.2

- **X/Y and Omega Ruby/Alpha Sapphire: catches are counted again** (ticket #98, thanks to players on Discord). For some
  players the first catch of every new area wasn't counted, and a minute later souldew asked "not caught – mark an area
  as spent?". souldew was reading a copy of your team that the game had stopped updating, and only looked for the real
  one when it found no team at all. Now it looks for your team again whenever a wild battle ends and before it asks,
  and as soon as it finds the team with your catch in it, it reads it there.
- **"I caught it" on the "not caught?" question** (all games). souldew looks at your team again right away; if the catch
  is there it counts as usual, if not, the board's "Caught" entry opens for that area with the Pokémon filled in – the
  same rules and the same sync with your partners as entering it on the board.
- **No "not caught?" for a battle you couldn't catch in.** A wild battle that starts without a single Poké Ball in your
  bag – Birch's rescue on Route 101 in Omega Ruby/Alpha Sapphire and Ruby/Sapphire/Emerald, the very first fights – is
  never asked about. If you throw your last ball in a battle, that battle can still be missed as before. Thanks to
  @QuantumBoy-729 for the idea and the 3DS diagnostics (#78).
- **Run & Bun and Unbound: Alolan forms are shown as Alolan.** These hacks store each Alolan form as a Pokémon of its own
  with the same name, so an Alolan Sandshrew showed up as a Kanto one. souldew now tells them apart by their types
  (all 18 Alolan forms in Run & Bun 1.07 and Unbound 2.1.1); the rules still count them as their species. Megas,
  Galarian forms and the unmodified games are unchanged.
- **Enjoying souldew?** Once, after you've played on a few different days, souldew asks whether you'd like to star it
  on GitHub – a star helps other players find it. Whatever you answer, it never asks again. Help › "Star souldew on
  GitHub" is there any time.

## 3.2.1

- **Community › Home:** the weekly challenge looks as designed in mid-size windows too – the card sits on the
  pixel scene and Start, the field and the top 3 stay in one row (before, most laptop windows got the stacked layout).
- **Channels:** the Discord channels are no longer mirrored into the app – the Channels tab and its tile are gone.
  Lobbies, the weekly challenge, templates, the feed and profiles stay; the souldew Discord is where the chat is.

### Windows code signing

- We're still waiting for the final issue of our Windows code-signing certificate. Until it arrives, Windows
  SmartScreen may show "Windows protected your PC" for the installer – choose "More info" › "Run anyway". The
  update itself is the same file as on GitHub; a signed build follows as soon as the certificate is issued.

## 3.2.0

- **Community hub.** A new Community entry in the side rail (a souldew account is needed; you tell your age band and
  accept the community rules once – under 13 it stays closed, 13–15 nothing of yours can be public):
  - **Home:** the weekly challenge with its pixel scene, the field and the top 3, a "Right now" ticker of the
    community (finished runs, wipes, badges, deaths of note and what a challenge mode set off – the roulette's pick
    died, the bomb went off, Random link took a Pokémon, a boss ended a run), Live now, the departures board of lobbies,
    channel previews and the template of the week.
  - **Channels:** #general, #help, #runs-showcase and #lfg of the souldew Discord, in the app – the same messages and
    the same mod team; writing needs a linked Discord account.
  - **Find players:** lobbies with seats, languages, time zone, schedule and rules, a quick search in five languages,
    the host's reliability, mirrored to Discord #lfg; joining fills in the run assistant.
  - **Rule templates:** save a run's rules (challenge modes included) under a name – on this computer when signed
    out, synced when signed in, private, for friends or for everyone – and load one as the assistant's first step or
    for a lobby; a lobby says when its rules changed from the template.
  - **Feed and live watching:** your friends' finished runs and badges; watch a friend's run live (Settings ›
    Account › Community: nobody, friends, or everyone from 16).
  - **Profile:** a run chronicle (All / SoulLink / Nuzlocke) with records, comments, and a pinboard of up to six
    blocks – text, ASCII art, a picture or a GIF – edited right on the profile; Report, Mute and Block on someone
    else's.
  Everything is off until you switch it on. Moderation: a word filter for everything, an automatic check of messages,
  comments, lobby and template texts that only holds them back, reports, and in the hub the moderators decide; a ban or
  timeout on the souldew Discord server pauses your posting in the hub too, with its own note in the channels. What
  is stored and why:
  [privacy policy, section 3.9](https://souldew.app/privacy.html#hub) and the
  [hub rules](https://souldew.app/hub-rules.html).
  Safety for younger players: before a 13- to 15-year-old joins a lobby, a short note says what to keep in mind
  (strangers, no personal info or contacts, Report) – their own lobbies aren't posted on Discord; after "Under 13" the
  age question stays closed on this computer for 24 hours; the report dialog names free help (Nummer gegen Kummer
  116 111, JUUUPORT, jugendschutz.net, Internet-Beschwerdestelle).
- **Daily usage statistics: only if you switch them on.** The anonymous once-a-day count (3.0.1) now has its own
  switch in Settings › Online and the welcome tour, and is off by default – also if you used souldew before. Off
  deletes the small list of dates it keeps on your computer. "Count me in 'playing now'" is unchanged.

### Windows code signing

- We're still waiting for the final issue of our Windows code-signing certificate. Until it arrives, Windows
  SmartScreen may show "Windows protected your PC" for the installer – choose "More info" › "Run anyway". The
  update itself is the same file as on GitHub; a signed build follows as soon as the certificate is issued.

## 3.1.0

- **Challenge modes.** A new step in the run assistant, right after the rules, collects optional twists for a run –
  and Lives moved there too. The host sets them for everyone; the board's Rules tab shows the same list (only the host
  can change it), and a "N on" chip under the board's head says what's on. Each mode has a short "How it works":
  - **Hardcore Roulette:** once every team is full, a wheel picks one linked pair (a group with 3–4 players). If it
    dies, the run is over – lives don't help. Optionally it spins again after every badge. Everyone sees the same spin
    at the same moment, and the pick is marked on the board and in the play view.
  - **Type lottery:** a wheel draws a type from the ones you can catch early in your game (every type of its wild
    Pokémon when that isn't known). Only Pokémon of that type may join the team – one type for everyone or each their
    own. A catch of another type still uses up its area; the board shows an amber note (several of them in one line,
    with their count) and the log notes it.
  - **Boss sudden death:** a single faint against a gym leader, the Elite Four or the champion ends the run. For Red,
    Blue, Crystal, FireRed, LeafGreen and Emerald (English), where souldew knows every boss for sure.
  - **Tight caps:** every level cap is 5 levels lower.
  - **Bomb:** a bomb sits on one linked pair and jumps after every battle. If its carrier dies, it goes off – the run
    is over, or, with Lives on, it costs the lives you set.
  - **Random link (SoulLink):** when a Pokémon dies, a random one of the partner's dies instead of its own partner, and
    the survivors are linked anew.
  - **Blame account:** always there in a SoulLink – at the end of a run souldew shows who caused how many deaths and
    whose Pokémon took the run down, in the run-over notice and on the board for as long as the run stays ended.
  Draws are made by the host's app, so everyone sees the same result; whoever was away sees it when they come back.
  Nothing changes for runs without the modes. Partners need souldew 3.1 to join a run that uses them.
- **Challenge modes on stream.** Six new OBS widgets on the Stream page, listed while the open run uses the modes: a
  strip of the active modes, the roulette wheel spinning live with the host's draw, the bomb (carrier, jump and
  explosion), the type lottery wheel, a "boss on the line" plate during boss battles and the blame board with its
  verdict. The alerts widget announces the roulette's pick, the bomb going off, a random link's victim and a run ended
  by a mode. Like every widget they follow the run, your theme, streamer mode and reduced motion. The stream API has a
  new `modes` object and events for them.
- **Three new trophies:** House Rules (win a run with a challenge mode on), Rien ne va plus and Hot Potato.
- **Discord shows what you're playing.** While souldew runs on your computer, your Discord status says “Playing
  souldew” – with the game (ROM hacks by their own name), the mode (SoulLink, Nuzlocke, Play together and how many
  players are online), the area, your badges, how long you've been playing and a “Get souldew” button; in the menus
  just “In the menus”. It talks to the Discord app on your computer directly – nothing goes over the internet from
  souldew – and quietly waits when Discord isn't running. Settings › Online › Discord: “Show what I'm playing on
  Discord” (on by default) and “Show the area”. Never invite codes, file paths, run names or the other players' names;
  with streamer mode on, a game souldew doesn't know by name is shown by its console only.
- **Level caps in randomized runs are right now.** With the randomizer's "Adjust trainer levels" (Sun/Moon, Ultra
  Sun/Ultra Moon: also "Adjust totem levels") the cap used to be the unmodified game's – a HeartGold run with +45 %
  showed 13 for Falkner, whose team was at 19. Now the cap follows the randomized trainers everywhere it shows: the run
  strip, the board, the routes list, the play view, the rule checks, the stream API / OBS, the hard cap and Tight caps
  (5 below the corrected cap):
  - Black/White and Black 2/White 2 take the caps read from the randomized game's own trainers instead of the original
    games' table (a randomized Black 2 showed "13 · gym 1").
  - HeartGold/SoulSilver, X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon, Ultra Sun/Ultra Moon and the Game Boy games work
    the cap out from the original game's and your level change, exactly the way the randomizer changes the levels.
    Such a cap is marked "≈" with a line saying it's estimated (the stream API: `estimated`, `levelChange`).
  - FireRed, LeafGreen, Ruby, Sapphire and Emerald: the caps couldn't be read from a game whose trainers' teams the
    randomizer had rewritten (extra Pokémon for bosses, other movesets – "Nuzlocke hard mode") – so no cap at all, and
    no hard cap in Emerald. They are read again.
  - Sun/Moon, Ultra Sun/Ultra Moon name the cap's boss "Trial: Ilima" / "Grand trial: Hala" – the 12 is the cap for the
    totem of Ilima's trial, not for the battle against Ilima himself.
- **Fast-forward music as loud as the game.** With Turbo audio on “Music continues” souldew plays the song itself while
  you fast-forward – the DS song from the game's sound archive (HeartGold/SoulSilver, the English Black/White and Black
  2/White 2), the 3DS track from the game's own files. It used one fixed volume for that, and some songs came out much
  louder than the game's own mix (HeartGold's title +3.5 LU, the 3DS title tracks +5 to +12.5 LU) and others quieter.
  Now souldew listens to how loud the game plays each song at normal speed and plays it just as loud in fast-forward
  (measured: within ±1 LU on HeartGold, Pokémon Y, Sun and Ultra Moon). Recorded loops (Game Boy, GBA, Diamond/Pearl/
  Platinum) were the game's own sound already and stay as they are.
- **3DS partner screens no longer stutter (T93).** The 3DS player no longer copies every picture once more, draws the
  partners' video only at its own frame rate (not on every game frame) and stops drawing it once nobody watches – until
  now it went on for the rest of the session after the first look. The 3DS video keeps its frame rate (tuned for motion,
  a little more bitrate) instead of dropping frames.
- **Partner screens: video or stills per partner.** A partner without a direct link no longer turns everybody's video
  into still pictures – each watcher gets video or stills on their own, and the stills come up to twice a second as the
  upload allows (up to 320 px wide, was 192 px every 1.5 s).
- **Black/White and Black 2/White 2 in German and the other languages: no more “not caught?” in the middle of a
  battle (#21).** In a German Black 2 the question “Wild … not caught – mark an area as used?” could come up right
  after a Poké Ball the Pokémon broke out of, while the battle was still going. souldew trusted the English games'
  battle flag address in the other languages once it had seen the right values there by chance – and a word changing
  there ended the battle. Now souldew reads where your own ROM keeps its battle code (from the game file, any language,
  also ROM hacks like Boundless Black 2), so the battle is known from the first moment. Where that isn't possible, a
  battle is never taken as over just because nothing happened in it for a while, and such a battle is never asked
  about. A battle reading that drops out for a moment and comes back with the same Pokémon is one battle, not two.
- **No “not caught?” about the wrong Pokémon right after a catch.** In the moment a battle ended, souldew could take a
  party still lying in memory for the opponent (seen in White 2: Bianca's Lillipup from the catching demo right after
  catching a Patrat) – and then ask whether that Pokémon got away. The battle's own Pokémon is kept until the battle is
  really over, and the question always names the Pokémon you actually fought.
- **Boundless Black 2: your team no longer turns into Bianca's Lillipup (#18).** After Bianca's catching demo on
  Route 19 the live team could show only her Lillipup (Lv. 5) instead of your own Pokémon – and keep it. souldew now
  learns your trainer ID from your save data and never takes a party without one of your Pokémon, or a catching
  demo's, for your team; it also finds your team behind many leftover battle copies in memory. “Reset” in the play
  view now also makes live tracking read your team anew, like the “read again” button. And when souldew starts after
  the demo (the app restarted, “where you left off”), the demo's Purrloin left in memory no longer shows up as the
  opponent of your next wild battle, nor turns that battle into “the demo”.
- **Spanish: a run is a “partida” everywhere** – the app said “run” in many places. Where a text also speaks of a save
  file, it now says “archivo de guardado” or “partida guardada”, so the two don't get mixed up.

### Windows code signing

- We're still waiting for the final issue of our Windows code-signing certificate. Until it arrives, Windows
  SmartScreen may show "Windows protected your PC" for the installer – choose "More info" › "Run anyway". The
  update itself is the same file as on GitHub; a signed build follows as soon as the certificate is issued.

### Known issues

- German, French, Spanish, Italian and Japanese Black/White and Black 2/White 2 find their battle flag in the game file
  itself; this was checked on the English editions and Boundless Black 2. If an edition doesn't reveal it, souldew
  simply never asks "not caught?" for a battle it isn't sure has ended.
- 3DS on some NVIDIA graphics cards (#97, #98): the fix from 3.0.3 hasn't been confirmed on NVIDIA hardware yet –
  if a 3DS game still runs slowly or closes there, please send Save diagnostics.
- Boss sudden death was played through in Emerald (a real gym battle against Roxanne). In Red, Blue, Crystal, FireRed
  and LeafGreen the list of bosses is checked against the games' own data, but not yet in a running gym battle.
- On a partner's screen, the host's announcements of the roulette's pick and the bomb's placement pop up under
  “Partner” instead of the host's name.

## 3.0.3

- **New host rule: a hard level cap that really holds.** With the level caps on, the host can now also switch on
  “Hard cap: no EXP at the cap” in the run assistant (off by default). A Pokémon at the cap then gains no EXP at all –
  no “gained EXP” message, no level-up, no new move, no evolution, not even for a moment – and Rare Candies have no
  effect, until the next badge raises the cap. EXP Share and Lucky Egg stop at the cap too, and a Pokémon that is
  already above the cap stays where it is. souldew does this inside the game itself, so it holds frame by frame. For
  now it works in the English Ruby, Sapphire and Emerald in the fast player (randomized runs too, also while linked for
  trades and battles) – the versions where it has been tested against every way to gain a level. In other games and
  versions, ROM hacks, the browser player or external emulators the run strip says that the hard cap isn't held there
  and why. Team cards show a calm “At cap – EXP held”. (The Day Care is not covered: a Pokémon left there can still
  grow past the cap – the level-cap warning still sees it.)
- **The game panel in a window of its own.** In the desktop app a new button at the top of the panel next to the game
  (“Open in a window”) opens the run overview in its own window: where you are and the level cap, the battle helper,
  your team or linked groups, the graveyard and the rules. Drag it to a second screen – souldew remembers where you put
  it and how big it was (unless that screen isn't connected any more). It updates live as you play: catches, deaths,
  battles, the level cap. While it's open the panel next to the game folds away so the game gets the room; close the
  window and the panel comes back as it was. The window closes by itself when you close the game, and it only shows
  the run – it never changes anything.
- **Black/White and Black 2/White 2 in French, Spanish, Italian, Japanese and Korean (#87).** These editions weren't
  in souldew's game list: no name, no cover, and a run of one was handled like a Diamond/Pearl game – places got
  wrong names (Route 1 showed as "Pokémon League"), items and legendaries those of the wrong generation. Now they're
  recognised like the English and German ones (Korean Black 2/White 2 without a cover), and a DS game souldew doesn't
  know is told apart by its game code. In these editions your team is also no longer mistaken for an opponent's party
  that a battle left behind in the game's memory.
- **Black/White and Black 2/White 2 in German, French and the other languages: a long battle stays a battle (#87).**
  After about a minute and a half of any battle, souldew took it to be over – the "not caught, mark the area?"
  question came up in the middle of the fight and the battle panel emptied. Now souldew recognises the battle itself in
  these editions too and follows it to its real end, however long you take.
- **Changing an encounter by hand no longer throws live tracking off (#91).** When you deleted a Pokémon live
  tracking had filed and entered it again under another route, it came back to the old route by itself on the next
  read and the new entry stayed “in your Box”; entering another Pokémon over a tracked one made souldew put the old
  one back (“… evolved into …”). Now what you change by hand stays: a Pokémon you take off its encounter waits in
  “From your game” until you assign it, the encounter you enter for it instead is linked to it, and the encounter
  window can move a team member from one route to another in one step. Next to “Live tracking” in the play view,
  a small button reads your team and PC from the game again and matches them with the run – what you entered by hand
  is kept.
- **A Pokémon you add by hand on the Route Board is found in your team (#92).** On the 3DS games (seen in Alpha
  Sapphire) and wherever the game names a place differently than your route, a catch entered by hand kept saying
  “in your Box” while the Pokémon was in your team. Now souldew links it when it's clearly that Pokémon – the only one
  of its evolution line, with nothing you entered (level, nickname, shiny) speaking against it – in every game with
  live tracking, Gen 1 and Gold/Silver included. When it's only likely, it waits in “From your game” with your route
  already chosen, and it's never added a second time. The encounter window also offers a Pokémon that has evolved
  since (a Pidgeotto for the Pidgey you entered).
- **Joining a partner's new attempt no longer leaves souldew stuck (#69).** When you pressed “Join” while your game
  was open, souldew closed the game and started it again right away – then “Your game is still running” and the old
  “Run failed” notice piled up on top of each other, the new run never opened, and nothing seemed to react. Now the
  game closes, you land on the new run's join page, and no other window pops up behind it. If souldew takes too long
  to answer, the window says so and you can simply try again; a window that runs into a problem closes with a short
  note instead of blocking the app.
- **3DS: level caps for X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon and Ultra Sun/Ultra Moon.** With the level cap rule
  on, the 3DS games showed no cap at all. Now X/Y and Omega Ruby/Alpha Sapphire show the ace level of the next gym
  leader (then the Elite Four) by the badges you have, read from your game. Sun/Moon and Ultra Sun/Ultra Moon have no
  badges: there the cap follows the island challenge – the next trial's totem or kahuna – counted by the trial
  Z-Crystals in your bag. The caps are the unmodified games' levels; in a randomized run that changed the trainers' or
  totems' levels, the cap's tooltip says so.
- **3DS on Windows PCs with an NVIDIA graphics card (#97, #98).** On some of these PCs the built-in 3DS player
  couldn't start the game with the graphics card and fell back to running it without one – far too slow to play, and
  it could stop after a while. The 3DS player now uses another kind of graphics memory when the usual kind fails on
  such a card, as the Azahar developers' bug report found works (not yet tested on an NVIDIA PC). And when a game still
  has to run without the graphics card, souldew now says so plainly – when it switches, when it runs slowly and when it
  stops – and leads you to the Azahar app for 3DS games (Settings › Games), which plays the same games with
  live tracking and can use the graphics card with OpenGL.
- **Boundless Black 2: live tracking, checked with the real game.** The hack gave itself a game code of its own, so
  souldew took it for an unknown game and read nothing. Now the library knows it as Boundless Black 2 (built on
  Black 2), and live tracking was played with the real v1.0.8 from a new game to Route 19: the starter and its moves,
  the rival battle, the places (Aspertia City, the Aspertia Gate, Route 19), wild Pokémon past Gen 5 (Skwovet, Pawmi)
  and regional forms (Galarian Zigzagoon, Paldean Wooper – their types from the game, shown under the species' name and
  picture), held items, abilities, and catches filed under Route 19. The hack's own level caps are shown (15 before
  Cheren up to 74 for the Champion). Bianca's catching demo on Route 19 isn't taken for a battle of yours. Not
  checked yet: catches sent to the PC (boxes 25–40 aren't read), places in Johto and Mega Evolution. The cheats, link
  trades and battles and raids are off for it. Randomizing: the new-run assistant now says by name that souldew's
  randomizer can't randomize a hack it doesn't know (Boundless Black 2, Unbound, Radical Red …) – the Nuzlocke or a
  regular SoulLink still works.
- **Sun/Moon and Ultra Sun/Ultra Moon: the battle helper follows your switches (#90).** In these games souldew only
  guessed who was out from HP changes, so a Pokémon sent in without taking a hit was missed and the helper showed the
  wrong one. Now souldew also reads the battle's own order of your Pokémon, which puts the one out first. Because we
  couldn't check it in these games ourselves yet, souldew only trusts it once it has seen the order change in a battle,
  and it goes back to guessing if the order ever contradicts what happens. Until then, tapping the right Pokémon in the
  helper still fixes it. (X/Y and Omega Ruby/Alpha Sapphire have followed switches since 3.0.2.)
- **"Music continues" in Black/White and Black 2/White 2 (English editions, #85).** Fast-forwarding mostly played the
  game's sped-up sound, because souldew couldn't tell which song was playing. Now it reads the song from the game –
  battle music included – and keeps it going at its normal speed and pitch from the game's own music, as in
  HeartGold/SoulSilver, even for a song you haven't heard yet. Diamond/Pearl/Platinum and the other languages behave
  as before.
- **Illusion no longer gives itself away (Zorua, Zoroark – Black/White, Black 2/White 2, #83).** The battle panel
  showed the real Pokémon while the game still showed its disguise. Now the panel shows the Pokémon it pretends to be
  until a hit breaks the disguise – and if it kills one of yours, the real one is recorded as the killer.
- **Sacred Gold, Storm Silver and other HeartGold/SoulSilver hacks: no more wrong level caps.** A run of any patched
  HeartGold or SoulSilver got the level caps of Definitive HeartGold – a different hack with other trainers. Now only
  the original games and Definitive HeartGold show caps (theirs); another hack on them shows no cap rather than a wrong
  one, and the route list stays. A Definitive HeartGold ROM you patched yourself and linked to it in the library now
  gets Definitive HeartGold's caps too (it had the original game's).
- **Light Platinum: the right level caps again.** Since 3.0.2 its first gym showed a level cap of 64 – souldew took
  the hack's post-game league for its badges. Now the caps follow the hack's own gym leaders (22 for the first gym up to
  64 for the eighth) and end with the champion the badges lead to (77), not the post-game one.
- **Omega Ruby/Alpha Sapphire: no more "Littleroot Town" on the place sign where you aren't.** It showed up in
  Seafloor Cavern and the Cave of Origin: when the game hasn't set the map souldew usually reads, that read as
  Littleroot Town. souldew now takes the place from the game's own save data then (the version without an update), or
  shows no place rather than a wrong one. (Not yet tried in those two caves themselves.)
- **DS screens side by side: the battle helper scrolls again (#99).** With the panel under the game, the battle
  helper was cut off after a few lines – the matchups and your team's check were out of reach, with nothing to
  scroll. Now every part of the panel scrolls on its own when it doesn't fit.
- **You're told when a game runs in the slower browser emulator (#84).** When the fast player couldn't start a DS,
  GBA or Game Boy game, souldew quietly switched to the browser emulator – the game ran, but fast-forward was much
  slower and nothing said why. Now a short note says so (the next start tries the fast player again), with “Save
  diagnostics” right there, and the diagnostics name the reason. If the fast player couldn't even be reached, the game
  used to stay black; now it starts in the browser emulator as well. And when the fast player isn't tried at all –
  switched off in Settings, or its files missing from the install (an antivirus can remove them) – “Save diagnostics”
  says that first too.
- **When the randomizer switch is greyed out, souldew says why (#78).** “This game can't be randomized” stood for
  several different things. Now the new-run assistant tells them apart: if checking the game took too long or ran out
  of memory (a busy or slower computer), it says so and offers “Check again”; if the randomizer can't read your copy of
  the game (a release or language it doesn't know, or a changed or damaged file), it says that. “Save diagnostics” now
  keeps the reason too.
- **Cheats: “Your bag wasn't found” says why, and finds the bag in more Game Boy Advance games (#94).** In Emerald
  and FireRed/LeafGreen, a version that keeps its save data in another place than the one souldew knows is now looked
  for in the game's memory – and only used when that place is certain, so nothing is ever written to the wrong spot.
  When the bag still can't be found, the details line of the message now names what didn't fit (as it already does for
  the Game Boy games since 3.0.2, which search for the bag themselves, Yellow included).

### Known issues

- Boundless Black 2: regional forms (Galarian Zigzagoon, Paldean Wooper …) show the base species' name and picture
  (their types are right), and catches sent to boxes 25–40 aren't read yet.
- The hard level cap holds only in the English Ruby, Sapphire and Emerald for now; other games and versions show why
  it isn't held there.
- Cheats in Crystal Legacy: finding the bag hasn't been checked in the running hack yet – if it says “Your bag wasn't
  found”, the details line in the message helps us fix it.
- Sun/Moon and Ultra Sun/Ultra Moon: the battle helper trusts the game's battle order only after it has seen it change
  once in a battle – until then, tap the right Pokémon in the helper if it shows the wrong one.

## 3.0.2

- **DS Union Room: you see each other again (Black/White, from your running games).** When two players linked their
  running DS games, each game showed the other's chat messages in the Union Room (“I've entered the Union Room”) but
  not the other player – nobody to talk to, no trade, no battle. Every souldew gave its DS games the same wireless
  address, and two consoles with one address can't see each other. Now every souldew has its own. A game that is still
  running with the old address (started before this update) starts from its last save for the link instead, once;
  restarting the game also does it. Both computers need this version for DS trades and battles.
- **3DS: catches show up again after you rearrange your team (Sun/Moon, Ultra Sun/Ultra Moon, X/Y, Omega Ruby/Alpha
  Sapphire – #79, #81, #37).** Once you moved a Pokémon to another spot in the in-game party menu, souldew kept showing
  your team in its old order, and the next Pokémon you caught never joined it: it was filed as missed after a minute,
  never counted, and adding it by hand didn't help – only saving, resetting and loading from the title screen fixed it
  for a while. souldew now reads your team in the order the game shows it, with every Pokémon in it.
- **Choose where souldew keeps its data (#38).** Everything – runs, saves, the library, settings – always lived on
  the system drive, and a big library or a few 3DS runs could fill a small C: drive with no way out. Now Settings ›
  Games › Storage moves it to any folder or drive: souldew checks the free space first, restarts, copies everything,
  checks every copy against its original and only then switches over – a move cut off by a crash or power cut goes on
  where it was, and until it's done your data stays where it was. The old copy is removed only when you say so – and
  then the whole old folder goes, on Linux too (only files of yours that souldew didn't copy stay). The new place
  survives updates and new shortcuts; if it's on a drive that isn't plugged in, souldew asks instead of starting
  empty. Storage also shows what takes how much space and empties the cache and deleted runs.
- **Randomized SoulLinks with both editions of a pair.** One of you on Black, the other on White – likewise Red/Blue,
  Gold/Silver, Ruby/Sapphire, FireRed/LeafGreen, Diamond/Pearl, HeartGold/SoulSilver, Black 2/White 2, X/Y and the
  other pairs. Until now a randomized run needed the host's very edition. Now the other edition joins too: it gets the
  host's randomizer settings in a world of its own, and the join says so in one line. Another release of the host's
  game (another language or revision) joins the same way. Trades and battles work as well – each computer builds the
  partner's game from its own copy of that edition; if that copy is missing, the link says which one to add. With “Same
  world for everyone” (the creation assistant now says what each choice means), and for ROM hacks and patches, everyone
  still needs the very same game. A partner on an older souldew is asked to update instead of getting a game that can't
  link. The spoilers of a partner on the other edition say their world is their own instead of showing your routes.
- **White 2: link battles count – for the record and for money.** White 2 could trade and battle over the link, but
  its battles never counted: no result in the log, no head-to-head record, and no wager could be set. Now they count
  as in Black 2 – also when one of you plays Black 2 and the other White 2. (English White 2; other languages still
  battle without a result, as before.)
- **3DS: the picture keeps coming when souldew's own connection to the game breaks (#77).** On a Windows PC with
  security software the 3DS game stayed black with “…”, or said “stopped” after a second while it was still running.
  Now souldew connects again by itself, switches to a slower but sturdier way when no picture arrives, and if nothing
  gets through it says what usually causes it (security software's web protection or HTTPS scanning) and what helps.
  “Save diagnostics” records how the connection ended.
- **DS games keep the right time after “Where you left off”.** Resuming put the DS clock back to the moment the game
  was saved – after a night, White 2 said 8 PM in the morning, and time-based evolutions and events came at the wrong
  hour. Now the DS clock always follows your computer's clock, also when you load a save state.
- **Set the game clock forward or back (DS games, Ruby/Sapphire/Emerald, Gold/Silver/Crystal).** The games always
  took your computer's time, so another season in Black/White 2, Pokémon that only appear at night or an event on a
  certain weekday meant waiting for it. Now the clock button in the play bar moves the game's clock by days and hours
  and reopens the game where you are; the clock keeps running from there, also after “Where you left off”, and “Back
  to computer time” undoes it. In a SoulLink the host sets it for everyone (it shows in the log), and trades and
  battles between you run on that same clock. FireRed, LeafGreen, Red, Blue and Yellow have no clock in the cartridge;
  3DS games keep the 3DS clock.
- **Level caps in randomized games with renamed trainer classes (#70).** With “Randomize trainer class names” on, a
  random route class could be called “Leader” – in a randomized FireRed the level cap then stayed at 5 for “Gym 1”
  even after the rival. Now souldew finds the gym leaders of FireRed, LeafGreen, Ruby, Sapphire, Emerald and Gen 3
  hacks by the badges their battles give, and Diamond, Pearl and Platinum by who they are in the game, whatever their
  class is called. The caps are right again (with the leader names your game shows); with renamed classes there is no
  cap after the last badge, because the Elite Four and the champion can't be told apart from other trainers then. A
  “gym leader” at level 5 found only by the class name is no longer used for a cap.
- **3DS on the keyboard: walk with the D-pad in X / Y and Omega Ruby / Alpha Sapphire (#69).** The arrow keys pressed
  the D-pad and tilted the Circle Pad all the way at the same time – made for Sun / Moon, which walk with the Circle
  Pad. In X / Y and Omega Ruby / Alpha Sapphire that meant running or roller skates all the time, never walking. Now the
  arrow keys press only the D-pad there, and still move the Circle Pad in Sun / Moon and Ultra Sun / Ultra Moon. The
  Circle Pad can also have keys of its own (Settings › Controls, “Circle Pad ↑ ↓ ← →”) – to run or skate in X / Y; then
  the arrow keys are only the D-pad in every game. Your own key settings stay as they were, the half-tilt key still
  sneaks, and controllers work as before.
- **A run copied to another computer keeps your progress (#58).** Which player you are in a run was only remembered by
  the app on that computer. Copy the run folder to a new computer and souldew guessed the first player – and showed
  another player's game, as if all progress was gone. Now your player is kept in the run folder too (each computer its
  own, so two computers sharing a folder don't mix up), and when souldew doesn't know it asks “Which player are you?” –
  with the player the other computer played as offered first – instead of guessing. (“Where you left off” is not part
  of the run folder yet: the game continues from your last in-game save there.)
- **No more false “dead pair still in the team” for a partner who isn't playing (#58).** The Live tab showed every
  player's last known team as their current one, however old it was – when a partner had stopped playing (or their
  tracking wasn't arriving), long-gone dead pairs stood “in the team” and each raised a red rule warning. Now these
  warnings only count teams that are being read right now, and a team that hasn't been read for a while says so in the
  Pairs and Teams views: “last seen 2 hours ago”.
- **3DS battle helper: the Pokémon that's out, and it follows switches (#90).** In X / Y and Omega Ruby / Alpha
  Sapphire the battle helper could show the wrong one of your team as “out” – its moves, what hits it, its type
  chart – and never followed a switch. souldew now reads which of your Pokémon was sent out last, so it follows a
  switch as it happens, also when you send one back in or send the next after one is knocked out. Checked in
  Pokémon Y (a trainer battle) and Omega Ruby (a wild battle). Where the game doesn't say it (Sun / Moon, Ultra Sun /
  Ultra Moon, and right after a knockout until you pick the next one), souldew follows whoever takes a hit – and when it
  isn't sure, you can tap the right one in “Your team against …” to mark it as out until the battle ends.
- **3DS: save your in-game save as a file (#66).** “Save my save file” was missing for 3DS games – there was no way to
  take your Sun, Moon or X/Y save to PKHeX. Now the run's Files menu and the library's “Save game file” give you a zip
  with the game's save folder: PKHeX opens the file “main” in it, Checkpoint takes the folder, and souldew's own
  “Import a save file …” takes the zip back as it is.
- **Play together: a Files menu with your save (#74).** The Play together board had no Files menu, so the save of a
  together game was only in the library. Now it has one, and every Files menu says when the game last saved and that
  the file holds your last in-game save – save in the game first to bring your newest progress along.
- **Link invites get through after the connection was rebuilt.** After sleep, a network change or Disconnect and
  Connect, the direct connection to a partner could look fine but carry nothing – an invite to trade or battle then
  ended with “didn't answer”. Invites, answers and goodbyes now also travel the backup way, and souldew notices a direct
  connection that has gone quiet instead of sending into it.
- **DS link: a game that has to start again from its save says so.** When two running DS games still share one
  wireless address (both running since before this update), the second one starts again from its last in-game save so
  the games can see each other in the Union Room. That player is now told what happened and what to do (Continue, back
  to the Union Room, and save before linking next time) – and the partner, that it takes a moment.
- **Partner window: sharp DS pictures and smoother video (#71).** Without a direct connection the partner window got
  a tiny picture of a DS game (both screens squeezed into 192×72) every 1.5 seconds, blown up to mush. Now DS pictures
  go out twice as sharp, live video comes at the game's own size with up to 30 pictures a second instead of 15, and
  pixels stay crisp when the window is bigger.
- **Big ROM hacks are tracked on slower PCs too (Unbound, Radical Red).** Before live tracking starts, souldew reads
  the game file once (its Pokémon, places, items and types). For a 32 MB hack that took a few seconds on a fast PC but
  could take minutes on a weak laptop while the game was running – and after 3 minutes souldew gave up and read the
  hack as plain FireRed: no team, no deaths counted, “Pallet Town” as the place. Now it only gives up when the reading
  stops making progress, the reading itself is about twice as fast, and once it worked the result is kept for the next
  start. While it is still reading, the game panel says so instead of showing a wrong place, and a hack is never read
  as the game it was built from.
- **Unbound / Radical Red: the right team after loading a save.** If souldew looked for your team in the moment the
  game was still loading the save, it could latch onto a leftover copy of a single Pokémon and keep reading that for
  the whole session – one Pokémon instead of six, no catches, no deaths, partners “in the box”. Now it checks the
  game's real team every few seconds and switches to it.
- **Catches entered by hand are linked to your game.** A “Caught” entered by hand in the Routes tab (in 3.0.0 always,
  later when the Pokémon wasn't waiting in “From your game” at that moment) had no link to the Pokémon in the game:
  on the Live tab it stood “unassigned” next to an empty slot, the game panel said “in the box” while it was in your
  team, and its death didn't count. Now souldew links it by itself as soon as it reads your game – when it is clear
  which Pokémon it is: the same species or evolution line, caught at that place (the starter: the only one of its
  line), and no other Pokémon fitting. If the game recorded the catch under another place than the one you entered it
  on (common in the 3DS games, #92), it is linked too when it can only be that Pokémon: the only one of its line in
  your game and the only one entered by hand, a level that fits, and a place the game recorded that already has its
  own encounter (or where your dupes clause wouldn't count it). Without the whole PC read (3DS), the level you entered
  must be the level the game says it was caught at – another one of its line could be waiting in a box.
- **Pokémon from later generations can be entered by hand.** The Pokémon list when entering an encounter only went
  up to the game's own generation – in a ROM hack with newer Pokémon (a Gen 5 hack with a Gen 6 starter, say) they
  couldn't be picked. Your game's Pokémon still come first; when your search also matches newer ones, “Show all
  Pokémon” at the end of the list opens all 1025.
- **Yellow, Gold, Silver and Crystal: a catch sent to the PC is tracked.** With a full team, a Pokémon you catch goes
  straight to the PC box – Red and Blue were tracked that way since 3.0.1, Yellow and Gen 2 weren't, so the catch
  never showed and its route stayed open. Now souldew reads the box chosen in Bill's PC in these games too and files
  the catch under its route (in Gen 2 from the game's battery save, which the game writes at once when it sends a
  Pokémon to the PC).
- **Game Boy games in the browser player now run on mGBA.** The browser player – the one souldew uses when the fast
  player is switched off or can't start a game – played Red, Blue, Yellow, Gold, Silver and Crystal on Gambatte, whose
  license doesn't allow shipping it together with the rest of that player. Now they run on mGBA, which already plays
  the GBA games there: the same picture, sound, speed, fast-forward and live tracking, and your in-game saves carry
  over as they are. New for Gold, Silver and Crystal: the game clock now travels with your save, so it keeps its time
  when you switch between the browser player and the fast player or move to another computer (the clock the old player
  kept is taken over the first time). Save states made with the old Game Boy player in the browser player stay in the
  list, but can't be loaded any more – your in-game save is unaffected.
- **Cheats in Yellow and Gen 2 ROM hacks: the bag is found (#94).** Rare Candies, balls and the other cheats said
  “Your bag wasn't found” in games whose bag isn't exactly where and as big as in the English retail games – Yellow
  Legacy keeps 59 items instead of 20, Crystal Legacy 84, so everything behind the bag moved. souldew now finds the
  bag by what lies around it (Gen 1: your money, your rival's name and your trainer ID, which has to be one of your
  team's; Gen 2: money, TMs, key items and Poké Balls) – first where it should be, then anywhere in the game's player
  memory – and writes only where exactly one place fits. If it still can't find it, the message's details line says
  why, for a report.
- **Games start faster, and the launch animation no longer freezes after you press Play.** On computers with several
  sound devices (USB audio, a webcam, Bluetooth headphones, virtual devices) the app stood still for one to several
  seconds right after Play while the computer's sound system woke up – the animation and the game itself waited for
  it. souldew now wakes it in the background when the app starts. And when a game starts slower than the animation,
  the lit screens wait a moment longer for it, so the last zoom into the game runs smoothly.
- **Cheats: money and Battle Points for the 3DS games (#53).** The cheats menu had no money for Sun/Moon, Ultra
  Sun/Ultra Moon, X/Y and Omega Ruby/Alpha Sapphire. Now it adds money there too – up to ₽9,999,999, the most these
  games hold – and Battle Points (up to 9,999) in Sun/Moon, Ultra Sun/Ultra Moon and Omega Ruby/Alpha Sapphire. Save
  in the game to keep them. For now this works in the games without an update installed; with an update the menu says
  so instead of guessing. The run's rules have a new “Battle Points (3DS)” switch next to “Money”.
- **Sun/Moon and Ultra Sun/Ultra Moon: gifting the last one of an item works.** Giving away the last one of an item –
  any single item from the Items pocket, like a Nugget or an evolution stone – failed every time after your partner
  accepted, with “The game's memory couldn't be changed – nothing was given.” (nothing was lost: the item stayed in
  your bag). souldew moved the rest of the pocket up in one go, more than the 3DS emulator takes at once. Now the
  slot is emptied the way the game does it itself, and an item given back lands in its old slot again. X/Y and Omega
  Ruby/Alpha Sapphire move the pocket up in pieces the emulator takes.
- **Clearer reasons when a gift fails**, and diagnostics record the exact answer of the game's memory for every gift.
- **3DS without Vulkan: souldew says why (#72).** On a PC whose graphics driver has no Vulkan (an old or generic
  driver, or one from Windows Update only), 3DS games opened in Azahar without a word – or not at all – and it looked
  like the game file was broken. Now souldew tells you: install the latest driver for your graphics card from NVIDIA,
  AMD or Intel; until then the game plays in Azahar. “Save diagnostics” notes it too.
- **Play together with DS games in other languages: “See each other” says no, and why.** Seeing each other walk
  around needs the English (US) version of Platinum or HeartGold/SoulSilver for now – the chips for a pair of, say,
  French Platinums said “See each other” anyway. Now they say it needs the English (US) version; trading and battling
  in the Union Room work in every language.
- **Intel Macs get updates straight from souldew.** The Intel version (since 3.0.1 on the download page) is now part of
  the update feed, so an Intel Mac updates itself like every other computer – never with the Apple Silicon download.
- **3DS: a plainer note for an encrypted game file.** It now just says that souldew and Azahar play decrypted copies
  of your own games (.3ds, .cci or .cxi) and that souldew doesn't decrypt anything.
- **“Save diagnostics” knows more about the game file.** The session entry now has the game file's fingerprint (SHA-1)
  and whether “where you left off” was loaded – a modified game file or a frozen moment that keeps coming back shows
  up right away.
- **Diagnostics show the game file reading** – how long it took and why it failed, if it did.
- **At start, “Find a partner” no longer asks you to sign in for a moment** while your saved sign-in is still being read.

## 3.0.1

- **DS trades and battles: no more black screen for one of you.** When two players linked their running DS games
  (Gen 4 and 5) – “Trade” or “Battle” on the board, in the Union Room or anywhere else – the game of the player who
  had been playing longer (or used fast-forward more) went black right away and could stay black for minutes, with
  nothing said, until “Leave link”. The linked consoles were lined up by how
  long each had been switched on, so the older one waited for the younger one to catch up. Now every console's clock
  starts together when the link starts, and both games play on at once. Tested with Diamond and Pearl linked from
  games running for very different times, from inside the Union Room, through a whole trade.
- **The Union Room at full speed.** While the linked DS games talked to each other (the whole time in the Union
  Room), they ran at half speed and quick button presses could get lost. Now they run at the speed the computer
  manages, up to normal speed, and every press counts.
- **Already standing in the Union Room when you link? You now see each other.** A game that was in the Union Room
  (or anywhere its wireless was on) when the link started never heard the others until it walked out and back in.
- **Mixed versions say so.** A DS link with a partner who still has souldew 3.0.0 doesn't start; both of you are told
  to update.
- **A link that stands still always says so.** If a link stops moving for a minute – the games no longer hear
  each other – or one of the linked games stops running, both of you get a message, the link ends and each game goes
  on from where it was; “Leave link” still works at any time.
- **Diagnostics include the link.** “Save diagnostics” now records the link session too – when it started, from which
  games, the connection, every console's frames, the buttons sent and received, waits and how it ended – so a report
  about a trade or battle shows where it went wrong.
- **Try souldew+ free for 7 days.** The souldew+ page offers it once per Discord account (if it's at least 30 days old
  and never had souldew+ or Legend): no payment details, nothing renews, nothing to cancel. While it runs, the page and
  Settings › Account show “Trial · ends …” and how to keep it on Buy Me a Coffee; when it ends, souldew goes back to
  its free looks and your picks wait for you – exactly like an ended membership. Once it's used, the offer is gone.
- **No partner yet? Find one on the souldew Discord.** When you set up a SoulLink without a souldew friend in the other
  seats, and on the Friends page while you have no friends there yet, a small link opens the partner finder: game,
  how many partners, language and time zone, when you play and rules – prefilled where souldew knows them. “Post on
  Discord” puts it in #find-a-partner under your Discord name, with the same “I'm in” button and private group thread
  as the bot's own form, and opens it. Signed out, the link offers the sign-in instead.
- **Your souldew+ tier on Discord follows your account.** Once a membership is on your souldew account, the matching
  role – 💧 Supporter, 🔗 souldew+ (also during the trial and with the Lifetime role) or 🏆 Legend – comes on the souldew
  Discord by itself within about 10 minutes, and goes again when the tier does.
- **A daily anonymous usage count**, under the same switch as “playing now” (Settings › Online): once a day souldew
  tells the team that it was used – version, system, processor, the week of first use and on how many recent days it
  ran, with a random value that's new every day. No id for you or your computer. What exactly is sent:
  [docs/PRIVACY.md](docs/PRIVACY.md#daily-usage-count).
- **Blaze Black 2 Redux with the randomizer: no more black screen in the intro.** The Classic preset's "National
  Pokédex from the start" works by rewriting Black 2's intro – in a ROM hack with an intro of its own that broke the
  game: it kept running, but stayed black before you could pick your name (#43). Not "Every Pokémon can learn every
  HM", as it first looked. The randomizer now checks every place it would change in a Gen 5 game: what a ROM hack
  changed there isn't offered for it (greyed out, with the reason) – in Blaze Black 2 Redux "National Pokédex from
  the start" and "Fastest text" go, and the starters stay the hack's own, since they sit in that same intro. Tested
  with Blaze Black 2 Redux 1.4.1 and three seeds of the Classic preset, from the intro into the player's room.
- **No "Save file unreadable" at the start of a new game.** A DS game prepares its save while the intro plays; souldew
  read that, found no save in it yet and said "Save file unreadable – save once in the game first". A save that was
  readable and isn't any more still says so.
- **A ROM hack whose patch doesn't fit your copy of the game says so** in the new-run assistant, instead of failing
  without a reason.
- **Playing a 3DS game no longer fills up your Windows drive.** The built-in 3DS player sent its picture and sound to
  souldew's window as one endless download. Antivirus programs that check web traffic (a "web shield") kept all of it
  in `C:\Windows\Temp` until the game was closed – about 25 MB a second, tens of gigabytes in an evening (#38). The
  3DS player and the fast player now send it over a connection those programs don't hold on to. Measured on the same
  game before and after: the same pictures a second and the same smoothness.
- **Quitting souldew keeps "where you left off".** Closing the whole app while a game runs – the window's close button,
  ⌘Q or Alt+F4, or a restart for an update – now keeps the moment you were at and your latest save, as "Close game"
  already did. Next time the game picks up right there.
- **"Java crashes on this Mac" instead of "Java wasn't found".** On macOS 27 with System Integrity Protection turned
  off, Java can't start on Apple Silicon – the Java that comes with souldew and any other (#40). souldew said Java was
  missing, and reinstalling Java didn't help. Now it says what's going on: turn System Integrity Protection back on,
  then try again. Checking for Java also waits longer the very first time (macOS checks a new program first) and tries
  once more, and "Save diagnostics" lists every Java souldew tried and how it ended.
- **Your account shows "Loading …" at the start** while souldew reads your saved sign-in, instead of "Sign in" for a
  moment – in the sidebar, Settings › Account, Friends, your profile and souldew+.
- **The Mac app is signed and notarized by Apple.** It opens like any other app – no more "Open Anyway" in System
  Settings. Signed in, macOS asked for your keychain password after every update; this update may ask one last time,
  later ones won't.
- **Cheats in Sun/Moon and Ultra Sun/Ultra Moon no longer stop after you give an item away.** When the last one of an
  item leaves the bag (given to a Pokémon to hold, used up), these games can keep its id in the slot with a count of 0.
  souldew took that for a sign it wasn't looking at the bag and said "souldew didn't find your
  bag in the game's memory" for every cheat (#45).
- **A beaten trainer's team is never taken for yours any more** (#89). In HeartGold and SoulSilver, Platinum, Diamond and
  Pearl in languages other than English, souldew finds your team by searching the game's memory. After a trainer
  battle it could settle on the trainer's party left behind there, with every Pokémon of it at 0 HP, and say your
  team was wiped and the Nuzlocke over. Now it takes only the team that belongs to your trainer in the game's save data.
  And whatever game: a team with none of your Pokémon in it is held back until it has stood for a while outside a
  battle (the game never swaps the whole team at once). A team where every Pokémon is down never comes in that way, so a
  wrong read can't end a run.
- **X/Y and Omega Ruby/Alpha Sapphire: souldew looks for your team when it isn't where it expects it** (ticket #37,
  #82). souldew reads the team of these games at a fixed place per update, and for some players the team wasn't there
  (no team at all for minutes) or a new catch never showed up, until they saved, reset and loaded the game again. Now,
  when no team turns up for a while in the game, and once a while after the team was first read, souldew searches the
  game's memory for its team and reads it there too; when that place gets a new Pokémon the old one doesn't show,
  souldew moves over. "Save diagnostics" notes the search and where it found the team.
- **Red and Blue: a catch that goes to the PC counts** (#83). With six Pokémon in your team, the game sends a catch to
  the PC box, and souldew only read the team, so the catch was never filed for its area. souldew now also reads the
  box you have chosen in the PC: a Pokémon that lands there right after a wild battle is filed under the place you are,
  like one that joins the team.
- **3DS: "Wild … not caught" no longer comes while you name your catch.** X/Y and the other 3DS games put a catch
  into your team only after the Pokédex entry and the nickname screen, and souldew asked after 10 seconds. It now waits
  a minute on the 3DS. And when you did press "Mark as spent" and that Pokémon turns up in your team within a few
  minutes after all, souldew files it as the area's catch instead of keeping the area spent.
- **A catch you enter by hand is linked to the Pokémon in your game** (ticket #37). Entering "Caught" on the board
  left live tracking without a link to the Pokémon in the game: it only said "in box", and its level, HP and death
  never came. Now the dialog shows the Pokémon of that species waiting in "From your game" (or in your team without an
  area) and links it: the only one by itself, one of several by your pick, or none with "Don't link".
- **DS games in other languages say what they can't do yet.** Showing partners in your game, raids and battling for
  money read the game's memory at places known for the English (US) versions of Platinum and HeartGold/SoulSilver.
  In other languages these were simply missing (two players with a French Platinum didn't see each other, with no word
  why). Now the play view says that showing partners needs the English version, a raid says "not in this version of
  the game yet" (it said "not in this ROM hack"), and the Battle button says battles go without a wager. Trading and
  battling in the Union Room work in every language.
- **“Assign” and “Ignore” in the Live tab's inbox no longer empty it for a moment.** Using either briefly cleared every
  waiting Pokémon until the next live update brought them back.

## 3.0.0

souldew 3.0 brings multiplayer: the players of a run trade Pokémon and battle each other the way the games meant it –
in the Cable Club, the Colosseum and the Union Room – and in the Game Boy and Game Boy Advance games (Gen 1 to 3),
Platinum and HeartGold/SoulSilver your partners walk around in your game.
Plus a new play view that gives the game the room it deserves.

- **Trade and battle with your partners – Gen 1 to Gen 5, no restart.** On the board, each partner's card has Trade
  and Battle; your partner gets the invite, presses Join, and both games go into the link right from where you are –
  in the middle of a route, a text box, a menu. No reboot, no title screen: walk to the Cable Club (Gen 1–3) or the
  Union Room (Gen 4 and 5), trade or battle as on real hardware, press “Leave link”, and each game goes on alone from
  where the link left it. Every player's computer runs all linked consoles in lockstep and only the buttons travel, so
  it feels like a cable even between two homes; when no direct connection can be made, it goes through a relay server.
  Tested end to end with Red, Crystal with Silver (cartridge clock included), Emerald with Sapphire, Platinum, Diamond
  with Pearl, HeartGold with SoulSilver, and Black with Black, White and Black 2; different games of a generation link
  too, and a Game Boy game with a Game Boy Color game (Red or Blue with Yellow) – souldew finds your partner's game in
  your library or lets you pick it, checked byte for byte.
- **Up to four players where the game has it:** the Gen 3 Multi Battle (two against two) and the Gen 4 Union Room,
  where all four of you see each other and trade in pairs. “Link all of us” on the board starts it.
- **Who's linked shows on the board.** In a run of three or four, while two players trade or battle, the others see
  “In a link with Tim” on both players' cards – Trade and Battle are greyed out with that as the reason, “Link all of
  us” leaves them out, and the Shared World menu says the same. It's gone as soon as the link ends.
- **Made to be safe for your run.** A trade goes into the run's log. Before the link souldew keeps your save, for the
  whole session; if the linked games ever fall out of step, both go back to exactly where they were before the link –
  also for a player who reloaded and rejoined – and the session's last save is kept next to it. In the Game Boy and
  GBA games a player whose game dropped out can rejoin while the others wait, or press “Leave it”: the others' games
  go on alone right away, and a battle that was on counts as no result. Nothing a link session shows counts for the
  run – a battle there never files a death. The run's rules decide whether trades and link battles are allowed.
- **Battle for money, and keep score.** A challenge can be for in-game money: pick single or double battle (two
  against two with four Game Boy Advances), set a wager up to what you have, and your partner sees it in the invite –
  joining for less if they have less. When the battle is over, every player's souldew reads the result from the games
  themselves, the results are compared, and only one your own souldew read and everybody agrees with counts – nobody
  can claim a result your game didn't see. The log says “Sam won a link battle against Tim”, the loser's game pays
  the winner's as soon as both stand in the overworld again (read back from the game, saved with your next in-game
  save – once, even after a reset), and the board keeps the record between you: “Sam 3 : 1 Tim”.
  Games out of step, a game that dropped out of the link or a result that isn't clear: nobody pays. The host decides
  whether wagers are allowed and the highest wager. Results and wagers count in Red, Blue, Yellow, Gold, Silver,
  Crystal, Ruby, Sapphire, Emerald, FireRed, LeafGreen, Diamond, Pearl, Platinum, HeartGold, SoulSilver, Black, White
  and Black 2 – only in the English games, plus the German Ruby, Sapphire, FireRed and LeafGreen (Rubin, Saphir,
  Feuerrote, Blattgrüne). In every other language, in German Emerald (Smaragd) and in White 2 you can still battle,
  but the result isn't counted and nobody pays. Stream tools get a `link-battle` event.
- **Leaving the link inside a link room can't hurt your run.** A game that's still in the Trade Center or the
  Colosseum when the link ends goes on alone in its link mode – Gold, Silver and Crystal even start the next battle
  against the partner's team they already received. souldew counts nothing of it (no deaths, no catches, no team
  changes) until you walk out or start the game again. The result card says “₽2,000 to pay …” until the money has
  really left your game – in the Gen 1 Colosseum, which has no way out, that's after you switch the game off and on
  and press Continue.
- **Gen 5 links too: Black, White, Black 2 and White 2.** Meet in the Union Room – upstairs in the Pokémon Center,
  the left counter, open once you have the C-Gear – and trade, battle or swap Trainer Cards as on real hardware, from
  where you are in your game. A trade goes into the log (“traded Lillipup for Patrat with Tim”) and a battle's result
  and wager count as in the other games. White 2 links and trades too, but it hasn't been tested end to end in
  souldew: its link battles count for neither results nor wagers. The C-Gear's infrared features don't link: the
  emulator has no infrared.
- **The “You are here” sign knows the link rooms** of Diamond, Pearl, Platinum, HeartGold, SoulSilver, Black, White
  and Black 2 – the Union Room and the Colosseums.
- **Raids: one trainer, all of you, one shared health bar.** On the board's log, “Raid” asks your partners; they
  press Join, a short countdown runs, and the next trainer battle each of you walks into is the raid. Every hit in
  anybody's game comes off one shared HP pool – as a share of each game's HP, so randomized games with other Pokémon
  work too – and souldew puts the pool into everybody's game while it waits for your move: the opponent's HP bar
  slides there the game's own way. The trainer is beaten when the pool is empty, in everyone's game at once (the
  Pokémon that is out keeps 1 HP until your next hit, so the game knocks it out itself). A Pokémon of the trainer's
  that went down in one game never comes out in the others. Your own team fights normally; whoever's team goes
  down is out and watches the others in the raid panel and the partner screens. The raid panel in the play view
  shows the pool per opponent Pokémon and everybody's team; afterwards the result – won or lost, who did the most
  damage, who's still standing, the time – and one line in the log (“Sam, Tim & Lena won a raid together
  (1:38 · most damage: Tim)”). Works in Red, Blue, Crystal, FireRed, LeafGreen, Emerald, Platinum, HeartGold and
  Black 2 (English), in any ordinary trainer battle – Steven at your side included, but not in Emerald's Battle
  Frontier and Battle Pyramid or the Trainer Tower of FireRed and LeafGreen. Not in the 3DS games or in ROM hacks that
  keep their memory elsewhere than the original game, and the app says why for every other game.
- **Two new host rules:** “Raids” (on by default) and “Deaths in a raid count” (on: a raid is a real battle). With it
  off, Pokémon that go down in a raid don't count – they stand on the board until you heal them. Stream tools get a
  `raid` event with who took part, won or lost, the MVP, the survivors and the time.
- **Play together: your own game with friends, no challenge.** Next to SoulLink and Nuzlocke there's a third way to
  play: “Play together” in the SoulLink section, or on a game in your library. Everyone plays their normal game with
  its own save – what you do together is there when you play the game alone from the library, and the other way round.
  Invite friends with the code or as souldew friends; each of them picks a game of their own, the same as yours or
  another one (Emerald, Sapphire and FireRed in one group is fine). Then it's everything multiplayer has – trades and
  battles in the link rooms (wagers too, if the host allows them), seeing each other walk around, emotes,
  rock-paper-scissors, watching each other's battles, gifts, “Come to me” and raids – and nothing of a challenge: no
  encounter rules, no deaths, no level caps, no run that can fail, no log full of catches. The board shows every
  player's game and team and who can trade, battle or see whom (the same generation links; seeing each other needs
  games with the same maps). The host decides what's allowed, cheats included. It doesn't earn trophies – those are
  for challenge runs. Needs souldew 3.0 on every computer; a friend on 2.8 is told to update when they open the
  invite.
- **Cloned Pokémon no longer stop live tracking.** A cloning glitch (Gen 1–4) leaves the same Pokémon twice in your
  team. souldew took that for a misread and showed no team at all. Now they're two Pokémon: the one you caught keeps
  its place in the run, the clone comes in like any other new Pokémon (the inbox asks what it is), and a Pokémon going
  down or being traded only ever counts for that one – also after you reorder the team. A swap in the party menu,
  or another Pokémon read under the same number, is still never taken for a clone. A trade that leaves a clone in
  a team (getting back a Pokémon you already have a copy of) is logged too.
- **Shared World: your partners walk in your game** (Gen 3). In a SoulLink of two to four players, partners on the
  same map appear in your own game, with their trainer sprite from your ROM and a name tag in their colour – walking,
  running, biking, surfing, coming and going between maps. Walk up to one and press A: Trade, Battle (straight into
  the link) or Wave – the wave shows on every player's screen. Like you, they walk behind trees, plants and counters,
  and they never cover the game's text boxes or the place name. It is drawn over your game; nothing is written into
  it. One switch in the play view, “Show partners in my game”, turns it off per run. Tested in Ruby, Sapphire,
  Emerald, FireRed and LeafGreen – English and German (Rubin, Saphir, Smaragd, Feuerrote, Blattgrüne) – with up to
  four players.
- **Your Pokémon walks with you – and your partners' with them** (Shared World, Gen 3). Every player is followed by
  the first Pokémon of their team that can fight, one step behind on their path: round corners, out of doors after
  them, behind trees like everyone else, gone while they surf. The games have no walking Pokémon, so it's the
  Pokémon's own party icon from your ROM, stepping along with its two frames (a shiny one sparkles now and then);
  randomized games show the right one too. “Show my Pokémon following me” in the play view switches yours off on this
  computer – your partners see it either way. It walks through people and doors like the partners do: the game
  doesn't know it's there.
- **Shared World in 3D: Platinum, HeartGold and SoulSilver.** Your partners walk in the DS field too – with their
  own trainer sprite from your ROM, standing on the ground of the 3D map wherever the camera looks: indoors, outdoors,
  while it eases after you, smaller further away like everything the game draws. souldew uses the game's own camera,
  so they stay on their tile to the pixel while you both walk. In HeartGold and SoulSilver they're lit like the field –
  a blue evening, a dark cave – and their Pokémon walks behind them as the game's own follower does; in Platinum it's
  the party icon. Names, Trade/Battle/Wave with A, the emotes and rock-paper-scissors work as in Gen 3. They walk
  behind houses, trees, counters, plants and people exactly like the game's own figures: souldew's DS emulator hands
  over the depth of the 3D picture, pixel for pixel. Surfing partners sit without their Pokémon.
- **Shared World on the Game Boy: Red, Blue, Yellow, Gold, Silver and Crystal.** Your partners walk in your Gen 1 and
  Gen 2 games too – with their trainer sprite from your ROM, their name tag and the Pokémon at the front of their team
  following them (its party icon from your ROM: Gen 2 in the Pokémon's own colours, a shiny one in its shiny ones; Gen
  1 the game's own icon), across the edge to the next map, and the A menu with Trade, Battle, Wave,
  rock-paper-scissors and the emotes. They look like the game's own people: on the original Game Boy in its greens, in
  a Game Boy Color's colours, in Yellow's – and the tall grass covers their legs exactly where it covers yours. Red,
  Blue and Yellow meet each other, so do Gold, Silver and Crystal. In Yellow, Pikachu already walks behind you: your
  partners see Pikachu follow you, and souldew adds no second one.
- **Partners next door:** a partner on a map connected to yours (the route beyond the town's edge) shows across the
  edge and walks over it smoothly.
- **Rock-paper-scissors with your partners, fair and square.** Walk up to a partner and press A, click their name tag
  or the hand on their tile, or use “Rock-paper-scissors” in the board's log – that last one works in every game,
  with or without Shared World. Both pick within 10 seconds; souldew only swaps the hands once both have picked (each
  side first sends a sealed fingerprint of its hand), so nobody can wait and counter, a changed hand is refused and
  walking away after seeing the other hand counts as a loss. In the game the hands pop up over both heads, everywhere
  else in a small card; the log says “Sam beat Tim at rock-paper-scissors”. A draw is played again; best of 3 from
  the board.
- **More bubbles next to Wave:** a heart, “!”, “?” and “GG”, from the same A menu – small pixel art over your head on
  every screen that sees you. A few in a row, then one every few seconds, so nobody floods the screen.
- **See when a partner is in a battle – and watch it.** Their card on the board says “In a battle – wild Zigzagoon”
  in every game, and in Shared World they stay where the battle began with a small ⚔ over their head. “Watch” (their
  card, their name tag, or walk up and press A) opens their game live in a window, with the battle under it: their
  Pokémon and its HP and moves, the opponent and its HP – read by live tracking, so it shows even when there's no
  picture.
- **Catches and deaths show in the world** (Shared World). When a partner catches a Pokémon, its icon pops up over
  their head for a moment; when a partner's Pokémon dies, a small tombstone stands where the battle began, on that map,
  for everyone, for five minutes. Only what the run records – nothing is made up.
- **Give your partner an item.** “Give item” in the A menu (or on their card on the board while your game runs) lets
  you pick from your bag; your partner accepts, and it leaves your game and arrives in theirs – checked on both sides,
  never in part, never twice, and back in your bag if their game can't take it; between 3DS games a gift from the
  Medicine pocket arrives safely too. Only while you walk around – not in a battle or a link (in the Game Boy and
  Gen 3 games not with a menu or a text open either). Key items, TMs/HMs and the Master Ball stay with you. The log says
  “Sam gave Tim a gift: 3 × Potion”; the host's new rule “Gifts between us” (on by default) switches it off for a
  stricter run. Works in the games whose bag souldew knows – the same as the cheats'.
- **“Come to me”.** One button in the play view marks where you are for all your partners: in their game an arrow at
  the edge of the picture points to you when they're on the same map or next door, otherwise their board says “Sam
  is at Route 110 – come here”. It clears when they arrive, or after a few minutes.
- **Trades and battles are the host's call, like every rule.** “Trades between us”, “Battles between us” and “Losing a
  link battle counts as deaths” are set by the host – already in the new-run wizard for the games that link, later in
  the board's Rules – and every change goes to the log; the others see them read-only.
- **German Emerald (Smaragd) is read live.** souldew showed nothing for it so far: its memory was taken to be laid out
  differently from the English game's. It isn't – every address souldew reads is the same – so the team, the place,
  battles, level caps and badges, the bag (the Poké Ball rule, Rare Candies, Max Repels) and Shared World now work in
  Smaragd as they do in Emerald. Link battle results and wagers don't count in Smaragd.
- **FireRed and LeafGreen: the “Previously on your quest…” replay after loading** no longer shows (or sends) where you
  walked last time as if you were there.
- **souldew engine (beta)** – Settings › Play. One player of souldew's own for DS, GBA and Game Boy, on the
  same emulators as the fast player: a trade or battle simply brings your partners' consoles into your running game,
  and when the link ends they leave it again – nothing restarts, not even for a moment's handover. Speed steps, Max,
  save states (the fast player's – they work in both), cheats, live sync, the turbo music, the steady fast-forward sound
  of 2.8.2 and Shared World as you know them. Off by default while it is in beta; the fast player stays as it is.
- **A new play view: the game big, everything else in one dock beside it.** The sidebar folds away while you play
  (its button at the top left, the window's left edge or ⌘B / Ctrl+B bring it back – a note says so the first time)
  and the game gets the room. Title, place and level cap, the battle helper, the link with your partners, your team or
  the linked groups and the partners' games now sit in one dock that goes where the picture leaves room: right of tall
  pictures (Game Boy, GBA, DS and 3DS screens on top of each other), under wide ones (DS and 3DS side by side, 3DS
  large) – whichever side gives the bigger picture, decided again when the window, the screen layout or fullscreen
  changes. With room to spare next to a tall picture the dock widens and the partners' games get a column of their
  own. Nothing covers the game and nothing hides by itself; fold the dock to a slim strip with its button or ⌘I /
  Ctrl+I (remembered) – the strip still shows a battle, the level cap, the link and who is online, and an invite still
  shows over the game. At 1440×900 a GBA picture is about 3.6× bigger than before, DS / 3DS screens side by side about
  6×, and the game bar always stays on one row.
- **Something happened? A card over the top of the game says so** – a group died, a catch (yours, or the one that
  links a group), the level cap reached, a battle starting while the dock is folded. It leaves by itself (not while
  the pointer is on it), never takes the keyboard, and “Show” opens the dock at that place.
- **Every partner's game at once, in windows you can move.** In a run with three or four players each partner's game
  is a tile in the dock, live (two players: the one partner). Any tile opens in a window of its own: drag it by its
  header, resize it from the corner (the picture keeps its shape), it snaps lightly to the edges and to the other
  windows, never leaves the play area and never covers the game bar; “Back to the panel” docks it again. Which partner
  is in a window, where and how big is remembered per run on this computer. Each partner sends video over a direct
  link (several videos at once work) or small stills over the relay; with three watchers the video bitrate per watcher
  goes down so the upload stays about the same. Tiles and windows never take the keyboard or the controller from the
  game. On the folded strip partners whose names start alike get two letters (“Mi”, “Ma”).
- **A paused partner stays in the picture.** When a partner opens Shared World's A menu, plays rock-paper-scissors
  or pauses, their tile keeps showing their game, standing still and marked “paused”, and their video goes on without
  a restart. While a picture is only late (a new video starting, a switch to stills, a partner on an older
  version) the tile keeps the last good frame instead of a black box, dimmed under the message when the picture
  stopped. The video keeps every game pixel sharp under load and drops frames instead.
- **The linked groups along the bottom dock are a tracker table:** the players as rows, every group of the run as a
  column in the game's order – alive, waiting, dead or failed at a glance, each player's Pokémon in the player's
  colour, a link line through the column, the group of the place you are at (or the latest encounter) marked and
  scrolled into view. The right dock keeps the pair / group view. “This computer runs the game at only …” is now a
  small chip in the dock (details on a click), and four players' names no longer squeeze the live status line.
- **Sharper pixels at any size.** All three players (the fast player, the 3DS player and the browser emulator) blow
  each game pixel up by a whole number with hard edges and only smooth the last bit to the frame – no more uneven
  rows of pixels at odd sizes. Settings › Play › “Whole pixels only” snaps to exact multiples instead, when that
  costs at most about 15 % of the picture. Touch on the DS and 3DS bottom screen lands on the same spot in every
  layout and size; the 3DS menu's “Smooth picture” still smooths everything.
- **Import a save file – and take yours elsewhere** (thanks to a player on Discord). In the library, open a game ›
  “Import a save file …”; in a run, the board's Files menu. It takes .sav and .srm files from other emulators, flash
  carts and cartridge dumps (Checkpoint, JKSM), DeSmuME's .dsv (its footer comes off), Game Boy saves with either
  clock footer and mGBA's clock record, and a zip with one save in it. The size is checked per system, and for the
  Pokémon games souldew tells whether it is a save of that game at all (Gen 1–5: the save's own checksums and
  signatures) – a save of another game gets a warning you can go past. The save it replaces is always backed up first
  (the one from before your first import is kept however many files you try), Undo puts it back, and nothing is
  written while the game runs. In a run it is a big change and asks first: it goes into the log for everyone, a
  SoulLink needs the host's new rule “Allow importing a save file”, and what the save brings along doesn't count – its
  Pokémon are set aside, its badges are no news, and the run earns no trophies for winning or level records. 3DS: a
  Checkpoint or JKSM backup (the folder or a zip) goes into souldew's own 3DS player once the game has saved there.
  “Save game file” stays a plain .sav that other emulators and flash carts read.
- **Pokémon Quetzal is read live** (thanks to a player on Discord). The hack keeps Emerald's game code, so souldew used
  to take it for Emerald: “Pokémon Emerald Version”, no team, and the randomizer's check ending in “unreadable”. Now
  it is recognised by its header – the library files it under Pokémon Quetzal, every version of it – and read with its
  own memory layout: your team with its own Pokémon (from Sprigatito to the hack's own, named as the game names them),
  HP, status and held items, the place from the game's own names, battles with the opponent's HP, catches filed under
  their area and deaths. Checked in a new game from Oak's lab to the first catch on Route 1. What isn't safe for the
  hack is off and says so: the cheats, souldew's randomizer (the hack has one of its own – the new-run wizard points
  you there), link trades and battles, Shared World and raids. Its PC boxes and level caps aren't read.
- **Interface size, for big screens** (thanks to a player on Discord). Settings › General › “Interface size” draws
  souldew's own interface at 80 to 175 % – the sidebar, the dock, the board, partner windows, menus, toasts and the
  names and menus over the game – sharp at every size, because it is laid out again rather than stretched. ⌘+ / ⌘− /
  ⌘0 (Ctrl on Windows and Linux) and the new View menu change it anywhere; while a game fills the window, its own
  shortcuts on those keys go first, so ⌘+ / ⌘− stay the game speed there as before. The game picture isn't scaled: it
  keeps filling the room it has, pixel-sharp. A window too small for the size you picked shows the biggest one that
  fits and grows back when you make it larger. On a large screen at 100 % (4K, or 1440p without the system's own
  scaling) souldew asks once: “The interface looks small on this screen – make it bigger?”. The size is kept per
  computer, not per account; the stream overlays keep their own size in OBS.
- **When the 3DS resolution holds back fast-forward, the play view says so.** At 2× or 3× some graphics cards fall
  well short of the fast-forward speed you picked (a player's 4× reached only 1.1–3.3× at 3×, with gaps in the
  sound). When fast-forward stays below 70 % of it for about 10 seconds, a small note in the dock says how fast it
  really runs and opens Settings › Play › 3DS resolution – once per start of souldew, with “Don't show again” and a
  switch next to the resolution to bring it back. souldew never lowers the resolution by itself.
- **The 3DS team keeps up with your game** (thanks to a player on Discord). X/Y and Omega Ruby/Alpha Sapphire keep the
  team in a different place for version 1.0 and for the latest update, and souldew stuck with the first place it
  found a team for the whole session. Now it looks at the version of the update the game started with first, and keeps
  checking: when the team it reads stands still while the other place changes, or stops being a team for a few
  seconds, souldew moves over – and "Save diagnostics" notes the move.
- **One cheats menu: Poké Balls, healing items and money** (thanks to a player on Discord). The cheats button in the
  play view's dock now opens one menu instead of single buttons: pick how many (×1, ×10, ×99), then Rare Candy, Max
  Repel, Master Ball, Ultra Ball, Poké Ball, Full Restore, Revive or Max Revive – each goes into its own pocket of the
  bag – or add money: +₽1,000, +₽10,000, +₽100,000 or Max (₽999,999). souldew asks first, writes into the game's
  memory and reads it back; a full pocket, a stack at the game's limit or a bag it can't find says so, with a details
  line for a report – it never writes blindly. The new cheats show only in the games they were tried in, every item
  with every amount: Red, Blue, Yellow, Gold, Silver, Crystal, Ruby, Sapphire, Emerald, FireRed and LeafGreen (English
  and German), Diamond, Pearl, Platinum, HeartGold, SoulSilver, Black, White, Black 2 and White 2 – money included –,
  Sun/Moon and Ultra Sun/Ultra Moon (the items). X/Y and Omega Ruby/Alpha Sapphire keep just Rare Candies and Max
  Repels. A DS game's bag that is still empty (Diamond right after the starter) takes a cheat only where the game's
  own save data confirms it is the bag – else “Pick up or buy any item first”. In a SoulLink the host picks which
  cheats the run allows – Rare Candies, Max Repels, Master Balls, Poké Balls and Ultra Balls, Full Restores and
  Revives, money – in the new-run wizard or on the board; a run from before 3.0 keeps the two it had. Every use goes
  into the log for everyone (“Lena used a cheat: 10 × Master Ball”, “+₽10,000 money (now ₽13,000)”) – a partner
  still on 2.x reads it too. Any cheat still costs Honest Work, and a legendary caught after a Master Ball from the
  cheats doesn't count for Route 1 Legend.
- **The Game Boy look.** The fast player now runs Game Boy and Game Boy Color games on SameBoy – the emulator the link
  sessions use. New in Settings › Play › “Game Boy look”: Red, Blue, Yellow and the other Game Boy games on the
  original Game Boy with its green screen (the default), or in the colours a Game Boy Color gives them; Gold, Silver
  and Crystal are always in colour. The cartridge clock of Gold, Silver and Crystal carries over.
- **Settings in tabs, with search.** Settings is now split into General, Play, Controls, Games, Online, Account and
  About, so every page is short instead of one long scroll. Everything about playing sits together under Play –
  fast-forward, the sound while fast-forwarding (until now only in the game's sound menu), the picture and the fast
  player – and the graphics backend, the 3DS renderer and the diagnostics file wait under About › Troubleshooting. The
  re-bindable shortcuts of 2.8 are in Settings › Controls, next to the keyboard keys (⌘I / Ctrl+I stays the dock's),
  and “playing now” is under Settings › Online. Type into the search (⌘F / Ctrl+F) and every matching setting from
  all tabs shows up at once, the words marked, ready to change right there; it understands English and your app
  language and everyday words like “fast forward” or “gamepad”. Buttons elsewhere in the app – “Connect Discord …”,
  “Open Settings” on a slow game, “More sound settings” in the game's sound menu – open the exact setting and mark it.
  The tab you used last opens again, back and forward work, and L / R on a controller switch the tabs.
- **Colour themes.** Settings › General › Appearance has a Theme row: souldew's own look, free as always, and 16
  souldew+ colour themes in two groups (Colours · dark, Colours · light). One click tries a theme on the whole app;
  “Back to …” or leaving Settings puts yours back. A theme only ever changes the look, never a box or a word.
- **A souldew account – optional, for playing with friends.** Settings › Account: “Sign in with Discord” opens your
  browser (souldew never sees your Discord password and only gets your name and picture) and the sign-in is kept in
  your computer's keychain. Then you have a profile – banner, frame, nameplate, a title from your trophies, an accent
  colour, a showcase and a status line, and, only if you turn it on, your run numbers – and a **Friends** page: add
  friends by handle or friend code, see who is online and what they play, invite them into a SoulLink or a Play
  together from the board or the new-run wizard (only as many as the run has free seats). Your friend gets the invite
  in souldew and presses Join; you allow it with one click, and the run itself still connects peer to peer as before –
  the account service only carries the invite, never the key to your run. Friends can ask to join a run with a free
  seat if you allow it. Privacy is yours to set (who sees your profile, appear offline, where you are in the game), and
  you can export or delete your data any time. Without an account everything works exactly as before.
- **Sign in from the sidebar.** Signed out, the bottom of the sidebar has a small “Sign in” with the Discord mark –
  right where your profile picture sits once you're signed in. It starts the same sign-in as Settings › Account, says
  so while your browser is open (a click opens it again, the × stops waiting), and works with the keyboard and a
  controller.
- **souldew+ with your account.** Support souldew on Buy Me a Coffee and link it in Settings › Account › souldew+ (or
  with /supporter claim in the souldew Discord). There are three tiers: **Supporter** gives you a Supporter badge on
  your profile and the 3D launch with your own handheld; **souldew+** and **Legend** (souldew+ with its own badge)
  unlock every colour theme, banner, avatar frame, nameplate and everything for your handheld and the launch
  animation. Friends see your badge, banner and frame. Signed in without souldew+, you can try
  any theme on the whole app for 15 minutes (“Try for 15 minutes”, a Preview badge counts down, then your own look
  comes back). The looks arrive as one signed pack, encrypted for your account, checked file by file before anything
  is shown; updates only download what changed, and the pack is removed from your computer when the membership ends
  or you sign out. Everything that was free in 2.x stays free. “Unlink membership” takes it off your account again (to
  move it to another one; the email can be linked again after 30 days), and Settings › Account lists every device
  you're signed in on, each with its own “Sign out”. Quitting souldew tells your friends you're offline right away.
- **A tidier sidebar and a souldew+ page.** The sidebar puts the three things you play every day on top – Library,
  SoulLink, Nuzlocke – then Friends and Trophies, then Connection and Stream; Settings and Help sit at the bottom as
  two buttons next to **souldew+**, which replaces “Buy me a coffee” (members read “thank you”). The souldew+ page
  shows you yourself wearing it – your own picture and name – a few of the best banners, frames and nameplates in
  their real look, your handheld turning slowly with any skin you pick (a souldew+ one as a marked preview; “Put it on
  my handheld” for the ones you have), the launch animations playing side by side with their tier (“Use it for my
  games” on one you may use), every colour theme
  as a small swatch, the three tiers, what always stays free, where the money goes and what happens if you stop.
  Every “Get souldew+” in the app leads there – never a pop-up; joining happens on the Buy Me a Coffee membership page.
- **A Thank you page, live.** Help, Settings › About and the souldew+ page lead to the people who keep souldew free –
  Legends, souldew+ members, Supporters and everyone who bought a coffee – each in their own banner and frame, with how
  many support souldew right now. It updates by itself every minute while you look at it, and someone new arrives with
  a short “New: Lena joined the Legends 🏆”; offline it shows the last list with “as of …”. Nobody appears by name
  unless they say so: a new supporter is asked once (“Yes, show me” / “No thanks”), and Settings › Account › Privacy has
  “Show my name on the Thank you page” – everyone else is only counted.
- **Your showcase, your way.** Pick the three trophies from a trophy cabinet (search, categories, rarities) and your
  most trusted Pokémon from your regulars – the lines your own runs relied on most, with how many teams they were on,
  their top level and how often they fell, plus a line in your own words. On your profile you choose how friends see
  it: a display case, a trainer card on the handheld's screen, or a compact shelf. The numbers update themselves
  while “Show my runs on my profile” is on.
- **A profile editor right on your profile.** “Edit profile” shows on the left your whole profile exactly as friends
  see it, on the right every part you can change as a card – banner, avatar frame, nameplate, accent colour, name and
  status, title, showcase layout, trophies, most trusted, favourite game and who sees what. Pick a card, or click the
  part right on your profile, and try things on: everything shows at once, and one Save (or Cancel) covers it all,
  with “Back to saved” for a single part. Leaving with unsaved changes asks first. Without souldew+ you can try on any
  banner, frame or nameplate as long as you like – Save keeps your free one and saves the rest. Works with keyboard
  and controller (L / R steps through the parts, B goes back).
- **Favourites for your looks.** Every banner, frame, nameplate, colour theme and launch animation has a ☆ in its
  corner, in the profile editor and in Settings. Click it (or press F, or Y / △ on a controller) and “★ Favourites”
  above the list shows just those, in their usual order. souldew+ items can be starred too, as a wish list.
  Favourites are kept on this computer.
- **A new launch animation: your handheld, in 3D – with Supporter or souldew+.** Starting a game, your own souldew
  handheld plays over the screen area: a DS or 3DS lid swings open, a GBA or Game Boy turns round, the card or
  cartridge drops in and latches, the screens power on with the game's own picture and the camera pushes into them –
  ending exactly on the game. It runs next to the game's start and never makes it wait; a click or any key skips it; it
  is silent. Settings › Play › Launch animation: with Supporter “Your colours” (in your theme's colours) with Full /
  Quick / Off; with souldew+ (and Legend) also Gold, Clear shell (four colours), Holo label, and now and then – one
  start in 64 – a Rare start. With reduced motion it is a short fade. It plays smoothly from its first frame to the
  game: the device, its light and every look are made ready before it appears, the game's sound and “where you left
  off” (a DS game's too) start under it without costing it a frame, and the hand-over is one clean cut.
- **Without a membership your games start as before:** the cartridge slides into the console and clicks in – On or Off
  in Settings › Play › Launch animation, with a quiet line about the 3D one.
- **Your handheld.** Dress that device: one skin for all of them (made from a banner), up to 8 stickers per device out
  of 54 – turn them freely, size them 70–160 %, put them over the edges and on top of each other; they slide round
  buttons and screens. Supporter: the Plain Dusk skin, the 11 free stickers and one saved design; souldew+: every skin
  and sticker, holo and glitter, up to 12 saved designs and “Surprise me at start”. Favourites, export / import as a
  small file. Three stickers and the Summit Dawn banner can't be bought – they come with a hard trophy: the banner is
  on your profile for everyone, the stickers show in the 3D launch. Only you see your handheld. From the library's
  header tile (with Supporter or souldew+), the souldew+ page or Settings › Play › Launch animation.
- **20 cool and funny stickers for your handheld,** next to the cosy ones: RIP, 1 HP and GG are among the free
  stickers (with Supporter or souldew+); Skill Issue, Snake Eyes, Crit!, Blow On It, Touch Grass, Rubber Duck, Cool
  Skull, Flame Skull, Bolt, Hardcore, Arcade Stick, Floppy, Glitch, the souldew Racing Stripe, Verified Nuzlocker,
  LIVE and Finish Flag come with souldew+. Their lettering is the souldew logo's own pixel font. The sticker sheet
  shows the souldew+ stickers in two groups – cosy, and funny and cool – so the 54 stay easy to look through.
- **When a membership ends, nothing you set is lost.** Your launch settings, your handheld and its designs stay as they
  are and come back with the membership; meanwhile the launch plays what your tier has now – from souldew+ to
  Supporter the free parts, without a membership the cartridge. Nothing paid is shown or played in the meantime: the
  launch plays “Your colours”, the still of your handheld in Settings and the library's tile show it without the
  souldew+ skin, stickers and finishes, and a line says they're back as soon as souldew+ is active again.
- **souldew+ looks stay souldew+'s.** Gold, Clear shell, Holo label, the Rare start and the holo and glitter sticker
  finishes come in the souldew+ pack like the banners and stickers, not built into the app – a changed copy of the
  open-source app can't just switch them on. The pack's key belongs to the device you signed in on: copying souldew's
  data folder to another computer opens nothing, and signing a device out ends its key. The pictures of souldew+
  stickers and skins you see before joining are shots of the real thing, not the files themselves.
- **Trophies come once you've joined.** Opening a friend's invite already gave you “Press Start” and “Linked Souls”
  (and “Roll the Dice” or “The More, the Deadlier” for such a run) before your game was even built. Now a run counts
  once your game for it is built – an invite you only looked at, or turned down, earns nothing.
- **No DS save missed with the melonDS app.** A save melonDS wrote just as souldew began watching for it – right after
  souldew started or the emulator launched, on a busy computer – could go unnoticed until your next in-game save,
  most often a first save into melonDS's own save folder. souldew now notes every save file the moment it starts
  watching, so that save is read like any other.
- **Shared World moves as smoothly as the game itself.** Your partners, their Pokémon and your own Pokémon step
  exactly with the pictures of your game: they start and stop at walking speed, follow the grid around corners, wait
  on the next tile through a short break in the connection, and your own follower walks pixel by pixel behind you and
  on over a route's edge into the next town. In the Game Boy games and on the DS a partner beside you keeps their place
  to the pixel, a partner running in HeartGold/SoulSilver runs evenly, and followers stay in view when you turn back
  through them. Measured picture by picture in Emerald, Sapphire, Platinum, HeartGold, Red and Crystal.
- **A DS run opens right away.** Opening a run waited for souldew to read the game's own data out of the game file
  (its types, a ROM hack's own Pokémon) – a few seconds for a DS game, much longer on a slower PC the first time.
  All that time you showed as offline to your partners, nothing synced and no trade or battle could start. The run
  now opens at once and that data comes in a moment later.
- **A backup before the first start of 3.0.** Updating from 2.x, souldew first copies your runs, in-game saves, save
  states, settings and trophies into a “backups” folder next to your data – not your games, which stay where they are.
  Settings › About shows it with “Open backup folder”. It's made once, and only when there's enough free space on the
  disk (if not, souldew says so there and changes nothing for lack of it); a file that disappears while it is being
  copied is left out, not the whole backup.
- **You decide what souldew sends by itself.** souldew collects no personal data. Two things go out on their own: the
  anonymous “playing now” count while a game runs (once a minute: the system, the mode, the app version and a random
  id), and the update check at start and every four hours. Signed in with a souldew account, the account service also gets your
  online status for your friends – what you play and, only if you allow it, where you are in the game; “Appear
  offline” shares none of it. The Windows installer now opens with a privacy page – what souldew sends, what the
  installer changes on your PC, a link to the privacy policy and a checkbox for each of the two (both ticked as before;
  a reinstall shows them as you set them). The in-app update installs silently, skips the page and keeps your
  settings. On every system the welcome tour has the same two switches, and Settings › About has “Check for updates
  automatically” – off, souldew only looks when you press “Check for updates”. Uninstalling on Windows asks whether
  your data in %APPDATA%\SoulLink Studio should go too; “No” is the default and keeps it.
- **What's new, at a glance.** The first start after updating from 2.x shows five short cards – trade & battle, Shared
  World, raids, your handheld and friends – each with a picture of the app. Skip them any time; Help and Settings ›
  General bring them back. New installs get the welcome tour as before.
- **A partner still on 2.8 is told, not left waiting.** In a SoulLink where someone hasn't updated yet, Trade and
  Battle on their card say they need souldew 3.0 (instead of an invite that ran out with “didn't answer”), “Link all of
  us” leaves them out, and the run's log gets one line for them that their 2.8 app shows as a notice: update to trade,
  battle, raid and walk around together. Everything else of the run – catches, deaths, the log, the rules – keeps
  syncing between both versions as before.
- **The host's rules win on every computer,** even when a partner's clock runs ahead of the host's.
- **Cheats in the fast player say “added” only when the game really has it.** The check after a cheat now reads the
  game's own memory, so a write the game didn't take is reported as not working.
- **Cheats in Ruby, Sapphire, Emerald, FireRed and LeafGreen** wait until you stand in the overworld – not during a
  battle, a menu, a text or a screen change, when the game may be moving its data around – and not on the title
  screen or the Continue menu, where a new game would throw it away. Otherwise souldew says to try again in a moment.
- **“Close game” keeps where you left off in the fast player and the 3DS player too.** Closing a game there (or
  switching to another game or run) left no “where you left off” of that moment – the next start went back to the
  last one souldew had kept while you played, up to two minutes earlier, or to your in-game save. Now the game closes
  once that moment is kept, a split second later, and the next start picks up right there.

Good to know:
- Every player needs souldew 3.0. Linking without a restart works from the fast player (Settings › Play, on by
  default); a game in the browser emulator joins the link from its last in-game save.
- Save states made for Game Boy / Game Boy Color games in the fast player before 3.0 (on the old Gambatte emulator)
  can't be loaded any more – souldew says so and deletes nothing: the last “where you left off” moves to the backups,
  older ones are set aside in the save-state folder, and your in-game saves are fine. Save states of the other Game
  Boy look load once you switch back to it.

## 2.8.4

- **Cheats in Sun, Moon, Ultra Sun and Ultra Moon work right from the start** (thanks to a player for the report). In
  these games your bag stays empty for a while after you get your first Pokémon, and souldew never writes into memory
  it can't be sure is your bag – an empty bag looked just like empty memory, so “Add 99 Rare Candies” and “Add 10 Max
  Repels” said your bag wasn't found and blamed a game update you didn't have. souldew now recognises the empty bag by
  the game's own bookkeeping, and when the bag of a 3DS game isn't where souldew expects it, it now looks for it nearby
  instead of giving up. If it still can't find it, the message says so plainly, and “Save diagnostics” records where it
  looked.

- **Fast-forward with “Music continues” stays in step with the game** (thanks to a player on Discord). In the fast player
  (DS, GBA, Game Boy) and the 3DS player, a song souldew had no music of its own for yet – right after starting a game,
  on a new route, or in a ROM hack whose music it can't read – was played at its normal speed while the picture raced
  ahead: first a moment of silence, then the game's sound up to a second late and skipping ahead in pieces, and a jump
  when fast-forward ended. It sounded as if fast-forward didn't touch the sound and then lost step with the game. Now
  you hear the sped-up original there, in step with the picture, until souldew has music of its own for that song
  (heard at normal speed, or the game's own music track) – as the setting always promised. The fast player's log also no
  longer fills up with thousands of empty messages from the DS emulator, so “Save diagnostics” keeps the lines that
  matter.

## 2.8.3

- **Nothing counts before your first Poké Balls** (thanks to players on Discord). Most Nuzlocke rules only start once
  you can catch – and many attempts ended in the very first rival battle, before there was a single Poké Ball (in Omega
  Ruby and Alpha Sapphire you only get them after the battle with May or Brendan). New runs now have the rule “Nothing
  counts before your first Poké Balls” on (Nuzlocke and SoulLink, switchable in the wizard and in the rules; in a
  SoulLink the host decides): until souldew sees Poké Balls in your bag – or your first catch, in games where it can't
  read the bag – a Pokémon that is knocked out doesn't die, a blackout doesn't end the run, it costs no life and no area
  is used up, so you can reset or just play on. The play screen says so in a small note, and once the balls are there
  the log says “Rules start now – first Poké Balls”. In a SoulLink it goes by each player's own bag; when a partner whose
  rules have started loses a Pokémon, the linked one still dies with it. A SoulLink with the rule needs souldew 2.8.3 for
  every player – older versions are asked to update when they join. Runs you already have keep counting from the start.
- **Deaths show when the game shows them** (thanks to a player on Discord). souldew used to know a Pokémon was gone the
  moment its HP hit 0 in memory – while the game was still draining the HP bar – and showed the death, the sound and
  “the run is over” before you had seen it happen. Now the death notice, the sounds, the end-of-run screen, your
  partners' notice and log, the stream overlay and Discord all wait until the game has shown it: until your next Pokémon
  is out or the battle is over, or until the time the game takes for its HP bar and message – shorter while
  fast-forwarding, next to nothing at Max. Your team and the battle help keep showing the HP you last saw meanwhile.
  The death still counts from the moment it happens: resetting, loading a state or closing the game doesn't undo it.

- **A second cheat: Max Repels** (thanks to a player on Discord). The cheats menu in the play screen now has “Add 10
  Max Repels” under “Add 99 Rare Candies” – ten Max Repels into the Items pocket of your bag, up to the game's own
  limit per stack (99, or 999 from Diamond/Pearl on), in every game where the Rare Candies work. Like the Rare
  Candies, it asks first, works only outside of battles once live tracking has found your team, only when the run's
  rules allow cheats (in a SoulLink the host decides), and every use shows up in the log for everyone, for example
  “used a cheat: 10 Max Repels”. Using it also counts against the “Honest Work” trophy.
- **3DS: sneak and walk slowly with the keyboard** (thanks to a player on Discord). In Omega Ruby and Alpha Sapphire you
  sneak up on hidden Pokémon by tilting the Circle Pad only a little – but a key always tilts it all the way, so there
  was no way to sneak without a controller. Now there is “Circle Pad: half tilt” in Settings › Controls: hold it while
  you walk and the Circle Pad goes only part of the way – slow enough to sneak, and to walk slowly in other 3DS games
  too. It's on C (on L with the WASD keys), can be changed like any other key and is listed in Help › Controls &
  shortcuts. On a controller just tilt the stick a little – or give the half tilt a controller button in
  Settings › Controller, then the D-pad sneaks as well.
- **Live tracking: no deaths for Pokémon that never fought, and “Got away?” asks about the right place** (#79, #80 –
  thanks for the reports). Knocking out a wild Pokémon could mark a team member dead that never entered the battle –
  for example when the wild Pokémon happened to share its hidden ID number with one of yours, its 0 HP was taken for
  your Pokémon's. Now a Pokémon only dies in a battle once it has been out in it and two fresh readings in a row show it
  at 0 HP; one the battle view missed is caught as soon as the battle ends. The log line still names the area the
  Pokémon was caught in (that's why it said Ruins of Alph) and now also says where it was knocked out. “Got away?” goes
  by the place of the battle itself, never by where you walked afterwards – 2.8.2 already did that for most games, now
  it also holds when the battle view lags behind the game – and when souldew can't tell where the battle was, it asks
  nothing instead of guessing.
- **Natures, abilities, IVs and EVs on the board** (#74 – thanks for the report). Click a Pokémon in a live team on the
  board to see its moves, held item and a small stats block: nature, ability, Hidden Power (type and power), IVs and
  EVs – in the Game Boy games DVs and stat experience. “Copy for damage calc” puts the Pokémon on the clipboard in
  Pokémon Showdown’s format (species, item, ability, level, EVs, nature, IVs, moves), ready to paste into a damage
  calculator. In Gen 3 games the ability comes from the game itself, so a randomized game or a ROM hack shows the one
  it really gives. Only what souldew reads from the game is shown – a line the game doesn't have is left out, and ROM
  hacks on an expanded engine (Run & Bun, Unbound, Radical Red …) show no stats block for now. The stats stay between
  you and your partners: the stream overlay, the stream API and the Pokelink bridge don't show them.
- **Randomizer: TM compatibility can follow the new TM moves** (#81 – thanks to BigPhitty for the request). With random
  TM moves, a TM kept the Pokémon list of the move it used to teach – the Seismic Toss TM that now teaches Muddy Water
  still worked for the Seismic Toss users. The new switch “TM compatibility follows the new TM moves” (Advanced settings
  › TMs & HMs, off by default) gives such a TM to the Pokémon that could learn its new move in the original game – by TM,
  tutor or level-up, also as an earlier evolution. A move no Pokémon could learn goes to the Pokémon of its type; HMs and
  TMs that kept their move stay as they are. Everyone in a SoulLink needs souldew 2.8.3 to join a run that uses it.
- **3DS: game updates in souldew's player** (thanks to players on Discord). An update file for a 3DS game – the .cia
  of Ultra Sun / Ultra Moon 1.2, for example – used to be ignored, and the game always started as version 1.0. Now add
  the update to your library like a game (Add files or drag and drop): souldew recognises it, puts it with its game (the
  game's details say “Update v2.2.0 (game version 1.2) – installed”, with a Remove button) and its player starts the
  game with it. An update added before its game waits for it. An encrypted update can't be used – souldew says so
  instead of starting the old version without a word. Randomized runs start without the update, because the randomizer
  builds the game from version 1.0. Live tracking knows the team's place in version 1.0 and in the latest update of
  every 3DS Pokémon game; with an older update the play view says so if the team doesn't show up.
- **The randomizer says which file it got stuck on** (thanks to a player on Discord). When building a run stopped at a
  file – the disk ran full, souldew wasn't allowed to use a folder, or the game file couldn't be read to the end – you
  only saw “Randomizer error: RandomizerIOException” and a hint about ROM hacks. Now the message names the system's own
  reason (“No space left on device”, “Permission denied”, “Input/output error” …), which file it was – the game file, the
  new game in the run folder or the randomizer's working files – and what helps: free up space, allow souldew access to
  the folder, or copy the game from an external drive, a network folder or iCloud Drive onto the computer. The
  diagnostics (Help › Save diagnostics) now keep the cause behind the error, which file, and how much space was free.
- **Run & Bun: catches sent to the PC are tracked** (#77 – thanks for the report). With a full team a new catch – like a
  Pokémon fished in Littleroot Town's pond – goes straight to the PC, and in Run & Bun souldew only saw it once it joined
  the team, so the place stayed “First encounter open”. souldew now reads Run & Bun's PC boxes live, as in Emerald: the
  catch is filed under its place right away, souldew asks again after a wild Pokémon that got away while your team is
  full, and the board shows how many Pokémon are in the box. Other ROM hacks on the same engine get it too wherever
  their PC is where Emerald keeps it.
- **Megas and other alternate forms are tracked when you catch them** (thanks to a player on Discord). In ROM hacks on
  pokeemerald-expansion that leave out a generation of Pokémon, souldew lost track of every alternate form – a caught
  Mega, Primal or regional form was never filed and had to be entered by hand. Now such a catch is filed on its route as
  its species: a Mega Charizard Y counts as Charizard for the dupes clause, the evolution line, SoulLink pairs and the
  Pokédex, and an Alolan form counts as its species' line too. Your team, the board and the battle help show the form:
  “Charizard (Mega Y)” with its own picture, also in randomized 3DS games with wild alternate forms, and “Copy for damage
  calc” names it the Showdown way (“Charizard-Mega-Y”). A Mega Evolution, Zen Mode, Ash-Greninja, Zygarde's Complete
  Forme, a Wishiwashi School and the like during a battle never count as a new catch, a death or a missing Pokémon. The
  randomizer spoilers name wild alternate forms correctly instead of as some other Pokémon, and the stream API gives each
  Pokémon's form number.

## 2.8.2

- **Every shortcut can be changed – and any key can be a game button** (thanks to a player on Discord). Keys like R
  (reset), P (pause), T (turbo), M, F, F5 / F8 / F12, + / – and 1–4 used to be locked to their shortcuts, so they could
  never become a game button – a problem if R has been your B button for ten years. Now Settings › Controls lists every
  shortcut you can use while playing under “Shortcuts while playing”: change its key like a game button's, give it a key
  with Shift, Ctrl, Alt or ⌘, or switch it off with “No key”. Give a game button a key a shortcut has and it simply
  takes it over – a short note says which shortcut lost its key, and you can swap the two keys or undo it. Keys the
  system needs (⌘Q, Alt+F4 and so on) are refused with a note. Reset, pause and the save states always stay in the bar
  under the game, also without a key. The controller works the same way: ZR (turbo) and ZL (pause) can be changed,
  switched off or used for a game button, and the Home button always pauses. Your current keys stay as they are, and
  Help › Controls & shortcuts and the Emulator menu show the keys you use.
- **3DS: fast-forward sound without the wobble** (thanks to a player on Discord). With “Sped-up original” or “Plain”,
  the sped-up sound went up and down in pitch, about a semitone every second or so, whenever the computer didn't hold
  the turbo speed steadily (Pokémon X and Y at 4× running at 1.7× to 3.7×). The pitch now follows the speed the game
  holds over a few seconds instead of every swing, so the sound stays steady.
- **3DS: sound effects in step with the picture again** (thanks to a player on Discord). Every time you switched turbo
  on or off, changed its speed, loaded a state, paused or changed the turbo sound setting, the 3DS player's sound fell a
  little further behind the picture – after a few switches a quarter of a second, so sound effects came clearly late,
  and it took minutes of play to catch up. Now the sound is back to about 60 ms behind the picture right after each of
  these, and after a real hiccup of the computer within seconds. A computer whose sound stalls again and again (every
  few seconds) keeps a slightly bigger buffer while that goes on, so the sound doesn't break up at every stall – back
  down within a minute once it stops. The sped-up sound with “Sped-up original” or
  “Plain” also comes sooner: about an eighth of a second behind the picture when the game holds its speed, instead of
  almost half a second, and never more than about a third of a second – when the game gets faster, it catches up within
  a moment instead of trailing the picture by seconds.
- **3DS: no more short hole in the sound every two minutes.** While you play, souldew keeps a “where you left off”
  state every two minutes – and for that the 3DS game stood still for almost half a second on some computers, so the
  music and sound effects dropped out for a moment (and came a little later afterwards). The game now stands still only
  for the part that can’t wait (copying its memory), and souldew takes the state when the game is quiet for a moment
  (a scene change, a menu, a fade) whenever there is one – the sound stays in step with the picture afterwards.
- **Fast-forward at Max sounds clean** (thanks to a player on Discord). With “Sped-up original” or “Plain” the sound at
  Max turned into a harsh, garbled mush. It still sounds like fast-forward, but clean now – in the 3DS player and in
  the fast player (DS and the other games there).
- **3DS: “Music continues” plays what the game really plays** (thanks to a player on Discord). During fast-forward a
  few seconds of the sound could start repeating on their own – in a trainer battle the same attack sound came round
  every few seconds through the knock-out, the level-up and the prize money, and the battle's real sounds never came.
  In the 3DS player the music and sounds of the game now go on as the game plays them, at their normal pitch and at
  most a second behind. Music souldew heard at normal speed still takes over as before.
- **3DS: the game's own music during fast-forward – at its normal speed, pitch and quality.** With “Music continues”,
  souldew now plays the music track straight from the game: it sees which music file the game reads and where it is in
  it, and while you fast-forward that track plays on at its normal speed – the real recording, its own loop, the next
  track faded in when the game changes music (a new route, a battle), short fanfares left out. When fast-forward ends it
  finds the exact spot the game is at and fades back into the game's sound without a seam. It works from the game's own
  files, so other languages, updates, ROM hacks with new or renamed tracks and mods work the same way; where it finds
  no music file, fast-forward sounds as before. A track that can't be read for a moment is tried again a little later
  (meanwhile fast-forward sounds as before), and damaged or unusual game files can't slow down or freeze the player.
- **3DS: the game's sounds during fast-forward – at their normal speed, right when they happen.** With “Music
  continues” the music from the game used to replace everything, so menu clicks, cries and attack sounds were gone while
  you fast-forwarded. Now souldew tells the game's music apart from its other sounds inside the emulator and plays those
  sounds over the music: each one starts the moment it happens on screen and plays at its normal pitch – no chipmunk
  sounds, and nothing piles up or comes late, however long you fast-forward (a sound that goes on and on is cut to what
  fits, and a held key the game repeats many times a second plays as one click instead of a buzz). Where souldew can't tell the music apart for sure, fast-forward sounds as before. “Sped-up original”, “Plain”
  and “Mute” are unchanged, and nothing changes at normal speed.
- **DS and the other games in the fast player: steady fast-forward sound** (thanks to a player on Discord). With
  “Sped-up original” or “Plain” the sound jumped in pitch four times a second and left out bits whenever the computer
  didn't hold the turbo speed exactly, so it seemed to drift away from the game. It now uses the same steady method as
  the 3DS player: the pitch follows the speed the game holds over a few seconds, no bits are dropped any more, and the
  sound stays about an eighth of a second behind the picture – at most about a third of a second, also right after the
  game gets faster. With “Music continues” a song souldew hadn't heard at normal
  speed yet also no longer turns into a few seconds on repeat – the game's own music and sounds go on.
- **Adding a 3DS game no longer freezes souldew, and an interrupted copy can't end up as a black screen** (thanks to a
  player on Discord). A 3DS game is up to 4 GB, and souldew copied it into the library in one go – the window froze
  until the copy was done, which on Windows can take a minute and looks like a crash. Closing souldew meanwhile left a
  cut-off copy behind that was listed as ready and only played a black screen. Now the copy runs in the background, goes
  into the library only once it is complete and checked against the original, and leftovers of an interrupted copy are
  cleaned up on the next start. A game file that is already incomplete is recognised before it starts (from the game's
  own checksums) and souldew says to add it again instead of showing a black screen.
- **A 3DS game that only shows black says so** (thanks to a player on Discord). If the picture stays black, souldew now
  tells you what helps – adding the game again, or the Software renderer for a graphics driver that can't draw it – and
  “Save diagnostics” records the game file's size, header, whether it is encrypted, whether it is complete and which
  renderer ran, without any file names.
- **.7z and .rar archives** (thanks to a player on Discord). souldew can't unpack them, and adding one did nothing at all.
  Now souldew says so and asks you to unpack the game first and add the .3ds, .cci or .cxi file.
- **3DS place sign after reopening a game** (thanks to a player on Discord). If souldew couldn't read a 3DS game's file
  for a moment – a virus scan or a backup holding the 3 GB file – it remembered that game as having no place names, and
  the place sign stayed away in every later session. Now it reads the file again a little later, and the play view keeps
  asking until it has the place names. If your team still isn't found, “Save diagnostics” now records what souldew sees
  at the game's party addresses, so the next report shows why.
- **Skip the intro: start new attempts from your intro save** (a community idea). Play the intro once, save in the game
  before you pick your starter, then choose Files › “Use as my intro save” on the run's board. From then on, “Start
  from my intro save” is ticked when you start a new attempt or a new run of that game – randomized or not, the
  starter you then pick comes from the new game. It works for every game souldew plays (3DS games in souldew's own
  3DS player) and only for that exact game and language – German Smaragd keeps its own, separate from Emerald. Each
  player keeps their own: it stays on your computer and never goes into an invite. If your save already has Pokémon,
  souldew tells you, and they come along without counting for the run. Untick it to play the intro, or remove the
  intro save right there.
- **“Got away?” after every wild Pokémon that got away** (thanks to a player on Discord). In a SoulLink or Nuzlocke,
  souldew asks after a wild battle without a catch whether the area is spent – but only when no other battle began in
  the next ten seconds, and the question disappeared as soon as the next battle started. On a route full of grass
  (Platinum's Route 204) or with fast-forward on, the next Pokémon nearly always came first, so the question never
  showed up and the next catch there was filed as the area's encounter. Now every wild battle that ends without a catch
  gets its question, however soon the next battle comes, and the question waits (out of the way while you battle)
  until you answer it – one per area, the first encounter first. When a wild Pokémon doesn't count because of the dupes
  clause, souldew says so briefly instead of staying silent. In Diamond, Pearl, Platinum, HeartGold and SoulSilver one
  odd reading no longer turns a wild battle into a trainer battle, and in the games' other languages souldew no longer
  trusts a battle signal it hasn't seen working in that language, which could hide battles altogether.
- **melonDS: your team updates after every in-game save in every DS game** (thanks to a player on Discord). When you
  play with the melonDS app, souldew reads the save file it writes – but it only ever did that for HeartGold and
  SoulSilver. In Diamond, Pearl, Platinum, Black, White, Black 2 and White 2 nothing changed after saving. souldew now
  reads the saves of all of them, in every language, also when melonDS saves into its own save folder (set in melonDS's
  settings) instead of next to the game. The melonDS page shows which save file souldew reads and when it last read it.
- **SoulLink: the host sets all the rules.** Whoever creates a SoulLink now picks every rule right in the wizard – type
  rule, dupes clause, missed encounters, shiny clause, gifts & eggs, level caps, cheats, lives, the type matchup help and
  the automatic switches – instead of setting most of them later on the board. The rules come with the invite, and the
  join page shows them before you join. Afterwards only the host can change them: the others see them on the board's
  Rules tab (and in the rules drawer while playing) with “Set by the host”, and every change the host makes shows up in
  the log for everyone. A change from anyone else doesn't count on the other players' computers – not even from an
  older or modified souldew. A new attempt keeps the rules. In runs you already have, the player who created the run is
  the host, and the rules stay as they are. Players on 2.8.1 can still join – they just don't see the rules as locked.

## 2.8.1

- **Fast-forward on a key, like in mGBA** (thanks to a player for the idea). Hold Tab to fast-forward while it is held,
  press Shift+Tab to switch fast-forward on or off – both at the turbo speed you picked last. It works in every player
  (the browser player, the fast player and the 3DS player), and Tab no longer moves the focus away from the game while
  you play. Both keys can be changed under Settings › Controls, and under Settings › Controller you can put them on a
  controller button too (none by default). Help › Controls & shortcuts shows the keys you use.
- **“What hits …” in the battle help folds in** (thanks to a player for the feedback). Seeing the opponent's moves before
  it uses them gave a bit too much away, so that part of the battle help is now folded in to its title line by default.
  Click it (or use the keyboard) to unfold it – souldew remembers your choice. Your own moves, the type charts and the
  team check stay as they were.
- **.sgb files work like .gb files** (thanks to a player for the report). Some cartridge readers save Red, Blue and other
  Game Boy games as .sgb (Super Game Boy) files. souldew now takes them everywhere: adding files, drag & drop, zips,
  “Find ROMs on this computer”, recognising the game, ROM hacks, new runs and playing.
- **Catching demos are no longer your encounter** (thanks to a player on Discord). In Emerald, Wally's catching lesson
  in Petalburg City filed the Zigzagoon he catches his Ralts with as your Petalburg encounter, and your own team seemed
  to vanish while it lasted. souldew now recognizes every game's catching demo – the old man in Viridian City (Red, Blue, Yellow,
  FireRed, LeafGreen), Professor Oak's Pikachu in Yellow, the Dude on Route 29 (Gold, Silver, Crystal), Wally (Ruby,
  Sapphire, Emerald), Dawn and Lucas (Diamond, Pearl, Platinum), Lyra and Ethan (HeartGold, SoulSilver), Professor
  Juniper (Black, White) and Bianca (Black 2, White 2) – and the Poké Dude's battles on FireRed and LeafGreen's Teachy
  TV. They never count as an encounter, a missed encounter or a dupe, show no catch chance and can't cost a Pokémon, and
  your team stays on screen the whole time.
- **Black and White: Rotom's forms in the battle helper** (thanks to a player on Discord). Heat, Wash, Frost, Fan and
  Mow Rotom showed Rotom's normal types, so the matchups were wrong. souldew now reads a Pokémon's form in the DS games
  and uses its types and sprite – Rotom, Wormadam, Shaymin's Sky Forme, Arceus with its plate, Castform and the other
  forms – from your ROM where it has them, so randomized and hacked games show theirs. In Diamond, Pearl, Platinum,
  HeartGold and SoulSilver Rotom's forms keep Electric/Ghost, as in those games.
- **The trainer's next Pokémon is the one actually sent out** (thanks to a player on Discord). In Black, White, Black 2,
  White 2, Diamond, Pearl and Platinum the battle helper jumped to the next Pokémon in the trainer's party as soon as one
  went down – but trainers pick their next Pokémon themselves. souldew now follows the battle itself: the defeated
  Pokémon stays until the trainer sends the next one, and the helper shows the one that really comes out.
- **Black, White, Black 2 and White 2: catches sent to the PC are filed right away** (thanks to a player on Discord).
  With a full team, a new catch only showed up once you took it out of the PC – and a wild Pokémon that got away was
  never asked about, since souldew couldn't tell whether it had been caught. souldew now reads the PC live in these games
  too, so both work like in the other games.
- **HeartGold and SoulSilver: the level caps** (thanks to a player on Discord). Falkner's cap was 9 – his Pidgey – instead
  of 13, his Pidgeotto, and the rival at Azalea Town's 20 instead of 18. Marking a gym leader as defeated on the board
  now also moves the cap on to the next one, even before the badge has been read from the game – for every player of a
  SoulLink.
- **Any shiny rate** (thanks to players on Discord). Besides 1 in 4096, 1024, 512 and 256 there is now “Custom…”:
  enter any rate from 1 in 8192 down to 1 in 2 – 1 in 100, 1 in 50, 1 in 10, whatever your run wants. Where a game
  can't do a rate exactly, the wizard says what it does instead (1 in 100 becomes 1 in 99.9). Everyone in a run with a
  custom rate needs 2.8.1 – 2.8.0 refuses its invite and says to update. As before it's for the original Gen 3–5 games,
  and shinies from a raised rate fill the Pokédex but don't count for the shiny achievements.
- **Fast-forward sound keeps up with the game** (thanks to a player on Discord). With “Music continues”, a song souldew
  hadn't heard at normal speed yet played at its normal pace while the game raced ahead – so the game's own sounds, menu
  sounds too, came later and later the longer fast-forward ran, up to half a minute. Now that music skips ahead in small,
  smooth steps and stays at most a second behind the game, at every speed and however long you fast-forward.

## 2.8.0

- **Catch chance in wild battles** (a community idea). The battle help now shows your chance to catch the wild
  Pokémon with a Poké Ball, Great Ball and Ultra Ball – plus a Net, Nest or Beast Ball where it helps. It is worked out
  live with each generation's own formula, from the Pokémon's catch rate, HP, level and status, and uses the game's own
  catch rates, so ROM hacks and randomized runs show the right numbers. The foe's status now shows in the battle help
  too. Status is read in Gen 1–5; in the 3DS games the chance is shown without it, and the panel says so.
- **New rule: Lives** (a community idea). Give a run a number of lives, for example 20. Every Pokémon that falls costs
  one, and the death that takes the last one ends the run. In a SoulLink the lives are shared or per player; only the
  Pokémon that fell costs a life, not the partners that go with it. Undoing a death gives the life back. Lives left show
  on the board, next to the game and in the death notice, with a quiet warning when only a few are left. Off by default
  – set it when you create a run or under Rules.
- **Shiny rate** (a community idea). New runs of the original Gen 3–5 games can make shinies more common: 1 in 4096,
  1024, 512 or 256 instead of 1 in 8192, and in Gen 3 and 4 trainers' Pokémon can be shiny too. It works with and
  without the randomizer, and every player in a SoulLink gets the same rate – so everyone needs this version to join
  such a run (older versions refuse its invite instead of building a game with the normal rate; the invite says so).
  Shinies from a raised rate fill the Pokédex but don't count for the shiny achievements. Not for ROM hacks, Gen 1/2 or
  the 3DS games.
- **Missed encounters remember the Pokémon** (thanks to a player on Discord). When an encounter gets away, souldew now
  fills in which Pokémon it was if it saw the battle. A new switch under the dupes clause, “Fled or knocked-out
  encounters count as dupes”, makes such a Pokémon block its evolution line (off by default). And SoulLinks now ask
  after a wild battle without a catch whether it got away, like solo Nuzlockes do – where the place sign shows the area
  you're in – marking it as spent fails the pair and tells your partner. No more question when the area you're in
  already has your encounter.
- **Messages always in your language** (thanks to a player for the report). Error messages, the log while a run is
  built, save-file problems, update errors and the menu before the app has loaded showed some German text with English,
  French, Spanish or Italian selected. A partner's ping and “boss defeated” in the log now show in your language too.
- **Black and White: the place sign works in every language** (thanks to a player on Discord). In versions other than
  English it showed Black City in the intro and then no place at all. souldew now reads the game's own copy of the
  zone data, and the title screen no longer shows Black City (Black/White, and Black 2/White 2 when switched on).
- **The place sign in every game: the right place or none, never a wrong one.** In Red/Blue/Yellow, Gold/Silver/
  Crystal, the Gen 3 games and Black 2/White 2, souldew now reads where you are from the game's own copy of the current
  map's data and checks it against your ROM. In Diamond, Pearl, Platinum, HeartGold and SoulSilver it reads the place
  from your save data, and only once it has made sure that data really is your game's. Where the game's memory sits
  elsewhere than in the English versions, souldew finds it instead of guessing. No more Pallet Town on Red's title
  screen or Black City when Black 2/White 2 start.
- **Badges and level caps in every language of Diamond, Pearl, Platinum, HeartGold and SoulSilver** (thanks to a player
  on Discord for the report). In versions other than English, souldew found the team but never the badges: the overlay
  showed none and the level cap stayed at the first gym's, so a team at level 10 after Falkner was flagged as over the
  cap. souldew now finds the save data next to the team, so badges, the level cap and the PC update live in German,
  French, Spanish, Italian and every other language too.
- **Eggs stay a surprise until they hatch.** An egg showed on the board and in the team as the Pokémon it will hatch
  into – a spoiler in a randomized game. Eggs now stay out of the board, the team in the play view, savestates and the
  stream API until they hatch, as they already did in the overlay. Once hatched, the Pokémon lands in the inbox as
  “hatched from an egg” in every game; Crystal and Black/White through Ultra Sun/Ultra Moon used to file it as a catch
  on the route where it hatched.
- **A ROM hack started from its library page is the game you get** (#68 – thanks for the report). “New Nuzlocke” /
  “New SoulLink” on a hack like Volt White could build the plain original game: the wizard only offered a patch when
  your ROM's checksum matched the one the hack's notes name, while “Play” patched the same ROM fine. Hacks that come as
  xdelta patches now work with your copy of their base game in new runs too (xdelta checks what it writes; IPS patches
  can't, so they still need the copy their notes name), and if a hack really doesn't fit your ROM, the wizard says so
  instead of switching to the original game.
- **The randomizer says up front when it can't handle a game** (thanks to a player on Discord for the report). When you
  pick a game for a new run, souldew now tries the randomizer on it first. If the game's data isn't laid out the way
  the randomizer expects (some ROM hacks and releases), the randomizer is switched off with that reason, instead of the
  build failing with an error like “Index 1286 out of bounds”. A build that fails anyway explains what happened in your
  language, and two randomizer runs at the same time no longer get in each other's way. Renegade Platinum and Crystal
  Legacy are now listed as not randomizable; Blaze Black 2 Redux is tested and works. When the randomizer stops on a
  game, “Save diagnostics” now records where it stopped, so a report lets us fix that game.
- **Clean sound in the 3DS player at normal speed.** On PCs where the sound arrives unevenly (seen on Windows), the 3DS
  player cut it with clicks after every hiccup and then caught up by squeezing the sound, which made the highs grainy
  and harsh. It now bridges a gap with a soft fade, keeps a slightly larger buffer on such PCs, and catches up with an
  inaudible speed change of at most 0.5 %. In the fast player (Game Boy, GBA, DS) short drop-outs fade instead of
  clicking, too. Save diagnostics now includes the 3DS player's sound drop-outs, to help with sound reports.
- **“Music continues” in the 3DS player: clear music, and battle music that ends with the battle** (thanks to a player
  on Discord for the report). While fast-forwarding, the music of a place souldew hadn't recorded yet came out
  muffled – at 4× nothing above about 1.8 kHz was left. The 3DS player now hands souldew the game's own sound as well,
  so the music keeps its full sound at its normal pitch (measured in Pokémon Sun: the same highs as at 1×). And in the
  3DS games souldew didn't know which song was playing: once it had picked up a battle's music while fast-forwarding,
  that music kept looping after the battle – and came back with the next fast-forward. souldew now follows the place
  you're in and battles (with live tracking running), switches to the battle music when a battle starts and back to
  the place's music when it ends, and no longer files the first moments of a battle under the place's music.
- **A new controller layout works right away** (thanks to a player on Discord for the report). Changing the buttons in
  Settings › Controller or Settings › Controls while a game was open in the corner didn't reach that game – it kept the
  old layout until it was started again, although the settings already showed the new one. Changes now apply at once,
  in every player.
- **The SoulLink dupes rule explains itself.** The rule's hint on the board now says what “Per player” and “For both”
  mean, and which catches count: one from a failed or dead pair does, an encounter that fled or was knocked out doesn't.

## 2.7.4

- **“Playing now” on the souldew Discord.** The server now shows how many people are playing in souldew right now – as
  the locked channel “🎮 Playing now: N” and in the bot's status. It is counted anonymously: only while a game actually
  runs (fast player, 3DS player or browser player), the app sends one small message a minute with the system (GB, GBA,
  DS, 3DS), solo / Nuzlocke / SoulLink, the app version and a random id that is new for every game – no name, no
  account, no game title, no run data, and the bot doesn't store the IP address. Closing the game or the app ends it;
  offline nothing happens. Don't want to be counted? Settings › General › “Count me in ‘playing now’ (anonymous)”
  switches it off at once. Exactly what is sent and kept: [docs/PRIVACY.md](docs/PRIVACY.md); Help › Questions explains
  it too.

## 2.7.3

- **No more false deaths in Black/White and Black 2/White 2 battles** (thanks to a player on Discord for the report). A
  Pokémon that was switched out and grew a level from the shared EXP could be reported as dead – the SoulLink popup came
  up, yet in the game it was fine. souldew reads the live HP from the battle's own data and found each Pokémon there by
  species, level and max HP; once the level-up changed those, it took the wild Pokémon of the same kind instead, which
  had just been knocked out (reproduced in Black 2 in the fast player). It now recognizes every Pokémon in the battle by
  its own ID, so a look-alike opponent never stands in for it, and a level-up mid-battle keeps its live HP. On top of
  that, in every game a Pokémon has to read 0 HP twice in a row before souldew files a death – a real knock-out still
  shows a moment later, in the battle.
- **Hall of Fame** (idea from the community). Won a run? The run-won notice and the board now offer “Post to the Hall
  of Fame”: your final team – in a SoulLink as its linked pairs or groups, each player's Pokémon in their colour – with
  the game, the rules, the deaths, the play time and the players goes up as its own post in the new #hall-of-fame forum
  on the souldew Discord, where everyone can react and congratulate. A preview shows the card first, and nothing is
  posted until you press the button. It needs Live runs (Settings › Discord); without it the notice says how to connect
  with `/live connect`. Partners of the same run share one post. Won runs now go there instead of #live-runs.
- **Rare Candies in the 3DS games on Windows** (thanks to a player on Discord for the report). "Add 99 Rare Candies"
  found the bag but said "The game's memory couldn't be changed." The 3DS player looked for the bag's place in the
  emulator's memory by its content, and on Windows it only searched part of that memory – the part the bag isn't in.
  souldew's build of the 3DS emulator now writes the bytes itself, at the address the game uses, on every system and
  for every game (X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon, Ultra Sun/Ultra Moon) – still only into the game's heaps
  and only after the same checks as before. The messages are clearer too: when a game's bag isn't where its version
  keeps it, souldew says so, and "the game changed your bag just then" has its own message.
- **Smooth sound while fast-forwarding in the 3DS player** (thanks to a player on Discord for the report). On PCs where
  a 3DS game can't hold the chosen speed steadily – its speed swings from moment to moment, which is normal for 3DS
  games – "Sped-up original" and "Plain" stuttered (around ten little gaps a second) and sounded harsh, and "Music
  continues" could play the music at the wrong pitch and tempo when nothing had been recorded for it yet. The 3DS player
  now resamples the game's sound to exactly real time while fast-forwarding, filters it properly before speeding it up,
  and tells the turbo mixer exactly how much it was sped up, so it can slow the music back down to normal pitch and
  tempo. Measured with Pokémon Sun at 2×, 3×, 4× and Max, with the game slowed down the way a busier PC slows it: the
  gaps went from 3–11 a second to almost none, and "Music continues" stays at normal pitch. At 1× the 3DS player now
  runs at the 3DS's own frame rate (59.83 instead of 60 frames a second), so its sound no longer slowly runs ahead and
  skips about once a minute.
- **Modern Emerald is tracked live – and its trophies count** (thanks to a player on Discord for the report). Nothing
  was read in this hack: no team, no catches, no battles, no badges – and so no achievements either. Modern Emerald is
  rebuilt from the Emerald source with things of its own in memory, so its team, its save data and its battle flag
  aren't where they are in Emerald. souldew now finds them from the game's own code and memory instead of assuming
  Emerald's addresses: the team, catches (also when they go to the PC – its 15 boxes), wild and trainer battles,
  badges and the level caps that follow them, and the cheats menu's Rare Candies. Checked in the game with version 3.6
  (Torchic, the Zigzagoon battle, a real catch on Route 101, a badge → cap 19); older versions (1.5.6 – 3.3.1) are read
  the same way. The same search now covers other hacks rebuilt from the Emerald or FireRed source whose memory moved.
  The level caps of hacks with a block of text right in front of the trainer table are read again (every trainer
  was numbered one too high).

## 2.7.2

- **Fast-forward steps one at a time in the 3DS player** (thanks to a player on Discord for the report). Plus went 2× →
  3× → 4×, but minus at 4× dropped straight to 1×, and after a while plus jumped from 1× to 4×. The 3DS player measured
  fast-forward by the pictures it got – and while fast-forwarding the game only sends some of them – so every step looked
  like 1× to souldew, which then stopped offering 2× and 3×. It now counts the frames the game really ran, like the fast
  player: 1×, 2×, 3×, 4× (and Max, when switched on) up and down – on the toolbar, with T, the menu and the controller.
  What was measured wrongly before is forgotten.
- **Sound while fast-forwarding in the 3DS player** (thanks to a player on Discord for the report). It was always silent;
  now Turbo audio works there as in the other players: "Music continues" keeps the music going at normal speed,
  "Sped-up original" and "Plain" play the game's own sound sped up, "Mute" stays silent.
- **3DS resolution: 1×, 2× or 3×** (#59 – thanks to @Never-lab for the write-up). New setting in Settings › Emulators:
  the built-in 3DS player draws the games at two or three times their own resolution – sharper and less pixelated, but
  more work for the graphics card. 1× stays the default; it applies to the next 3DS game you start. The Software renderer
  always plays at 1×, and when "Automatic" has to step down to a safer renderer after a crash, it goes back to 1× too.
  The screen layout menu also has "Smooth picture" (softer scaling instead of crisp pixels), switchable while playing.
- **Rare Candies for the 3DS games.** The cheats menu's "Add 99 Rare Candies" now works in souldew's own 3DS player
  too – X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon and Ultra Sun/Ultra Moon (asked for by an Ultra Moon player). They go
  into the Medicine pocket, onto the candies you carry or into the first free slot, up to 999. As before: only when the
  run's rules allow cheats, every use shows up in the run's log and counts for the trophies, and souldew checks first
  that it really found the bag – if anything looks off, nothing is written. Checked in Sun; X/Y, ORAS and Ultra Sun/Ultra
  Moon use the bag addresses known from other 3DS tools. Not when a 3DS game opens in the Azahar app.

## 2.7.1

- **Catches sent to the PC are tracked in the Gen 3 games** (#61 – thanks to BigPhitty for the report). With a full
  team a new catch goes straight to the PC, and souldew only saw it once it joined the team. The PC boxes of
  FireRed/LeafGreen (English, German, French, Italian, Spanish), Emerald (English) and Ruby/Sapphire (English, German)
  are now read live like in the Gen 4 games: the catch is filed under its route right away, a Pokémon that leaves the
  boxes and the team is noticed, and the board shows how many Pokémon are in the box. (Not in the expanded-engine ROM
  hacks yet.)
- **The built-in 3DS player runs on AMD Radeon cards that crashed it** (RX 9070 XT with the 26.x driver: "3DS game has
  stopped" in the first second). The crash is in AMD's Vulkan driver with Azahar's libretro core since 2126.1 – the
  standalone Azahar is fine (azahar-emu/azahar#2742). The player now creates the graphics device the way standalone
  Azahar does and passes every image the core creates through the workaround found there; and should a graphics
  driver still stop the game in its first seconds, souldew starts it again right away in a more compatible Vulkan mode,
  then with Azahar's software renderer (slower, but no graphics card needed) – remembered for that graphics card and
  driver. New setting Settings › Emulators › "3DS renderer": Automatic (the default), Vulkan, Vulkan (compatibility)
  or Software. "Play 3DS games in Azahar" stays on the message when nothing helps. Crash reports from Windows now name
  the functions that led to the crash, for the next driver that misbehaves.
- **Safe graphics mode for a blank window (Windows, Linux).** Windows gets a second Start menu entry, "souldew (safe
  graphics)", and `souldew --safe-graphics` (or `SOULDEW_SAFE_GRAPHICS=1`) works everywhere: souldew then draws without
  the graphics card – slower, but the window shows. Settings › General says so and lets you pick another graphics
  backend, then "Restart normally".
- **The fast player starts games whose path has letters like ü or é on Windows.** A run named after the German
  "Blattgrüne Edition", or a Windows user name like "Jürgen", ended in "game not readable" and souldew fell back to the
  slower built-in player. Found in the diagnostics file of #61.
- **Randomizer: "Shop items" says which shops change** (#62 – thanks to BigPhitty for the report). The bundled
  Universal Pokémon Randomizer ZX only changes the special shops – department store floors, herb and vitamin sellers,
  the second counter of a Poké Mart – and never the regular Poké Mart list; in FireRed/LeafGreen that's Celadon
  Department Store 4F and 5F. The option now says so, instead of looking like it didn't work.
- **Security hardening from @Never-lab** (#56, #58 – thank you!): unpacking a zip refuses an oversized central
  directory, too many entries and deflate entries that would blow up far beyond their size (a "zip bomb" can no longer
  fill the memory or the disk), and the mGBA live-bridge script, library ROM and patch downloads, save files and the
  app's event stream are only handed to souldew's own pages – not to a typed URL or another program on the computer.
- The library no longer says Black/White read the PC boxes live – they read the team (with the catch location).

## 2.7.0

- **The 3DS games can be randomized.** X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon and Ultra Sun/Ultra Moon now go through
  the bundled Universal Pokémon Randomizer ZX like the Gen 1–5 games: the presets, plus totem Pokémon (Gen 7) and Mega
  Evolution options, a live progress line while the game is rebuilt, and one `.cxi` per player that the built-in player
  and Azahar start directly. Every computer builds the same bytes from the same seed (checked across Java versions), so a
  SoulLink join compares the games as before; with "Same world for everyone" the game is built once. A decrypted dump is
  needed – souldew decrypts nothing and says so when a file is encrypted. About 3 GB and well under a minute per game on
  an SSD. Playing in the Azahar app? Remove the game's update there for the run, it would replace parts of it.
- **Both editions of a pair can share one SoulLink** (#18). In a run without randomizer or ROM hack one player can
  play HeartGold and the other SoulSilver – likewise Red/Blue, Gold/Silver, Ruby/Sapphire, FireRed/LeafGreen,
  Diamond/Pearl, Black/White, Black 2/White 2, X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon and Ultra Sun/Ultra Moon.
  Joining says so ("You play SoulSilver, the host plays HeartGold – that's fine"), the host's run setup mentions it,
  and each player's live tracking, cover and trophies follow the edition they actually play. Encounters stay linked by
  area, so version exclusives need no special rule. Randomized and patched runs still need the exact same release – and
  a ROM that was patched before it was added to the library now counts as patched, too. Thanks to @Never-lab for the
  first version of this in #54.
- **Use souldew with a controller** (#33 – thanks for the request): library, boards, runs, settings, dialogs and menus
  now work with just a gamepad – on the couch or in Steam Deck game mode. The D-pad or left stick moves between
  buttons (held, it repeats), A presses, B goes back (closes the open dialog or menu first), L and R switch the page's
  tabs or the sections of the sidebar, Start jumps into the sidebar and the right stick scrolls; a select steps
  through its options with A (X goes back one). The buttons follow Settings › Controller. A clear ring shows where you
  are while the controller is in use and goes away when you touch the mouse or keyboard. While a game runs the
  controller stays the game's alone – pause it (ZL/LT/L2 or Home), open a menu over it or leave it in the corner, and
  the controller moves to souldew's menus; resuming hands it back once you let go of the button. Turn it off in
  Settings › Controller › "Navigate the app with a controller".
- **Zipped 3DS games show up in the library.** Adding a zip with a Nintendo 3DS game in it ("Pokemon Sun (USA).zip",
  2.6 GB) said the library was updated, but the game never appeared: souldew only looked for Game Boy, GBA and DS
  ROMs inside zips, and could only unpack up to 600 MB. Now the game is unpacked into your library folder as a normal
  file – whether you add the zip with "Add files", drop it into the library or pick it in "Search my Mac / PC" – and it
  is on the shelf like any 3DS game. The zip itself isn't copied into the library. Unpacking streams the game to disk
  (no matter how big), checks its checksum, checks the free disk space first and leaves nothing half-written behind
  if something goes wrong; a toast shows how far it is ("Unpacking Pokémon Sun … 40 % of 4.0 GB").
- **The built-in 3DS player has screen layouts:** top above bottom, side by side, large top with a small bottom
  screen, bottom above top, and top screen only – from the new button in the game's toolbar, switched right away
  without restarting the game. A click on the bottom screen touches it in every layout.
- **Already-patched ROM hacks can be linked to their hack.** A ROM that was patched before you added it
  ("kaizo-emerald.gba") still says Emerald in its header, so it showed up as plain Emerald and never on the Emerald
  Kaizo page. Its page now has "This is a ROM hack…": pick the hack (the hacks of that game, or "Other / unknown hack"
  with a name of your own), and the ROM appears on the hack's page as "Your ROM" with Play, New SoulLink and New
  Nuzlocke – remembered by its checksum, also after renaming it, and undone with one click. When the file name already
  says which hack it is, souldew asks "Looks like Pokémon Emerald Kaizo – link it?" on the ROM's page and in the message
  after adding it. Runs of such a ROM are hack runs: no vanilla level caps, the randomizer follows the hack's entry, and
  joining a SoulLink needs the very same ROM, like any patched run.
- **Zips with 3DS games in your library folders** are no longer passed over in silence: the library lists them under
  "Zipped 3DS games" with an "Unpack" button that puts the game into your library (the zip stays where it is).
- 3DS games and zips can be dropped into the library up to 8 GB (it was 600 MB, too small for most 3DS games).
- **Installing Azahar on Windows works again.** The one-click install stopped with "Entpacken fehlgeschlagen: ENOTDIR …
  plugins\\generic": Azahar's Windows zip names its folders with backslashes ("…\\plugins\\"), and souldew unpacked
  that folder entry as an empty file, which then blocked every file inside it. Folder entries are now folders, an empty
  "file" in the way of a folder gives way, and the download is unpacked next to the old install and only swapped in once
  Azahar is really in it – a failed or interrupted try changes nothing, and the next try starts clean (also after the
  broken installs of earlier versions). While Azahar runs, souldew says so instead of deleting half of it.
- **Install and start errors of the external emulators are in your language** – no internet, a GitHub error, no build
  for your system, a failed download or unpack, files in use – instead of German text for everyone.
- **When the built-in 3DS player stops, souldew says why and offers Azahar.** The message shows how the game ended
  (e.g. "exit code 0xC0000005 (access violation)"), with one click to play 3DS games in Azahar instead (Settings ›
  Emulators › Nintendo 3DS) and a "Save diagnostics" button. The diagnostics now hold the 3DS player's graphics card,
  driver and Vulkan loader, how its last games ended and what it wrote last (also kept in the data folder's
  logs/players.log across restarts).
- **3DS player on Windows / Linux graphics cards:** Azahar's core turned on optional Vulkan features (timeline
  semaphores, extended dynamic state, 8-bit indices, shader barycentrics/interlock, pipeline cache control) whenever the
  card offers them – although the device it creates for the player never enables them. MoltenVK on the Mac ignores
  that, other drivers may crash on it; the player now shows the core only what its device really has. It also picks the
  dedicated graphics card before an integrated one (CTRHOST_GPU=n picks another), checks every Vulkan step and reports
  a lost device instead of freezing, and no longer leaves a Windows error dialog behind when it crashes.
- **An encrypted 3DS game file is named as such** ("souldew and Azahar only play decrypted games …") instead of "the
  core couldn't load the game" – when you play it and when you randomize it.
- Settings › Emulators no longer says 3DS games only run in Azahar.
- **"Share to Discord" also works where `workers.dev` is blocked.** Some DNS filters (school, work or parental
  filters) block every `*.workers.dev` address, so linking and posting failed with "offline". souldew now talks to the
  bot at `api.souldew.app` and only falls back to the old address when that can't be reached at all.

## 2.6.3

- **A newer version of a ROM hack's patch is the one that's used.** Adding an update next to the old file
  ("Run&Bun 1.08" beside "Run&Bun 1.07") said "Library updated", but the hack's page, Play and new runs kept using the
  old version – on Windows always the older file. The newest version now comes first (by the version in the file
  name, else the file added last), and when a hack has several patch files its page and the new-run wizard let you
  choose between them, each shown with its file name.
- **Patches for hacks souldew doesn't know show up in the library.** They used to be added without appearing anywhere
  but the new-run wizard. Now each gets a card on the ROM hacks shelf, named after the file with its version
  underneath, and a page like the known hacks have: the base game when the patch says which ROM it needs, Play and
  "Save patched game" once that ROM is in your library, new runs, and a version picker when you have several.
- **Adding files says what was actually added** – "Added: Pokémon Run & Bun 1.08 (patch)", "2 games and 1 patch
  added", "Already in your library", or which files held nothing souldew can use – instead of always "New games are
  on the shelf".

## 2.6.2

- **Randomized SoulLinks with "only sensible items" for trainers build the same game everywhere.** On Gen 4/5 games this
  option added weakness berries in an order that depended on the Java version, so two computers with different Java
  could build different ROMs from the same seed and settings. souldew now ships a fixed copy
  of the randomizer's one affected class, so every computer builds byte-identical games. New
  "Nuzlocke hard mode" runs on DS games get different trainer items than before; existing runs keep their files.
- **Undoing a death in a deathless Nuzlocke only reopens the run when no other death stands** (#35). When a second
  Pokémon had died after the run ended and you undid the first death, the run went on with a dead Pokémon on the
  board; now the remaining death becomes the reason the run ended, and the run reopens once no death is left.
- **A bonus Pokémon's death counts like any other** (#37): marking a kept shiny or gift as died on the Routes page
  ends a deathless Nuzlocke, and undoing it reopens the run – also after a "box" blackout.
- **"Box" blackout waits for Pokémon you haven't filed yet** (#36): a living Pokémon in your team that still waits in
  "From your game" (a held shiny, a gift, a catch while auto-assign is off) now keeps the run going.
- With auto-death on, a new catch that is already knocked out when it is first read is marked dead right away (#39),
  like any Pokémon tracked before – instead of only asking.
- With "a missed encounter costs the whole pair/group" off, the partner's catch from that area now counts for the
  type rule like every other Pokémon in the team (#38). The stream API docs explain what `failed` means then.
- The browser copy of a run is written once changes settle instead of on every change – live HP in battles no longer
  writes the whole run each time (#44).

### Security

Hardening found in a code review and reported by @Never-lab – thank you:

- **The stream API answers Chrome's "private network" check only where the request itself may get through** (#41):
  with a token set, for the public sprites and data, and for the pages allowed without a token. A website that would
  be turned away anyway no longer gets that permission ahead of the request.
- **Error answers no longer carry the randomizer's raw output** (#43), which is full of local file paths; it goes to
  the app's log instead.
- The stream API docs recommend sending the token as a header from `fetch` and keeping it out of page addresses
  (#42).

## 2.6.1

- **Joining a SoulLink works with another release of the same game.** A normal run (no randomizer, no ROM hack) used
  to accept only the host's exact release, so e.g. Platinum Rev 1 couldn't join a run hosted with the original
  Platinum, although everyone plays their own copy anyway. Now any release of the game fits – another revision,
  region or language; the host's exact release is still picked first if you have it. Randomized and patched runs
  still need the exact release (everyone builds the same bytes there), and the message now names it – e.g.
  "Pokemon - Platinum Version (USA)" – and lists the releases you have, instead of only a CRC32.

## 2.6.0

- **The fast player: DS, GBA and Game Boy games at full speed, with fast-forward that really reaches 4× and more.**
  The games now run in the real emulators directly on the computer – melonDS (the same engine as the melonDS app,
  with its recompiler), mGBA and Gambatte – instead of inside the app's browser engine. A Mac with Apple silicon
  runs Platinum at about 9× and Black 2 at about 7× of full speed (before: about 1.6× for the heavy DS games), GBA
  and Game Boy games far beyond that – headroom that weaker PCs need for full speed. Live tracking, cheats, save states, the
  in-game save, the touch screen, controllers, screenshots and the partner's mini view work as before. Save states
  made in the old player can't be loaded in the new one (and the other way round); your in-game saves carry over.
  Settings › Emulators › "Fast player" switches back to the old player, and a game the fast player can't start opens
  in the old one by itself.
- Black/White (1 and 2) run in the fast player with their in-game save: saving and starting again from that save was
  checked in Black. HeartGold starts in it and holds 4× in a first short test on a Mac; a full HeartGold/SoulSilver
  run hasn't been checked yet.
- Fast-forward music (Settings › Turbo music) works in the fast player too.
- The 3DS player sends its commands to the emulator in batches, like the fast player – long sessions no longer pile up
  memory in the app's page.
- **Share to Discord (Live runs):** link souldew to your Discord account once (Settings › Discord, with the code from
  `/live connect`) and share big moments to #live-runs on the souldew Discord – from the death notice, a graveyard
  entry and the notice when a run is wiped, over or won. Each post is a card in souldew's look: the headline, what the
  Pokémon fell to (species, level, wild or trainer battle, the place sign where it happened), every player's team side
  by side with the fallen group marked, and the run in numbers. Shared moments stay marked "Shared ✓" – also when a
  partner shared it first. The link only lives on your computer (not in runs, invites, exports or diagnostics), the
  page never sees it, and streamer mode covers your Discord name. Nothing is posted unless you press the button.
- A death read live now keeps the place it happened at (the place sign), not only the battle it fell in.
- **"What's new" after an update is easy to read:** the release notes show as a list with bold headings instead of
  raw text that broke lines in the middle of sentences. The update feed carries them unwrapped too, so older versions
  show the next notes in whole lines.
- The symbols on the trophy medals sit exactly in the middle (they were half a pixel right and low; the rings and the
  crown sat too high).
- Starting a run again when its game is gone: the hint now names the real button, "Adjust settings …".
### Security

All found in a code review and reported by @Never-lab – thank you:

- **Run data saved by the app can't be pinned with a date far in the future** (#19): the app already ignored a change
  that claimed to be made days ahead (it would win over every later change of that entry), but the copy souldew keeps
  on disk accepted it. Both now apply the same limit (one day ahead at most).
- **Files of a run stay in the run's folder** (#20): the ROM, save and spoiler log of a run are looked up by name in
  its `run.json`; a damaged or hand-edited name (`../…`) or a link inside the folder that points elsewhere could make
  souldew start, serve or overwrite a file outside the run. Every such path is now checked, also after following
  links. Along the way: a 3DS run no longer offers its ROM as "Save my save file" (3DS saves live in the player's
  own folder).
- **An installed app never takes an unsigned update** (#24): a build without the release's public key (a fork, or a
  build made without `--init-key`) used to accept an update feed that was only protected by HTTPS. Installed apps now
  refuse to look for updates without the key; only development (`npm run app`) may check an unsigned feed. The
  official releases always carried the key and are not affected.
- **Overlay texts are escaped for every place they can go** (#26): the OBS overlays escaped names for element text
  and double-quoted attributes, not for single quotes or backticks. No overlay used such a place, but now the escape
  covers them too, a player slot reaches the overlay's styles only as p1–p4, and the emulator page's "Click to start"
  label is set as plain text. The example in `docs/STREAM_API.md` escapes the same way.
- **"Allow" for an invite code checks the 4 digits** (#22): both apps show the same 4 digits when the right two
  people are talking to each other, but the host could press Allow without comparing them. Now the host types in the
  digits the joining player's app shows; Allow stays off until they match, and the app sends the invite only with the
  matching digits. Joining between this version and 2.5.0 keeps working (the digits are computed the same way).
- **The Pokélink bridge answers fewer pages** (#25): it used to let any page served from this computer
  (`localhost` on any port – a dev server, another program's web page) read your teams. Now it answers themes opened
  from disk, Pokélink's own sites and souldew's own pages; a theme served by another local web server needs the new
  switch **Also themes from another web server on this computer** on the Stream page. A theme added in OBS with
  **Local file** ticked now connects too (OBS serves those from its own `http://absolute/` address, which the bridge
  didn't know). SECURITY.md lists what the stream features show on purpose (teams and other spoilers) and what they
  never do (keys, codes, paths).
- **Stream API and the app's private data are tighter** (#21):
  - Without a token the stream API (`/api/v1`) now answers OBS (browser sources and **Local file** sources), scripts
    and souldew itself. Layouts opened from disk in a browser and pages of other local web servers need the token or
    the new switch **Pages on this computer without a token, too** on the Stream page – a page from disk can't be told
    apart from a sandboxed frame on a website. Installs from before keep the old rule (the switch starts on), so
    existing layouts keep working; new installs start with it off.
  - The app's own requests for the run pack (room key), a run's files and spoiler log, the Discord webhook, the stream
    token and the folder list now need to come from the app itself (its header or a same-origin request) – a typed
    URL or another program gets nothing. The OBS overlays don't use any of them.
- **The library only copies from places you chose** (#23): adding games took any file path the page sent, and
  "Use a folder" any folder. Now files come only from the places "Search my Mac / PC" looks through, folders already
  in your library, and files or folders you picked in souldew's own file dialog (the app registers those itself – a
  page can't). "Use a folder" takes only a folder picked there. In the browser version (`npm start`) "Search" and
  uploading files work as before; see `docs/DEVELOPMENT.md` for including a folder there.

## 2.5.0

- **Nintendo 3DS games play inside souldew**: X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon and Ultra Sun/Ultra Moon run
  in the play view like every other game – Azahar's core, both screens, sound, touch screen with the mouse,
  controller, savestates, fast-forward, screenshots and the "saved in the game" indicator. Live data comes straight
  from the game's memory: the team, the battle panel (wild or trainer) and the "You are here" sign with the place
  names from the game itself – checked in Omega Ruby, Sun and Ultra Sun. Windows and Linux get the same player (it needs
  the graphics driver's Vulkan; without it 3DS games open in the Azahar app, which also stays available by choice).
- **Trophies and Pokédex up to Alola**: Kalos and Alola count in the Pokédex (#809), with their own medals and the
  new "Kalos Complete" and "Alola Complete" achievements; the Gen 6/7 starters, Sylveon, the Kalos fossils and X/Y's
  roaming bird count for their achievements, and "Time Traveller" now asks for all seven generations (already
  unlocked stays unlocked).
- **Trophies: a hack run counts for its base game's generation** – Blaze Black 2 Redux or Blaze Black were counted as
  Gen 4 ("a DS game"), so "Time Traveller" and the per-generation numbers missed Gen 5; 3DS runs count as Gen 6/7.
- **Trophies count what really happened:** a savestate loaded back over an evolution no longer counts it again
  ("Evolution Master", "Glow-Up", Gyarados); a SoulLink death on your partner's side no longer gives you its killer
  trophies (Magikarp, the rival, Miltank …); a bonus Pokémon lost in a solo run counts as a death ("Deathless" and the
  clean-badge ones); SoulLink twins are judged by what both of you caught, not by what it evolved into; in Sun/Moon and
  Ultra Sun/Ultra Moon (no badges) "before the first badge" means before the first boss. Every run is read again
  once, deleted ones get their generation from their game.
- The category medals no longer show Platinum as reached while an open achievement is missing, and categories without
  secret achievements (Journey, Skill, Randomizer) have a Platinum step of their own before Master.
- **SoulLink "New attempt"** (#6, checked with two apps over the real sync): whoever reloaded the join page of the new
  run – or restarted the app before building – took the host's seat and renamed the host for everyone. The seat now
  comes from the choice stored for that run. A pre-patched hack's game file is named after the hack on the joining
  side too ("Robin - Radical Red", not "Robin - FireRed").
- **Battle helper for Gen 6/7**: the type chart knows Fairy and that Steel no longer resists Ghost and Dark; the
  species picker offers up to #721 / #809 in 3DS runs. The moves of X/Y to Ultra Sun/Ultra Moon (Moonblast, Leafage …)
  and their held items have names and values now – with names missing, the helper would have left out every move.
- **Absorb, Mega Drain, Solar Beam and Sky Attack** had Let's Go's power in Gen 1–5 battles (40 / 75 / 200 / 200) –
  now their own (20 / 40 / 120 / 140). Unbound's Spotlight is that move now, not left out.
- The play view's buttons stay on one row in a 1100 px window.
- A 3DS game that stops (or can't start) says so in the player in the app's language, and a quick save / load in that
  moment no longer waits forever.
- The library's live note for 3DS games no longer says "in Azahar" – they run in souldew's own player.
- The battle helper judges by the running game's generation: 3DS battles used Gen 4's chart and moves (no Fairy
  attacks, Steel resisting Ghost and Dark, Tackle at 35), Black/White's Gen 4 move power; 3DS teams name held items.
- **Checked with real saves** (players' saves from the internet: Ultra Sun before Tapu Koko, a finished Omega Ruby, Y,
  HeartGold, Black, Silver): the team, the place sign, a legendary battle, a catch filed under its place, in-game
  saving and savestates. Fixed along the way:
  - In X/Y to Ultra Sun/Ultra Moon a **paralysed Pokémon showed as asleep** – the 3DS games number their status
    conditions instead of using the older games' flags.
  - A **Bad Egg** in a 3DS team hid the team (in the first slot) or everyone after it.
  - Nuzlocke: the question after a wild battle without a catch **suggests the place you're at** (where the game shows
    a place sign) instead of the first open area.
  - Savestates of Sun/Moon and Ultra Sun/Ultra Moon no longer say "0 badges".
- **SoulLink with a 3DS game:** joining, or building a new attempt, could take whichever 3DS game came first in the
  library (3DS files have no CRC32 to compare) – now the run's own game, or a message to add it.
- **The 3DS player is sturdier:** it no longer stalls when the play view reconnects to a running game, a refused save
  or load no longer waits forever, the error message of a game that can't start reaches the player, Windows user
  names with letters like "ü" work in the 3DS paths, and big pictures (3× resolution) are handled with less copying.
- Omega Ruby/Alpha Sapphire's place sign reads its own table first (another file of the right size could be taken),
  and a damaged 3DS ROM can no longer keep the background ROM reading busy.
- The Roseli Berry has its name (it had none, so held items were left out for a team holding one).
- A fresh library says "Ready to play" instead of "Pick up where you left off".

### Known issues

- Sun/Moon and Ultra Sun/Ultra Moon have island trials instead of gyms: no badges are read there, so badge trophies
  and level caps don't count in those runs.
- DS games (HeartGold, Black …) show their place names in English in the German app.
- 3DS savestates are tied to the system they were made on (a Windows state doesn't load on a Mac); the player says so
  instead of loading it.

## 2.4.0

- **Pokémon Unbound and Radical Red are read live** (a player's report: neither synced anything). Your team with its
  held items, the place sign with the games' own place names, the battle panel and new catches now work in both.
  Checked in the games: Radical Red from a new game (starter, the rival, Route 1, a real catch), Unbound with a save
  (a team of six, the Battle Frontier, the Battle Tower, Icy Hole, wild and trainer battles, a new team member filed).
- **Types come from the game itself**, for every game: each Pokémon's types, the type chart and, where the game has
  them, the moves' types. Hacks that added Fairy (Unbound, Radical Red, Run & Bun, Renegade Platinum, Blaze Black 2
  Redux) or retyped Pokémon show what the game really uses, with its matchups. **Too Many Types** shows its own types
  under the game's names, with their matchups, instead of none. In a GBA battle the helper follows a type change during
  the battle.
- **Level caps for more games**, worked out from the game's own trainers: Ruby, Sapphire, Emerald, FireRed and LeafGreen
  (also German), Diamond, Pearl, Platinum and Renegade Platinum – with badges now read live in those games. Where the
  caps can't be told with confidence (Unbound's difficulty settings, Radical Red's and Light Platinum's second set of
  leaders, Blaze Black 2 Redux's Challenge Mode, Run & Bun, Too Many Types) no cap is shown rather than a wrong one, and
  "Level cap: unknown for this game" is gone – the cap only shows when it's known and the run uses caps.
- **The app stays responsive the first time you open a big game**: reading the ROM (place names, types, caps) runs in
  the background, so nothing else waits for it, and a damaged ROM file can no longer hang souldew.
- **The library says what souldew can read for each game** – team, held items, place, battles, catches, types and
  level caps – worked out from your ROM. In the game, held items and moves that can't be named are left out instead of
  showing wrong ones, and "Save diagnostics" records what was confirmed.
- The battle helper shows the moves Unbound and Radical Red really have (they number newer moves their own way), and a
  pre-patched Radical Red ROM or the official Unbound patch is recognised as that hack in the library, when you play it
  and in a new run.
- Not for Unbound / Radical Red yet: the Rare Candy cheat.

### Known issues

- Unbound's own level cap (its difficulty settings) isn't read yet, so no cap is shown there.
- In GBA games a catch sent straight to the PC is filed once that Pokémon joins your team.
- In DS and Game Boy battles the type helper uses the Pokémon's own types, not type changes made during the battle.
- German Ruby/Sapphire: badges and level caps stay off until their save layout is confirmed.

## 2.3.1

- **OBS overlays keep working from run to run** (#8): the links on
  the Stream page now follow the current run – the one open in souldew – so a new run, a joined SoulLink or another
  game no longer means adding every overlay to OBS again. They switch live, without OBS reloading them. The Stream
  page's Run menu can still pin the links to one run, and links from earlier versions keep showing their run. The
  Pokélink bridge and the stream API's `current` streams follow along too.
- **OBS overlays no longer grow while the team fills up** (#7):
  every widget now fills exactly the size of its browser source – the team strip and the team card keep six places,
  the counters a place for the badges, "You are here" one plate per player, and long names are shortened – so the
  overlay keeps its size and position in your scene from the first catch to a full team. A run with more players
  than the source was made for, or a browser source set smaller, scales the widget down instead of cutting it off.
- **When a game runs too slowly on your computer, the play view now says so and what helps** (#4 – Platinum lagged
  and crackled in the built-in emulator while the melonDS app ran it fine): the built-in emulator runs the whole DS on
  one processor core, without the tricks the melonDS app uses, and Platinum's overworld needs ~12–14 ms per frame
  even on an M1 – of the 16.7 ms a frame may take. A slower PC then plays at half speed, and the sound crackles
  because only half of it gets made. If a game stays clearly below full speed for about ten seconds, a note under the
  game shows how fast it really runs and what helps: the melonDS app for DS games (one click in Settings ›
  Emulators, the run syncs on every in-game save), another graphics backend on Windows and Linux, and power settings.
- **A USB microphone or headset no longer takes the controller's place** (#2): on Windows some of them show up as a
  game controller, and when one was listed first, souldew used it and the real controller (a PS5 controller in the
  report) pressed nothing in the game. souldew now picks the controller itself – a real one, skipping microphones,
  headsets and devices with hardly any buttons – and Settings › Controller has a new "Controller to use" choice
  that lists every connected device; the one you pick is remembered and used whenever it is connected.
- **Battle helper: your choice where it sits** (#10): two small buttons on the panel move it to the left or the right
  of the game and fold it in to one line (the opponent, and a catch rule only when it says "don't"). souldew
  remembers both. If the host switched the type matchup help off for a run, it stays off.
- **Battle helper for your whole team** (#11): a new "Your team against …" list shows every team member's best hit
  on the opponent and the opponent's worst for it – who to send in at a glance. Black 2: the panel
  now follows a switch – it showed your lead's moves, matchups and HP for the whole battle – shows the HP of every
  team member during the fight, and shows a trainer's next Pokémon once the first one is down (it stayed on the
  first one at 0 HP). HeartGold/SoulSilver double battles show both opponents and both of your Pokémon.
- **The battle helper no longer disappears in a long battle** (#12): in 2.2.0 it vanished after about 90 seconds in
  Black 2 (fixed in 2.3.0, which reads the game's battle flag – checked again: two minutes in the battle menu, the
  panel stays); now it also keeps the opponent through a moment where the game rewrites its data, and in
  Black/White and Black 2/White 2 a single odd reading of the battle flag no longer ends the battle on the panel.
- **German, French, Italian and Spanish FireRed/LeafGreen are read live** (Feuerrote/Blattgrüne, Rouge Feu/Vert
  Feuille, Rosso Fuoco/Verde Foglia, Rojo Fuego/Verde Hoja – also randomized, #16): they showed "No live data for this
  game". Their memory layout is now in the table – the team, battles, the place sign and the Rare Candy cheat. The
  addresses come from two trackers that run on these versions and agree, and were checked in the German games
  (Feuerrote and Blattgrüne; French, Italian and Spanish ROMs weren't at hand): Charmander from Oak lands under
  "Starter", the rival's Squirtle shows as a trainer battle with the HP going down as on screen, a Rattata caught on
  Route 1 lands under "Route 1", and the place sign says Pallet Town / Alabastia and Route 1. Two things the check
  found are fixed too: the Pokémon of German, French, Spanish and Italian GBA games were read as unknown ones – their
  names weren't recognised (also German Ruby/Sapphire since 2.3.0) – and German FireRed/LeafGreen named places after
  the Fame Checker's list ("Arena Marmoria" on Route 1).
- **Run & Bun: the starter and your catches are filed** (#3, also in other expanded-engine hacks):
  about every second Pokémon was read as an egg – Run & Bun stores the IVs one bit further on than the original
  games – and never reached the run, and the search for the team gave up after half a minute without one, long
  before the starter. Checked in the game: Chimchar lands under "Starter", a Zigzagoon caught on Route 101 under
  "Route 101". Pokémon whose names the game shortens (Corviknight, Crabominable, Fletchinder …) are recognised, and the
  title screen no longer claims you are in Petalburg City.
- **Run & Bun: the battle panel follows the battle**: it didn't know who was out – after a switch it kept showing your
  lead, with its moves, its matchups and an HP bar that didn't move while the other Pokémon took the hits, a trainer
  who switched kept their first Pokémon on the panel, and a trainer with a single Pokémon (your rival's first battle)
  counted as a wild battle, so the Nuzlocke catch rules showed up there. souldew now finds the hack's own battle data
  in its memory and reads who is out on both sides, and tells wild from trainer battles by the opponent's trainer
  ID. Checked in the game: a switch in a wild battle and the rival's Mudkip on Route 103, HP as on screen. In a double
  battle it follows the left Pokémon of each side, and its partner once the left one is down.
- **Enter every Pokémon the game holds by hand**: the species picker only offered the base game's generation – no
  Sinnoh starters in Run & Bun. It now follows the ROM: up to #905 in Run & Bun, the Gen 4/5 Pokémon of Light
  Platinum, the randomizer's Pokémon, and a hack's own creatures under the names the game gives them.
- **More ROM hacks in the library**: Too Many Types and Too Many Types 2 are recognised, and
  a hack's details now say how far live tracking works for it (read live, with limits, not checked yet) and what to
  know – e.g. that Too Many Types' own types aren't known to souldew. A patch named after the longer of two hacks
  ("Too Many Types 2") is linked to that one.
- **Too Many Types and Too Many Types 2 are read live** (#3): checked in both games – the starter (Fennekin,
  Chimchar) lands under "Starter", a real catch under its route (Poochyena → "Route 101", Sewaddle → "Route 121"), the
  place sign, wild and trainer battles with HP as on screen and switches. Too Many Types 2 showed nothing useful
  before: the game keeps its Pokémon names, its team and its battle flag elsewhere than Run & Bun, so it read as plain
  Emerald. Both hacks have types of their own (57 and 80) that souldew doesn't know: instead of the official – wrong –
  ones, souldew now shows no types, matchups or type rule for their Pokémon, and the battle panel says why.
- **Patches and already patched ROMs are recognised by their checksum**: a patch is linked to its hack by what it
  makes, whatever the file is called (a "1.1.1 mirror.bps" is Too Many Types 2), and a ROM that was patched before you
  added it shows up as the hack – in the library, when you play it and in a new run – instead of as Emerald.
- **Randomizing Gen 5 ROM hacks with the Fairy type works** (Blaze Black 2 Redux, Volt White 2 Redux …): creating a
  randomized run stopped with "Randomizer error: … attackingType is null" (or "pk is null"). The randomizer now keeps
  the hack's Fairy type as it is, uses the Gen 6 type chart for its choices, and leaves static encounters unchanged
  where the hack rewrote their scripts. Checked with every preset.
- **Leaving right after a change no longer leaves you "online"**: a change made a moment before closing a SoulLink
  (a death, a restart) was sent after the goodbye and made the partner see you online for up to 45 seconds. The
  goodbye now follows it.
- **"New attempt" keeps the players together** (#6): when a SoulLink was over and more than one player pressed "New
  attempt", each of them built a new run of their own – with its own connection, so the sync stopped working. Now the
  first one to press it builds the new run, and everybody else sees "… is already building the new attempt" and gets
  the invite to join it; if the new run is already there, "New attempt" opens the invite – or the new run itself, for
  whoever built it – instead of building a second one. "New attempt …" in the run list opens the SoulLink first, so
  the others see it too. Works with 3 and 4 players.
- **Black/White and Black 2/White 2** (thanks to a player's reports, #5, #9, #13, #14):
  - No more battles that aren't there: opening a Pokémon's summary (to look at or swap its moves) in Black 2 and
    White 2, and Bianca's catching demo in White 2, put the catching demo's Pokémon (Lillipup) on the battle panel.
  - White: after Professor Juniper's catching demo on Route 1, its Patrat stayed on the panel as a trainer battle until
    your next real battle. White's battle flag is now checked in the running game, so every battle – the demo too –
    leaves the panel the moment it ends. While the demo runs it still shows: the game flags it like a real battle.
  - Status conditions show what the game shows – poison, burn, paralysis, freeze or sleep. Before, every Pokémon with
    a status condition showed SLP: Gen 5 stores them differently from Gen 4.
  - Level caps: the board, the play view and the stream API now know the badges and show the cap – the ace of the
    next gym leader, after the eighth badge the Elite Four (unmodified game, Normal mode – not for ROM hacks, whose
    trainers have other levels).
  - Catches an older souldew filed under a number ("#6") get their place name once you play the game again, for
    every player of the run.
- Held items are shown by name on the board and in the play view (Gen 3–5), in your app's language (#15) – before it
  only said "Holds an item". Hacks on an expanded engine (Run & Bun) number their items their own way and keep "Holds
  an item".

## 2.3.0

**Turbo music fixed** – the known issue from 2.2.0.

- Turbo music no longer sounds fast after a scene change (GBA and Game Boy): with the new timing the
  emulator's sped-up sound came out chopped or at a jumping pitch, and slowing it back down didn't help. While
  fast-forwarding every game now plays its sound at normal pitch, skipping ahead, as DS games already did: "Music
  continues" plays the music recorded at 1× over it, and "Sped-up original" is that skipping sound.
- "Music continues" now never plays the game's own fast-forward sound – that skipping sound is what sounded like
  sped-up music after a scene change on Windows, and why "Music continues", "Sped-up original" and "Plain" then all
  sounded the same. A song that wasn't heard at normal speed yet keeps the music that played before it; only with
  nothing recorded at all is fast-forward quiet until the music has played for a few seconds at 1×.
- When the emulator rebuilds its sound (on Windows when the graphics driver or Chromium's GPU process restarts), the
  turbo music keeps every song recorded so far instead of starting from nothing.
- The chosen turbo audio mode always wins: "Mute" silences every path to the speakers while fast-forwarding, and a
  turbo mixer that fails on the audio thread is replaced by a fresh one instead of letting the sped-up sound through.
- "Save diagnostics" now shows how the sound is wired: every audio context the emulator made (and when), what feeds
  the speakers, the levels heard per path, graphics-context losses and GPU process restarts with their times, and a
  "leak" entry whenever sound was heard while fast-forwarding where the mode says silence.
- Sound cards set to 96 or 192 kHz: the emulator's sound now runs at 48 kHz (44.1 kHz for 88.2/176.4 kHz) and the
  browser converts it once – the same as on most PCs, with half the work for the turbo mixer or less.

**Turbo without a brake** – players asked for it.

- New in Settings › General: "Full-power turbo" (on by default). While fast-forwarding the game may now use almost
  every display frame in full instead of three quarters of it, in short slices that let the app's own work and your
  clicks and keys go first. DS games on DeSmuME (HeartGold/SoulSilver, Black/White) also skip drawing more of the
  frames nobody sees at that pace. Turbo never steps down with it ("Step down when the computer can't keep up" is off
  then). Normal speed is unchanged. Measured on an M1: GBA "Max" 12.2× → 13.6×, HeartGold's opening 4× 3.2× → 3.6×,
  and the app stays at the display's full rate while fast-forwarding (45 → 75 Hz on a 75 Hz screen), with clicks
  answered about twice as fast.
- Where a game still can't reach the chosen speed, the computer itself is the limit: the built-in DS emulator runs on
  a single CPU core, and HeartGold in town takes ~10 ms per frame on an M1 – about 1.6× is all it can do there, with or
  without the brake. We measured every way around it on an M1 (HeartGold, Azalea Town): frame skipping (none or 9 of
  10 frames – the same), DeSmuME's 3D and timing options, the single- and multi-threaded build and the older
  "DeSmuME 2015" all take 9.7–10.8 ms per frame; melonDS still can't load HeartGold/SoulSilver and Black/White saves
  ("A communication error has occurred") and is slower than DeSmuME in the 2D menus anyway.

**Honest turbo steps**

- When a scene can't keep up, the speed in the bar now shows what the game really runs at ("≈1.6×", in yellow) –
  the step you picked moves to the small tag above it ("set: 4×").
- souldew remembers per game how fast fast-forward gets on your computer. Steps it never reaches there aren't offered
  any more: with HeartGold on an M1, `T` and the +/– buttons go 1× → 4× instead of 2× → 3× → 4× that all play at the
  same ~1.6×. The highest step stays – it runs as fast as your computer manages, up to 4×, so lighter scenes (menus,
  houses, the opening) still get the full speed – and says so when you switch to it ("4× – this computer usually
  manages ≈1.6× in this game"). On a faster computer, or in games that hold the steps, nothing changes.

**"You are here" for Black/White and Black 2/White 2, read from the game itself** – thanks to a player's report (#1).

- The place sign in the play view now works in Black, White, Black 2 and White 2 (randomized ones included): the
  route or town you're in, and in a run whether its first encounter is still open.
- souldew now reads the place names and which map belongs to which place straight from the ROM – the same names the
  game shows when you enter a route – instead of only from its own tables. ROM hacks with their own maps and place
  names show those. The Gen 4 games in other languages than English can now show the sign as well, in the game's
  language (not tested on every language yet).
- A game without location data no longer says "Location appears once you're in the game" forever; it says the
  location isn't available for this game yet.

**Smaller changes**

- The library no longer links to ROM hacks or their download pages. The known hacks are still listed – with
  description, difficulty and base game – so souldew recognises them and applies a patch file you add yourself.
- New run rule "Show type matchup help" (on by default): the host decides when creating a SoulLink or Nuzlocke whether
  the battle helper in the play view shows how your moves land, what hits you and the weakness charts. Off hides it
  for every player. Only the host can change it later (board › Rules), and every change shows up in the log. Runs
  from before keep the help.
- The "Buy me a coffee" button gets a visitor now and then (every few minutes, never while a game is running):
  Pikachu peeks out of the cup, Snorlax naps on it, a Poké Ball wobbles and pops, or Jigglypuff hops by – a few
  seconds of pixel art, no sound, and none at all with "reduce motion" or once you've clicked the button.
- From the fifth start on, souldew may now and then (rarely, at most every few days) thank you in a window that looks
  suspiciously like an old shareware "please buy a license" nag – in full old-Windows glory, on every system. souldew is
  and stays free: the window only jokes, offers the coffee link and closes with Esc. Settings › About turns it off.

**Open stream API – build your own overlay layout**

- Streamers who design their own OBS layout can now read souldew's data without its preset look: the current run as
  JSON (players with their colours, every team with species, nickname, level, HP, status, held item, shiny and
  sprites, linked groups, graveyard, encounters per route, each player's location and battle, badges and level cap,
  the run's rules), plus a live event stream for catches, deaths, level-ups, evolutions, location changes, battles
  and wild encounters, badges and the run's start and end. The same sprites the app shows (front, back, shiny,
  menu icons, artwork, animated) come from the app too.
- Safe by default: on this computer only, read-only, nothing private (no ROMs, saves, file names, invite codes or
  spoilers); other websites need a token you can switch on. Address, copy button and docs are on the Stream page
  under "Open API"; the documentation with copy-paste examples is in [docs/STREAM_API.md](docs/STREAM_API.md).

**A surprise on legendary encounters**

- Meet a legendary or mythical Pokémon while live tracking runs, and there's a 1-in-4 chance that the stream overlay
  shows a small pop-up with a joke about that very Pokémon ("Mewtwo has entered the chat. souldew's developer has
  entered the coffee shortage.") and the "Buy me a coffee" link with a QR code – for about 12 seconds, at most once
  every 20 minutes and once per species per run. Jokes in all five languages.
- It shows in the Alerts overlay – no extra setup, and no spoiler on the Stream page. On by default; Settings › About
  switches it off. Custom layouts get it as an event from the open API.

**Trophies: a Pokédex across all your runs, achievements and medals** – new in the sidebar.

- **Pokédex:** all 1025 species, with what you caught (evolutions count) and saw in every SoulLink and Nuzlocke on
  this computer – first catch with run, date, route and nickname, shinies, how many died, and your whole history with
  each one. Filter by generation, type and caught/seen/missing, or search. Species from Gen 6 on aren't in any game
  souldew plays yet: they're listed, greyed out, and say so.
- **102 achievements** in six categories – from "Gotcha!" and "Eight for Eight" over "Untouchable" (win without a
  death), "Soul Twins" and "Chaos Tamer" to the classics: "Rollout Trauma" (Whitney's Miltank), "Abra Used
  Teleport", "Too Much Water", "Bird Jesus", "It's a Magikarp Moment" and a few secret ones. All of them fit the usual
  Nuzlocke rules (dupes clause, type rule), and "complete" Pokédex goals leave out event-only mythicals like Mew. Five
  rarities, unlock dates, progress bars, and a toast when one unlocks while you play (no sound).
- **Medals** in a medal case – one per category, one per regional Pokédex and the Champion's Medal, from bronze to
  master. Original pixel-art designs.
- Everything is worked out from the runs souldew already records (catches, deaths and their cause, badges, the end
  of a run, the live data while you play) and stays on your computer. Your existing runs count from the first start;
  a deleted run's catches stay in the Pokédex.

**ROM hacks and randomized games: names straight from the game** – checked game by game (see
[docs/TESTED_GAMES.md](docs/TESTED_GAMES.md)).

- A randomized game or a ROM hack now always shows the game's own place names – also when the game's language
  isn't the app's. New catches are named the same way, so catches in Black/White and Black 2/White 2 get their place
  name instead of a number, and a hack's catches get the hack's names.
- GBA ROM hacks that put other Pokémon into the game (Light Platinum: 141 of them, e.g. Venipede where Weedle was, or
  Turtwig) now show the Pokémon the game shows – before, souldew showed the original game's Pokémon of that number, or
  nothing. A Pokémon only the hack has gets the hack's name.
- **Run & Bun** is tracked live: team, battle and the place sign, although it runs on an expanded engine with its own
  Pokémon numbers and memory layout (souldew finds both from the game itself). Other hacks on an expanded engine
  (Unbound, Radical Red …) are tried the same way and say that live tracking doesn't support them when their team
  can't be found – never wrong Pokémon. Catches can still be entered by hand.
- Hacks that add the **Fairy type** or retype Pokémon (Renegade Platinum, Blaze Black 2 Redux) now show the hack's own
  types on the board, in the battle panel and for the type rule – with Fairy's matchups in the battle helper.
- Blaze Black 2 Redux (and Gen 5 hacks like it) now gets the place sign.
- Game Boy hacks that moved the game's memory (Crystal Legacy keeps it 11 bytes further on) are read again: team,
  battle, place sign and the Rare Candy cheat find their data from the hack's own code. Before, Crystal Legacy showed
  no team and a place stuck on New Bark Town.
- Black/White and Black 2/White 2: the battle panel shows the opponent's HP as it goes down (it stayed full) and your
  Pokémon's HP during the fight, and no longer keeps showing the opponent for up to two minutes after a fight.
- Platinum, Pearl, Black and Black 2: battles show up on the panel when they start and leave it when they end (a wild
  battle in Platinum showed up late and stayed after running away), and a catching demo is no longer taken for your
  own battle.
- Red/Blue/Yellow and Gold/Silver don't store where a Pokémon was caught: a catch right after a wild battle is now
  filed under the place the sign shows (before, every catch went to the inbox). Gifts and trades still go to the inbox.


**Known issues**

- **Run & Bun:** during a battle the panel shows your own Pokémon's HP from before the fight, and whether it's a wild
  or a trainer battle is a guess.
- **Unbound, Radical Red and other hacks on an expanded engine** weren't tested in the running game. If souldew can't
  find their team, the play view says live tracking doesn't support the hack – enter catches by hand there.
- **Renegade Platinum** and **Light Platinum:** place names, Pokémon and types come from the game file and were
  checked there; a full play-through with catches is still to come.
- **White 2:** team and places are checked, the battle panel only in Black 2 so far.
- Original games in languages other than English and German count as modified: they show the game's own place
  names (in the game's language) instead of the translated ones.
- **Trophies from earlier runs:** catches, deaths, badges and wins of runs from before 2.3.0 count, but moments
  souldew only notices while you play (a Pokémon at 1 HP, a badge won underleveled, a monotype team) don't. In older
  SoulLinks souldew guesses which player you were until you open the run once.

## 2.2.0

**Smoother built-in emulator, and fast-forward at its full speed** – mainly on Windows.

- Fast-forward reaches the speed you pick: on many Windows PCs 4× got stuck around 2.2× (and 2× around 1.7×), because
  the emulator timed its frames with browser timers that only fire every ~15.6 ms there. souldew now times the game
  itself from the display's frames – the same on every system and at every refresh rate (60, 75, 120, 144, 165 Hz).
- No more stutter and crackling at normal speed when the computer is briefly busy: the game no longer waits on its
  sound, keeps a larger sound buffer (128 ms) and makes its sound at the sound card's own rate.
- New turbo step "Max" (Settings): as fast as the computer can, without any limit.
- New turbo audio option "Plain": the emulator's own sound with no recording or mixing at all – for anyone who
  hears crackling.
- "Save diagnostics" now includes the sound card (sample rate, latency), the display's refresh rate, the speed really
  reached, drop-outs in the sound and the longest gap between frames.
- Turbo audio "Music continues" works every time again (2.2.0-beta.1): when the emulator rebuilt its sound – e.g. after
  the graphics process restarted on Windows – the old music mixer kept playing on its own, and Mute or turning
  fast-forward off no longer reached it. The old one is now shut down. Game Boy square-wave music and short sound
  drop-outs while fast-forwarding are no longer mistaken for broken sound, which made the next fast-forward silent.
  "Save diagnostics" now records the mixer's state after every speed, mode and pause change, and how many mixers run.

**Graphics backend setting (Windows and Linux)** – thanks to a player's report.

- New in Settings › General: "Graphics backend" – Automatic (default), Direct3D 11, Vulkan or OpenGL on Windows,
  Automatic, OpenGL or Vulkan on Linux. If the built-in emulator stutters or its sound crackles, try Vulkan: on one
  player's Windows PC that made both go away. The change applies after a restart ("Restart now").
- If souldew doesn't open with the chosen backend (twice in a row) or its graphics process keeps crashing, the next
  start uses "Automatic" again and says so once.
- "Save diagnostics" now includes the graphics backend, Chromium's GPU status and the graphics card with its driver.
- For experiments: the environment variable `SOULDEW_CHROMIUM_FLAGS` passes extra Chromium switches (see
  docs/DEVELOPMENT.md).

**mGBA live data works again for GBA games** – on every system the panel stayed at "Waiting for the script …".

- mGBA 0.10 reports GBA games as "AGB-BPEE" (Game Boy as "CGB-…"/"DMG-…"); souldew only knew "BPEE", so it never
  asked the script for the party. Scripts loaded from older versions work again once souldew is updated.
- The mGBA panel says what is going on: no connection yet, script connected but no game data yet, no live data for
  this game, an outdated script or one from another installation tried to connect. The script's path has Copy and
  Show in Finder/Explorer buttons (on Windows it lives in a hidden folder).
- The script (version 2) reconnects on its own when souldew restarts or uses another port, tries every port souldew
  may use, finishes partial sends instead of losing data, re-announces the game after a reset and writes what it
  does and why it failed into mGBA's scripting window. It also avoids an mGBA 0.10 bug that closes a reused socket
  number when an old socket is garbage-collected.

**Rare Candy cheat** – for Nuzlockes and SoulLinks with level caps.

- "Add 99 Rare Candies" in the play screen's new cheats menu puts them straight into the bag in game memory – Gen 1–5, randomized games included. A run allows it
  only once its rules say so (off by default), and every use shows up in the log for all players ("Tim used a
  cheat: 99 Rare Candies"), as does switching the rule. The bag is checked before anything is written; games
  whose bag isn't known say "Not available for this game".

**Linux support** – souldew now runs on 64-bit Linux, the Steam Deck included, and plays together with Mac and
Windows players.

- Two packages: an **AppImage** (`souldew-<version>-linux-x86_64.AppImage`) that runs on almost every distribution and
  updates itself, and a **.deb** for Debian, Ubuntu, Mint and friends (updates through the download page).
- Automatic updates for the AppImage: the app downloads the new one next to the old file, checks its signature and
  checksum and swaps it on restart – under the old file name, so desktop and Steam shortcuts keep working. The same
  signed update feed serves all three systems; apps on 2.0 and 2.1 keep updating as before.
- Steam Deck: the window fits the 1280×800 screen; add the AppImage as a non-Steam game to play in Game Mode.
- "Search my PC" on Linux looks in your (localized) Downloads, Desktop and Documents, in EmuDeck's, RetroDECK's and
  RetroArch's folders and on SD cards and USB drives.
- One-click melonDS and mGBA install the official Linux AppImages; emulators from your distribution (`mgba-qt`,
  `melonDS`) and from Flathub are found too. The Java runtime for the randomizer ships with the app.
- The window uses your desktop's own title bar; shortcuts use Ctrl, the menu bar appears with Alt, and the app speaks
  of the file manager. Your data lives in `~/.config/SoulLink Studio`.

**Known issue:** on some Windows PCs, "Music continues" plays the sped-up music during fast-forward, especially
after a scene change. A fix follows in the next update. Until then another turbo audio option helps ("Mute" or
"Plain (no extra processing)").

## 2.1.0

**Windows support** – souldew now runs on Windows 10 and 11 (x64), and Mac and Windows players can play together.

- Windows installer (`souldew-2.1.0-win-x64-setup.exe`): installs per user without admin rights, with Start menu and
  desktop shortcuts. It isn't signed with a paid certificate, so SmartScreen may ask once (More info › Run anyway).
- The window matches the dark look on Windows too (window buttons in the app's colours); all shortcuts use Ctrl, and
  the app speaks of Explorer and "Search my PC" there.
- "Search my PC" looks in Downloads, Desktop, Documents, OneDrive (files already on the PC – online-only files
  aren't downloaded) and the folders of RetroArch, RetroBat and LaunchBox.
- One-click melonDS and mGBA install the official Windows builds; the Java runtime for the randomizer ships with the
  app, set to UTF-8 so the same seed builds the same game on Mac and Windows.
- Automatic updates on Windows: the app downloads the new installer, checks its signature and checksum and installs
  it on restart. One signed update feed serves both systems – apps on 2.0 keep updating as before.
- More robust on every system: file names that Windows forbids are cleaned up, short file locks (antivirus) no
  longer break saving, and library folders on a whole drive work.

## 2.0.0

- New name: **souldew** (formerly SoulLink Studio), with a new boot animation and sound. Data, runs and saves carry
  over.
- SoulLinks for 2–4 players and solo Nuzlockes with their own rule editor.
- Invite with a 6-digit code; the joiner's name is the one everyone sees.
- Live tracking: team, levels, HP and status conditions, battle panel with the real opponent, catch rules (type rule
  including partners at the same place, dupes, shiny clause), "You are here" location sign.
- Turbo music that follows the scene; for DS games the current song is played from the ROM's sound archive.
- Stream page: streamer mode, OBS overlay widgets with live push, a Pokélink-compatible bridge and a documented
  overlay API.
- Collapsible sidebar that hides itself in fullscreen.
- "Save diagnostics" for bug reports.
- Automatic updates from GitHub Releases (signed), a "Buy me a coffee" link in the sidebar and links to the project
  in Settings › About.
