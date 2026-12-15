"""Verify the iris follows the requested gaze while lid angles and frame stay fixed."""
import json
import math
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLI = os.environ.get("SOLIDCRAFT_CLI") or shutil.which("solidcraft-cli") or "solidcraft-cli"


def measure(*parameters):
    command = [CLI, "eval", ROOT / "out/full-eye-assembly.sc"]
    for parameter in parameters:
        command.extend(["--param", parameter])
    bodies = json.loads(subprocess.check_output(command))["bodies"]
    return {body["name"]: body for body in bodies}


neutral = measure()
for yaw in [-30, 30]:
    for pitch in [-25, 25]:
        pose = measure(f"yaw={yaw} deg", f"pitch={pitch} deg")
        for name in ["Upper", "Lower", "Pitch_mount", "Bearing_cap", "Upper_MG90S", "Lower_MG90S"]:
            assert pose[name]["bbox"] == neutral[name]["bbox"], name
            assert pose[name]["center_of_mass"] == neutral[name]["center_of_mass"], name

        radius = neutral["Iris"]["center_of_mass"][1]
        azimuth, elevation = map(math.radians, (yaw, pitch))
        expected = [
            -radius * math.sin(azimuth),
            radius * math.cos(elevation) * math.cos(azimuth),
            radius * math.cos(azimuth) * math.sin(elevation),
        ]
        assert math.dist(expected, pose["Iris"]["center_of_mass"]) < 0.001
print("All four diagonal gaze poses keep the socket and lids fixed.")
