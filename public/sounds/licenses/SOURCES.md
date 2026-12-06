# Sound sources and licenses (t96u, updated t99u / t100u / t104u, 2026-12-05)

Every clip in `public/sounds/*.mp3` is built from CC0 / public-domain recordings by human authors (no AI-generated audio, nothing paid,
no accounts). The clips were trimmed, layered, gain-adjusted, pitched (stamp_big only) and converted to mono mp3 with ffmpeg:
see `tools/build-sfx.sh` (the unmodified source files are kept outside the bundle in `sfx-work/src/`).

| Game clip | Used for | Built from (original file) | Pack / page (license verified there) |
|---|---|---|---|
| `stamp.mp3` (3.2 KB) | stamp the ballot | `impactSoft_heavy_000.ogg` + `impactWood_heavy_000.ogg` | Kenney **Impact Sounds** — https://kenney.nl/assets/impact-sounds — CC0 |
| `stamp_big.mp3` (5.4 KB) | winner announced | `impactPunch_heavy_002.ogg` + `impactPlank_medium_002.ogg` + `impactSoft_heavy_002.ogg`, pitched down 15% | Kenney **Impact Sounds** — CC0 |
| `flip.mp3` (4.3 KB) | choose / un-choose a policy | `bookFlip3.ogg` | Kenney **RPG Audio** — https://kenney.nl/assets/rpg-audio — CC0 |
| `select.mp3` (4.4 KB) | choose a candidate | `cardSlide1.ogg` (trimmed) | Kenney **Casino Audio** — https://kenney.nl/assets/casino-audio — CC0 |
| `tap.mp3` (1.7 KB) | every other button | `impactWood_light_000.ogg` (trimmed to 0.14 s) | Kenney **Impact Sounds** — CC0 |
| `paper.mp3` (4.3 KB) | each called ballot (paper flick; pitch varied in code). Replaced `ding.mp3` in t99u. | `cardSlide4.ogg` (trimmed) | Kenney **Casino Audio** — https://kenney.nl/assets/casino-audio — CC0 |
| `step.mp3` (2.1 KB) | each walker entering the voting booth (soft carpet footstep) | `footstep_carpet_000.ogg` | Kenney **Impact Sounds** — https://kenney.nl/assets/impact-sounds — CC0 |
| `whistle.mp3` (5.3 KB) | arrest | `sfx_sound_refereewhistle.wav` | Juhani Junkala (SubspaceAudio), **512 Sound Effects (8-bit style)** — https://opengameart.org/content/512-sound-effects-8-bit-style — CC0 (the page shows the CC0 badge; the pack's INFO.txt says "released under CC0 creative commons license") |

Total: ~30.9 KB for all 8 clips (`ding.mp3` was removed in t99u). Interface Sounds is no longer used.

## How the licenses were checked
* Kenney: each pack page above shows "CC0 License" (fetched 2026-12-05) and each pack's own `License.txt` says
  "License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/" (copies in this folder).
  Kenney's own download button hands out a signed link that refuses non-browser clients (HTTP 403), so I did not work around it:
  the unmodified pack files were read from the public GitHub mirror https://github.com/ETdoFresh/kenney.nl (whose README repeats CC0,
  and whose `License.txt` files are the ones copied here). If you want the "official zip" provenance, download the same packs in a browser
  from the Kenney pages above; the clips are identical file names.
* OpenGameArt: the page lists the license as CC0 and the author confirms it in the comments ("It's CC0 license so you are free to do what ever you like");
  the zip's INFO.txt (header copied here) repeats it. Downloaded from the page's own file link, no account.
* Rejected on purpose: SFXMint (its rubber-stamp sounds say they are AI-generated); sites that resell CC0 files behind a membership.

CC0 needs no attribution; credit to Kenney (www.kenney.nl) and Juhani Junkala is given here and in ELECTION_DESIGN.md anyway.

## Background music (t100u, reveal / vote-count scene only)

