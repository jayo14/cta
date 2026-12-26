# Visual direction

This is the working reference for how CTA should look and how we check it. It lists the sources we read or measured, the thresholds we check against, and what is still not met. The full QA record, with the images and tables, is in [`docs/qa/remediation/README.md`](qa/remediation/README.md).

## Target look

A Lagos campus in daylight: a bright, high sun with short, readable shadows at midday, warm laterite and plaster walls, a pale sky that does not clip, and dark wet asphalt that picks up lamp light at night. This is our own description of the target. It is not a claim that the game reaches it.

## Sources

| Source | Used for | Status |
|---|---|---|
| Khronos PBR Neutral tone mapping, README (`github.com/KhronosGroup/ToneMapping`) | Candidate curve for colour accuracy. The README describes PBR Neutral as "designed specifically for PBR color accuracy" and "aimed toward product photography use cases". | Read. Not adopted; the game uses ACES Filmic. |
| three.js 0.187.0, `src/constants.js` (MIT; licence file in the package) | Tone-mapping ids: ACESFilmic 4, AgX 6, Neutral 7 | Read |
| postprocessing 6.39.6, `build/types/index.d.ts` (licence: `LICENSE.md` in the package) | Post-processing tone-mapping modes. Its notes say AGX needs three r160 or later and NEUTRAL needs r162 or later. | Read. AGX and NEUTRAL are not tested in the game. |
| ambientCG Asphalt033, 1K JPG (CC0 1.0; `https://ambientcg.com/view?id=Asphalt033`) | Carriageway and junction surface: colour, normal and roughness. Stored in `apps/client/public/assets/textures/asphalt/`. | Shipped |
| ambientCG PavingStones152 (CC0 1.0) | Forecourt pavers. Stored in `textures/pavers/`. | Shipped earlier |
| ambientCG Ground109 (CC0 1.0) | Laterite shoulders. Stored in `textures/laterite/`. | Shipped earlier |
| Wikimedia Commons, "An evening in Ojodu Berger, Lagos state" (19 July 2023, by Albertoblaq; CC BY-SA 4.0; `https://commons.wikimedia.org/wiki/File:Ojodu_Berger,_Lagos.jpg`) | Lead only, for an evening street scene in Lagos | Metadata checked. **Pixels not reviewed**: image downloads were rate-limited (HTTP 429). |
| Wikimedia Commons, "Lagos Traffic" (24 October 2017, by Yellowcrunchy, described as traffic around Ikeja, Lagos; CC BY-SA 4.0; `https://commons.wikimedia.org/wiki/File:Lagos_Traffic.jpg`) | Lead only, for vehicle mix and density | Metadata checked. **Pixels not reviewed**, same reason. |

Nothing from the two photographs is embedded or quoted in this repo.

## Thresholds

These thresholds are ours. They are not an external standard. We set them during this pass, before the final measurements, and they are a working check, not proof of quality. Measurements use the player view (follow camera) unless marked as the photo view (`lib`, fixed framing).

| Check | Threshold | Result on the final build |
|---|---|---|
| Midday white (all channels ≥ 0.92) | ≤ 1% at 10:30 and 13:00 | Met: 0.00% in both views |
| Midday hot (any channel ≥ 0.98) | ≤ 1% at 10:30 and 13:00 | Met: 0.00% in both views |
| Shadow detail (luma ≤ 0.04) | ≤ 5% at 13:00 | Met: 4.37% (photo view), 3.93% (player) |
| Shadow detail at 10:30 | ≤ 5% | Player met (4.2%). Photo view **not met** (7.3%). |
| Afternoon white and hot, 16:30 and 18:00 | ≤ 1% | **Not met** in the player view: 3.89% and 1.77% at 16:30; 6.04% and 4.05% at 18:00. Met in the photo view. |

## Compared with the original build (c76fb74), player view

Mean and clipping are percentages of full scale. Each cell shows original → final.

