# Vision

**Weird Robots is Joel's personal project. `weirdrobots.com` is his public workshop notebook.**

Joel settled the name and purpose on December 11, 2026. On December 15 he chose weirdrobots.com as the public home. Keep old links working with permanent redirects to the same paths.

Design for Joel at his desk. He's a beginner at fabrication, mechanics and electronics. He spent more than a decade in 3D modeling and animation for accident reconstruction and aviation training and simulation. He's curious about character acting and wants practice. Lean on his experience with motion and software. Explain how to put a pin through cardboard.

**Status:** PAROL6 and the animatronic eyeball are active projects. The [studio essay](.brain/resources/wiki/studio.svx) lives at `/studio`.

## Why it exists

Joel wants to build creatures that appear to think. Start with one eyebrow. Once it moves, what changes if he holds it up for one more beat? The mechanical result and his impression of the performance are separate observations. A rig that moves freely passes its motion check even if it has absolutely no personality.

Use his teaching experience to make the next attempt easier. Keep the guess, the physical result, and the next question close together. Filming the first attempt can preserve a moment he won't get twice. Filming, publishing, and audience response are optional. The course is for Joel and has no sales or audience-growth goal.

The build arc starts small and physical, works from a 6-axis arm and an animatronic eyeball up toward weird Chuck E. Cheese-scale animatronics, and heads toward AI-powered, multiplayer, interactive robot creatures.

## Design exploration and paper prototyping as a learned skill

Physical design exploration comes before CAD, 3D printers, microcontrollers, and wiring.

Paper, cardstock, corrugated cardboard, skewers, brass brads, ping-pong balls, stop-motion registration ticks, and 1:1 monochrome cut-and-fold sheets are a real engineering discipline, not a toy warmup. Printing or plotting 1:1 templates straight onto cardstock and cardboard (large-format inkjet today, pen plotter next) turns geometry and kinematics into something you can cut, fold, bind, break, and feel in twenty minutes.

_Ten Steps to Complex Learning_ (van Merriënboer & Kirschner, §4.8) names why this works: **keep psychological fidelity high while starting with low physical and functional fidelity.** High-fidelity environments early on flood a novice with seductive, irrelevant details (CAD constraints, printer bed leveling, stepper drivers, firmware bugs) before the core spatial and mechanical mental models exist. Cardboard preserves full psychological fidelity (real geometry, pivot spacing, link ratios, dead centers, friction, buckling) while stripping out everything extraneous.

Fidelity ramps in deliberate steps:

1. **2D planar paper/cardboard linkage** (pure geometry, pivots, stroke, transmission angle)
2. **3D folded cardboard frame** (out-of-plane stiffness, clearances, cheek/hinge geometry, hand-driven motion)
3. **Stop-motion and manual actuation** (timing, arcs, expressive motion before power)
4. **Single-actuator prototype** (one servo, horn geometry, pushrod, basic sweep)
5. **Multi-DOF rigid/wired animatronic** (3D-printed or machined parts, multi-axis gimbals, closed-loop control, AI interactivity)

## Step 0. Check the references

Check learning design, mechanics and electronics claims against the relevant source before teaching them. Record the edition and section you used, and mark anything you cannot verify. Keep copies of books and personal research notes out of this repository.

**Learning design (4C/ID and craft pedagogy):**

- _Ten Steps to Complex Learning_, 4th Ed. (van Merriënboer, Kirschner, & Frèrejean, 2025)
- _Ten Steps to Complex Learning_, 3rd Ed. (van Merriënboer & Kirschner, 2018)
- _Training Complex Cognitive Skills_ (van Merriënboer, 1997)
- _Badass: Making Users Awesome_ (Kathy Sierra)
- _Lifelong Kindergarten_ (Mitchel Resnick)
- _Make It Stick_ (Brown, Roediger, & McDaniel)
- _Understanding by Design_ (Wiggins & McTighe)
- _Design for How People Learn_ (Julie Dirksen)

**Mechanisms, electronics, and robotics:**

- _Design of Machinery_, 5th Ed. (Robert L. Norton: linkages, cams, gears, kinematics)
- _Shigley's Mechanical Engineering Design_, 10th Ed.
- _Motors for Makers_ (Matthew Scarpino)
- _Practical Electronics for Inventors_, 4th Ed. (Scherz & Monk)
- _The Art of Electronics_, 3rd Ed. (Horowitz & Hill)
- _Exploring Arduino_ (Jeremy Blum)
- _Making Embedded Systems_, 2nd Ed. (Elecia White)
- _Modern Robotics_ (Lynch & Park)
- PAROL6 build guides

## Curriculum design: Ten Steps to Complex Learning (4C/ID)

Weird Robots uses 15 years of developer-education experience and the Four-Component Instructional Design (4C/ID) model from _Ten Steps to Complex Learning_ to speedrun practical mechanical and electrical engineering in public.

4C/ID guards against three failure modes that kill technical self-study: **compartmentalization** (separating theory, hands-on craft, and design judgment), **fragmentation** (drilling isolated subskills that learners cannot combine), and the **transfer paradox** (easy, repetitive exercises that feel fast today and fail on the next real build).

