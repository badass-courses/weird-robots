"""Mode B monochrome engineering schematics: Air, Water, Soft & Pneumatic (7 robots)."""
from __future__ import annotations

import math

from common import (
    INK,
    PAPER,
    PX_SW,
    arc_arrow,
    block_box,
    cg_symbol,
    ground_strip,
    motor_can,
    new_idea_fig,
    panel_divider,
    panel_header,
    pin,
    rotor_disk,
    wave_path,
)


def build_crazyflie() -> str:
    fig = new_idea_fig(
        sid="ibcf",
        fig_code="IDEA 02",
        title="CRAZYFLIE 2.1+ / BRUSHLESS · UNDERACTUATED 6-DOF QUADROTOR",
        right_tag="4 ROTORS -> 6 DOF · NOT TO PRINT SCALE",
        desc="Two-panel schematic of Bitcraze Crazyflie: Panel A top-down X-frame with opposing CW/CCW rotor torque arrows and 92 mm span; Panel B side view showing thrust-vector tilt for sideways motion and modular deck stack.",
        spec_line="29-32 g TAKEOFF · STM32F405 + nRF51822 + BMI088 IMU · PYTHON cflib + INDOOR SWARM DECKS",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · X-FRAME & YAW CANCELLATION"))
    cx, cy = 228.0, 178.0
    arm = 54.0
    # X arms
    for dx, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        fig.add(fig.line(cx, cy, cx + dx * arm, cy + dy * arm, PX_SW["heavy"]))
    # Center PCB
    fig.add(fig.rect(cx - 24, cy - 26, 48, 52, PX_SW["outline"], PAPER))
    fig.add(fig.text(cx, cy - 4, "STM32", 9.0, 700, "middle"))
    fig.add(fig.text(cx, cy + 9, "BMI088", 9.0, 400, "middle"))
    # 4 rotors with opposing CW/CCW spin
    fig.add(rotor_disk(fig, cx - arm, cy - arm, 24.0, cw=True, label="M1 CW"))
    fig.add(rotor_disk(fig, cx + arm, cy - arm, 24.0, cw=False, label="M2 CCW"))
    fig.add(rotor_disk(fig, cx + arm, cy + arm, 24.0, cw=True, label="M3 CW"))
    fig.add(rotor_disk(fig, cx - arm, cy + arm, 24.0, cw=False, label="M4 CCW"))
    # Forward heading arrow
    fig.add(fig.signal_arrow(cx, cy - 34, cx, cy - 80, PX_SW["med"], marker="OPEN_ARROW"))
    fig.add(fig.text(cx + 12, cy - 68, "FWD", 9.0, 700, "start"))
    # Span dimension
    fig.add(fig.hdim(cx - arm, cx + arm, 298.0, ext_from_y=cy + arm + 38, label_txt="92 mm (2.1+) / 100 mm (BL)", marker="SLASH"))

    # Panel B: Tilt-to-translate physics + deck stack
    fig.add(panel_header(fig, 476.0, 82.0, "B", "THRUST TILT & MODULAR DECK STACK"))
    # Tilted airframe
    bx, by = 594.0, 206.0
    ang = math.radians(-18.0)
    dx, dy = 60.0 * math.cos(ang), 60.0 * math.sin(ang)
    fig.add(
        fig.line(bx - dx, by - dy, bx + dx, by + dy, PX_SW["heavy"]),
        fig.rect(bx - 22, by - 14, 44, 16, PX_SW["outline"], PAPER),
        fig.text(bx, by - 2.5, "DECK", 9.0, 700, "middle"),
        # Vertical gravity vector
        fig.signal_arrow(bx, by + 6, bx, by + 68, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(bx + 8, by + 60, "mg", 9.5, 700, "start"),
        # Tilted net thrust vector
        fig.signal_arrow(bx, by - 16, bx + 26, by - 84, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(bx + 34, by - 76, "NET THRUST", 9.0, 700, "start"),
        # Horizontal acceleration component
        fig.signal_arrow(bx, by - 84, bx + 26, by - 84, PX_SW["thin"], marker="OPEN_ARROW"),
        fig.text(bx + 13, by - 92, "SLIDE", 9.0, 700, "middle"),
    )
    # Deck stack callout box on right
    fig.add(
        block_box(fig, 718, 114, 126, 30, "LIGHTHOUSE / AI", "TOP DECK"),
        block_box(fig, 718, 152, 126, 34, "CRAZYFLIE PCB", "MCU + IMU + RADIO"),
        block_box(fig, 718, 194, 126, 30, "FLOW DECK v2", "OPTICAL + TOF"),
        fig.text(781, 252, "1-DOF SEESAW ->", 9.0, 700, "middle"),
        fig.text(781, 266, "2-DOF GIMBAL ->", 9.0, 700, "middle"),
        fig.text(781, 280, "6-DOF PYTHON SWARM", 9.0, 700, "middle"),
    )
    return fig.render()


def build_esp_drone() -> str:
    fig = new_idea_fig(
        sid="ibed",
        fig_code="IDEA 07",
        title="ESP-DRONE · PCB-AS-AIRFRAME ESP32-S2 FLIGHT CONTROLLER",
        right_tag="4 PWM MOSFETS · NOT TO PRINT SCALE",
        desc="Two-panel schematic of Espressif ESP-Drone: Panel A all-in-one PCB-as-frame side profile showing motor buzz coupling into MPU6050 and downward optical flow cone; Panel B low-side MOSFET power stage and LiPo decoupling.",
        spec_line="ESP32-S2-WROVER + MPU6050 · CRAZYFLIE PORT ON ESP-IDF · WI-FI APP / CFCLIENT / ESP-NOW",
    )
    fig.add(panel_divider(fig, 446.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "PCB-AS-AIRFRAME · VIBRATION & FLOW"))
    # Side elevation of PCB frame
    fig.add(
        fig.rect(86, 166, 296, 10, PX_SW["outline"], PAPER),
        # Motors at ends
        fig.rect(94, 152, 18, 36, PX_SW["outline"], PAPER),
        fig.rect(356, 152, 18, 36, PX_SW["outline"], PAPER),
        fig.line(74, 146, 132, 146, PX_SW["heavy"]),
        fig.line(336, 146, 394, 146, PX_SW["heavy"]),
        # Center ESP32 + MPU6050
        block_box(fig, 182, 134, 104, 32, "ESP32-S2", "MPU6050 IMU"),
        # Vibration zigzags along PCB
        fig.path(wave_path(118, 176, 158, 3.0, 5), PX_SW["thin"], "none"),
        fig.path(wave_path(292, 350, 158, 3.0, 5), PX_SW["thin"], "none"),
        fig.text(147, 138, "MOTOR BUZZ", 9.0, 400, "middle"),
        # Downward optical flow deck + FOV cone
        fig.rect(200, 176, 68, 18, PX_SW["med"], PAPER),
        fig.text(234, 188.5, "PMW3901", 9.0, 700, "middle"),
        fig.line(214, 194, 168, 266, PX_SW["thin"], "hidden"),
        fig.line(254, 194, 300, 266, PX_SW["thin"], "hidden"),
        ground_strip(fig, 124, 344, 266, 8.0),
        fig.text(234, 254, "OPTICAL FLOW + TOF HOLD", 9.0, 700, "middle"),
        fig.text(234, 292, "ALL-IN-ONE FR4 PCB FRAME", 9.0, 700, "middle"),
    )

    # Panel B: MOSFET + Flyback + 1S LiPo decoupling
    fig.add(panel_header(fig, 468.0, 82.0, "B", "1S LIPO POWER & MOSFET SWITCHING"))
    fig.add(
        block_box(fig, 476, 114, 96, 44, "1S LiPo", "3.7-4.2 V"),
        block_box(fig, 616, 114, 102, 44, "CORELESS M1-4", "+ FLYBACK DIODE"),
        block_box(fig, 748, 114, 96, 44, "N-MOSFET", "PWM GATE"),
        block_box(fig, 476, 206, 116, 44, "3.3 V LDO + CAP", "BROWNOUT GUARD"),
        block_box(fig, 636, 206, 208, 44, "ESP32-S2 WI-FI + PID LOOP", "STABILIZE / ALT / POS HOLD"),
        fig.signal_arrow(572, 136, 616, 136, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(718, 136, 748, 136, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(524, 158, 524, 206, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(592, 228, 636, 228, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(796, 206, 796, 158, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(786, 184, "PWM", 9.0, 700, "end"),
        fig.text(656, 282, "SEPARATE MOTOR RETURN FROM WI-FI / IMU GND", 9.0, 700, "middle"),
    )
    return fig.render()


def build_openfish_edu() -> str:
    fig = new_idea_fig(
        sid="ibof",
        fig_code="IDEA 12",
        title="OPENFISH-EDU · 1-MOTOR COMPLIANT SOFT-TAIL SWIMMER",
        right_tag="1 ACTIVE DOF -> TRAVELING WAVE",
        desc="Two-panel schematic of OpenFish-Edu: Panel A side profile showing rigid PLA head, 12 V gearmotor, gearbox, articulated ribs, and molded silicone tail; Panel B top-down traveling wave phase lag generating forward thrust.",
        spec_line="0.85 m/s BASELINE · ~EUR 160 HARDWARE · PLA RIBS + MOLDED SILICONE SKIN · DUAL MIT / CC-BY-4.0",
    )
    fig.add(panel_divider(fig, 472.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · RIGID HEAD TO SOFT TAIL"))
    # Streamlined fish outline
    fish_d = (
        "M74,194 C98,136 186,128 268,154 L366,174 L418,132 L404,194 L418,256 "
        "L366,214 L268,234 C186,260 98,252 74,194 Z"
    )
    fig.add(fig.path(fish_d, PX_SW["outline"], PAPER))
    # Rigid head bulkhead line
    fig.add(fig.line(212, 140, 212, 248, PX_SW["med"], "hidden"))
    fig.add(block_box(fig, 108, 166, 62, 54, "12V DC", "9.7:1"))
    fig.add(block_box(fig, 174, 174, 34, 38, "2L", "GEAR"))
    # Active ribs + tendons
    for rx, rh in [(238, 36), (264, 30), (290, 24), (316, 18)]:
        fig.add(fig.rect(rx - 3, 194 - rh, 6, rh * 2, PX_SW["med"], PAPER))
    fig.add(fig.line(208, 178, 316, 180, PX_SW["thin"]))
    fig.add(fig.line(208, 210, 316, 208, PX_SW["thin"]))
    # Passive compliant tail hatch cue
    fig.add(fig.line(332, 166, 332, 222, PX_SW["thin"], "hidden"))
    fig.add(
        fig.text(140, 124, "RIGID PLA HEAD", 9.0, 700, "middle"),
        fig.text(274, 124, "ACTIVE RIBS", 9.0, 700, "middle"),
        fig.text(388, 124, "PASSIVE FIN", 9.0, 700, "middle"),
        fig.text(246, 278, "MOLDED SILICONE SKIN + NITRILE SEALS", 9.0, 700, "middle"),
    )

    # Panel B: Top-down traveling wave
    fig.add(panel_header(fig, 492.0, 82.0, "B", "TOP VIEW · PHASE-LAGGED THRUST WAVE"))
    # Sinusoidal tail snapshots (t0 solid, t1 dashed)
    fig.add(fig.circle(540, 188, 22, PX_SW["outline"], PAPER))
    fig.add(fig.text(540, 191, "HEAD", 9.0, 700, "middle"))
    pts_a = [(562 + i * 16, 188 + 26 * math.sin(i * 0.42)) for i in range(14)]
    pts_b = [(562 + i * 16, 188 + 26 * math.sin(i * 0.42 + 1.4)) for i in range(14)]
    fig.add(
        fig.path("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts_a), PX_SW["heavy"], "none"),
        fig.path("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts_b), PX_SW["thin"], "none", dash="hidden"),
        fig.signal_arrow(512, 188, 480, 188, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(496, 174, "THRUST", 9.0, 700, "middle"),
        fig.signal_arrow(786, 152, 786, 226, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(802, 191, "WHIP", 9.0, 700, "start"),
        fig.text(668, 254, "WATER DRAG LAGS PASSIVE TAIL", 9.0, 700, "middle"),
        fig.text(668, 270, "NO 8-SERVO SPINE REQUIRED", 9.0, 400, "middle"),
    )
    return fig.render()


def build_aquabots_rov_hull() -> str:
    fig = new_idea_fig(
        sid="ibaq",
        fig_code="IDEA 14",
        title="AQUA BOTS ROV HULL · SELF-RIGHTING BUOYANCY & 6-DOF SIM",
        right_tag="4 THRUSTERS · CB ABOVE CG = 28 mm",
        desc="Two-panel hydrostatic schematic of Aqua Bots ROV hull: Panel A end view showing high 56 mm pool noodle (CB) above low bilge pumps (CG) generating 0.4 s self-righting torque; Panel B side elevation showing flooded infill drain holes and trim.",
        spec_line="4x SEAFLO 1100 GPH · +52 g FLOAT (320 mm NOODLE) · 3 mm DRAIN HOLES · 6-DOF PYTHON SIM",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "END VIEW · PASSIVE SELF-RIGHTING"))
    cx, cy = 228.0, 192.0
    # Pool noodle float high
    fig.add(fig.circle(cx, cy - 58, 22, PX_SW["outline"], PAPER))
    fig.add(fig.text(cx, cy - 55, "FOAM", 9.0, 700, "middle"))
    # Buoyancy up arrow
    fig.add(fig.signal_arrow(cx, cy - 82, cx, cy - 102, PX_SW["heavy"], marker="OPEN_ARROW"))
    fig.add(fig.text(cx + 12, cy - 92, "CB (+52 g)", 9.0, 700, "start"))
    # Open X frame + skid
    fig.add(
        fig.rect(cx - 58, cy - 34, 116, 56, PX_SW["outline"], PAPER),
        fig.rect(cx - 46, cy + 22, 92, 18, PX_SW["med"], PAPER),
        fig.text(cx - 24, cy + 34, "SKID", 9.0, 700, "middle"),
        # Side motor pods
        motor_can(fig, cx - 76, cy - 8, 16, "L"),
        motor_can(fig, cx + 76, cy - 8, 16, "R"),
        # CG low + gravity down
        cg_symbol(fig, cx, cy + 8, 7.0),
        fig.signal_arrow(cx, cy + 16, cx, cy + 68, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(cx + 12, cy + 62, "CG (MOTORS LOW)", 9.0, 700, "start"),
        # CB - CG vertical dim
        fig.vdim(cx + 132, cy - 58, cy + 8, ext_from_x=cx + 22, label_txt="28 mm", marker="TICK"),
        # Restoring roll arc
        arc_arrow(fig, cx, cy - 10, 96, 155, 205, both=True),
        fig.text(cx - 104, cy + 62, "RIGHTS IN 0.4 s", 9.0, 700, "start"),
    )

    # Panel B: Side elevation + drain holes lesson
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SIDE VIEW · DRAIN HOLES & LEVEL TRIM"))
    fig.add(
        fig.rect(520, 116, 260, 26, PX_SW["outline"], PAPER),
        fig.text(650, 132, "56 x 320 mm POOL NOODLE", 9.0, 700, "middle"),
        fig.rect(544, 146, 212, 64, PX_SW["outline"], PAPER),
        # Vertical thrusters front/rear
        block_box(fig, 558, 156, 48, 44, "FRONT", "0.75x"),
        block_box(fig, 694, 156, 48, 44, "REAR", "1.00x"),
        # Side thruster center
        fig.circle(650, 178, 16, PX_SW["med"], PAPER),
        fig.text(650, 181, "FWD", 9.0, 700, "middle"),
        fig.signal_arrow(668, 178, 796, 178, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(792, 168, "0.58 m/s", 9.0, 700, "end"),
        # Drain hole callouts
        fig.circle(564, 210, 3.0, PX_SW["med"], INK),
        fig.circle(736, 210, 3.0, PX_SW["med"], INK),
        fig.text(650, 240, "3 mm DRAIN HOLES FLOOD 15% GYROID", 9.0, 700, "middle"),
        fig.text(650, 256, "SEALED INFILL TRAPS +340 g AIR -> CAPSIZES", 9.0, 400, "middle"),
        fig.text(650, 276, "v14 BRANCH: SOLIDCRAFT + BUILD123D (1.38 m/s)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_tinkersub_kb1() -> str:
    fig = new_idea_fig(
        sid="ibts",
        fig_code="IDEA 21",
        title="TINKERSUB KB-1 · 6-THRUSTER VECTORED ROV & PVC HULLS",
        right_tag="5+ DOF · 92 PYTHON-GENERATED PARTS",
        desc="Two-panel schematic of TinkerSub KB-1: Panel A top plan of four 45 deg vectored corner thrusters enabling surge, sway, and yaw; Panel B side cross-section of 4 in PVC electronics dome over 3 in PVC battery pod.",
        spec_line="351x328x508 mm · 12.5 kg · 6x 1200 GPH OIL-FILLED THRUSTERS · PI ZERO 2 W + PICO · CERN-OHL-S-2.0",
    )
    fig.add(panel_divider(fig, 446.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · 45° VECTORED THRUST"))
    cx, cy = 228.0, 192.0
    fig.add(fig.rect(cx - 72, cy - 52, 144, 104, PX_SW["outline"], PAPER))
    fig.add(fig.text(cx, cy - 4, "4 in PVC HULL", 9.5, 700, "middle"))
    fig.add(fig.text(cx, cy + 12, "2x VERT THRUST", 9.0, 400, "middle"))
    # 4 corner thrusters at 45 deg + thrust arrows
    corners = [(-78, -56, -1, -1), (78, -56, 1, -1), (78, 56, 1, 1), (-78, 56, -1, 1)]
    for dx, dy, sx, sy in corners:
        tx, ty = cx + dx, cy + dy
        fig.add(fig.circle(tx, ty, 13.0, PX_SW["outline"], PAPER))
        fig.add(fig.signal_arrow(tx, ty, tx + sx * 26, ty + sy * 26, PX_SW["med"], marker="OPEN_ARROW"))
    fig.add(
        fig.signal_arrow(cx - 32, cy - 78, cx + 32, cy - 78, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(cx, cy - 86, "SWAY / SURGE / YAW", 9.0, 700, "middle"),
        fig.text(cx, 286, "4x CORNER THRUSTERS AT 45° = HOLONOMIC XY", 9.0, 700, "middle"),
    )

    # Panel B: Side elevation of dual PVC hulls + Cat6 tether
    fig.add(panel_header(fig, 468.0, 82.0, "B", "SIDE PROFILE · PRESSURE HULLS & TETHER"))
    fig.add(
        # Yellow float cowl on top
        fig.rect(526, 114, 186, 28, PX_SW["outline"], PAPER),
        fig.text(619, 131, "FLOAT COWL + 2x CREE LIGHTS", 9.0, 700, "middle"),
        # 4 in PVC electronics hull + 100 mm acrylic dome
        fig.rect(536, 146, 166, 52, PX_SW["outline"], PAPER),
        fig.path("M536,146 A26,26 0 0 0 536,198", PX_SW["heavy"], PAPER),
        fig.text(619, 168, "4 in PVC · PI ZERO 2 W + PICO", 9.0, 700, "middle"),
        fig.text(619, 182, "PAN-TILT CAM IN 100 mm DOME", 9.0, 400, "middle"),
        # 3 in PVC battery pod below (lowers CG)
        fig.rect(558, 206, 126, 36, PX_SW["outline"], PAPER),
        fig.text(621, 227, "3 in PVC · 3S8P 18650", 9.0, 700, "middle"),
        # Cat6 tether to topside Pi 4
        fig.path(wave_path(702, 766, 172, 4.0, 3), PX_SW["med"], "none"),
        block_box(fig, 766, 148, 80, 48, "PI 4", "TOPSIDE"),
        fig.text(734, 158, "CAT6", 9.0, 700, "middle"),
        fig.text(656, 270, "TARGET 60 ft (18 m · ~1.8 atm) · VACUUM LEAK TEST FIRST", 9.0, 700, "middle"),
    )
    return fig.render()


def build_soft_robotics_toolkit() -> str:
    fig = new_idea_fig(
        sid="ibsr",
        fig_code="IDEA 05",
        title="SOFT ROBOTICS TOOLKIT · PNEUNETS SILICONE BENDING ACTUATOR",
        right_tag="1 PRESSURE INPUT -> CONTINUUM BEND",
        desc="Two-panel schematic of Harvard PneuNets: Panel A cross-section of unpressurized hollow silicone chambers over an inextensible strain-limiting bottom layer; Panel B inflated chambers pushing sideways to curl downward.",
        spec_line="ECOFLEX 00-30 (~900% ELONGATION) · 3D-PRINTED 2-PART MOLD · ARDUINO FLUIDIC CONTROL BOARD",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "UNPRESSURIZED · HOLLOW CHAMBERS"))
    # Base air channel + strain-limiting layer
    x0, y_base = 64.0, 214.0
    fig.add(fig.rect(x0, y_base, 332, 12, PX_SW["outline"], INK))
    fig.add(fig.text(230, y_base + 28, "INEXTENSIBLE STRAIN-LIMITING LAYER (PAPER / FABRIC)", 9.0, 700, "middle"))
    # 7 hollow silicone chambers
    for i in range(7):
        cx = x0 + 18 + i * 44
        fig.add(fig.rect(cx, y_base - 52, 34, 52, PX_SW["outline"], PAPER))
        fig.add(fig.rect(cx + 8, y_base - 42, 18, 36, PX_SW["thin"], PAPER, dash="hidden"))
    # Air inlet tube
    fig.add(
        fig.signal_arrow(36, y_base - 12, x0, y_base - 12, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(50, y_base - 22, "AIR", 9.0, 700, "middle"),
        fig.text(230, 144, "THIN INTERIOR CHAMBER WALLS (ECOFLEX 00-30)", 9.0, 700, "middle"),
    )

    # Panel B: Inflated curling arc
    fig.add(panel_header(fig, 468.0, 82.0, "B", "PRESSURIZED · ASYMMETRIC CURL"))
    cx, cy, R_in, R_out = 654.0, 268.0, 66.0, 108.0
    # Draw 7 wedged expanded chambers along an arc from 140 deg to 40 deg
    for i in range(7):
        a0 = 142.0 - i * 14.5
        a1 = a0 - 11.5
        p_in0 = (cx + R_in * math.cos(math.radians(a0)), cy - R_in * math.sin(math.radians(a0)))
        p_out0 = (cx + R_out * math.cos(math.radians(a0)), cy - R_out * math.sin(math.radians(a0)))
        p_out1 = (cx + R_out * math.cos(math.radians(a1)), cy - R_out * math.sin(math.radians(a1)))
        p_in1 = (cx + R_in * math.cos(math.radians(a1)), cy - R_in * math.sin(math.radians(a1)))
        d = f"M{p_in0[0]:.1f},{p_in0[1]:.1f} L{p_out0[0]:.1f},{p_out0[1]:.1f} L{p_out1[0]:.1f},{p_out1[1]:.1f} L{p_in1[0]:.1f},{p_in1[1]:.1f} Z"
        fig.add(fig.path(d, PX_SW["outline"], PAPER))
    # Strain-limiting arc (fixed length!)
    p_s0 = (cx + R_in * math.cos(math.radians(144)), cy - R_in * math.sin(math.radians(144)))
    p_s1 = (cx + R_in * math.cos(math.radians(40)), cy - R_in * math.sin(math.radians(40)))
    fig.add(
        fig.path(f"M{p_s0[0]:.1f},{p_s0[1]:.1f} A{R_in:.1f},{R_in:.1f} 0 0 1 {p_s1[0]:.1f},{p_s1[1]:.1f}", PX_SW["heavy"] * 1.5, "none"),
        arc_arrow(fig, cx, cy, R_out + 18, 128, 52, both=False),
        fig.text(654, 130, "CHAMBERS EXPAND -> CURL", 9.0, 700, "middle"),
        fig.text(654, 264, "ZERO GEARS · ZERO BACKLASH", 9.0, 700, "middle"),
        fig.text(654, 280, "START WITH 60 mL HAND SYRINGE", 9.0, 400, "middle"),
    )
    return fig.render()


def build_programmable_air() -> str:
    fig = new_idea_fig(
        sid="ibpa",
        fig_code="IDEA 06",
        title="PROGRAMMABLE AIR · 2-PUMP / 3-VALVE FLUIDIC CIRCUIT",
        right_tag="+P / -P / HOLD / VENT · MIT",
        desc="Two-panel schematic of Programmable Air: Panel A pneumatic schematic showing master board (Arduino Nano + 2 pumps) and slave valve board (3 solenoid valves + pressure sensor A3); Panel B granular jamming vacuum gripper.",
        spec_line="ARDUINO NANO + 12 V SUPPLY · 2 PUMPS + 3 SOLENOID VALVES + PRESSURE SENSOR (A3) · CHAIN UP TO 3 SLAVES",
    )
    fig.add(panel_divider(fig, 534.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "FLUIDIC CIRCUIT · MASTER + SLAVE PCB"))
    # Pumps on left
    fig.add(
        block_box(fig, 44, 114, 108, 46, "PUMP 1 (+P)", "D10 INFLATE"),
        block_box(fig, 44, 202, 108, 46, "PUMP 2 (-P)", "D11 VACUUM"),
        # 3 solenoid valves in middle
        block_box(fig, 196, 104, 106, 38, "VALVE 0 (D6)", "INFLATE"),
        block_box(fig, 196, 162, 106, 38, "VALVE 1 (D5)", "VENT ATM"),
        block_box(fig, 196, 220, 106, 38, "VALVE 2 (D4)", "VACUUM"),
        # Manifold + sensor on right of Panel A
        block_box(fig, 348, 128, 152, 48, "PRESSURE SENSOR", "A3 (1-4 V ANALOG)"),
        block_box(fig, 348, 202, 152, 48, "AIR OUTPUT PORT", "TO SOFT ACTUATOR"),
        # Tubing connections
        fig.signal_arrow(152, 137, 196, 123, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(152, 225, 196, 239, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(302, 123, 326, 123, PX_SW["med"]),
        fig.line(302, 181, 326, 181, PX_SW["med"]),
        fig.line(302, 239, 326, 239, PX_SW["med"]),
        fig.line(326, 123, 326, 239, PX_SW["heavy"]),
        fig.signal_arrow(326, 152, 348, 152, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(326, 226, 348, 226, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(276, 282, "4 STATES: INFLATE · VACUUM · SEAL/HOLD · VENT", 9.0, 700, "middle"),
    )

    # Panel B: Granular jamming balloon gripper
    fig.add(panel_header(fig, 554.0, 82.0, "B", "VACUUM MODE · GRANULAR JAMMING"))
    fig.add(
        # Vacuum tube from top
        fig.rect(686, 102, 24, 34, PX_SW["outline"], PAPER),
        fig.signal_arrow(698, 130, 698, 104, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(722, 122, "VAC (-P)", 9.0, 700, "start"),
        # Balloon membrane wrapping around irregular nut/part
        fig.path("M666,136 C622,146 618,216 654,234 L676,216 L720,216 L742,234 C778,216 774,146 730,136 Z", PX_SW["outline"], PAPER),
        # Stippled coffee grains inside
        *[fig.circle(650 + (i % 7) * 16, 152 + (i // 7) * 14, 2.2, PX_SW["thin"], INK) for i in range(28)],
        # Gripped irregular object
        fig.hatched_rect(672, 218, 52, 30, "HATCH45", PX_SW["outline"]),
        fig.text(698, 237, "PART", 9.0, 700, "middle"),
        fig.text(698, 274, "AIR OUT -> GRAINS LOCK RIGID", 9.0, 700, "middle"),
        fig.text(698, 290, "BALLOON + COFFEE + SYRINGE PROOF", 9.0, 400, "middle"),
    )
    return fig.render()


BUILDERS = {
    "crazyflie": build_crazyflie,
    "esp-drone": build_esp_drone,
    "openfish-edu": build_openfish_edu,
    "aquabots-rov-hull": build_aquabots_rov_hull,
    "tinkersub-kb1": build_tinkersub_kb1,
    "soft-robotics-toolkit": build_soft_robotics_toolkit,
    "programmable-air": build_programmable_air,
}