The user asked for something in the spirit of "noot noot" by 2O3A. That track (and any Pingu "noot noot" sample) is copyrighted, so it was **not used and nothing was derived from it**. Three CC0 instrumental chiptune tracks in a nearby vibe (upbeat, goofy/comedic, bouncy synth, roughly 120–150 BPM) were shortlisted instead. Previews (~26 s, fade + loudness normalize only) are in `sfx-preview/bgm_candidate_{1,2,3}.mp3`.

| # | In-game / preview | Title — artist | Source + license page (CC0 verified 2026-12-05) | Length / vibe |
|---|---|---|---|---|
| 1 (wired in) | `public/sounds/bgm_count.mp3` (495 KB, mono 96 kbps, full 41.2 s loop, no fade in the file) | **Stage 1** — Juhani Junkala (SubspaceAudio), from *4 Chiptunes (Adventure)* | https://opengameart.org/content/4-chiptunes-adventure — page license field **CC0**; pack `INFO.txt` (copy in this folder) says "released under CC0 creative commons license. You can do anything you want with these tunes." | 41.2 s, seamlessly looping (author); about 140–144 BPM; catchy, whimsical, lighthearted bouncy chiptune. Downloaded the OGG zip from the page, no account. |
| 2 | `sfx-preview/bgm_candidate_2.mp3` only | **Upbeat Chiptune Theme** (`fasttheme.ogg`) — nihilocrat | https://opengameart.org/content/upbeat-chiptune-theme — **CC0**. Originally menu music for a Pyweek game (human-composed, page 2019). Downloaded from the page, no account. | 56.9 s; about 132–136 BPM; upbeat bouncy chiptune theme. |
| 3 | `sfx-preview/bgm_candidate_3.mp3` only | **Stumble Around** — Zane Little Music | https://opengameart.org/content/stumble-around — **CC0**. Description: "A silly little chiptune track for silly little (or big) characters or moments." Downloaded the WAV from the page, no account. | 141.9 s; silly/goofy chiptune; tempo estimator was ambiguous (~90 or ~180). Preview is 26 s starting at 0:08. |

To swap the in-game track, change the one line `BGM_FILE` in `src/client/sfx.ts` and put the new loop in `public/sounds/` under that name.

Rejected: 2O3A "noot noot" and any Pingu sample (copyright). No AI-generated, paid, sign-up, CC-BY, or vaguely "royalty-free" sources were used.

## Acoustic guitar BGM candidates (t104u, 2026-12-05) — not wired in

The user asked if any of the chiptune shortlist had acoustic guitar (木吉他). Those three do not, so a new CC0 shortlist was made. **The in-game track is still Stage 1** (`BGM_FILE` / `public/sounds/bgm_count.mp3` unchanged). Previews (~26 s, fade + loudnorm only) are `sfx-preview/bgm_guitar_{1,2,3}.mp3`. Ready-to-swap loops (mono 96 kbps, trailing silence trimmed, 0.8 s triangular crossfade, loudnorm) are `sfx-preview/bgm_guitar_{1,2,3}_loop.mp3`. None of the source files were advertised as seamless loops.

All three are instrumental works by **Alex McCulloch (Pro Sensory)**, a human composer with a long OpenGameArt catalog (2017–). Each page's license field is **CC0** (badge + https://creativecommons.org/publicdomain/zero/1.0/), verified 2026-12-05. The author writes "all my music is public domain" and asks that his name be included (appreciated, not a CC-BY condition). Downloaded from each page's own file link, no account. Spectrograms show plucked-string harmonics typical of acoustic / jazz guitar; "Taking You To The Circus Guitar" is tagged in the file as encoded by Guitar Pro 7 (sampled guitar, not a live-room recording).

