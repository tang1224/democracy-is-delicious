# Democracy Is Delicious: Vote or Be Dinner

Any species can run for office. Campaign on two policies, then watch 18 species line up to vote — or stuff the ballot.

**Play it in your browser (no app, no account):** https://tang1224.github.io/democracy-is-delicious/

## About this copy

- The official entry is a Reddit game on **[r/DemocracyIsDelicious](https://www.reddit.com/r/DemocracyIsDelicious/)** (Reddit Game of the Day Hackathon). That is where the daily posts, the shared leaderboards and the other players live.
- This repository is a **single-player browser copy** so friends can try it on a phone without the Reddit app. The same game rules run entirely in your browser.
- Your progress (party, points, day streak, nominations) is saved only in this browser's `localStorage`. Clearing site data resets it, and it does not sync between devices.
- Different from the Reddit version: no daily Reddit post, no shared standings or Hall of Office with other players, and nobody else's nominations show up on your ballot. There is no Parties ranking tab. Everything else (rounds, policies, stamping, the count and recount, audits and arrests) plays the same.
- Extras in this copy, in the **My corner** tab:
  - **Avatar:** upload your own image (PNG, JPG, WebP, GIF or AVIF, up to 5 MB). It is kept untouched in your browser's IndexedDB, never uploaded, and shows on your own candidate, your roster and your spot in the voting line. You can remove it any time.
  - **Your own policies:** write up to 9. Each time one of your nominees goes up for election, 3 are drawn at random from your list, and any missing slots are filled with the species' default policies. You still pick 2 of the 3 when you vote.
- Text you type (names, party, policies) only has basic limits (not empty, not too long) and is always shown as plain text. There is no word filter.

## How to play

1. Pick a candidate.
2. Pick 2 of their policies.
3. Stamp your ballot, then watch the count. Press **Next round** to keep going.

## Run locally

```bash
npm ci
npm run dev        # http://localhost:5173/democracy-is-delicious/
npm run build      # static site in dist/
```

The build is a static Vite + React app. `.github/workflows/deploy.yml` builds it and publishes it to GitHub Pages on every push to `main`.

## Credits

- **Concept, game design / rules, and all artwork:** [@rispapafudoodle](https://www.threads.net/@rispapafudoodle) (Threads), pen name Rispapafu
- **Code:** implemented with AI coding assistance, under the creator's direction and review
- **Music:** LaDaDa Guitar by Alex McCulloch (Pro Sensory), CC0
- **Sound effects:** Kenney and Juhani Junkala, CC0
- **Fonts:** GenRyuMin TW, Taipei Sans TC, and LXGW WenKai TC, SIL Open Font License

Third-party licence texts are in `public/sounds/licenses/` and `public/fonts/licenses/`.

## Copyright

Copyright (c) 2026 Rispapafu ([@rispapafudoodle](https://www.threads.net/@rispapafudoodle)). All rights reserved.

The game's code, design, rules, text and artwork may not be copied, modified, redistributed or used (including for AI/ML training) without written permission. Viewing this repository and playing the hosted game is permitted. No open-source or other licence is granted for those materials.

Third-party exceptions (see `LICENSE` for the full notices):

- Portions derived from Reddit's `devvit-template-react` remain under that template's original BSD-3-Clause license (Copyright (c) 2025 Reddit Inc.).
- Fonts (GenRyuMin TW, Taipei Sans TC, LXGW WenKai TC) are under the SIL Open Font License 1.1; texts in `public/fonts/licenses/`.
- Music (LaDaDa Guitar by Alex McCulloch / Pro Sensory) and sound effects (Kenney and Juhani Junkala) are CC0; notes in `public/sounds/licenses/`.
