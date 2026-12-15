---
name: design-a-build-unit
description: Design a 4C/ID physical build unit or curriculum spine with saw-tooth fade, flex workshop anatomy, qualitative evaluation lenses, and a cold bench test.
disable-model-invocation: true
---

# Design a build unit

Use this workflow when designing a new lesson, cardboard-to-hardware progression, or workshop unit for `weirdrobots.com`. Read `references/four-cid-rubric.md` and `references/fidelity-ramp.md` before drafting.

## 1. Step 0 — Query the reference library

Check the [reference list](../../../VISION.md#step-0-check-the-references) and the original text before citing a learning principle or an engineering rule. Mark any unverified claim as unknown.

## 2. Build the causal "what-breaks-next" spine (pebble-in-the-pond)

1. Cast one concrete whole physical build first—something you can cut, assemble, and move end to end in one sitting.
2. Order task classes by **what physically breaks or blocks the next goal** as you relax one simplifying condition at a time (`geometry/DOF`, `actuation`, `materials`, `control`).
3. Keep psychological fidelity high while starting at the lowest physical fidelity rung that teaches the target mental model (see `references/fidelity-ramp.md`).

## 3. Fade help as the builder gains control

Treat the three examples below as options. Keep the first whole build small enough to finish with ordinary materials. Give an early stopping point with visible motion. Change one condition and ask what the builder noticed. Restore guidance for unfamiliar tools and keep safety checks. Keep shoot planning separate from the physical test.

Before shipping, compare every required part, hole, unit and step against the actual print files and the public coaching skill. Verify that two nearby holes leave material between them. A geometry check cannot establish a beginner's completion time.

Inside each task class, start with high support and fade to zero, then reset support high when entering the next class:

1. **Modeling example:** Build the whole artifact while thinking aloud—expose bad cuts, binding pivots, dead centers, and rules of thumb.
2. **Completion or diagnosis task:** Ship a partial template with a missing link, or a deliberately broken rig ("predict where it jams, fix the pivot").
3. **Open build:** Give a physical goal, constraints, and `Done-When` proof with no template.

## 4. Draft calm, atomic bench sessions (Calm bench-session anatomy)

Keep **one bench session = one calm atomic page**. Never cram three multi-hour builds, CAD coordinate tables, or 35-item shopping carts onto one long scroll wall: move exact CAD dimensions, SolidCraft JSON parameters, and full bench BOMs onto linked Roam reference pages (for example `/projects/<project>/cad-specs` and `/projects/<project>/bench-kit`).

Write in plain, human, outcome-oriented English with low jargon unless the term is already established or linked in `/glossary/<slug>`. Hunt down insider or cryptic phrases (`bring-up`, `slop`, `deliberate break`, `workholding`, `equatorial`, `horizon`, `shared spine`, bare `spline`, `witness notch`) and replace them with clear, concrete words on the bench. **Never expose template or rubric labels in published learner prose** — explicitly ban `**Hook:**`, `**Outcome:**`, `**Fast track:**`, `4C/ID`, `saw-tooth`, or copy-paste academic headings across units. **Never use filming or camera-clip jargon (`cold camera clip`, `on camera`, `macro lens`, `film a tight...`) as a build requirement.** **Never use `What's on the table`, `on the table`, or `off the table` phrasing** — always use **bench** and **mat**. Keep the 4C/ID beats invisible inside this canonical session anatomy:

1. **Compact recipe header:** Three scannable bullets right at the top:
   - **Yield:** what working mechanism sits on your bench when you finish
   - **Bench time:** realistic estimate (plus print time when applicable)
   - **Sheet / CAD:** 1-line link to the 1:1 US Letter (`8.5×11`, default) and companion A4 SVG sheets (or `.3mf`/`.step` + 3D viewer), pointing to `/projects/<project>/cad-specs` for exact millimeters
2. **Brief plain-English mental model (no spoilers):** Explain the physical intuition plainly first, name each new term right when the builder's hands need it, and link its first use to `/glossary/<slug>` (`.brain/resources/wiki/glossary/<slug>.svx` — never `/glossary#<slug>`). Never reveal the prediction's numeric answer or failure shape before `## Sketch it out`.
3. **`## Sketch it out` (ABOVE `<blueprint-sim>` and answer visuals):** 1–2 crisp externalized guesses (pencil-on-paper on the teardown worksheet with a napkin sketch — never _"picture it in your head"_) placed **before** the interactive `<blueprint-sim>` or wiring diagram so the learner commits a guess before dragging or seeing the answer. When coaching over WebMCP (`list_blueprint_sims`, `set_sim_params`, `inspect_clearance`, `trigger_deliberate_break`), **never spoil `## Sketch it out` guesses before the builder commits one**.
4. **`## Set up your bench`:** Everything prepped before touching a blade or power switch:
   - **Stock & parts** — exact counts and sizes for _this_ session only
   - **Tools on the mat** — only what _this_ session uses, linking `/projects/<project>/bench-kit`
   - **Prep check** — hard gate before starting, promoted to a crisp GFM callout (`> [!TIP] 100 mm calibration check` for cardboard `99.5–100.5 mm` verification; `> [!DANGER] Pre-power safety gate` for powered builds with isolated `5.0 V regulated` (`≥ 4 A`) rail + `1000 µF` cap + `5 A` fuse + `SPST` kill switch OFF + servo horns OFF). Keep callouts restrained (1–3 per page across `[!DANGER]`, `[!WARNING]`, `[!TIP]`, `[!NOTE]`, and collapsible `[!CHECK]`).
5. **`## Build it on the bench`:** Tight imperative numbered steps — **verb first**, exact dimensions inline, and a physical feel/sound check at each step. Fade hand-holding across a task class (worked recipe → open engineering choice → constraint-led build goal).
6. **`## Done check`:** One pure physical bench pass/fail check from rest (power off or hands off, zero filming requirements), putting the exact `Sketch it out` answer inside a collapsible `> [!CHECK] Debrief your guess` (or `> [!CHECK] Debrief your guesses`) callout so builders test first and tap to reveal, plus one observation from changing a single variable. Ask for measurements only when they answer the current question. Provide the measuring tool or tell the maker how to read it. A worksheet, filming and publication are optional.
7. **`## If it goes sideways`:** Compact repeatable check order (for powered servos: `5.0 V` rail → I2C `0x40`/PWM → `1500 µs` horn zero → power-off hand check) plus 2–3 _symptom → fix_ items that build causal mental models.
8. **Linear `Previous · Next` footer:** Link cleanly to the prior and next atomic sessions (and keep optional variability or part-task drills brief and strictly after the skill has appeared in a whole build).

## 5. Run the 7 qualitative lenses and Cold Bench Test

1. Evaluate the draft against all 7 qualitative evaluation lenses in `references/four-cid-rubric.md`. Do not score with numeric rubrics that invite point-gaming.
2. Run a **Cold Bench Test**: trace the unit as a fresh builder who has only the sheet, parts list, and page—zero author hand-holding. Fix every missing dimension, ambiguous fold, unstated power limit, or leap in logic before shipping.
3. Record what is **design-verified** versus **physically bench-tested**, and log the unit's simplifying condition in the project's development portfolio.