| # | Preview / ready-to-swap loop | Title — artist | Source + license page (CC0 verified 2026-12-05) | Length / vibe / loopability |
|---|---|---|---|---|
| 1 | `sfx-preview/bgm_guitar_1.mp3` and `bgm_guitar_1_loop.mp3` (113.3 s, ~1.36 MB) | **Taking You To The Circus Guitar** — Alex McCulloch (Pro Sensory) | https://opengameart.org/content/taking-you-to-the-circus-guitar — page license **CC0**. Posted 2021-03-15. Comment on the page: "omg, so cute I love it". | Original 114.1 s; about 117 BPM. Light, cute, circus-like plucked guitar. Not a factory seamless loop; loop file uses a 0.8 s crossfade after trimming edge silence. |
| 2 | `sfx-preview/bgm_guitar_2.mp3` and `bgm_guitar_2_loop.mp3` (137.2 s, ~1.65 MB) | **Ice Scream For Ice Cream (guitar)** — Alex McCulloch (Pro Sensory) | https://opengameart.org/content/ice-scream-for-ice-cream-guitar — page license **CC0**. Posted 2022-05-30. | Original 143.0 s (about 5 s of trailing silence trimmed); about 117 BPM. Playful / comedic guitar tune. Not seamless; 0.8 s crossfade in the loop file. |
| 3 | `sfx-preview/bgm_guitar_3.mp3` and `bgm_guitar_3_loop.mp3` (152.9 s, ~1.83 MB) | **LaDaDa Guitar** — Alex McCulloch (Pro Sensory) | https://opengameart.org/content/ladada-guitar — page license **CC0**. First posted 2017-09-17. Comment: "Wonderful music!" | Original 153.7 s; tempo estimator ~92 BPM (could be felt faster). Cheerful, bouncy jazz acoustic guitar. Not seamless; both ends already have energy, plus a 0.8 s crossfade in the loop file. |

Rejected or not shortlisted (honest notes):

* 2O3A / Pingu still unused (copyright).
* **FreePD.com is shut down** (the site itself says it closed after 17 years; typo-domains now point at incompetech, which is CC-BY 4.0).
* Many of the *best-fitting* "happy / cute / upbeat acoustic" tracks on OpenGameArt are **CC-BY or OGA-BY, not CC0**, so they were not used: e.g. "Sunday Afternoon" (Kistol, nylon guitar, upbeat/happy, CC-BY 3.0), "Funny and Cute Acoustic Ending Theme" (ISAo / AIRYLUVS, OGA-BY 3.0), "Beach Town Guitar Theme" (HitCtrl, CC-BY 3.0), "RPG Never Go Full Bard" (HitCtrl, CC-BY 3.0), "Puppy Song" (Marcelo Fernández, CC-BY 4.0), itch.io Mulula acoustic guitar packs (CC-BY 4.0).
* Other true-CC0 acoustic pieces exist but were a poor mood match (too calm, sad, or classical) or had other problems: "Wooden Inn" (Indieteur, 2018, CC0, tagged slow/calm and filed under sad music), "Aimless Autumn" (dual OGA-BY 4.0 + CC0, calm loopable guitar), "Misc5 - Ah Beh" (Kevin Barnard, CC0, actually recorded on acoustic guitar, more classical), "Acoustic Guitar Rpg Tune With Strings And Piccolo" (Tozan, CC0, 16 kHz, author says "a bit messed at the end").
* Not used: "Singing In The Rain (Guitar)" (Pro Sensory, page says CC0) because the title matches a still-copyrighted song; "The guitar Village" (CC0 but chiptune, not acoustic timbre); "Forest Charm" (CC0, "happy vibes", posted 2026-09 — possible AI, skipped); WAFU / Suno packs (AI, and not CC0).
* Freesound and some itch.io downloads would have needed an account; skipped.
* Almost every *playful / cute* CC0 guitar *piece* that cleared the license bar on OpenGameArt is by the same composer (Pro Sensory). The three above are the best vibe match from that catalog (other CC0 titles from him include "I'm Misbehaving", "1-2-3-4 (Guitar)", "Boot (Guitar)", "Bebop (Guitar)").


## In-game BGM (12/5 23:50 TPE, user pick t104u)

`public/sounds/bgm_ladada.mp3` = **LaDaDa Guitar** by Alex McCulloch (Pro Sensory), https://opengameart.org/content/ladada-guitar, CC0. It is the 152.9 s loop file (trim, 0.8 s crossfade, loudnorm, mono 96 kbps). Stage 1 is no longer shipped; its file moved to sfx-preview/bgm_count_stage1_unused.mp3.
