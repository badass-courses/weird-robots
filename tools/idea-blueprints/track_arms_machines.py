"""Mode B monochrome engineering schematics: Arms, Quadrupeds, Shop Machines & Flagships (13 robots)."""
from __future__ import annotations

import math

from common import (
    INK,
    PAPER,
    PX_SW,
    arc_arrow,
    block_box,
    gear_circle,
    ground_strip,
    link_bar,
    motor_can,
    new_idea_fig,
    panel_divider,
    panel_header,
    pin,
)


def build_rebot_devarm() -> str:
    fig = new_idea_fig(
        sid="ibrd",
        fig_code="IDEA 20",
        title="REBOT-DEVARM B601 · SHEET-METAL BRUSHLESS QDD ARM",
        right_tag="6 DOF QDD · CERN-OHL-W-2.0",
        desc="Two-panel schematic of Seeed reBot-DevArm B601: Panel A bent sheet-metal + printed hybrid 6-DOF arm elevation with CAN QDD actuators; Panel B ordered laser-cut bend geometry and CAN daisy chain.",
        spec_line="~$1,000 BUDGET · DAMIAO / ROBSTRIDE CAN QDD ACTUATORS · ROS 2 / ISAAC SIM / LEROBOT",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "6-DOF HYBRID SHEET-METAL ARM"))
    fig.add(
        ground_strip(fig, 86, 360, 270, 8.0),
        fig.rect(146, 236, 76, 34, PX_SW["outline"], PAPER),
        link_bar(fig, 184, 236, 212, 152, 22.0),
        link_bar(fig, 212, 152, 314, 144, 18.0),
        link_bar(fig, 314, 144, 358, 178, 12.0),
        motor_can(fig, 184, 236, 15, "J2"),
        motor_can(fig, 212, 152, 14, "J3"),
        motor_can(fig, 314, 144, 12, "J4"),
        fig.text(224, 294, "BACKDRIVABLE QDD BRIDGES PLASTIC TO FULL METAL", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "ORDERED BENT METAL & CAN BUS"))
    fig.add(
        # Bent U-channel cross-section
        fig.path("M512,118 H532 V176 H604 V118 H624 V196 H512 Z", PX_SW["outline"], PAPER),
        fig.text(568, 218, "LASER-CUT + BENT", 9.0, 700, "middle"),
        fig.text(568, 232, "SHEET METAL LINK", 9.0, 400, "middle"),
        # CAN daisy chain
        block_box(fig, 672, 114, 166, 36, "HOST / PYTHON / ROS 2", "USB-TO-CAN"),
        block_box(fig, 672, 174, 166, 36, "J1..J6 QDD BLDC", "1 Mbps CAN DAISY-CHAIN"),
        fig.signal_arrow(755, 150, 755, 174, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(664, 274, "FOLD 1:1 CARDSTOCK STRIP BEFORE ORDERING METAL", 9.0, 700, "middle"),
    )
    return fig.render()


def build_electropup() -> str:
    fig = new_idea_fig(
        sid="ibep",
        fig_code="IDEA 23",
        title="ELECTROPUP · 4.5 kg 3D-PRINTED BLDC QUADRUPED",
        right_tag="12 CAN ACTUATORS · PI 5 + MUJOCO",
        desc="Two-panel schematic of ElectroPup: Panel A side elevation of carbon-fiber tube spine and 12 geared BLDC leg actuators; Panel B 4-leg CAN carrier split and live sim-over-real browser feedback loop.",
        spec_line="~$2,026 EST. BOM · 12x MG4010E-i10v3 (4.5 N*m) · 6S1P 18650 · SINGLE-PROCESS PYTHON + MUJOCO",
    )
    fig.add(panel_divider(fig, 458.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · CARBON SPINE & BLDC LEGS"))
    fig.add(
        ground_strip(fig, 62, 424, 270, 8.0),
        # 4x 12 mm carbon tubes body
        fig.rect(128, 134, 224, 34, PX_SW["outline"], PAPER),
        fig.line(128, 144, 352, 144, PX_SW["thin"]),
        fig.line(128, 158, 352, 158, PX_SW["thin"]),
        fig.text(240, 154, "4x 12 mm CARBON TUBES + PI 5", 9.0, 700, "middle"),
        # Front & rear 3-DOF legs
        link_bar(fig, 154, 168, 128, 220, 12.0),
        link_bar(fig, 128, 220, 164, 266, 10.0),
        link_bar(fig, 326, 168, 300, 220, 12.0),
        link_bar(fig, 300, 220, 336, 266, 10.0),
        motor_can(fig, 154, 168, 14, "H"),
        motor_can(fig, 326, 168, 14, "H"),
        fig.text(240, 294, "4.5 kg · POLYMAX PLA PRINTED BRACKETS", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 478.0, 82.0, "B", "2-CHANNEL CAN SPLIT & SIM/REAL UI"))
    fig.add(
        block_box(fig, 492, 114, 154, 48, "RPI 5 + 2-CH CAN HAT", "~70 Hz / MOTOR"),
        block_box(fig, 690, 104, 150, 36, "FRONT 2 LEGS", "6x MG4010E CAN"),
        block_box(fig, 690, 150, 150, 36, "REAR 2 LEGS", "6x MG4010E CAN"),
        block_box(fig, 492, 206, 348, 46, "BROWSER SIM/REAL OVERLAY", "MUJOCO MODEL OVER LIVE MOTOR FEEDBACK"),
        fig.signal_arrow(646, 130, 690, 122, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(646, 146, 690, 168, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(569, 162, 569, 206, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "BENCH-TEST 1 LEG + 6S1P BMS BEFORE ALL 12", 9.0, 700, "middle"),
    )
    return fig.render()


def build_annin_ar4() -> str:
    fig = new_idea_fig(
        sid="ibar",
        fig_code="IDEA 26",
        title="ANNIN ROBOTICS AR4 · MACHINED-ALUMINUM 6-AXIS CELL ARM",
        right_tag="629-675 mm REACH · +-0.25 mm REPEAT",
        desc="Two-panel schematic of Annin Robotics AR4: Panel A stiff machined-aluminum 6-DOF closed-loop stepper arm envelope; Panel B Teensy 4.1 + Modbus/TCP PLC I/O tending cell architecture.",
        spec_line="~$2,000 ALL-IN · 1.9 kg PAYLOAD · CLOSED-LOOP STEPPERS · TEENSY 4.1 + MODBUS PLC + OPENCV",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "6-DOF ALUMINUM ARM & WORK ENVELOPE"))
    fig.add(
        ground_strip(fig, 64, 396, 270, 8.0),
        # Reach envelope arc
        fig.path("M98,270 A146,146 0 0 1 384,228", PX_SW["thin"], "none", dash="hidden"),
        fig.rect(144, 232, 74, 38, PX_SW["outline"], PAPER),
        link_bar(fig, 181, 232, 206, 144, 22.0),
        link_bar(fig, 206, 144, 318, 138, 18.0),
        link_bar(fig, 318, 138, 358, 174, 12.0),
        fig.hdim(181, 358, 114.0, ext_from_y=138, label_txt="~629-675 mm REACH", marker="SLASH"),
        fig.text(230, 294, "NON-BACKDRIVABLE STEPPERS = HIGH HOLD STIFFNESS", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "FACTORY CELL · MODBUS I/O & VISION"))
    fig.add(
        block_box(fig, 488, 116, 152, 50, "TEENSY 4.1 + ROS 2", "PYTHON / G-CODE"),
        block_box(fig, 684, 116, 156, 50, "6x CLOSED-LOOP", "STEPPER + ENCODER"),
        block_box(fig, 488, 202, 152, 50, "MODBUS / PLC I/O", "CONVEYORS & VISES"),
        block_box(fig, 684, 202, 156, 50, "OPENCV VISION", "PNEUMATIC GRIPPER"),
        fig.signal_arrow(640, 141, 684, 141, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(564, 166, 564, 202, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(762, 202, 762, 166, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(664, 286, "METAL SHOP-TENDING STEP UP FROM PAROL6", 9.0, 700, "middle"),
    )
    return fig.render()


def build_feeders_conveyors_botrail() -> str:
    fig = new_idea_fig(
        sid="ibfc",
        fig_code="IDEA 10",
        title="FEEDERS, CONVEYORS & BOTRAIL · MICRO-FACTORY CELLS",
        right_tag="STICK-SLIP BOWL + BELT + CELL-AS-CODE",
        desc="Two-panel schematic: Panel A 3D-printed vibratory bowl feeder on inclined leaf springs feeding a mini conveyor with beam-break sensor; Panel B Botrail deterministic Rust/Python cell simulation loop.",
        spec_line="FRAENS BOWL FEEDER + KAIKAKU MINI CONVEYOR + BOTRAIL RUST/PYTHON CELL SIM · ATTACHES TO PAROL6",
    )
    fig.add(panel_divider(fig, 472.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "BOWL FEEDER -> MINI BELT -> PICK NEST"))
    fig.add(
        ground_strip(fig, 52, 444, 266, 8.0),
        # Vibratory bowl on angled leaf springs
        fig.path("M74,142 H190 L176,198 H88 Z", PX_SW["outline"], PAPER),
        fig.line(86, 174, 182, 156, PX_SW["med"]),
        fig.line(96, 198, 86, 246, PX_SW["heavy"]),
        fig.line(168, 198, 158, 246, PX_SW["heavy"]),
        block_box(fig, 108, 214, 48, 32, "COIL", "SINE"),
        fig.rect(74, 246, 116, 20, PX_SW["outline"], PAPER),
        fig.text(132, 128, "LEAF-SPRING BOWL", 9.0, 700, "middle"),
        # Mini conveyor belt + parts + beam-break sensor
        fig.rect(218, 184, 194, 26, PX_SW["outline"], PAPER),
        fig.circle(232, 197, 13.0, PX_SW["med"], PAPER),
        fig.circle(398, 197, 13.0, PX_SW["med"], PAPER),
        *[fig.rect(x, 172, 14, 12, PX_SW["med"], INK) for x in (254, 304, 354)],
        fig.signal_arrow(248, 154, 378, 154, PX_SW["med"], marker="OPEN_ARROW"),
        fig.line(362, 142, 362, 224, PX_SW["thin"], "hidden"),
        fig.text(362, 242, "BEAM SENSOR", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 492.0, 82.0, "B", "BOTRAIL · DETERMINISTIC CELL AS CODE"))
    fig.add(
        block_box(fig, 506, 114, 150, 50, "PYTHON / JSON", "CELL TOPOLOGY"),
        block_box(fig, 690, 114, 150, 50, "RUST SIM CORE", "BIT-IDENTICAL CI"),
        block_box(fig, 506, 202, 334, 48, "ARMS + BELTS + SHUTTLES + PLC SEQUENCES", "REGRESSION-TEST TIMING BEFORE WIRING"),
        fig.signal_arrow(656, 139, 690, 139, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(765, 164, 673, 202, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(673, 282, "ZERO ROS / GPU NEEDED · PIP INSTALL BOTRAIL", 9.0, 700, "middle"),
    )
    return fig.render()


def build_milo_v15() -> str:
    fig = new_idea_fig(
        sid="ibml",
        fig_code="IDEA 24",
        title="MILLENNIUM MACHINES MILO v1.5 · DESKTOP CNC MILL",
        right_tag="3-AXIS ALUMINUM MILL · GPL-3.0",
        desc="Two-panel schematic of Milo v1.5: Panel A fixed-bridge front elevation showing linear rails, ballscrews, and aluminum plates; Panel B tramming and stiffness fundamentals for cutting aluminum.",
        spec_line="$800-$1,500 KIT/SELF-SOURCED · MACHINED ALUMINUM + EXTRUSION + LINEAR RAILS + BALLSCREWS",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "FRONT ELEVATION · FIXED-BRIDGE MILL"))
    fig.add(
        ground_strip(fig, 76, 384, 272, 8.0),
        # Base bed + Y moving table
        fig.rect(98, 240, 264, 32, PX_SW["outline"], PAPER),
        fig.rect(144, 224, 172, 16, PX_SW["heavy"], PAPER),
        # Fixed bridge columns + X gantry beam
        fig.rect(104, 116, 28, 124, PX_SW["outline"], PAPER),
        fig.rect(328, 116, 28, 124, PX_SW["outline"], PAPER),
        fig.rect(104, 116, 252, 34, PX_SW["outline"], PAPER),
        # Z head + spindle + endmill
        fig.rect(206, 110, 48, 72, PX_SW["outline"], PAPER),
        fig.rect(218, 182, 24, 20, PX_SW["med"], PAPER),
        fig.line(230, 202, 230, 222, PX_SW["heavy"]),
        fig.signal_arrow(152, 134, 194, 134, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(266, 134, 308, 134, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(230, 102, "X / Y / Z BALLSCREWS + LINEAR RAILS", 9.0, 700, "middle"),
        fig.text(230, 294, "CUTS ROBOT BRACKETS, HOUSINGS & MOLDS", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "MACHINING FUNDAMENTALS · STIFFNESS & TRAM"))
    fig.add(
        block_box(fig, 488, 114, 164, 52, "1. SQUARENESS", "DIAL INDICATOR TRAM"),
        block_box(fig, 676, 114, 164, 52, "2. RIGIDITY", "SHORT TOOL STICKOUT"),
        block_box(fig, 488, 198, 164, 52, "3. CHIP LOAD", "RPM / FEED / FLUTES"),
        block_box(fig, 676, 198, 164, 52, "4. WORKHOLDING", "VISE / TOE CLAMPS"),
        fig.text(664, 282, "STEP-UP OPTION: PRINTNC WELDED STEEL ($1.5K-$3K+)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_jubilee3d() -> str:
    fig = new_idea_fig(
        sid="ibjb",
        fig_code="IDEA 25",
        title="JUBILEE3D · AUTOMATIC TOOLCHANGING COREXY GANTRY",
        right_tag="300x300x300 mm · KINEMATIC COUPLING",
        desc="Two-panel schematic of UW Machine Agency Jubilee3D: Panel A CoreXY motion bed with 409 mm horizontal tool-rack bar; Panel B enlarged 3-ball / 3-V-groove Maxwell kinematic coupling constraining 6 DOF exactly.",
        spec_line="~$1,350 BASE BOM · COREXY + 3-POINT AUTO-TRAM BED · PYTHON science-jubilee API + DUET G-CODE",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · COREXY & TOOL RACK"))
    fig.add(
        fig.rect(86, 110, 284, 166, PX_SW["outline"], PAPER),
        # Horizontal tool rack at top (4 docked tools)
        fig.line(94, 140, 362, 140, PX_SW["heavy"]),
        *[block_box(fig, 102 + i * 64, 116, 52, 22, f"T{i+1}", "") for i in range(4)],
        # CoreXY gantry + carriage picking tool
        fig.line(86, 206, 370, 206, PX_SW["med"]),
        block_box(fig, 196, 188, 64, 36, "CARRIAGE", "LOCK PIN"),
        fig.signal_arrow(228, 188, 228, 144, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(228, 256, "300 x 300 x 300 mm WORK ENVELOPE", 9.0, 700, "middle"),
        fig.text(228, 294, "SWAP NOZZLES, CAMERAS, PIPETTES MID-JOB", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "MAXWELL KINEMATIC COUPLING (6 POINTS)"))
    cx, cy, R = 664.0, 192.0, 62.0
    fig.add(fig.circle(cx, cy, R + 16, PX_SW["outline"], PAPER))
    # 3 radial V-grooves at 120 deg + 3 mating steel balls
    for ang in (90, 210, 330):
        px = cx + R * math.cos(math.radians(ang))
        py = cy - R * math.sin(math.radians(ang))
        dx = math.cos(math.radians(ang)) * 18
        dy = -math.sin(math.radians(ang)) * 18
        fig.add(
            fig.line(px - dx, py - dy, px + dx, py + dy, PX_SW["heavy"]),
            fig.circle(px, py, 10.0, PX_SW["outline"], PAPER),
            fig.circle(px, py, 3.0, PX_SW["thin"], INK),
        )
    fig.add(
        fig.circle(cx, cy, 14.0, PX_SW["med"], INK),
        fig.text(cx, cy + 3, "LOCK", 9.0, 700, "middle", fill=PAPER),
        fig.text(664, 294, "3 BALLS x 2 CONTACTS = EXACT 6-DOF REPEATABILITY", 9.0, 700, "middle"),
    )
    return fig.render()


def build_lumenpnp() -> str:
    fig = new_idea_fig(
        sid="iblp",
        fig_code="IDEA 27",
        title="OPULO LUMENPNP v4 + OPENPNP · DESKTOP SMT CELL",
        right_tag="X/Y/Z/C VACUUM + DUAL VISION · 1,580 CPH",
        desc="Two-panel schematic of Opulo LumenPnP v4: Panel A gantry head picking from motorized 8 mm smart feeders over bottom-up alignment camera onto PCB; Panel B OpenPnP fiducial-and-nozzle calibration pipeline.",
        spec_line="$1,995 BASE · 0402 PASSIVES / 0.4 mm ICs / 0.5 mm BGA · UP TO 50x 8 mm SMART FEEDERS · GPL-3.0",
    )
    fig.add(panel_divider(fig, 464.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "GANTRY · SMART FEEDERS & DUAL CAMERAS"))
    fig.add(
        ground_strip(fig, 52, 438, 266, 8.0),
        # Bank of smart feeders on left
        *[fig.rect(64 + i * 24, 206, 20, 60, PX_SW["outline"], PAPER) for i in range(4)],
        fig.text(112, 194, "SMART FEEDERS", 9.0, 700, "middle"),
        # Bottom-up vision camera in middle
        block_box(fig, 184, 224, 66, 42, "UP-CAM", "ALIGN"),
        fig.line(206, 224, 192, 166, PX_SW["thin"], "hidden"),
        fig.line(228, 224, 242, 166, PX_SW["thin"], "hidden"),
        # Target PCB on right
        fig.rect(278, 244, 142, 22, PX_SW["outline"], PAPER),
        fig.text(349, 258, "TARGET PCB + FIDUCIALS", 9.0, 700, "middle"),
        # Moving gantry rail + vacuum nozzle
        fig.line(64, 120, 420, 120, PX_SW["heavy"]),
        block_box(fig, 286, 108, 72, 34, "NOZZLE", "Z + C + VAC"),
        fig.signal_arrow(322, 142, 322, 238, PX_SW["med"], marker="OPEN_ARROW"),
        fig.path("M112,184 Q216,136 322,184", PX_SW["thin"], "none", dash="hidden"),
    )

    fig.add(panel_header(fig, 484.0, 82.0, "B", "OPENPNP VISION & PRODUCTION FLOW"))
    fig.add(
        block_box(fig, 498, 114, 152, 48, "1. FIDUCIAL SCAN", "TOP CAMERA"),
        block_box(fig, 684, 114, 156, 48, "2. VACUUM PICK", "SMART FEEDER"),
        block_box(fig, 498, 198, 152, 48, "3. PART OFFSET", "BOTTOM CAMERA"),
        block_box(fig, 684, 198, 156, 48, "4. PLACE + REFLOW", "STENCIL + HOTPLATE"),
        fig.signal_arrow(650, 138, 684, 138, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(762, 162, 574, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(650, 222, 684, 222, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(668, 282, "BATCH ENGINE FOR KILOBOT & ZOOIDS MICRO-PCBS", 9.0, 700, "middle"),
    )
    return fig.render()


def build_buster_beagle_mk4() -> str:
    fig = new_idea_fig(
        sid="ibbb",
        fig_code="IDEA 28",
        title="BUSTER BEAGLE 3D MK4 · PNEUMATIC INJECTION MOLDER",
        right_tag="300°C BARREL + 600-1500 lbf · CC0-1.0",
        desc="Two-panel schematic of Buster Beagle 3D MK4: Panel A vertical cross-section showing pneumatic cylinder, 304 stainless heated barrel, brass plunger, and clamped two-part mold; Panel B automated Arduino cycle.",
        spec_line="3-5 cu.in. 304 STAINLESS BARREL · SC63/SC100 PNEUMATIC RAM · PID SSR HEAT + ARDUINO AUTOMATION",
    )
    fig.add(panel_divider(fig, 454.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SECTION · PNEUMATIC RAM & TWO-PART MOLD"))
    cx = 234.0
    fig.add(
        ground_strip(fig, 94, 374, 272, 8.0),
        # Pneumatic cylinder top
        block_box(fig, cx - 34, 100, 68, 42, "AIR RAM", "SC63 / SC100"),
        # Brass plunger shaft
        fig.rect(cx - 8, 142, 16, 42, PX_SW["outline"], INK),
        # Heated 304 stainless barrel with band heaters
        fig.rect(cx - 24, 166, 48, 56, PX_SW["outline"], PAPER),
        fig.hatched_rect(cx - 32, 174, 8, 40, "HATCH45", PX_SW["thin"]),
        fig.hatched_rect(cx + 24, 174, 8, 40, "HATCH45", PX_SW["thin"]),
        fig.text(cx + 42, 198, "300°C BANDS", 9.0, 700, "start"),
        # Nozzle into clamped two-part aluminum mold
        fig.rect(cx - 64, 228, 62, 44, PX_SW["outline"], PAPER),
        fig.rect(cx + 2, 228, 62, 44, PX_SW["outline"], PAPER),
        fig.hatched_rect(cx - 18, 240, 36, 20, "HATCH135", PX_SW["med"]),
        fig.signal_arrow(cx - 114, 250, cx - 68, 250, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(cx + 114, 250, cx + 68, 250, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(cx - 96, 238, "CLAMP", 9.0, 700, "middle"),
        fig.text(cx + 96, 238, "VISE", 9.0, 700, "middle"),
        fig.text(cx, 294, "MILL ALUMINUM MOLDS ON MILO v1.5 (IDEA 24)", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 474.0, 82.0, "B", "UNATTENDED ARDUINO MOLDING CYCLE"))
    fig.add(
        block_box(fig, 492, 114, 152, 48, "1. CLAMP MOLD", "PNEUMATIC VISE"),
        block_box(fig, 686, 114, 154, 48, "2. INJECT MELT", "600-1,500 lbf RAM"),
        block_box(fig, 492, 198, 152, 48, "3. PACK & COOL", "SOLIDIFY IN CAVITY"),
        block_box(fig, 686, 198, 154, 48, "4. EJECT PART", "REPEAT LOOP"),
        fig.signal_arrow(644, 138, 686, 138, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(763, 162, 568, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(644, 222, 686, 222, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(666, 282, "REQUIRES SHOP AIR · DRAFT ANGLES & VENTING", 9.0, 700, "middle"),
    )
    return fig.render()


def build_betta_wire() -> str:
    fig = new_idea_fig(
        sid="ibbw",
        fig_code="IDEA 29",
        title="BETTA-WIRE V1.0 + POWERCORE · 4-AXIS WIRE EDM",
        right_tag="X/Y/U/V · ZERO CUTTING FORCE",
        desc="Two-panel schematic of Rack Robotics Betta-Wire + Powercore: Panel A 4-axis tilted brass wire eroding hardened steel in a dielectric bath; Panel B RP2040 EDM pulse generator and zero-force flexures.",
        spec_line="100x200 mm ENVELOPE · KLIPPER MOTION + RP2040 POWERCORE-V3 PULSE PSU + EDMWEB CAM",
    )
    fig.add(panel_divider(fig, 454.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "4-AXIS TAPER CUT · DIELECTRIC BATH"))
    fig.add(
        # Dielectric tank
        fig.path("M66,154 V268 H414 V154", PX_SW["outline"], "none"),
        fig.line(66, 166, 414, 166, PX_SW["thin"], "hidden"),
        fig.text(354, 156, "DI WATER BATH", 9.0, 700, "middle"),
        # Hardened steel workpiece
        fig.hatched_rect(134, 188, 152, 42, "HATCH45", PX_SW["outline"]),
        fig.text(350, 212, "HARD STEEL / TI", 9.0, 700, "middle"),
        # Upper guide (U, V) & lower guide (X, Y)
        block_box(fig, 174, 108, 66, 30, "U,V GUIDE", ""),
        block_box(fig, 214, 240, 66, 30, "X,Y GUIDE", ""),
        # Tilted brass wire cutting clean spark gap
        fig.line(207, 138, 247, 240, PX_SW["heavy"]),
        fig.circle(227, 190, 6.0, PX_SW["med"], PAPER),
        fig.text(106, 216, "SPARK GAP", 9.0, 700, "middle"),
        fig.signal_arrow(144, 123, 174, 123, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(240, 123, 270, 123, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(240, 294, "ZERO SPINDLE FORCE -> LIGHTWEIGHT FRAME", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 474.0, 82.0, "B", "POWERCORE-V3 PULSE PSU & PARTS"))
    fig.add(
        block_box(fig, 494, 114, 152, 50, "POWERCORE-V3", "RP2040 PULSE GEN"),
        block_box(fig, 686, 114, 154, 50, "KLIPPER + EDMWEB", "4-AXIS G-CODE CAM"),
        block_box(fig, 494, 200, 346, 52, "CUTS WHAT MILO CANNOT TOUCH", "HARDENED GEARS · FLEXURES · TIGHT CORNERS"),
        fig.signal_arrow(646, 139, 686, 139, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(667, 164, 667, 200, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(667, 282, "NOTE: CC-BY-NC-4.0 ON BETTA-WIRE · OPENEDM SIBLING", 9.0, 700, "middle"),
    )
    return fig.render()


def build_berkeley_humanoid_lite() -> str:
    fig = new_idea_fig(
        sid="ibbh",
        fig_code="IDEA 30",
        title="BERKELEY HUMANOID LITE · SUB-$5K PRINTED-CYCLOIDAL HUMANOID",
        right_tag="WHOLE-BODY RL · MIT + CC-BY-SA-4.0",
        desc="Two-panel schematic of Berkeley Humanoid Lite: Panel A full-body bipedal humanoid + dual-arm kinematic skeleton; Panel B eccentric cycloidal disk reducer cross-section.",
        spec_line="<$5,000 TARGET BOM · CUSTOM PRINTED CYCLOIDAL GEARBOXES · ISAAC LAB / MUJOCO SIM2REAL",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "WHOLE-BODY KINEMATIC SKELETON"))
    cx = 228.0
    fig.add(
        ground_strip(fig, 118, 338, 272, 8.0),
        # Torso + head
        fig.rect(cx - 28, 126, 56, 58, PX_SW["outline"], PAPER),
        fig.circle(cx, 110, 12.0, PX_SW["outline"], PAPER),
        # Dual arms
        link_bar(fig, cx - 28, 136, cx - 64, 168, 10.0),
        link_bar(fig, cx - 64, 168, cx - 54, 206, 9.0),
        link_bar(fig, cx + 28, 136, cx + 64, 168, 10.0),
        link_bar(fig, cx + 64, 168, cx + 54, 206, 9.0),
        # Dual legs
        link_bar(fig, cx - 16, 184, cx - 24, 228, 12.0),
        link_bar(fig, cx - 24, 228, cx - 22, 266, 11.0),
        link_bar(fig, cx + 16, 184, cx + 24, 228, 12.0),
        link_bar(fig, cx + 24, 228, cx + 22, 266, 11.0),
        fig.rect(cx - 38, 264, 30, 8, PX_SW["heavy"], PAPER),
        fig.rect(cx + 8, 264, 30, 8, PX_SW["heavy"], PAPER),
        fig.text(cx, 294, "ONSHAPE CAD -> URDF / MJCF / USD EXPORT", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "ECCENTRIC CYCLOIDAL REDUCER"))
    gx, gy = 602.0, 192.0
    fig.add(
        # Ring housing + fixed ring pins
        fig.circle(gx, gy, 62.0, PX_SW["outline"], PAPER),
        *[fig.circle(gx + 54 * math.cos(math.radians(a)), gy + 54 * math.sin(math.radians(a)), 4.0, PX_SW["med"], INK) for a in range(0, 360, 30)],
        # Lobed cycloidal disk (offset slightly eccentric)
        gear_circle(fig, gx + 4, gy, 38.0, 11),
        fig.circle(gx, gy, 9.0, PX_SW["med"], PAPER),
        # Notes on right
        fig.text(684, 148, "ECCENTRIC INPUT CAM", 9.0, 700, "start"),
        fig.text(684, 164, "WOBBLES LOBED DISK", 9.0, 400, "start"),
        fig.text(684, 192, "HIGH RATIO IN 1 STAGE", 9.0, 700, "start"),
        fig.text(684, 208, "TEST 1 PRINTED JOINT", 9.0, 400, "start"),
        fig.text(684, 224, "FOR WEAR & BACKLASH", 9.0, 400, "start"),
        fig.text(664, 294, "STEP UP FROM OPEN DUCK MINI v2 (IDEA 16)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_openarm() -> str:
    fig = new_idea_fig(
        sid="iboa",
        fig_code="IDEA 31",
        title="OPENARM · FULL-METAL 7-DOF BIMANUAL HUMANOID ARM",
        right_tag="14 DOF BIMANUAL · $6,500 · APACHE-2.0",
        desc="Two-panel schematic of Enactic OpenArm: Panel A standardized OpenArm Cell with dual 7-DOF full-metal QDD arms; Panel B 7-DOF kinematic redundancy letting the elbow swivel around obstacles while the hand stays locked.",
        spec_line="ALUMINUM + STAINLESS STEEL · COMPLIANT QDD BLDC · CONTACT-RICH PHYSICAL AI EVALUATION CELL",
    )
    fig.add(panel_divider(fig, 464.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "STANDARDIZED OPENARM CELL"))
    fig.add(
        # Cell frame + overhead camera bar
        fig.rect(68, 108, 356, 160, PX_SW["outline"], PAPER),
        fig.rect(198, 108, 96, 18, PX_SW["med"], INK),
        fig.text(246, 120, "CELL CAM + LIGHT", 9.0, 700, "middle", fill=PAPER),
        # Left & right 7-DOF arms meeting over workspace table
        link_bar(fig, 114, 168, 164, 212, 16.0),
        link_bar(fig, 164, 212, 224, 226, 13.0),
        link_bar(fig, 378, 168, 328, 212, 16.0),
        link_bar(fig, 328, 212, 268, 226, 13.0),
        fig.rect(164, 240, 164, 28, PX_SW["outline"], PAPER),
        fig.text(246, 258, "CONTACT TASK BENCH", 9.0, 700, "middle"),
        fig.text(246, 294, "FULL METAL SURVIVES REAL CONTACT & TELEOP", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 484.0, 82.0, "B", "7-DOF REDUNDANCY · ELBOW SWIVEL"))
    # Fixed shoulder + fixed hand, two dashed elbow poses on swivel arc
    sh = (534.0, 152.0)
    hd = (796.0, 198.0)
    el1 = (654.0, 134.0)
    el2 = (646.0, 234.0)
    fig.add(
        link_bar(fig, sh[0], sh[1], el1[0], el1[1], 14.0),
        link_bar(fig, el1[0], el1[1], hd[0], hd[1], 12.0),
        fig.line(sh[0], sh[1], el2[0], el2[1], PX_SW["med"], "hidden"),
        fig.line(el2[0], el2[1], hd[0], hd[1], PX_SW["med"], "hidden"),
        fig.circle(el2[0], el2[1], 5.0, PX_SW["med"], PAPER),
        fig.signal_arrow(650, 152, 648, 220, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(668, 188, "NULL-SPACE", 9.0, 700, "start"),
        fig.text(668, 202, "ELBOW SWIVEL", 9.0, 400, "start"),
        fig.text(796, 218, "HAND LOCKED", 9.0, 700, "middle"),
        fig.text(668, 286, "STEP UP FROM REBOT-DEVARM (IDEA 20)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_mevius2() -> str:
    fig = new_idea_fig(
        sid="ibmv",
        fig_code="IDEA 32",
        title="MEVIUS2 · WELDED SHEET-METAL QUADRUPED + LIDAR",
        right_tag="12x ROBSTRIDE03 · SPOT-SIZED · MIT",
        desc="Two-panel schematic of MEVIUS2: Panel A Spot-sized welded sheet-metal quadruped elevation with top Livox LiDAR scan dome; Panel B e-commerce STEP-to-metal ordering (Meviy/Misumi) eliminating plastic leg snap.",
        spec_line="WELDED SHEET METAL + CNC · 12x ROBSTRIDE03 CAN QDD · LIVOX LIDAR + FAST-LIO + ISAACGYM RL",
    )
    fig.add(panel_divider(fig, 464.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE ELEVATION · WELDED METAL & LIDAR"))
    fig.add(
        ground_strip(fig, 62, 434, 272, 8.0),
        # Welded sheet-metal chassis
        fig.rect(122, 146, 232, 46, PX_SW["outline"], PAPER),
        fig.text(238, 173, "WELDED SHEET-METAL CHASSIS", 9.0, 700, "middle"),
        # Livox LiDAR dome on front top + scan rays
        block_box(fig, 134, 114, 62, 32, "LIVOX", "LIDAR"),
        fig.line(134, 130, 74, 108, PX_SW["thin"], "hidden"),
        fig.line(134, 130, 68, 168, PX_SW["thin"], "hidden"),
        fig.line(134, 130, 82, 224, PX_SW["thin"], "hidden"),
        # Heavy metal legs with RobStride03 QDD joints
        link_bar(fig, 152, 192, 128, 234, 14.0),
        link_bar(fig, 128, 234, 162, 268, 12.0),
        link_bar(fig, 324, 192, 300, 234, 14.0),
        link_bar(fig, 300, 234, 334, 268, 12.0),
        motor_can(fig, 152, 192, 15, "RS"),
        motor_can(fig, 324, 192, 15, "RS"),
        fig.text(238, 294, "SOLVES #1 DIY DOG FAILURE: SNAPPED PRINTED LEGS", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 484.0, 82.0, "B", "E-COMMERCE FAB & MULTIMODAL STACK"))
    fig.add(
        block_box(fig, 498, 114, 154, 48, "STEP -> MEVIY", "LASER / BEND / WELD"),
        block_box(fig, 686, 114, 154, 48, "12x ROBSTRIDE03", "CAN BUS QDD"),
        block_box(fig, 498, 198, 154, 48, "FAST-LIO + CUPY", "ELEVATION MAP"),
        block_box(fig, 686, 198, 154, 48, "ISAACGYM / MUJOCO", "RL LOCOMOTION"),
        fig.signal_arrow(652, 138, 686, 138, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(652, 222, 686, 222, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(668, 282, "FLAGSHIP METAL STEP BEYOND ELECTROPUP (IDEA 23)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_mjbots_quad_a1() -> str:
    fig = new_idea_fig(
        sid="ibmj",
        fig_code="IDEA 33",
        title="MJBOTS QUAD A1 + MOTEUS · OPEN-SOURCE CAN-FD FOC",
        right_tag="CNC AL + CARBON · DYNAMIC JUMPING · APACHE-2.0",
        desc="Two-panel schematic of mjbots quad A1 + moteus: Panel A concentric CNC aluminum & carbon-fiber leg with belt-driven knee and coaxial hip FOC actuators; Panel B dynamic jump trajectory and STM32 CAN-FD telemetry.",
        spec_line="OPEN-SOURCE MOTEUS STM32 CAN-FD FOC · TORQUE-CONTROLLED QDD · CNC ALUMINUM + CARBON FIBER",
    )
    fig.add(panel_divider(fig, 454.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "COAXIAL QDD LEG · BELT-DRIVEN KNEE"))
    fig.add(
        ground_strip(fig, 76, 396, 272, 8.0),
        # Coaxial hip + knee motor block at top (lowers leg inertia!)
        fig.rect(146, 112, 134, 52, PX_SW["outline"], PAPER),
        motor_can(fig, 178, 138, 18, "HIP"),
        motor_can(fig, 244, 138, 18, "KNEE"),
        # Carbon upper leg + internal belt to knee + lower leg
        link_bar(fig, 178, 156, 222, 214, 16.0),
        link_bar(fig, 222, 214, 184, 266, 12.0),
        fig.line(244, 156, 232, 212, PX_SW["med"], "hidden"),
        fig.text(286, 186, "BELT MOVES", 9.0, 700, "start"),
        fig.text(286, 200, "KNEE MOTOR", 9.0, 400, "start"),
        fig.text(286, 214, "UP TO HIP", 9.0, 400, "start"),
        fig.text(236, 294, "LOW DISTAL LEG INERTIA = FAST JUMP RECOVERY", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 474.0, 82.0, "B", "MOTEUS STM32 CAN-FD & JUMP ARC"))
    fig.add(
        ground_strip(fig, 488, 840, 264, 8.0),
        # Parabolic jump arc
        fig.path("M524,254 Q664,104 804,254", PX_SW["heavy"], "none", marker_end="OPEN_ARROW"),
        block_box(fig, 608, 114, 112, 34, "APEX JUMP", "REGEN BRAKING"),
        block_box(fig, 524, 198, 280, 44, "MOTEUS STM32 CAN-FD FOC", "HIGH-RATE PHASE-CURRENT TORQUE LOOP"),
        fig.text(664, 288, "START WITH 1 MOTEUS + 1-DOF JUMPING LEG JIG", 9.0, 700, "middle"),
    )
    return fig.render()


BUILDERS = {
    "rebot-devarm": build_rebot_devarm,
    "electropup": build_electropup,
    "annin-ar4": build_annin_ar4,
    "feeders-conveyors-botrail": build_feeders_conveyors_botrail,
    "milo-v15": build_milo_v15,
    "jubilee3d": build_jubilee3d,
    "lumenpnp": build_lumenpnp,
    "buster-beagle-mk4": build_buster_beagle_mk4,
    "betta-wire": build_betta_wire,
    "berkeley-humanoid-lite": build_berkeley_humanoid_lite,
    "openarm": build_openarm,
    "mevius2": build_mevius2,
    "mjbots-quad-a1": build_mjbots_quad_a1,
}
