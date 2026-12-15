"""Mode B monochrome engineering schematics: Shop Machines & Factory Automation expansion (10 machines)."""
from __future__ import annotations

import math

from common import (
    INK,
    PAPER,
    PX_SW,
    arc_arrow,
    block_box,
    ground_strip,
    link_bar,
    motor_can,
    new_idea_fig,
    panel_divider,
    panel_header,
    pin,
)


def build_open_industry_plc() -> str:
    fig = new_idea_fig(
        sid="iboi",
        fig_code="IDEA 34",
        title="OPEN INDUSTRY PROJECT + OPENPLC · VIRTUAL FACTORY & IEC 61131-3",
        right_tag="ZERO-HARDWARE DAY-1 CELL · MIT / GPL-3.0",
        desc="Two-panel schematic of Open Industry Project and OpenPLC: Panel A 3-station conveyor cell with photoeye sensors, diverter gate, and E-stop interlock; Panel B deterministic PLC scan loop talking Modbus TCP and OPC UA to a browser 3D digital twin.",
        spec_line="OPEN-INDUSTRY-PROJECT (THREE.JS + JOLT) · OPENPLC v3 (LADDER / ST) · MODBUS TCP / OPC UA / ETHERNET-IP",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "3-STATION CONVEYOR CELL & INTERLOCKS"))
    fig.add(
        ground_strip(fig, 48, 434, 276, 8.0),
        # Conveyor belt
        fig.rect(62, 198, 356, 22, PX_SW["outline"], PAPER),
        fig.circle(74, 209, 11, PX_SW["med"], PAPER),
        fig.circle(406, 209, 11, PX_SW["med"], PAPER),
        # Parts on belt
        fig.rect(108, 174, 28, 24, PX_SW["outline"], INK),
        fig.rect(218, 174, 28, 24, PX_SW["outline"], PAPER),
        fig.rect(326, 174, 28, 24, PX_SW["outline"], INK),
        # Photoeye sensor + reject diverter
        block_box(fig, 196, 108, 74, 30, "PHOTOEYE", "DI 0.1"),
        fig.line(233, 138, 233, 198, PX_SW["thin"], "hidden"),
        block_box(fig, 304, 108, 74, 30, "DIVERTER", "DO 0.2"),
        fig.signal_arrow(341, 138, 341, 170, PX_SW["med"], marker="OPEN_ARROW"),
        # E-stop NC loop note
        fig.rect(62, 236, 140, 26, PX_SW["med"], PAPER),
        fig.text(132, 252, "NC E-STOP INTERLOCK", 9.0, 700, "middle"),
        fig.text(320, 252, "24 V I/O HANDSHAKE", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "DETERMINISTIC PLC SCAN & 3D TWIN"))
    fig.add(
        block_box(fig, 492, 110, 152, 46, "OPENPLC v3", "LADDER / ST / FBD"),
        block_box(fig, 684, 110, 156, 46, "3D FACTORY TWIN", "THREE.JS + JOLT"),
        block_box(fig, 492, 198, 348, 52, "PLC SCAN LOOP: READ I/O -> LOGIC -> WRITE OUT", "MODBUS TCP · OPC UA · VIRTUAL COMMISSIONING"),
        fig.signal_arrow(644, 126, 684, 126, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(684, 142, 644, 142, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(568, 156, 568, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(762, 156, 762, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "TEST JAMS & RECOVERY BEFORE WIRING 24 V HARDWARE", 9.0, 700, "middle"),
    )
    return fig.render()


def build_bstrip() -> str:
    fig = new_idea_fig(
        sid="ibbs",
        fig_code="IDEA 35",
        title="BSTRIP · MJBOTS MOTEUS HIGH-SPEED WIRE CUTTER & STRIPPER",
        right_tag="BLDC FOC HARNESS PREP · APACHE-2.0",
        desc="Two-panel schematic of Josh Pieper's bstrip: Panel A side path showing wire spool, moteus-driven pinch feed roller, V-blade stripper jaw, and cut wire output; Panel B Pi3Hat CAN-FD FOC torque/position loop paired with WireViz harness specs.",
        spec_line="JPIEPER/BSTRIP · MJBOTS MOTEUS BLDC + PI3HAT · V-BLADE STRIPPER · APACHE-2.0",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SIDE PATH · FEED ROLLER & V-BLADE"))
    fig.add(
        # Wire spool on left
        fig.circle(84, 196, 30, PX_SW["outline"], PAPER),
        fig.circle(84, 196, 10, PX_SW["med"], PAPER),
        fig.text(84, 242, "SPOOL", 9.0, 700, "middle"),
        # Wire feed line
        fig.line(114, 196, 408, 196, PX_SW["heavy"]),
        # Pinch rollers (top driven by moteus)
        motor_can(fig, 188, 166, 20, "M1"),
        fig.circle(188, 214, 14, PX_SW["med"], PAPER),
        fig.text(188, 244, "FEED ROLLER", 9.0, 700, "middle"),
        # V-blade cutter / stripper head driven by M2
        motor_can(fig, 304, 134, 18, "M2"),
        fig.path("M292,162 L304,192 L316,162 Z", PX_SW["outline"], INK),
        fig.path("M292,230 L304,200 L316,230 Z", PX_SW["outline"], INK),
        fig.text(304, 250, "V-BLADE JAW", 9.0, 700, "middle"),
        # Output wire segment with stripped ends
        fig.signal_arrow(342, 180, 412, 180, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(378, 170, "CUT + STRIP", 9.0, 700, "middle"),
        fig.text(240, 286, "1. FEED LENGTH -> 2. SCORE INSULATION -> 3. PULL SLUG", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "MOTEUS CAN-FD FOC & HARNESS FLOW"))
    fig.add(
        block_box(fig, 492, 112, 152, 46, "WIREVIZ YAML", "CUT LIST + GAUGE"),
        block_box(fig, 684, 112, 156, 46, "RPI + PI3HAT", "5 Mbps CAN-FD"),
        block_box(fig, 492, 200, 152, 46, "M1 FEED BLDC", "MM LENGTH ENCODER"),
        block_box(fig, 684, 200, 156, 46, "M2 BLADE BLDC", "TORQUE-LIMITED BITE"),
        fig.signal_arrow(644, 135, 684, 135, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(762, 158, 762, 200, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(684, 223, 644, 223, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "SAME MOTEUS STACK AS MJBOTS QUAD A1 (IDEA 33)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_modulathe_nanoels() -> str:
    fig = new_idea_fig(
        sid="ibml",
        fig_code="IDEA 36",
        title="MODULATHE + NANOELS · OPEN METAL LATHE & ELECTRONIC LEADSCREW",
        right_tag="TURNING + VIRTUAL GEARBOX · MIT",
        desc="Two-panel schematic of Modulathe and NanoELS: Panel A desktop lathe elevation showing headstock chuck, spindle encoder, epoxy/cement-damped bed, and ballscrew carriage; Panel B ESP32 electronic leadscrew locking carriage steps to spindle angle.",
        spec_line="KACHUROVSKIY/MODULATHE (MIT) + NANOELS ESP32 · LINEAR RAILS + BALLSCREWS · METRIC/IMPERIAL THREADING",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "ELEVATION · DAMPED BED & CARRIAGE"))
    fig.add(
        ground_strip(fig, 52, 434, 266, 8.0),
        # Epoxy/cement-filled damped lathe bed
        fig.hatched_rect(68, 224, 350, 34, "HATCH45", PX_SW["outline"]),
        fig.text(243, 292, "EPOXY / CEMENT-DAMPED PRINTED + METAL BED", 9.0, 700, "middle"),
        # Headstock + 3-jaw chuck + round bar stock
        fig.rect(72, 136, 78, 90, PX_SW["outline"], PAPER),
        fig.text(111, 184, "HEAD", 9.5, 700, "middle"),
        fig.rect(150, 154, 28, 54, PX_SW["heavy"], PAPER),
        fig.rect(178, 170, 96, 22, PX_SW["med"], PAPER),
        fig.text(226, 184, "BAR STOCK", 9.0, 700, "middle"),
        # Spindle encoder on left
        fig.rect(50, 166, 22, 30, PX_SW["med"], INK),
        fig.text(84, 124, "SPINDLE ENC", 9.0, 700, "middle"),
        # Ballscrew + carriage + cutting tool
        fig.line(150, 214, 396, 214, PX_SW["med"]),
        fig.rect(256, 198, 58, 28, PX_SW["outline"], PAPER),
        fig.path("M264,198 L272,188 L280,198 Z", PX_SW["med"], INK),
        fig.text(285, 216, "TOOL", 9.0, 700, "middle"),
        # Tailstock on right
        fig.rect(348, 152, 56, 74, PX_SW["outline"], PAPER),
        fig.text(376, 192, "TAIL", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "ELECTRONIC LEADSCREW (PHASE LOCK)"))
    fig.add(
        block_box(fig, 492, 112, 146, 46, "SPINDLE ENCODER", "QUADRATURE TICKS"),
        block_box(fig, 678, 112, 162, 46, "NANOELS ESP32", "VIRTUAL GEAR RATIO"),
        block_box(fig, 492, 200, 156, 46, "Z / X BALLSCREWS", "CLOSED-LOOP STEPPER"),
        block_box(fig, 684, 200, 156, 46, "NO CHANGE GEARS", "THREADS · TAPERS · STOPS"),
        fig.signal_arrow(638, 135, 678, 135, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(759, 158, 570, 200, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(648, 223, 684, 223, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "ROUND SHAFTS, PULLEYS & BORES NEXT TO MILO v1.5", 9.0, 700, "middle"),
    )
    return fig.render()


def build_openscara_delta() -> str:
    fig = new_idea_fig(
        sid="ibsd",
        fig_code="IDEA 37",
        title="OPENSCARA & VISION DELTA · FACTORY ASSEMBLY KINEMATICS",
        right_tag="4-DOF SCARA vs PARALLEL DELTA",
        desc="Two-panel factory kinematics comparison: Panel A 4-DOF OpenSCARA showing horizontal planar compliance with rigid vertical Z quill; Panel B 3-arm parallel Delta keeping heavy motors stationary above a moving vision conveyor.",
        spec_line="GGLDNL/OPENSCARA (GPL-3.0) · DALSA-LAB/BIOSCARA (MIT) · WINNERBISHAL/DELTA-ROBOT (MIT + YOLOV8)",
    )
    fig.add(panel_divider(fig, 444.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "SCARA · RIGID Z, COMPLIANT XY"))
    fig.add(
        ground_strip(fig, 62, 412, 274, 8.0),
        # Base column
        fig.rect(86, 158, 42, 116, PX_SW["outline"], PAPER),
        # Arm 1 & Arm 2 horizontal bars
        link_bar(fig, 107, 166, 224, 146, 16.0),
        link_bar(fig, 224, 146, 336, 164, 14.0),
        # Rigid vertical Z quill + insertion peg
        fig.rect(328, 132, 16, 86, PX_SW["outline"], PAPER),
        fig.signal_arrow(336, 218, 336, 258, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.rect(316, 258, 40, 16, PX_SW["med"], PAPER),
        fig.text(224, 124, "THETA 1 + THETA 2 (XY)", 9.0, 700, "middle"),
        fig.text(366, 194, "RIGID Z", 9.0, 700, "start"),
        fig.text(366, 208, "QUILL", 9.0, 400, "start"),
        fig.text(236, 294, "BEST FOR VERTICAL INSERTION & SCREWDRIVING", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 468.0, 82.0, "B", "DELTA · FIXED MOTORS, 100+ PICKS/MIN"))
    # Top stationary motor plate
    fig.add(
        fig.rect(558, 106, 204, 18, PX_SW["outline"], INK),
        fig.text(660, 119, "3x STATIONARY TOP MOTORS", 9.0, 700, "middle", fill=PAPER),
        # 3 upper biceps + thin parallel forearm rods to lightweight effector
        fig.line(586, 124, 540, 168, PX_SW["heavy"]),
        fig.line(660, 124, 660, 166, PX_SW["heavy"]),
        fig.line(734, 124, 780, 168, PX_SW["heavy"]),
        # Parallel forearm pairs
        fig.line(536, 168, 636, 226, PX_SW["thin"]),
        fig.line(544, 168, 644, 226, PX_SW["thin"]),
        fig.line(656, 166, 656, 226, PX_SW["thin"]),
        fig.line(664, 166, 664, 226, PX_SW["thin"]),
        fig.line(776, 168, 676, 226, PX_SW["thin"]),
        fig.line(784, 168, 684, 226, PX_SW["thin"]),
        # Lightweight end effector + vacuum cup
        fig.rect(632, 226, 56, 14, PX_SW["outline"], PAPER),
        # Moving conveyor belt below
        fig.rect(506, 258, 308, 16, PX_SW["outline"], PAPER),
        fig.signal_arrow(518, 250, 586, 250, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(552, 242, "BELT", 9.0, 700, "middle"),
        fig.text(776, 246, "YOLO CAM", 9.0, 700, "middle"),
        fig.text(660, 294, "LOW MOVING MASS -> CONVEYOR TRACKING INTERCEPT", 9.0, 700, "middle"),
    )
    return fig.render()


def build_autoprober() -> str:
    fig = new_idea_fig(
        sid="ibap",
        fig_code="IDEA 38",
        title="AUTOPROBER & PROBOTER · FLYING-PROBE PCB TESTER",
        right_tag="AUTOMATED ICT & AGENT PROBING",
        desc="Two-panel schematic of AutoProber and PROBoter: Panel A 3-axis gantry positioning a microscope and spring-loaded pogo probes over a live PCB; Panel B agent-driven pad mapping, safety-monitored touch, and continuity/UART test loop.",
        spec_line="GAINSEC/AUTOPROBER · SCHUTZWERK/PROBOTER (GPL-3.0) · NO CUSTOM BED-OF-NAILS PER BOARD REVISION",
    )
    fig.add(panel_divider(fig, 454.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "GANTRY · MICROSCOPE & FLYING PROBES"))
    fig.add(
        ground_strip(fig, 54, 428, 272, 8.0),
        # Gantry frame
        fig.rect(74, 112, 336, 16, PX_SW["outline"], PAPER),
        fig.rect(74, 128, 16, 144, PX_SW["outline"], PAPER),
        fig.rect(394, 128, 16, 144, PX_SW["outline"], PAPER),
        # Center microscope camera + FOV cone
        block_box(fig, 204, 128, 76, 36, "SCOPE", "VISION"),
        fig.line(222, 164, 186, 242, PX_SW["thin"], "hidden"),
        fig.line(262, 164, 298, 242, PX_SW["thin"], "hidden"),
        # Left & right angled flying probes touching SMD test pads
        fig.line(134, 128, 198, 244, PX_SW["heavy"]),
        fig.line(350, 128, 286, 244, PX_SW["heavy"]),
        fig.text(136, 194, "POGO A", 9.0, 700, "end"),
        fig.text(348, 194, "POGO B", 9.0, 700, "start"),
        # PCB under test on fixture
        fig.rect(144, 244, 196, 18, PX_SW["outline"], PAPER),
        fig.text(242, 256, "PCB UNDER TEST (DUT)", 9.0, 700, "middle"),
        fig.text(242, 292, "TESTS ANY BOARD WITHOUT A CUSTOM POGO BED", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 474.0, 82.0, "B", "CLOSED ELECTRONICS FAB LOOP"))
    fig.add(
        block_box(fig, 492, 110, 152, 46, "1. VISION MAP", "FIND PADS & ICs"),
        block_box(fig, 686, 110, 154, 46, "2. SAFE TOUCH", "Z-CONTACT GUARD"),
        block_box(fig, 492, 198, 152, 46, "3. PROBE RAILS", "SHORT / UART / SWD"),
        block_box(fig, 686, 198, 154, 46, "4. PASS / FAIL", "LOG & BIN BOARD"),
        fig.signal_arrow(644, 133, 686, 133, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(763, 156, 568, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(644, 221, 686, 221, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(666, 282, "PAIRS DIRECTLY AFTER LUMENPNP v4 (IDEA 27)", 9.0, 700, "middle"),
    )
    return fig.render()


def build_maslow_4() -> str:
    fig = new_idea_fig(
        sid="ibm4",
        fig_code="IDEA 39",
        title="MASLOW 4 · 4-BELT CABLE-DRIVEN 4x8 FT SHEET CNC",
        right_tag="CABLE PARALLEL KINEMATICS · FLUIDNC",
        desc="Two-panel schematic of Maslow 4: Panel A 4x8 ft sheet workspace with four corner-anchored tensioned belts positioning a central router sled; Panel B 4-spool encoder + current-sense calibration loop on ESP32 FluidNC.",
        spec_line="MASLOWCNC/MASLOW_4 · 4x8 FT PLYWOOD/MDF · 4 BELTS + TENSION CALIBRATION · ESP32 FLUIDNC",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "FRONT PLAN · 4-BELT PARALLEL SLED"))
    # 4x8 ft frame rectangle
    x0, y0, x1, y1 = 68.0, 116.0, 412.0, 266.0
    sx, sy = 256.0, 196.0
    fig.add(
        fig.rect(x0, y0, x1 - x0, y1 - y0, PX_SW["outline"], PAPER),
        # 4 corner anchor pins
        pin(fig, x0, y0, 5.0),
        pin(fig, x1, y0, 5.0),
        pin(fig, x0, y1, 5.0),
        pin(fig, x1, y1, 5.0),
        # 4 tensioned diagonal belts
        fig.line(x0, y0, sx, sy, PX_SW["med"]),
        fig.line(x1, y0, sx, sy, PX_SW["med"]),
        fig.line(x0, y1, sx, sy, PX_SW["med"]),
        fig.line(x1, y1, sx, sy, PX_SW["med"]),
        # Central router sled with 4 stacked belt spools
        fig.circle(sx, sy, 28.0, PX_SW["heavy"], PAPER),
        fig.circle(sx, sy, 10.0, PX_SW["outline"], INK),
        fig.text(sx, sy - 36, "ROUTER SLED", 9.0, 700, "middle"),
        fig.text(136, 134, "L1", 9.0, 700, "middle"),
        fig.text(352, 134, "L2", 9.0, 700, "middle"),
        fig.text(136, 254, "L3", 9.0, 700, "middle"),
        fig.text(352, 254, "L4", 9.0, 700, "middle"),
        fig.text(240, 292, "4x8 FT WORK AREA · PACKS INTO ONE TOTE", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "BELT TENSION & FLUIDNC STACK"))
    fig.add(
        block_box(fig, 492, 110, 156, 46, "4x SPOOL ENCODERS", "BELT LENGTH (L1..L4)"),
        block_box(fig, 684, 110, 156, 46, "CURRENT SENSING", "SELF-CALIBRATES ANCHORS"),
        block_box(fig, 492, 198, 348, 52, "ESP32 FLUIDNC CONTROLLER", "WI-FI WEB UI · CUTS FULL-SHEET BENCHWORK & CASES"),
        fig.signal_arrow(648, 133, 684, 133, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(666, 156, 666, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "ZERO COMPRESSIVE GANTRY -> TENSION DOES THE WORK", 9.0, 700, "middle"),
    )
    return fig.render()


def build_printnc() -> str:
    fig = new_idea_fig(
        sid="ibpn",
        fig_code="IDEA 40",
        title="PRINTNC · STRUCTURAL STEEL-TUBE DIY CNC MILL / ROUTER",
        right_tag="STEEL RHS FRAME · CC-BY-4.0",
        desc="Two-panel schematic of PrintNC: Panel A front elevation showing heavy rectangular steel tube frame, HGR20 linear rails, SFU1610 ballscrews, and 2.2 kW spindle; Panel B rigidity step-up over aluminum extrusions for aggressive metal cutting.",
        spec_line="PRINTNC WIKI · ~$1,500-$3,000 BOM · STEEL RHS TUBES + HGR20 RAILS + SFU1610 BALLSCREWS + 2.2 kW SPINDLE",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "FRONT ELEVATION · STEEL TUBE GANTRY"))
    fig.add(
        ground_strip(fig, 54, 434, 274, 8.0),
        # Steel RHS side rails & base table
        fig.hatched_rect(72, 236, 344, 22, "HATCH45", PX_SW["outline"]),
        fig.hatched_rect(86, 128, 34, 108, "HATCH45", PX_SW["outline"]),
        fig.hatched_rect(368, 128, 34, 108, "HATCH45", PX_SW["outline"]),
        # Heavy steel gantry beam
        fig.hatched_rect(86, 118, 316, 34, "HATCH45", PX_SW["heavy"]),
        fig.text(244, 108, "3x2 in STEEL RHS GANTRY + HGR20 RAILS", 9.0, 700, "middle"),
        # Z carriage + 2.2 kW water-cooled spindle
        fig.rect(218, 110, 52, 74, PX_SW["outline"], PAPER),
        fig.rect(230, 166, 28, 48, PX_SW["heavy"], PAPER),
        fig.line(244, 214, 244, 232, PX_SW["heavy"]),
        fig.text(294, 194, "2.2 kW", 9.0, 700, "start"),
        fig.text(294, 208, "SPINDLE", 9.0, 400, "start"),
        fig.text(244, 292, "PRINTED PARTS = DRILL JIGS, THEN REPLACED IN METAL", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "STIFFNESS STEP-UP PAST MILO v1.5"))
    fig.add(
        block_box(fig, 492, 110, 154, 48, "STEEL RHS FRAME", "3x MODULUS OF ALUM"),
        block_box(fig, 684, 110, 156, 48, "HGR20 + SFU1610", "ZERO-BACKLASH DRIVE"),
        block_box(fig, 492, 198, 154, 48, "LINUXCNC / FLUIDNC", "CLOSED-LOOP STEPPERS"),
        block_box(fig, 684, 198, 156, 48, "REAL METAL CUTS", "ALUMINUM + MILD STEEL"),
        fig.signal_arrow(646, 134, 684, 134, PX_SW["med"], marker="OPEN_ARROW"),
        fig.signal_arrow(646, 222, 684, 222, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "SCALABLE BED SIZE -> AUTO-GENERATED BOM", 9.0, 700, "middle"),
    )
    return fig.render()


def build_cnc_wire_bender() -> str:
    fig = new_idea_fig(
        sid="ibwb",
        fig_code="IDEA 41",
        title="CNC WIRE BENDER · 2D/3D WIRE FORMING & SPRINGBACK CAM",
        right_tag="FEED + BEND + Z-TWIST -> LINKAGES",
        desc="Two-panel schematic of open-source desktop CNC wire benders (WireShape / punkfab): Panel A straightening rollers, stepper feed, and rotary bending pin forming custom wire linkages; Panel B elastic springback overbend math and SVG-to-G-code CAM.",
        spec_line="HNNSWLDSCHTZ/WIRESHAPE · PUNKFAB/WIREBENDER (CYCLOID HEAD) · PUSHRODS, SPRINGS & BRACKETS",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "TOP PLAN · STRAIGHTEN, FEED & BEND"))
    fig.add(
        # Straightener rollers (staggered 5-roller bank)
        *[fig.circle(72 + i * 20, 178 if i % 2 == 0 else 204, 8.0, PX_SW["med"], PAPER) for i in range(5)],
        fig.text(112, 158, "STRAIGHTENER", 9.0, 700, "middle"),
        # Wire path feeding right, then bent 60 deg up by bending pin
        fig.line(54, 191, 294, 191, PX_SW["heavy"]),
        fig.line(294, 191, 358, 134, PX_SW["heavy"]),
        # Stepper pinch feeder
        block_box(fig, 178, 152, 62, 26, "FEED", ""),
        fig.rect(178, 200, 62, 18, PX_SW["med"], PAPER),
        # Central nose mandrel + orbiting bending pin
        fig.circle(294, 191, 14.0, PX_SW["outline"], PAPER),
        fig.circle(324, 164, 7.0, PX_SW["outline"], INK),
        arc_arrow(fig, 294, 191, 46, 0, 58, both=False),
        fig.text(354, 192, "BEND PIN", 9.0, 700, "start"),
        fig.text(240, 268, "ADD Z-AXIS ROTATION FOR FULL 3D WIRE FORMS", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "SPRINGBACK PHYSICS & CAM FLOW"))
    # Overbend diagram + CAM blocks
    fig.add(
        block_box(fig, 492, 110, 150, 46, "SVG / CAD PATH", "SEGMENTS + ANGLES"),
        block_box(fig, 684, 110, 156, 46, "SPRINGBACK LUT", "CMD = TARGET + DELTA"),
        block_box(fig, 492, 198, 348, 52, "GRBL / ESP32 / ARDUINO CNC SHIELD", "BENDS CUSTOM EYEBALL PUSHRODS, CLIPS & SPRINGS"),
        fig.signal_arrow(642, 133, 684, 133, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(666, 156, 666, 198, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(666, 282, "START WITH 1 mm COPPER BEFORE SPRING STEEL", 9.0, 700, "middle"),
    )
    return fig.render()


def build_openactuator_coilwinder() -> str:
    fig = new_idea_fig(
        sid="ibcw",
        fig_code="IDEA 42",
        title="OPENACTUATOR COILWINDER · SYNCHRONIZED ORTHOCYCLIC WINDER",
        right_tag="2-AXIS PITCH SYNC · MIT",
        desc="Two-panel schematic of OpenActuator CoilWinder: Panel A synchronized spindle bobbin, leadscrew traverse nozzle, and wire tensioner; Panel B orthocyclic winding pitch math for custom solenoids, electromagnets, and BLDC stators.",
        spec_line="OPENACTUATOR/COILWINDER (MIT) · HWW/COILWINDER_ESP32 · 2x NEMA 17 + TENSIONER · MAGNET WIRE",
    )
    fig.add(panel_divider(fig, 456.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "FRONT VIEW · SPINDLE & TRAVERSE"))
    fig.add(
        ground_strip(fig, 52, 434, 274, 8.0),
        # Spindle motor on left driving bobbin
        motor_can(fig, 96, 152, 24, "M1"),
        fig.line(120, 152, 316, 152, PX_SW["heavy"]),
        # Bobbin flanges + wound wire layers
        fig.rect(176, 116, 10, 72, PX_SW["outline"], INK),
        fig.rect(282, 116, 10, 72, PX_SW["outline"], INK),
        fig.hatched_rect(186, 126, 96, 52, "HATCH45", PX_SW["outline"]),
        fig.text(234, 108, "BOBBIN / STATOR", 9.0, 700, "middle"),
        # Leadscrew traverse below + moving wire guide nozzle
        motor_can(fig, 96, 232, 18, "M2"),
        fig.line(114, 232, 346, 232, PX_SW["med"]),
        fig.rect(220, 218, 28, 28, PX_SW["outline"], PAPER),
        fig.line(234, 218, 234, 178, PX_SW["thin"]),
        fig.signal_arrow(200, 256, 268, 256, PX_SW["med"], marker="OPEN_ARROW"),
        fig.text(350, 236, "PITCH GUIDE", 9.0, 700, "start"),
        # Magnet wire feed from tensioner
        fig.circle(374, 152, 14, PX_SW["med"], PAPER),
        fig.text(374, 180, "TENSION", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 476.0, 82.0, "B", "ORTHOCYCLIC PITCH & TURN COUNT"))
    # Stacked wire circles cross-section
    for row in range(3):
        x_off = 524.0 + (8.0 if row % 2 == 1 else 0.0)
        for col in range(6):
            fig.add(fig.circle(x_off + col * 16.0, 156.0 - row * 14.0, 7.5, PX_SW["med"], PAPER))
    fig.add(
        fig.text(650, 128, "STEP TRAVERSE =", 9.0, 700, "start"),
        fig.text(650, 144, "1 WIRE DIA / REV", 9.0, 700, "start"),
        fig.text(650, 162, "MAX COPPER FILL", 9.0, 400, "start"),
        block_box(fig, 492, 198, 348, 52, "CUSTOM ACTUATOR LAB", "SOLENOIDS · VOICE COILS · BOWL COILS · BLDC STATORS"),
        fig.text(666, 282, "WINDS THE EXACT COIL FOR IDEA 10 BOWL FEEDERS", 9.0, 700, "middle"),
    )
    return fig.render()


def build_pylabrobot_opentrons() -> str:
    fig = new_idea_fig(
        sid="ibpl",
        fig_code="IDEA 43",
        title="PYLABROBOT + OPENTRONS · AUTOMATED LIQUID & DISPENSING CELL",
        right_tag="VOLUMETRIC GANTRY · MIT / APACHE-2.0",
        desc="Two-panel schematic of PyLabRobot and Opentrons/SideKick: Panel A 3-axis gantry pipette with plunger syringe over a standardized 96-well deck and tip rack; Panel B hardware-agnostic Python protocol stack bridging lab pipetting and shop dispensing.",
        spec_line="PYLABROBOT/PYLABROBOT (MIT) · OPENTRONS (APACHE-2.0) · SIDEKICK 3D-PRINTED PIPETTOR · PYTHON SDK",
    )
    fig.add(panel_divider(fig, 454.0))
    fig.add(panel_header(fig, 34.0, 82.0, "A", "DECK · PIPETTE GANTRY & TIP RACK"))
    fig.add(
        ground_strip(fig, 52, 428, 274, 8.0),
        # Gantry beam
        fig.rect(68, 108, 344, 14, PX_SW["outline"], PAPER),
        # Pipette carriage + plunger + disposable tip
        fig.rect(198, 122, 40, 56, PX_SW["outline"], PAPER),
        fig.line(218, 114, 218, 160, PX_SW["heavy"]),
        fig.path("M210,178 L218,214 L226,178 Z", PX_SW["outline"], PAPER),
        fig.text(250, 148, "PLUNGER", 9.0, 700, "start"),
        fig.text(250, 162, "uL VOLUME", 9.0, 400, "start"),
        # Standardized SBS deck slots: tip rack, 96-well plate, trash
        block_box(fig, 76, 226, 92, 42, "TIP RACK", "AUTO PICK"),
        block_box(fig, 184, 226, 128, 42, "96-WELL PLATE", "GRID COORDS"),
        block_box(fig, 328, 226, 76, 42, "TRASH", "EJECT"),
        fig.text(240, 292, "SAME MECHANICS AS EPOXY, PASTE & SILICONE DISPENSING", 9.0, 700, "middle"),
    )

    fig.add(panel_header(fig, 474.0, 82.0, "B", "HARDWARE-AGNOSTIC PYTHON STACK"))
    fig.add(
        block_box(fig, 492, 110, 348, 46, "PYLABROBOT PYTHON SDK", "SIMULATOR -> OPENTRONS -> HAMILTON -> DIY"),
        block_box(fig, 492, 198, 162, 48, "SIDEKICK / JUBILEE", "3D-PRINTED BENCH RIG"),
        block_box(fig, 678, 198, 162, 48, "OPENTRONS OT-2/FLEX", "PRODUCTION LAB CELL"),
        fig.signal_arrow(573, 156, 573, 198, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.signal_arrow(759, 156, 759, 198, PX_SW["heavy"], marker="OPEN_ARROW"),
        fig.text(666, 282, "RUN FULL DECK PROTOCOLS IN SIM BEFORE TOUCHING FLUIDS", 9.0, 700, "middle"),
    )
    return fig.render()


BUILDERS = {
    "open-industry-plc": build_open_industry_plc,
    "bstrip": build_bstrip,
    "modulathe-nanoels": build_modulathe_nanoels,
    "openscara-delta": build_openscara_delta,
    "autoprober": build_autoprober,
    "maslow-4": build_maslow_4,
    "printnc": build_printnc,
    "cnc-wire-bender": build_cnc_wire_bender,
    "openactuator-coilwinder": build_openactuator_coilwinder,
    "pylabrobot-opentrons": build_pylabrobot_opentrons,
}
