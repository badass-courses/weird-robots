"""Mode B monochrome engineering schematics: Balancing, Swarms, Hands, Walkers & Mobile Arms (13 robots)."""
from __future__ import annotations

import math

from common import (
    INK,
    PAPER,
    PX_SW,
    arc_arrow,
    block_box,
    cg_symbol,
    gear_circle,
    ground_strip,
    link_bar,
    motor_can,
    new_idea_fig,
    panel_divider,
    panel_header,
    pin,
    wave_path,
)


def build_reaction_wheel_cube() -> str:
    fig = new_idea_fig(
        sid="ibrw",
        fig_code="IDEA 08",
        title="REACTION-WHEEL PENDULUM & BALANCING CUBE · 1-DOF TO 3-DOF",
        right_tag="ANGULAR MOMENTUM · NOT TO PRINT SCALE",
        desc="Two-panel schematic: Panel A 1-DOF SimpleFOC reaction-wheel inverted pendulum showing weighted flywheel acceleration vs reaction torque; Panel B 3-axis corner-balancing cube with orthogonal Nidec 24H flywheels.",
        spec_line="1-AXIS SIMPLEFOC (MIT) -> 3-AXIS ESP32 + MPU6050 + 3x NIDEC 24H BLDC + 3S LiPo · ZERO BACKLASH",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "1-DOF BENCH STICK · SIMPLEFOC"))
    # Ground pivot + angled pendulum stick + rim-weighted flywheel
    px, py = 216.0, 276.0
    tx, ty = 248.0, 152.0
    fig.add(
        ground_strip(fig, 126, 306, py, 8.0),
        fig.line(px, py, px, 114, PX_SW["hair"], "center"),
        link_bar(fig, px, py, tx, ty, 12.0),
        # Flywheel with weighted rim
        fig.circle(tx, ty, 40.0, PX_SW["heavy"], PAPER),
        fig.circle(tx, ty, 28.0, PX_SW["thin"], PAPER),
        motor_can(fig, tx, ty, 13.0, "BLDC"),
        # Rim weights (nuts/washers)
        *[fig.circle(tx + 34 * math.cos(math.radians(a)), ty + 34 * math.sin(math.radians(a)), 3.2, PX_SW["thin"], INK) for a in range(0, 360, 45)],
        arc_arrow(fig, tx, ty, 52.0, 20, 95, both=False),
        fig.text(tx + 46, ty - 34, "WHEEL ACCEL", 9.0, 700, "start"),
        arc_arrow(fig, px, py, 100.0, 96, 74, both=False),
        fig.text(122, 162, "REACTION KICK", 9.0, 700, "start"),
        fig.text(122, 176, "BACK TO VERTICAL", 9.0, 400, "start"),
        fig.text(216, 300, "I = m r^2 -> PUT MASS AT THE RIM", 9.0, 700, "middle"),
    )

    # Panel B: 3-axis balancing cube on corner
    fig.add(panel_header(fig, 468.0, 82.0, "B", "3-DOF CUBE · CORNER BALANCE"))
    cx, cy = 668.0, 200.0
    # Isometric cube balanced on bottom vertex (cx, cy+74)
    top = (cx, cy - 74)
    ul = (cx - 64, cy - 36)
    ur = (cx + 64, cy - 36)
    ll = (cx - 64, cy + 36)
    lr = (cx + 64, cy + 36)
    bot = (cx, cy + 74)
    mid = (cx, cy)
    fig.add(
        ground_strip(fig, 548, 788, bot[1], 8.0),
        fig.path(f"M{top[0]},{top[1]} L{ur[0]},{ur[1]} L{lr[0]},{lr[1]} L{bot[0]},{bot[1]} L{ll[0]},{ll[1]} L{ul[0]},{ul[1]} Z", PX_SW["outline"], PAPER),
        fig.line(top[0], top[1], mid[0], mid[1], PX_SW["thin"]),
        fig.line(mid[0], mid[1], ll[0], ll[1], PX_SW["thin"]),
        fig.line(mid[0], mid[1], lr[0], lr[1], PX_SW["thin"]),
        # Three orthogonal flywheels (ellipses/circles on faces)
        fig.circle(cx - 32, cy + 2, 18.0, PX_SW["med"], PAPER),
        fig.circle(cx + 32, cy + 2, 18.0, PX_SW["med"], PAPER),
        fig.circle(cx, cy - 36, 18.0, PX_SW["med"], PAPER),
        fig.text(cx - 32, cy + 5, "X", 9.0, 700, "middle"),
        fig.text(cx + 32, cy + 5, "Y", 9.0, 700, "middle"),
        fig.text(cx, cy - 33, "Z", 9.0, 700, "middle"),
        fig.text(516, 140, "3x NIDEC 24H", 9.0, 700, "start"),
        fig.text(516, 154, "ESP32 + MPU6050", 9.0, 400, "start"),
        fig.text(764, 244, "BT TUNING", 9.0, 700, "start"),
        fig.text(764, 258, "K1 / K2 / K3", 9.0, 400, "start"),
        fig.text(668, 300, "EDGE BALANCE (1 WHEEL) -> CORNER (3 WHEELS)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_mini_wheelbot() -> str:
    fig = new_idea_fig(
        sid="ibmw",
        fig_code="IDEA 22",
        title="MINI-WHEELBOT · JUMPING REACTION-WHEEL UNICYCLE",
        right_tag="2 MOTORS -> 3D BALANCE + FLIP",
        desc="Two-panel schematic of Mini-Wheelbot: Panel A orthogonal pitch ground-wheel vs roll reaction-wheel axes; Panel B flat-to-upright braking-impulse stand-up trajectory enabling unattended RL resets.",
        spec_line="ICRA 2025 (arXiv:2502.04582) · STM32 + BUILDROOT LINUX + uMOTOR BLDC · CASADI / ACADOS / JAX MPC",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "ORTHOGONAL AXES · PITCH VS ROLL"))
    # Left sub-view: Side (pitch)
    gx, gy = 148.0, 240.0
    fig.add(
        ground_strip(fig, 68, 228, gy + 30, 8.0),
        fig.circle(gx, gy, 30.0, PX_SW["heavy"], PAPER),
        fig.circle(gx, gy, 12.0, PX_SW["thin"], PAPER),
        fig.rect(gx - 22, gy - 104, 44, 78, PX_SW["outline"], PAPER),
        fig.text(gx, gy - 62, "BODY", 9.0, 700, "middle"),
        fig.signal_arrow(gx - 42, gy + 16, gx + 42, gy + 16, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(gx, 118, "PITCH: DRIVE WHEEL", 9.0, 700, "middle"),
    )
    # Right sub-view: Front (roll)
    rx, ry = 342.0, 240.0
    fig.add(
        ground_strip(fig, 262, 422, ry + 30, 8.0),
        fig.rect(rx - 9, ry - 30, 18, 60, PX_SW["heavy"], PAPER),
        fig.rect(rx - 22, ry - 104, 44, 78, PX_SW["outline"], PAPER),
        fig.circle(rx, ry - 66, 36.0, PX_SW["heavy"], PAPER),
        fig.circle(rx, ry - 66, 12.0, PX_SW["thin"], PAPER),
        arc_arrow(fig, rx, ry - 66, 46.0, 30, 150, both=True),
        fig.text(rx, 118, "ROLL: FLYWHEEL", 9.0, 700, "middle"),
        fig.text(242, 296, "ZERO CASTERS · ZERO STEERING SERVO", 9.0, 700, "middle"),
    )

    # Panel B: Self-righting jump sequence
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SELF-RIGHTING JUMP · AUTO RL RESET"))
    by = 268.0
    fig.add(
        ground_strip(fig, 480, 844, by, 8.0),
        # Step 1: Lying flat
        fig.rect(496, by - 30, 86, 28, PX_SW["outline"], PAPER),
        fig.circle(554, by - 16, 11, PX_SW["med"], PAPER),
        fig.text(539, by - 40, "1. FLAT", 9.0, 700, "middle"),
        # Step 2: Braking kick vaulting at 45 deg
        fig.path("M638,268 L690,210 L710,228 L658,268 Z", PX_SW["outline"], PAPER),
        arc_arrow(fig, 638, 268, 86.0, 22, 82, both=False),
        fig.text(650, 160, "2. BRAKE IMPULSE", 9.0, 700, "middle"),
        # Step 3: Upright balancing
        fig.circle(792, by - 24, 24.0, PX_SW["heavy"], PAPER),
        fig.rect(774, by - 102, 36, 60, PX_SW["outline"], PAPER),
        fig.circle(792, by - 72, 24.0, PX_SW["med"], PAPER),
        fig.text(792, 148, "3. UPRIGHT", 9.0, 700, "middle"),
        fig.text(662, 296, "STANDS UP FROM ANY ORIENTATION WITHOUT HANDS", 9.0, 700, "middle"),
    )
    return fig.render()


def build_dtto() -> str:
    fig = new_idea_fig(
        sid="ibdt",
        fig_code="IDEA 13",
        title="DTTO · MAGNETIC SELF-ALIGNING MODULAR ROBOT",
        right_tag="2 JOINT + 3 LATCH DOF / MODULE",
        desc="Two-panel schematic of Dtto: Panel A single 64x64x130 mm dual-cube module showing 2 pitch servos, 3 hook latches, and 24 alignment magnets; Panel B 3-module snake wave morphing into a closed rolling wheel.",
        spec_line="64x64x130 mm · 210 g · <$55/MODULE · 2x MG92B + 3x SG90 + 24 MAGNETS · ARDUINO NANO + NRF24L01+",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "ONE MODULE · MAGNETS ALIGN, HOOKS HOLD"))
    # Two coupled 64 mm cubes (male + female halves)
    fig.add(
        fig.rect(78, 142, 114, 96, PX_SW["outline"], PAPER),
        fig.rect(224, 142, 114, 96, PX_SW["outline"], PAPER),
        # Central double hinge
        link_bar(fig, 178, 190, 238, 190, 18.0),
        fig.text(135, 182, "MALE HALF", 9.0, 700, "middle"),
        fig.text(135, 198, "ARDUINO + RF", 9.0, 400, "middle"),
        fig.text(281, 182, "FEMALE HALF", 9.0, 700, "middle"),
        fig.text(281, 198, "2x JOINT SERVO", 9.0, 400, "middle"),
        # Alignment magnets on outer faces
        *[fig.rect(72, y, 6, 12, PX_SW["thin"], INK) for y in (154, 184, 214)],
        *[fig.rect(338, y, 6, 12, PX_SW["thin"], INK) for y in (154, 184, 214)],
        # Locking hook latch callout
        fig.path("M344,174 H368 V192 H356", PX_SW["heavy"], "none"),
        fig.text(374, 186, "SG90 HOOK", 9.0, 700, "start"),
        fig.hdim(78, 338, 272.0, ext_from_y=238, label_txt="130 mm (210 g)", marker="TICK"),
        fig.text(226, 124, "24x NEODYMIUM MAGNETS PULL FACES SQUARE", 9.0, 700, "middle"),
    )

    # Panel B: 3-module morphing (snake -> rolling wheel)
    fig.add(panel_header(fig, 468.0, 82.0, "B", "3+ MODULES · SNAKE <-> ROLLING WHEEL"))
    # Top: Snake wave
    sx = [500, 558, 616, 674]
    sy = [146, 124, 146, 124]
    for i in range(3):
        fig.add(link_bar(fig, sx[i], sy[i], sx[i + 1], sy[i + 1], 14.0))
    fig.add(
        fig.signal_arrow(688, 134, 734, 134, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(742, 138, "SNAKE GAIT", 9.0, 700, "start"),
    )
    # Bottom: Closed hex rolling wheel
    cx, cy, R = 640.0, 224.0, 44.0
    pts = [(cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))) for a in range(0, 360, 60)]
    for i in range(6):
        p0, p1 = pts[i], pts[(i + 1) % 6]
        fig.add(link_bar(fig, p0[0], p0[1], p1[0], p1[1], 10.0))
    fig.add(
        ground_strip(fig, 520, 790, cy + R + 8, 8.0),
        arc_arrow(fig, cx, cy, R + 16, 135, 45, both=False),
        fig.text(738, 224, "ROLLING", 9.0, 700, "start"),
        fig.text(738, 238, "WHEEL", 9.0, 700, "start"),
    )
    return fig.render()