| Hour | Mean | White % | Hot % | Crush % |
|---|---|---|---|---|
| 07:30 | 40.3 → 40.5 | 1.71 → 3.31 | 3.71 → 4.52 | 3.9 → 1.9 |
| 13:00 | 61.8 → 42.9 | 15.83 → 0.00 | 15.29 → 0.00 | 0.1 → 3.9 |
| 18:00 | 41.2 → 27.5 | 12.18 → 6.04 | 9.02 → 4.05 | 6.9 → 13.4 |
| 19:12 | 12.2 → 20.0 | 0.01 → 0.18 | 0.10 → 0.21 | 40.5 → 34.7 |

The midday mean falls because the clipped white is gone. That is the trade we made. Judge it by eye in the screenshots, not by the number alone.

## Decisions and their reasons

- **Midday sky exposure is 0.12, down from 0.5 in the original.** The dome clipped at midday. At 13:00, raising the sky term by 60% brings white back to 1.31% and hot to 6.99%, so the sky term sets midday clipping. This dims the sky on purpose.
- **Before noon the sky gets its exposure back.** The first version of the cut left dawn dim: the 07:30 player mean fell to 23.1 against 40.3 originally. A morning term (up to about 0.8 at 07:30, falling to zero at noon) restores it. Mean is now 40.5 at 07:30.
- **Afternoon and golden-hour sky keep the glare cut** (exposure 0.3 at golden hour). This is why 18:00 white is still 6%, not zero.
- **Bloom:** threshold 0.97 → 1.2, intensity 0.45 → 0.5, smoothing 0.08 → 0.12. The code comment says bloom is for real light (lamps, glints), not for every white wall. The effect of this change was not isolated.
- **Camera:** 54° vertical field of view on foot, down from 60°. The look-ahead is 0.22 × velocity, capped at 1.6 m. Not measured separately.
- **Roads:** the CC0 asphalt set with UVs in metres at 3 m per tile. The procedural texture remains as the fallback.
- **Sun:** the noon sun is fixed at 65°. `Environment.ts` says this is a season-averaged value, and it does not follow latitude. For a latitude near 6.6°N, the noon sun ranges from about 60° to 73° over the year. Our earlier commit message said the sun follows Lagos latitude. It does not.

## Known gaps

1. **Golden-hour shadow side is darker than the original.** At 18:00 the player-view crush is 13.4% against 6.9%, and the bottom 40% of the frame is 18.3% against 7.9%. The lighting change lowered golden-hour light, and the asphalt recovered part of it. Not fixed.
2. **Afternoon sun glare.** White is 3.89% at 16:30 and 6.04% at 18:00 in the player view. The sky term controls it. Not fixed.
3. **Dawn has more near-white and hot pixels.** Player view at 07:30: white 1.71% → 3.31%, hot 3.71% → 4.52%. Photo view: hot 3.75% → 7.28%. Not investigated.
4. **Night is dark.** Crush is 34.7% in the player view and 24.7% in the photo view at 19:12.
5. ~~Ambient occlusion and bloom are not verified.~~ Neither had ever been on screen: the scene was not drawn before the ambient-occlusion pass, so the black-frame guard switched them off. Fixed in December 2026 (see `docs/GAME_AUDIT.md`). The QA frames above were taken without them.
6. ~~Protagonist models are missing.~~ Fixed: both leads are the owner's own sculpts (see `docs/qa/protagonists/`).
7. **No hardware GPU timings.** Everything was rendered in software (SwiftShader).
8. **Only ACES Filmic was tested.** AGX and NEUTRAL were not.

## Process

Each significant lighting change is shot at 07:30, 10:30, 13:00, 16:30, 18:00, 19:12 and 21:30 (medium preset), with the photo view for lighting and the player view for play. Statistics are taken with the HUD hidden; product shots are taken with the HUD visible. The scripts are in `tools/qa/`. Method, results and reproduction steps are in `docs/qa/remediation/README.md`.