We design **pebble-in-the-pond** (Ch. 3, §3.3): cast one concrete whole build first, then let the supporting mental models, bench steps, and checks ripple outward in an iterative loop.

### The four components on `weirdrobots.com`

1. **Learning tasks (whole builds, never isolated lectures).** Every project unit is a complete physical artifact from sketch to moving part to critique. Builds are grouped into simple-to-complex **task classes** by systematically relaxing explicit **simplifying conditions** (§6.1):
   - _Geometry / DOF:_ 2D planar (1 DOF) to folded 3D (1 DOF) to coupled multi-axis motion (2+ DOF)
   - _Actuation:_ hand-driven to mechanical crank/rubber band to single hobby servo to multi-actuator closed-loop
   - _Materials:_ paper/cardboard/brads to foamcore/wood to 3D-printed and machined parts
   - _Control:_ pure mechanical timing to fixed microcontroller sweep to sensor/AI-driven behavior

2. **Supportive information (mental models and design phases, per task class).** Attached to a task class, always available, and read apart from active cutting or soldering so working memory stays free during the build (§7.1). Combines three domain-model lenses (§9.4) — **conceptual** (what a four-bar linkage, bell crank, or compliant hinge is), **structural** (how ground, input, coupler, and output sit in space), and **causal** (how pivot spacing trades force for travel, or why corrugated flutes buckle along vs. across grain) — with repeatable heuristic design phases (SAPs): _sketch motion, cut 2D proof, fold 3D frame, test for binding, actuate_.

3. **Procedural information (just-in-time bench instructions, faded fast).** Short, self-contained how-to steps for routine skills (scoring corrugated flutes, tacking hot-glue fillets, crimping JST pins, centering a servo horn, checking polarity with a multimeter) placed directly at the step where first needed to avoid split attention (§10.1), then faded to shorthand in later builds.

4. **Part-task practice (sparingly, routine and safety skills only).** Never upfront, and never for design judgment. Reserved strictly for physical bench routines where hesitation or sloppy execution ruins parts or risks injury (clean knife cuts on heavy cardstock, safe soldering joints, connector crimping, multimeter checks), and only _after_ the skill has appeared inside a whole build (§2.4, §13.1).

### Scaffolding, variability, and the public portfolio

- **Saw-tooth scaffolding (§6.2, Fig. 6.3):** inside every task class, start with high support and fade to zero, then reset support high when moving to the next more complex class. Across a task class, the narrative tutorial follows that fade:
  1. _Modeling example:_ Joel builds the whole thing while thinking aloud, exposing bad cuts, binding pivots, and rules of thumb (§4.6).
  2. _Completion or reverse task:_ a partial printable template with a missing link, or a broken mechanism to diagnose ("predict where it jams, fix the pivot", §4.5).
  3. _Open build:_ a goal with no template, built from scratch.
- **Variability of practice (§4.3):** inside a task class, vary both surface form (waving tentacle, snapping beak, blinking eye) and mechanism type (rocker, crank-slider, parallelogram) so patterns generalize instead of turning into one memorized craft template.
- **Development portfolio (§5.5, §6.5):** because Joel is both learner and curriculum author, every build page on `weirdrobots.com` logs the same constant rubric: does it move cleanly without binding, what broke, what mental model changed, and which simplifying condition drops next.

## Outcomes

- Record plans, simulations and bench results separately. Only claim a physical pass after a real test. Keep the failures and what changed.
- Printable 1:1 templates and CAD files pass dimensional, kinematic, and print checks before they ship.
- A beginner can start at the Desk rung with cardboard, a knife, and a ping-pong ball and follow the exact same path up into servos, 3D printing, and animatronics.
- Any agent opening this repo knows the north star, which references to consult (Step 0), and how to apply 4C/ID without turning the public site into dry instructional-design jargon.
- `weirdrobots.com` stays clean, fast, and strictly public: no private operational notes, secrets, or verbatim paid-book dumps leak into the site tree.

## Will not do

- Turn Weird Robots into a client service company.
- Teach isolated textbook chapters disconnected from physical builds, or pad public narrative tutorials with academic ID jargon (use 4C/ID as the hidden skeleton, not the surface copy).
- Chase daily-upload algorithm slop at the expense of tinkering and craft.
- Publish private repo topology, tokens, credentials, raw transcripts, or copyrighted book dumps on `weirdrobots.com`.
- Bypass the rat-stack fence (`pnpm turbo run check test build --summarize`, full lefthook pre-commit hooks, guarded production deploy).

## Decision boundaries

- **Safe by default:** studio essay refinements in Joel's voice, verified build logs, validated 1:1 templates and CAD files, maker-media research with cited dates/sources, and rat-stack tests/checks.
- **Needs Joel:** changes to the core Weird Robots thesis, renaming Weird Robots, studio lease commitments, DNS or destructive Cloudflare infra changes, and amendments to this vision.
- **Evidence expected:** `pnpm turbo run check test build --summarize` green, guarded deploy via `pnpm --filter @rat-stack/infra run deploy` on the production host, `smoke:og` green, and live HTTP 200 verification.

## Amendment policy

This document changes when the thesis or learning architecture changes. Agents may propose amendments with receipts; Joel approves.