def build_kilobot() -> str:
    fig = new_idea_fig(
        sid="ibkb",
        fig_code="IDEA 17",
        title="KILOBOT · STICK-SLIP VIBRATION & REFLECTED-IR SWARM",
        right_tag="ZERO WHEELS · ~$14 PARTS / BOT",
        desc="Two-panel schematic of Harvard Kilobot: Panel A side view of 33 mm PCB on 3 rigid wire legs with 2 coin vibration motors and downward IR bounce cone off the table; Panel B decentralized 1,024-robot self-assembly.",
        spec_line="33 mm DIA · ATMEGA328P + 2 COIN MOTORS + 3 WIRE LEGS · OVERHEAD IR BATCH PROGRAMMING",
    )
    fig.add(panel_divider(fig, 458.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE VIEW · WIRE LEGS & IR BOUNCE"))
    ty = 266.0
    fig.add(ground_strip(fig, 48, 434, ty, 8.0))
    # Two Kilobots side by side talking via table bounce
    for bx, tag in [(148.0, "BOT A"), (332.0, "BOT B")]:
        fig.add(
            # 3 rigid wire legs
            fig.line(bx - 28, ty - 48, bx - 36, ty, PX_SW["heavy"]),
            fig.line(bx, ty - 48, bx, ty, PX_SW["med"]),
            fig.line(bx + 28, ty - 48, bx + 36, ty, PX_SW["heavy"]),
            # PCB disk + coin motors + coin cell
            fig.rect(bx - 42, ty - 58, 84, 10, PX_SW["outline"], PAPER),
            fig.rect(bx - 30, ty - 76, 22, 18, PX_SW["med"], PAPER),
            fig.rect(bx + 8, ty - 76, 22, 18, PX_SW["med"], PAPER),
            fig.text(bx, ty - 84, tag, 9.5, 700, "middle"),
            fig.path(wave_path(bx - 34, bx - 10, ty - 98, 2.5, 3), PX_SW["thin"], "none"),
        )
    # IR bounce ray from Bot A to glossy table to Bot B
    fig.add(
        fig.signal_arrow(160, ty - 48, 240, ty, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(240, ty, 320, ty - 48, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(240, 184, "REFLECTED IR", 9.0, 700, "middle"),
        fig.text(240, 198, "COMMS + DISTANCE", 9.0, 400, "middle"),
        fig.text(240, 128, "2x COIN MOTORS -> STICK-SLIP SLIDE", 9.0, 700, "middle"),
    )

    # Panel B: Overhead IR batch controller + emergent swarm
    fig.add(panel_header(fig, 478.0, 82.0, "B", "BATCH OPS · OVERHEAD IR & LOCAL RULES"))
    fig.add(
        block_box(fig, 586, 102, 168, 34, "OVERHEAD IR (OHC)", "FLASH / WAKE / SLEEP ALL"),
        fig.line(630, 136, 520, 210, PX_SW["thin"], "hidden"),
        fig.line(710, 136, 820, 210, PX_SW["thin"], "hidden"),
    )
    # Star-shaped swarm cluster of tiny bots
    cx, cy = 670.0, 224.0
    for i in range(18):
        ang = (i / 18.0) * 2.0 * math.pi
        r = 46.0 if i % 3 == 0 else 28.0
        fig.add(fig.circle(cx + r * math.cos(ang), cy + r * math.sin(ang), 5.5, PX_SW["med"], PAPER))
    fig.add(
        fig.circle(cx, cy, 6.0, PX_SW["med"], INK),
        fig.text(670, 294, "NO GPS · NO CAMERA · 1,024-BOT SELF-ASSEMBLY", 9.0, 700, "middle"),
    )
    return fig.render()


def build_zooids() -> str:
    fig = new_idea_fig(
        sid="ibzo",
        fig_code="IDEA 18",
        title="ZOOIDS (SWARMUI) · 26 mm PROJECTOR-TRACKED SWARM",
        right_tag="3,000 Hz DLP OPTICS + HRVO",
        desc="Two-panel schematic of Stanford Zooids: Panel A overhead 3,000 Hz TI DLP LightCrafter projecting gray-coded patterns onto 26 mm wheeled pucks; Panel B HRVO reciprocal velocity-obstacle dodging + capacitive touch.",
        spec_line="26 mm DIA x 21 mm · 12 g · 100 mAh LiPo + NRF24L01+ + TOUCH SHELL · CC-BY-SA-4.0",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "STRUCTURED-LIGHT TRACKING RIG"))
    fig.add(
        block_box(fig, 148, 102, 168, 36, "DLP LIGHTCRAFTER", "3,000 Hz GRAY-CODE"),
        fig.line(180, 138, 72, 260, PX_SW["thin"], "hidden"),
        fig.line(284, 138, 392, 260, PX_SW["thin"], "hidden"),
        ground_strip(fig, 56, 408, 260, 8.0),
    )
    # 3 tiny 26 mm pucks on tabletop
    for zx in (136.0, 232.0, 328.0):
        fig.add(
            fig.rect(zx - 18, 234, 36, 22, PX_SW["outline"], PAPER),
            fig.circle(zx - 10, 256, 4.5, PX_SW["med"], INK),
            fig.circle(zx + 10, 256, 4.5, PX_SW["med"], INK),
            fig.circle(zx, 234, 3.0, PX_SW["thin"], INK),
        )
    fig.add(
        fig.text(232, 198, "PHOTODIODES DECODE (x, y) ON-BOT", 9.0, 700, "middle"),
        fig.text(232, 294, "BENCH SWAP: $30 WEBCAM + ARUCO TAGS", 9.0, 700, "middle"),
    )

    # Panel B: Top-down HRVO collision avoidance + touch
    fig.add(panel_header(fig, 468.0, 82.0, "B", "TOP PLAN · HRVO DODGE & TOUCH"))
    # Two pucks passing cleanly along curved dodge paths
    p1 = (552.0, 224.0)
    p2 = (774.0, 162.0)
    fig.add(
        fig.circle(p1[0], p1[1], 22.0, PX_SW["outline"], PAPER),
        fig.text(p1[0], p1[1] + 3, "Z1", 9.5, 700, "middle"),
        fig.circle(p2[0], p2[1], 22.0, PX_SW["outline"], PAPER),
        fig.text(p2[0], p2[1] + 3, "Z2", 9.5, 700, "middle"),
        fig.path("M574,218 Q656,236 742,196", PX_SW["heavy"], "none", marker_end="OPEN_ARROW"),
        fig.path("M752,168 Q670,148 584,188", PX_SW["heavy"], "none", marker_end="OPEN_ARROW"),
        fig.circle(663, 192, 24.0, PX_SW["thin"], "none", dash="hidden"),
        fig.text(663, 130, "RECIPROCAL VELOCITY OBSTACLES", 9.0, 700, "middle"),
        fig.text(663, 266, "CAPACITIVE SHELL: GRAB & DRAG BY HAND", 9.0, 700, "middle"),
        fig.text(663, 282, "2-WHEEL NONHOLONOMIC DRIVE (3N DOF)", 9.0, 400, "middle"),
    )
    return fig.render()


def build_reachy_mini() -> str:
    fig = new_idea_fig(
        sid="ibrm",
        fig_code="IDEA 01",
        title="REACHY MINI · DESKTOP AI COMPANION & MUJOCO SIM",
        right_tag="ZERO-HARDWARE DAY-1 SIM · APACHE-2.0",
        desc="Two-panel schematic of Pollen Robotics Reachy Mini: Panel A expressive head, twin antennas, camera eyes, and Stewart-style posture neck; Panel B zero-hardware MuJoCo simulation sharing one Python SDK with CM4 hardware.",
        spec_line="WIRELESS (RPI CM4 + BATTERY + WI-FI) / USB LITE / FREE MUJOCO SIM · APACHE-2.0",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "EXPRESSIVE HEAD & ARTICULATED ANTENNAS"))
    cx = 228.0
    fig.add(
        # Base cone
        fig.path("M164,268 L184,216 H272 L292,268 Z", PX_SW["outline"], PAPER),
        ground_strip(fig, 134, 322, 268, 8.0),
        # Neck struts
        fig.line(198, 216, 206, 186, PX_SW["med"]),
        fig.line(228, 216, 228, 186, PX_SW["med"]),
        fig.line(258, 216, 250, 186, PX_SW["med"]),
        # Head enclosure + twin camera eyes
        fig.rect(176, 126, 104, 60, PX_SW["outline"], PAPER),
        fig.circle(206, 156, 13.0, PX_SW["med"], PAPER),
        fig.circle(250, 156, 13.0, PX_SW["med"], PAPER),
        fig.circle(206, 156, 4.0, PX_SW["thin"], INK),
        fig.circle(250, 156, 4.0, PX_SW["thin"], INK),
        # Twin expressive antennas
        fig.line(194, 126, 174, 98, PX_SW["heavy"]),
        fig.line(262, 126, 282, 98, PX_SW["heavy"]),
        fig.circle(174, 98, 4.5, PX_SW["med"], INK),
        fig.circle(282, 98, 4.5, PX_SW["med"], INK),
        arc_arrow(fig, 194, 126, 36.0, 105, 145, both=True),
        arc_arrow(fig, 262, 126, 36.0, 35, 75, both=True),
        fig.text(cx, 246, "CM4 + AUDIO + MIC", 9.0, 700, "middle"),
        fig.text(cx, 294, "SNAPPY GESTURES & SACCADE TIMING", 9.0, 700, "middle"),
    )

    # Panel B: Shared SDK sim-to-real pipeline
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SHARED PYTHON SDK · SIM -> HARDWARE"))
    fig.add(
        block_box(fig, 488, 120, 146, 56, "AGENT / VLM LOOP", "PYTHON SDK"),
        block_box(fig, 686, 106, 154, 46, "MUJOCO SIM", "DAY-1 FREE TEST"),
        block_box(fig, 686, 176, 154, 46, "PHYSICAL ROBOT", "WIRELESS / USB LITE"),
        fig.signal_arrow(634, 138, 686, 129, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(634, 158, 686, 199, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(660, 264, "LOWEST HARDWARE FRICTION ON THE BOARD", 9.0, 700, "middle"),
        fig.text(660, 280, "TEST INTERACTIVE LOOPS BEFORE PRINTING A PART", 9.0, 400, "middle"),
    )
    return fig.render()


def build_rookidroid_mochi() -> str:
    fig = new_idea_fig(
        sid="ibmc",
        fig_code="IDEA 03",
        title="ROOKIDROID MOCHI · 18-DOF WI-FI UDP HEXAPOD",
        right_tag="6 LEGS x 3 DOF · 50 Hz STREAMING",
        desc="Two-panel schematic of RookiDroid Mochi: Panel A top plan of 6-leg alternating tripod gait (3 grounded, 3 swinging); Panel B single 3-DOF coxa/femur/tibia leg geometry (36/44/85 mm) + 44-byte UDP packet.",
        spec_line="~$155-$220 BOM · 18x MG92B SERVOS · ESP32 + DUAL PCA9685 · 44-BYTE 50 Hz UDP (PORT 1234)",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · ALTERNATING TRIPOD GAIT"))
    cx, cy = 228.0, 194.0
    # Hexagonal chassis
    hex_pts = [(cx + 42 * math.cos(math.radians(a)), cy + 42 * math.sin(math.radians(a))) for a in range(30, 390, 60)]
    fig.add(fig.path("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in hex_pts) + " Z", PX_SW["outline"], PAPER))
    fig.add(fig.text(cx, cy - 3, "ESP32", 9.0, 700, "middle"))
    fig.add(fig.text(cx, cy + 10, "2x PCA9685", 9.0, 400, "middle"))
    # 6 legs (tripod A solid filled foot, tripod B hollow foot)
    angles = [-45, 0, 45, 135, 180, 225]
    for i, a in enumerate(angles):
        p0 = (cx + 40 * math.cos(math.radians(a)), cy + 40 * math.sin(math.radians(a)))
        p1 = (cx + 96 * math.cos(math.radians(a)), cy + 96 * math.sin(math.radians(a)))
        fig.add(fig.line(p0[0], p0[1], p1[0], p1[1], PX_SW["heavy"] if i % 2 == 0 else PX_SW["thin"]))
        fig.add(fig.circle(p1[0], p1[1], 6.0, PX_SW["med"], INK if i % 2 == 0 else PAPER))
    fig.add(
        fig.text(228, 294, "SOLID FEET = STANCE (3) · OPEN FEET = SWING (3)", 9.0, 700, "middle"),
    )

    # Panel B: 3-DOF leg elevation + UDP packet
    fig.add(panel_header(fig, 468.0, 82.0, "B", "1 LEG (3 DOF) & 50 Hz HOST STREAM"))
    fig.add(
        block_box(fig, 480, 152, 54, 42, "BODY", "COXA"),
        link_bar(fig, 534, 173, 594, 173, 10.0),
        link_bar(fig, 594, 173, 668, 132, 10.0),
        link_bar(fig, 668, 132, 718, 232, 10.0),
        ground_strip(fig, 660, 780, 236, 8.0),
        fig.text(564, 158, "36 mm", 9.0, 700, "middle"),
        fig.text(628, 134, "44 mm", 9.0, 700, "middle"),
        fig.text(722, 184, "85 mm", 9.0, 700, "start"),
        block_box(fig, 480, 252, 360, 38, "HOST -> UDP:1234 (0xA6 · 44 BYTES · int16[6][3])", "50 Hz LIVE POSE STREAM + 1 s FAILSAFE"),
    )
    return fig.render()


def build_amazing_hand() -> str:
    fig = new_idea_fig(
        sid="ibah",
        fig_code="IDEA 04",
        title="AMAZING HAND · CABLE-FREE 8-DOF PARALLEL LINKAGE HAND",
        right_tag="4 FINGERS · ZERO TENDONS · <EUR 200",
        desc="Two-panel schematic of Pollen Robotics Amazing Hand: Panel A palm silhouette packing 8 Feetech SCS0009 servos inside the hand; Panel B enlarged 2-servo parallel finger mechanism driving flexion and abduction.",
        spec_line="400 g · 8x FEETECH SCS0009 SERIAL BUS SERVOS · ZERO FOREARM BULK · APACHE-2.0 / CC-BY-4.0",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SELF-CONTAINED 400 g PALM"))
    # Palm housing with 8 internal servos + 4 fingers
    fig.add(
        fig.rect(144, 178, 168, 92, PX_SW["outline"], PAPER),
        fig.text(228, 228, "8x SCS0009 INSIDE PALM", 9.0, 700, "middle"),
        fig.text(228, 244, "ZERO EXTERNAL TENDONS", 9.0, 400, "middle"),
        # 3 top fingers + 1 opposable thumb
        fig.rect(156, 114, 24, 64, PX_SW["outline"], PAPER),
        fig.rect(216, 106, 24, 72, PX_SW["outline"], PAPER),
        fig.rect(276, 114, 24, 64, PX_SW["outline"], PAPER),
        link_bar(fig, 144, 224, 96, 184, 16.0),
        fig.text(228, 294, "ADAPTS DIRECTLY TO PAROL6 OR SO-101 WRIST", 9.0, 700, "middle"),
    )

    # Panel B: Enlarged 2-servo parallel finger mechanism
    fig.add(panel_header(fig, 468.0, 82.0, "B", "1 FINGER · 2-SERVO PARALLEL COUPLING"))
    fig.add(
        block_box(fig, 504, 226, 76, 42, "SERVO A", "SCS0009"),
        block_box(fig, 624, 226, 76, 42, "SERVO B", "SCS0009"),
        # Twin pushrods driving parallel spherical/universal finger base
        link_bar(fig, 542, 226, 566, 164, 8.0),
        link_bar(fig, 662, 226, 638, 164, 8.0),
        fig.rect(556, 116, 92, 48, PX_SW["outline"], PAPER),
        fig.text(602, 144, "FINGER SHELL", 9.0, 700, "middle"),
        # Coupling rules box
        block_box(fig, 724, 120, 120, 62, "A + B SAME", "FLEX / EXTEND"),
        block_box(fig, 724, 198, 120, 62, "A - B OPP.", "SPLAY / ABDUCT"),
        fig.text(602, 294, "RIGID PARALLEL LINKS -> NO TENDON STRETCH", 9.0, 700, "middle"),
    )
    return fig.render()


def build_differential_wrist() -> str:
    fig = new_idea_fig(
        sid="ibdw",
        fig_code="IDEA 09",
        title="SOURCE ROBOTICS DIFFERENTIAL WRIST · BEVEL & BELT DRIVE",
        right_tag="2 GIMBAL MOTORS -> PITCH + ROLL · MIT",
        desc="Two-panel schematic of Source Robotics Differential Robot Wrist: Panel A coaxial bevel-gear differential driven by two base gimbal motors over HTD 3M belts; Panel B 2x2 velocity-mixing rules for pitch and roll.",
        spec_line="2x GBM5208-75 + 2x SPECTRAL MICRO CAN BLDC · 11 PRINTED PARTS · 2x HTD 3M (342 mm) BELTS",
    )
    fig.add(panel_divider(fig, 482.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "COAXIAL BEVEL DIFFERENTIAL & BELTS"))
    # Two stationary gimbal motors at bottom
    fig.add(
        motor_can(fig, 128, 250, 24, "M1"),
        motor_can(fig, 356, 250, 24, "M2"),
        # Timing belts running up to outer bevel pulleys
        fig.line(110, 244, 162, 152, PX_SW["med"]),
        fig.line(146, 256, 182, 174, PX_SW["med"]),
        fig.line(338, 256, 302, 174, PX_SW["med"]),
        fig.line(374, 244, 322, 152, PX_SW["med"]),
        # Left & right coaxial bevel gears (trapezoids)
        fig.path("M168,136 L204,148 V192 L168,204 Z", PX_SW["outline"], PAPER),
        fig.path("M316,136 L280,148 V192 L316,204 Z", PX_SW["outline"], PAPER),
        # Center output spider bevel gear (top)
        fig.path("M206,144 L220,114 H264 L278,144 Z", PX_SW["heavy"], PAPER),
        fig.line(242, 114, 242, 92, PX_SW["heavy"]),
        fig.rect(218, 86, 48, 10, PX_SW["outline"], INK),
        # Shared axis centerline
        fig.line(142, 170, 342, 170, PX_SW["hair"], "center"),
        fig.text(242, 186, "BEVEL SPIDER", 9.0, 700, "middle"),
        fig.text(90, 202, "HTD 3M", 9.0, 700, "end"),
        fig.text(394, 202, "HTD 3M", 9.0, 700, "start"),
        fig.text(242, 294, "MOTORS STAY AT BASE -> LOW WRIST INERTIA", 9.0, 700, "middle"),
    )

    # Panel B: Mixing matrix
    fig.add(panel_header(fig, 504.0, 82.0, "B", "2x2 DIFFERENTIAL MIXING"))
    fig.add(
        block_box(fig, 514, 114, 326, 56, "M1 + M2 SAME DIRECTION -> PURE PITCH", "BOTH MOTORS SHARE LIFT TORQUE 50 / 50"),
        block_box(fig, 514, 188, 326, 56, "M1 - M2 OPPOSITE -> PURE ROLL", "CENTER OUTPUT FLANGE SPINS IN PLACE"),
        fig.text(677, 276, "PITCH = (w1 + w2) / 2  ·  ROLL = (w1 - w2) / 2", 9.0, 700, "middle"),
        fig.text(677, 292, "CAN BUS DAISY-CHAIN · MAGNETIC ENCODERS", 9.0, 400, "middle"),
    )
    return fig.render()


def build_aero_hand_open() -> str:
    fig = new_idea_fig(
        sid="ibah2",
        fig_code="IDEA 11",
        title="AERO HAND OPEN · 7-DOF, 16-JOINT TENDON HAND",
        right_tag="7 INPUTS -> 16 JOINTS (UNDERACTUATED)",
        desc="Two-panel schematic of Chestnut Robotics Aero Hand Open: Panel A 5-finger anthropomorphic silhouette (389 g); Panel B single 3-phalanx finger cross-section showing routing of flexion tendon and passive return.",
        spec_line="$314 KIT · 389 g · ESP32 + PYTHON SDK + ROS 2 TELEOP + RL SIM · 5 FINGERS / 16 JOINTS",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "5-FINGER ANTHROPOMORPHIC LAYOUT"))
    fig.add(
        fig.rect(144, 184, 164, 86, PX_SW["outline"], PAPER),
        fig.text(226, 224, "ESP32 + 7 ACTUATORS", 9.0, 700, "middle"),
        fig.text(226, 240, "389 g TOTAL MASS", 9.0, 400, "middle"),
        # 4 upright fingers + opposable thumb
        fig.rect(152, 116, 22, 68, PX_SW["outline"], PAPER),
        fig.rect(192, 104, 22, 80, PX_SW["outline"], PAPER),
        fig.rect(232, 108, 22, 76, PX_SW["outline"], PAPER),
        fig.rect(272, 124, 22, 60, PX_SW["outline"], PAPER),
        link_bar(fig, 144, 226, 94, 188, 16.0),
        fig.text(226, 294, "COMPARE CABLE-FREE AMAZING HAND (IDEA 04)", 9.0, 700, "middle"),
    )

    # Panel B: 3-phalanx tendon routing cross-section
    fig.add(panel_header(fig, 468.0, 82.0, "B", "1 FINGER · TENDON ROUTING & CONFORMAL WRAP"))
    fig.add(
        link_bar(fig, 514, 232, 600, 198, 18.0),
        link_bar(fig, 600, 198, 686, 174, 16.0),
        link_bar(fig, 686, 174, 764, 166, 14.0),
        # Flexion tendon path (dashed bottom) + winch pull arrow
        fig.path("M504,244 L604,212 L688,186 L764,176", PX_SW["heavy"], "none", dash="hidden"),
        fig.signal_arrow(512, 244, 476, 256, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(496, 272, "TENDON PULL", 9.0, 700, "start"),
        fig.text(650, 134, "3 JOINTS COUPLED ON ONE TENDON", 9.0, 700, "middle"),
        fig.text(650, 150, "NATURALLY WRAPS IRREGULAR OBJECTS", 9.0, 400, "middle"),
        fig.text(650, 294, "CARDBOARD + FISHING LINE + RUBBER BAND PROOF", 9.0, 700, "middle"),
    )
    return fig.render()


def build_lekiwi() -> str:
    fig = new_idea_fig(
        sid="iblk",
        fig_code="IDEA 15",
        title="LEKIWI · 3-WHEEL HOLONOMIC MOBILE MANIPULATOR",
        right_tag="120° OMNI BASE + SO-ARM101 · APACHE-2.0",
        desc="Two-panel schematic of LeKiwi: Panel A top plan of 3 omni wheels spaced 120 deg apart for holonomic x/y/yaw motion; Panel B side elevation of stacked 20 mm plates, SO-ARM101, Pi 5, and workspace + wrist cameras.",
        spec_line="$482-$499 US BOM ($184-$251 BASE ONLY) · RPI 5 + SO-ARM101 + LEROBOT IMITATION POLICIES",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · 120° OMNI-WHEEL TRIANGLE"))
    cx, cy, R = 228.0, 196.0, 68.0
    fig.add(fig.circle(cx, cy, R - 10, PX_SW["outline"], PAPER))
    fig.add(fig.text(cx, cy - 4, "3-DOF BASE", 9.5, 700, "middle"))
    fig.add(fig.text(cx, cy + 10, "X · Y · YAW", 9.0, 400, "middle"))
    for ang in (90, 210, 330):
        wx = cx + R * math.cos(math.radians(ang))
        wy = cy - R * math.sin(math.radians(ang))
        tx = -math.sin(math.radians(ang)) * 22
        ty = -math.cos(math.radians(ang)) * 22
        fig.add(
            fig.line(wx - tx, wy - ty, wx + tx, wy + ty, PX_SW["heavy"] * 1.6),
            fig.signal_arrow(wx, wy, wx + tx * 1.4, wy + ty * 1.4, PX_SW["med"], marker="OPEN_ARROW"),
        )
    fig.add(fig.text(228, 294, "STRAFES ANY DIRECTION WITHOUT TURNING BASE", 9.0, 700, "middle"))

    # Panel B: Side elevation with SO-ARM101 + cameras
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SIDE ELEVATION · STACKED PLATES & CAMERAS"))
    fig.add(
        ground_strip(fig, 492, 836, 268, 8.0),
        # Stacked 20 mm-grid plates
        fig.rect(556, 224, 156, 28, PX_SW["outline"], PAPER),
        fig.rect(570, 188, 128, 30, PX_SW["outline"], PAPER),
        fig.circle(576, 258, 10.0, PX_SW["heavy"], PAPER),
        fig.circle(692, 258, 10.0, PX_SW["heavy"], PAPER),
        fig.text(634, 242, "BATTERY + OMNI DRIVE", 9.0, 700, "middle"),
        fig.text(634, 206, "RPI 5 + WORKSPACE CAM", 9.0, 700, "middle"),
        # SO-ARM101 on top
        link_bar(fig, 634, 188, 672, 134, 12.0),
        link_bar(fig, 672, 134, 756, 146, 10.0),
        fig.text(776, 144, "WRIST CAM", 9.0, 700, "start"),
        fig.text(776, 158, "+ GRIPPER", 9.0, 400, "start"),
        fig.text(664, 294, "STREAMS TO HOST GPU FOR LEROBOT POLICIES", 9.0, 700, "middle"),
    )
    return fig.render()


def build_alohamini() -> str:
    fig = new_idea_fig(
        sid="ibam",
        fig_code="IDEA 19",
        title="ALOHAMINI2 · DUAL-ARM MOBILE ROBOT + VERTICAL LIFT",
        right_tag="2x (6+1) DOF + 30 kg LIFT · APACHE-2.0",
        desc="Two-panel schematic of AlohaMini2: Panel A side elevation showing 70 kg mobile base, 30 kg motorized lift column, 52 cm reach AM-ARM200 arms, and 5 camera cones; Panel B tipping-moment stability check.",
        spec_line="<$1,000 SELF-BUILD BOM (EXCL. LEADER) · 1 kg ARM PAYLOAD · 5 CAMERAS · BAMBU P2S PRINTABLE",
    )
    fig.add(panel_divider(fig, 482.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · LIFT COLUMN & 5 CAMERAS"))
    fig.add(
        ground_strip(fig, 56, 444, 272, 8.0),
        # Mobile base
        fig.rect(112, 224, 196, 36, PX_SW["outline"], PAPER),
        fig.circle(138, 264, 9.0, PX_SW["heavy"], PAPER),
        fig.circle(282, 264, 9.0, PX_SW["heavy"], PAPER),
        fig.text(210, 246, "MOBILE BASE (70 kg LOAD)", 9.0, 700, "middle"),
        # Motorized vertical lift column
        fig.rect(188, 114, 34, 110, PX_SW["outline"], PAPER),
        fig.signal_arrow(172, 212, 172, 126, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(164, 170, "30 kg LIFT", 9.0, 700, "end"),
        # Dual arms reaching forward (52 cm)
        link_bar(fig, 222, 134, 294, 152, 12.0),
        link_bar(fig, 294, 152, 378, 134, 10.0),
        fig.hdim(222, 378, 104.0, ext_from_y=134, label_txt="52 cm REACH (1 kg)", marker="SLASH"),
        # Front/rear/chest/wrist camera callouts
        fig.text(394, 138, "DUAL WRIST", 9.0, 700, "start"),
        fig.text(394, 152, "+ CHEST +", 9.0, 400, "start"),
        fig.text(394, 166, "FWD/REAR", 9.0, 400, "start"),
    )

    # Panel B: Bimanual + VLA stack
    fig.add(panel_header(fig, 504.0, 82.0, "B", "BIMANUAL WORKSPACE & POLICY STACK"))
    fig.add(
        block_box(fig, 514, 114, 148, 52, "LEFT AM-ARM200", "6+1 DOF · WRIST CAM"),
        block_box(fig, 692, 114, 148, 52, "RIGHT AM-ARM200", "6+1 DOF · WRIST CAM"),
        block_box(fig, 554, 198, 246, 48, "LEROBOT / PI 0.5 (OPENPI)", "URDF SIM + TELEOP + 5-CAM VLA"),
        fig.signal_arrow(588, 166, 624, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(766, 166, 730, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(677, 276, "MOTORIZED LIFT REACHES FLOOR TO COUNTER", 9.0, 700, "middle"),
        fig.text(677, 292, "STEP UP FROM LEKIWI (IDEA 15) -> OPENARM", 9.0, 400, "middle"),
    )
    return fig.render()


def build_open_duck_mini() -> str:
    fig = new_idea_fig(
        sid="ibod",
        fig_code="IDEA 16",
        title="OPEN DUCK MINI v2 · SIM-TO-REAL RL BIPEDAL DROID",
        right_tag="42 cm BIPED · MUJOCO -> PI ZERO 2 W",
        desc="Two-panel schematic of Open Duck Mini v2: Panel A 42 cm BDX-inspired biped side elevation with inverted-pendulum CoM arc and serial-bus legs; Panel B MuJoCo Playground RL training to ONNX runtime pipeline.",
        spec_line="<$400 TARGET BOM · SERIAL BUS SERVOS · RPI ZERO 2 W ONNX POLICY · APACHE-2.0",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · 42 cm BIPED DYNAMICS"))
    fig.add(
        ground_strip(fig, 86, 368, 270, 8.0),
        # Head + expressive beak/face
        fig.rect(192, 102, 86, 44, PX_SW["outline"], PAPER),
        fig.circle(256, 122, 8.0, PX_SW["med"], INK),
        # Neck + body torso
        fig.rect(182, 154, 72, 46, PX_SW["outline"], PAPER),
        cg_symbol(fig, 218, 177, 6.0),
        # Two articulated legs (stance + swing)
        link_bar(fig, 206, 200, 186, 234, 10.0),
        link_bar(fig, 186, 234, 206, 266, 10.0),
        fig.rect(188, 262, 48, 8, PX_SW["heavy"], PAPER),
        link_bar(fig, 232, 200, 262, 228, 10.0),
        link_bar(fig, 262, 228, 286, 256, 10.0),
        fig.rect(270, 252, 44, 8, PX_SW["med"], PAPER),
        # 42 cm height dim
        fig.vdim(104, 102, 270, ext_from_x=176, label_txt="42 cm", marker="SLASH"),
        fig.text(320, 174, "CoM FALL", 9.0, 700, "start"),
        fig.text(320, 188, "& CATCH", 9.0, 400, "start"),
        fig.text(228, 294, "DYNAMIC WALKING · NOT LUT POSE PLAYBACK", 9.0, 700, "middle"),
    )

    # Panel B: MuJoCo -> ONNX -> Pi Zero 2 W
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SIM-TO-REAL RL PIPELINE"))
    fig.add(
        block_box(fig, 488, 114, 152, 52, "MUJOCO PLAYGROUND", "RL POLICY TRAINING"),
        block_box(fig, 684, 114, 156, 52, "ONNX EXPORT", "FROZEN WEIGHTS"),
        block_box(fig, 488, 202, 152, 52, "RPI ZERO 2 W", "ONBOARD RUNTIME"),
        block_box(fig, 684, 202, 156, 52, "SERIAL BUS SERVOS", "IMU + JOINT TARGETS"),
        fig.signal_arrow(640, 140, 684, 140, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(762, 166, 564, 202, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(640, 228, 684, 228, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(664, 286, "TEST PRE-TRAINED ONNX IN SIM BEFORE ORDERING", 9.0, 700, "middle"),
    )
    return fig.render()


def build_jumper_crab() -> str:
    fig = new_idea_fig(
        sid="ibjc",
        fig_code="IDEA 44",
        title="JUMPER · 22-DOF CRAB ROBOT & X-RAY BUS HARNESS",
        right_tag="2x 5-DOF CLAWS + 4x 3-DOF LEGS · APACHE-2.0 SIM",
        desc="Two-panel schematic of KingKong Robotics Jumper: Panel A top-down X-ray of the 22-DoF crab topology from jumper.xml (two 5-DoF front manipulator claws plus four 3-DoF walking legs around an RK3576 core); Panel B compute, sensor array, and MuJoCo/mjlab RL bundle pipeline.",
        spec_line="KINGKONGROBOTICS/JUMPER (APACHE-2.0 SIM/MJCF) · RK3576 + dToF 54x42 + 22x 2 N*m SERVOS · 400x400x200 mm · 1.8 kg",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP X-RAY · 22-DOF CRAB TOPOLOGY"))
    cx, cy = 236.0, 196.0
    # Dashed X-ray octagonal carapace outline
    shell = [
        (cx - 42, cy - 52),
        (cx + 42, cy - 52),
        (cx + 62, cy - 26),
        (cx + 62, cy + 28),
        (cx + 40, cy + 52),
        (cx - 40, cy + 52),
        (cx - 62, cy + 28),
        (cx - 62, cy - 26),
    ]
    fig.add(
        fig.path(
            "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in shell) + " Z",
            PX_SW["thin"],
            PAPER,
            dash="hidden",
        ),
        # Internal compute + battery core
        fig.rect(cx - 32, cy - 22, 64, 44, PX_SW["outline"], PAPER),
        fig.text(cx, cy - 4, "RK3576", 9.0, 700, "middle"),
        fig.text(cx, cy + 10, "25.2 V PACK", 9.0, 400, "middle"),
        # Front eye displays + nose dToF/camera
        fig.circle(cx - 16, cy - 40, 6.0, PX_SW["med"], PAPER),
        fig.circle(cx + 16, cy - 40, 6.0, PX_SW["med"], PAPER),
        fig.rect(cx - 8, cy - 56, 16, 8, PX_SW["med"], INK),
        fig.text(cx, cy - 64, "dToF + 5MP · 2x EYES", 9.0, 700, "middle"),
    )

    # Front 5-DoF manipulator claws (LF left, RF right)
    for sign, lbl, anchor, lx in ((-1, "LF 5-DOF", "end", 104.0), (1, "RF 5-DOF", "start", 368.0)):
        p0 = (cx + sign * 42, cy - 36)
        p1 = (cx + sign * 82, cy - 54)
        p2 = (cx + sign * 116, cy - 40)
        p3 = (cx + sign * 102, cy - 16)
        p_claw_a = (cx + sign * 124, cy - 56)
        p_claw_b = (cx + sign * 126, cy - 24)
        fig.add(
            fig.line(cx + sign * 24, cy - 14, p0[0], p0[1], PX_SW["thin"], "hidden"),
            fig.line(p0[0], p0[1], p1[0], p1[1], PX_SW["heavy"]),
            fig.line(p1[0], p1[1], p2[0], p2[1], PX_SW["heavy"]),
            fig.line(p2[0], p2[1], p_claw_a[0], p_claw_a[1], PX_SW["med"]),
            fig.line(p2[0], p2[1], p_claw_b[0], p_claw_b[1], PX_SW["med"]),
            pin(fig, p0[0], p0[1], 3.5),
            pin(fig, p1[0], p1[1], 3.5),
            pin(fig, p2[0], p2[1], 3.5),
            fig.text(lx, cy - 66, lbl, 9.0, 700, anchor),
        )
        _ = p3

    # Middle 3-DoF legs (LM, RM) & Rear 3-DoF legs (LR, RR)
    legs = [
        (-1, -4, 108, -14, 146, 2, "LM 3-DOF", "end", 74.0, cy + 4),
        (1, -4, 108, -14, 146, 2, "RM 3-DOF", "start", 398.0, cy + 4),
        (-1, 32, 98, 46, 134, 68, "LR 3-DOF", "end", 92.0, cy + 72),
        (1, 32, 98, 46, 134, 68, "RR 3-DOF", "start", 380.0, cy + 72),
    ]
    for sign, y0_off, x1_off, y1_off, x2_off, y2_off, lbl, anchor, lx, ly in legs:
        p0 = (cx + sign * 52, cy + y0_off)
        p1 = (cx + sign * x1_off, cy + y1_off)
        p2 = (cx + sign * x2_off, cy + y2_off)
        fig.add(
            fig.line(cx + sign * 28, cy + y0_off * 0.4, p0[0], p0[1], PX_SW["thin"], "hidden"),
            fig.line(p0[0], p0[1], p1[0], p1[1], PX_SW["outline"]),
            fig.line(p1[0], p1[1], p2[0], p2[1], PX_SW["med"]),
            pin(fig, p0[0], p0[1], 3.5),
            pin(fig, p1[0], p1[1], 3.2),
            fig.circle(p2[0], p2[1], 4.2, PX_SW["med"], INK),
            fig.text(lx, ly, lbl, 9.0, 700, anchor),
        )

    fig.add(
        fig.text(236, 296, "2x 5-DOF CLAWS + 4x 3-DOF LEGS = 22 TACTILE SERVOS", 9.0, 700, "middle"),
    )

    # Panel B: Compute, sensors & MJLAB RL pipeline
    fig.add(panel_header(fig, 476.0, 82.0, "B", "BUS HARNESS, SENSORS & MJLAB RL"))
    fig.add(
        block_box(fig, 488, 108, 158, 52, "RK3576 + NPU", "8-CORE · 6 TOPS · 4 GB"),
        block_box(fig, 684, 108, 158, 52, "22x BUS SERVOS", "25.2 V · +/-2 N*m"),
        block_box(fig, 488, 198, 158, 52, "dToF + 5MP + IMU", "54x42 DEPTH · 2 EYES"),
        block_box(fig, 684, 198, 158, 52, "MJLAB / MUJOCO", "RSL_RL -> .APP / .SKIN"),
        fig.signal_arrow(646, 134, 684, 134, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(567, 198, 567, 160, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(684, 224, 646, 224, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(665, 278, "APACHE-2.0 URDF / MJCF / RL TOOLKIT", 9.0, 700, "middle"),
        fig.text(665, 294, "PHYSICAL SERVO PCB & WIRING PROPRIETARY", 9.0, 400, "middle"),
    )
    return fig.render()


def build_moss_rover() -> str:
    fig = new_idea_fig(
        sid="ibmr",
        fig_code="IDEA 45",
        title="MOSS · 3D-PRINTED TRACKED LITTER-PICKING ROVER",
        right_tag="SO-101 ARM + TPU TRACKS · ~$460 BASE",
        desc="Two-panel schematic of Show Robotics MOSS V0.6/R92: Panel A side elevation showing TPU-tracked base with dual JGB37-520 motors, magnetic dump bin, RPLIDAR C1, nose depth camera, and 5-DOF SO-101 arm with 90 mm NormaCore parallel gripper; Panel B dimOS compute tiers, ESP32-S3 + ST3215 control buses, and Steam Deck / gamepad web cockpit.",
        spec_line="METROX-ETH/MOSS (V0.6 / R92) · 2x JGB37-520 + 5x ST3215 + CF35-12 · RPLIDAR C1 · JETSON / PI 5 · APACHE-2.0 / CC BY-NC-SA",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · TRACKED ROVER & ARM"))

    # Ground line
    fig.add(ground_strip(fig, 44, 434, 266, 8.0))

    # TPU track loop + drive sprocket, 3 road wheels, rear idler
    track_d = "M88,220 L276,220 A22,22 0 0 1 276,264 L88,264 A22,22 0 0 1 88,220 Z"
    fig.add(
        fig.path(track_d, PX_SW["outline"], PAPER),
        fig.circle(88, 242, 14, PX_SW["med"], PAPER),
        fig.circle(88, 242, 4, PX_SW["thin"], INK),
        fig.circle(138, 244, 11, PX_SW["thin"], PAPER),
        fig.circle(182, 244, 11, PX_SW["thin"], PAPER),
        fig.circle(226, 244, 11, PX_SW["thin"], PAPER),
        fig.circle(276, 242, 14, PX_SW["med"], PAPER),
        fig.circle(276, 242, 4, PX_SW["thin"], INK),
        # Main printed hull + removable rear magnetic dump bin
        fig.rect(86, 178, 194, 42, PX_SW["outline"], PAPER),
        fig.hatched_rect(86, 134, 96, 44, "HATCH45", PX_SW["outline"]),
        fig.rect(100, 146, 68, 20, PX_SW["thin"], PAPER),
        fig.text(134, 159, "DUMP BIN", 9.0, 700, "middle"),
        # RPLIDAR C1 turret + nose depth cam
        fig.rect(198, 132, 34, 18, PX_SW["med"], INK),
        fig.line(215, 150, 215, 178, PX_SW["med"]),
        fig.text(215, 122, "RPLIDAR C1", 9.0, 700, "middle"),
        fig.rect(274, 186, 14, 18, PX_SW["med"], PAPER),
        fig.text(274, 172, "DEPTH CAM", 9.0, 700, "start"),
        # SO-101 5-DOF arm + 90 mm NormaCore parallel gripper over a can
        fig.line(238, 178, 276, 124, PX_SW["heavy"]),
        fig.line(276, 124, 346, 148, PX_SW["heavy"]),
        fig.line(346, 148, 378, 208, PX_SW["outline"]),
        pin(fig, 238, 178, 4.0),
        pin(fig, 276, 124, 4.0),
        pin(fig, 346, 148, 3.8),
        pin(fig, 378, 208, 3.5),
        # Parallel gripper jaws + can on ground
        fig.line(366, 208, 390, 208, PX_SW["med"]),
        fig.line(366, 208, 366, 234, PX_SW["med"]),
        fig.line(390, 208, 390, 234, PX_SW["med"]),
        fig.rect(372, 240, 12, 26, PX_SW["med"], INK),
        fig.text(350, 114, "SO-101 (5x ST3215)", 9.0, 700, "middle"),
        fig.text(406, 224, "90 mm", 9.0, 700, "start"),
        fig.text(406, 237, "JAW", 9.0, 400, "start"),
        fig.text(238, 294, "TPU TRACKS · 2x JGB37-520 (90:1) · 8 ACTUATED DOF", 9.0, 700, "middle"),
    )

    # Panel B: Compute, buses & Steam Deck cockpit
    fig.add(panel_header(fig, 476.0, 82.0, "B", "DIMOS COMPUTE, BUSES & COCKPIT"))
    fig.add(
        block_box(fig, 488, 108, 158, 52, "JETSON / PI 5", "dimOS · NAV + VOICE"),
        block_box(fig, 684, 108, 158, 52, "ESP32-S3 + ST3215", "MDD10A TRACKS + ARM"),
        block_box(fig, 488, 198, 158, 52, "LIDAR + 2 CAMS", "D455/GEMINI + WRIST"),
        block_box(fig, 684, 198, 158, 52, "STEAM DECK / PAD", "WEB COCKPIT + TELEOP"),
        fig.signal_arrow(646, 134, 684, 134, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(567, 198, 567, 160, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(684, 224, 646, 224, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(665, 278, "BASE ~$460 · TOTAL ~$600-$1,390 BY COMPUTE", 9.0, 700, "middle"),
        fig.text(665, 294, "MUJOCO SIM + P1/P2 SPLIT 3MF PLATES INCLUDED", 9.0, 400, "middle"),
    )
    return fig.render()


BUILDERS = {
    "reaction-wheel-cube": build_reaction_wheel_cube,
    "mini-wheelbot": build_mini_wheelbot,
    "dtto": build_dtto,
    "kilobot": build_kilobot,
    "zooids": build_zooids,
    "reachy-mini": build_reachy_mini,
    "rookidroid-mochi": build_rookidroid_mochi,
    "amazing-hand": build_amazing_hand,
    "differential-wrist": build_differential_wrist,
    "aero-hand-open": build_aero_hand_open,
    "lekiwi": build_lekiwi,
    "alohamini": build_alohamini,
    "open-duck-mini": build_open_duck_mini,
    "jumper-crab": build_jumper_crab,
    "moss-rover": build_moss_rover,
}
