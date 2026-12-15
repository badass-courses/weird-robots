# Weird Robots · First eye review

Dec 11, 2026 · Design review before the first physical attempt

I know how to change the timing of a rig on a screen. I want to find out which parts of that intuition survive contact with cardboard, loose pins, motors and gravity. The first question I care about is whether holding a pose for a beat makes a scrap of paper look like it has an opinion.

## Six whole tasks in two classes

The rows are in build order. Each has a useful stopping point before the comparison. A stop gives me somewhere to resume. It doesn't count as evidence that the rest works.

| Build | What I can lean on | What I decide or diagnose | What to keep for the next build |
| --- | --- | --- | --- |
| [1.1 Eyebrow](https://weirdrobots.com/projects/eyeball/four-bar-linkage) | Cut sheet, measuring mat, fastener sections and a finished brow. Check each hinge, then get one free turn. | Mark both guesses before cutting. Compare two cranks. Does the same spot catch with both? | Mark both reversals and leave the original pinned. Follow the motion from one turning arm through the connecting strip to the other arm. |
| [1.2 Steering](https://weirdrobots.com/projects/eyeball/hand-driven-eye) | Trace two shelves, mark the axle, then use the side view to set the collar. Stop after a free turn without the straw. | Add the rod. Compare the two holes with the same hand movement. Find the first contact. | Keep the working eye intact. The next build reuses the centering trick on a second ball. |
| [1.3 Blink](https://weirdrobots.com/projects/eyeball/blinking-lid) | Start with the goal, the sheet and a rear view. Step help is available. Check the dry swing before adding tension. | Find a return that opens the lid reliably. Compare the path on a scrap ear without sacrificing the rig. | Five clean returns. Keep one glance and one blink to compare with the motors. |
| [2.1 Repeat a glance](https://weirdrobots.com/projects/eyeball/first-servo) | Bring detailed help back for electricity. Stop at board detection, then a bare shaft, then a mounted glance. | Separate a communication problem from a power or fit problem. Find quiet limits by observation. | Record real travel and keep the one-axis calibration separately. Reuse the power setup and zeroing sequence. |
| [2.2 Combine the movements](https://weirdrobots.com/projects/eyeball/alpha-1-teardown) | Use Will's single-eye walkthrough for part placement. Map channels to movements. Dry fit first, then connect one linkage at a time. | Predict after handling the parts and before running the combined test. Trace a wobble back through the chain. | Nine looks and three blinks. Record one flaw and where it appears. Preserve the setup for a repeat. |
| [2.3 Redesign](https://weirdrobots.com/projects/eyeball/fix-one-flaw) | Reuse the test. Open the worked example only if choosing a measurement stalls the design. | Choose a change, predict a number and compare repeat measurements. Decide whether to keep the part or restore the original. | Keep the better rig and an honest verdict. Once it passes, compare an immediate blink with one after a pause. |

## How the 4C/ID sequence works

- **Learning tasks.** Start each class with a guided whole movement. Change the conditions as help recedes. The hand-built mechanisms are separate experiments. Their movements come together in the powered eye. The independent task is diagnosing and changing a real part.
- **Supportive information.** Keep a mental model at class level. Trace the path of force in card. Trace the paths of commands and power in the motor build. Use the simulator to explain an observation after making a prediction and trying the rig.
- **Procedural information.** Put pin direction, collar position, wire labels, prompts and shutoff checks beside the action. Fade the reminders for familiar cutting and assembly. Keep the safety checks visible even on later builds.
- **Part-task practice.** Repeat a hinge on scrap if it still binds. Repeat bare-shaft centering on the next motors after one working glance. Practice serves a snag in the whole build. There is no speed target.

A transfer check for later. Put an ear on the original rocker. Can I choose an attachment point and a pause that make it look like something was heard? Keep the test small enough to try before designing another face.

## First physical pass

Use the [first shoot plan](./weird-robots-first-shoot.md) if filming. The single highest-value shot is an uninterrupted first attempt. Keep the camera fixed for comparisons and let a bad result stand. Give the switch and the moving parts priority over the camera.

1. On Monday, print the two build pages single-sided at actual size. Check both scale bars, mark both guesses and make one turn. Stop there if needed.
2. Record the first sentence that required an invention, what actually happened and the smallest useful correction. Track bench time separately from drying and filming.
3. Before advancing, try that correction on the part that caused trouble. Replace a diagram with a photo only if the photo makes the contact easier to see.
4. Before trusting the powered instructions, check the actual horn, retaining screw, motor pocket, driver markings and switch against the hardware. Test the single axis before assembling four. A software test cannot establish fit, power stability or safe travel.

Design reference consulted Dec 11, 2026. Jeroen J. G. van Merriënboer and Paul A. Kirschner, _Ten Steps to Complex Learning_, fourth edition, on ordering whole tasks and fading support. The six builds and checkpoints here are my application of that model.
