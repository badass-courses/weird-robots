"""Build the downloadable files from the documented examples and check them without a Pico."""
import json
from pathlib import Path
import re
import tempfile
from types import ModuleType
import sys
from unittest.mock import patch
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parents[2]
dest = root / "apps/web/public/eyeball"
source = root / "skills/eyeball-build/references/bench-safety-and-firmware.md"
scripts = re.findall(r"^```python\n(# (\w+\.py) .*?\n)```", source.read_text(), re.M | re.S)
assert [name for _, name in scripts] == ["pca9685.py", "eyeball_zero.py", "eye_saccades.py"]
machine = ModuleType("machine")
machine.Pin = machine.I2C = None
modules = {"machine": machine}
with patch.dict(sys.modules, modules):
    for code, filename in scripts:
        name = Path(filename).stem
        mod = sys.modules[name] = ModuleType(name)
        exec(compile(code, filename, "exec"), vars(mod))
    eye = sys.modules["eye_saccades"]

with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / "limits.json"
    yaw = dict(ch=0, min_us=1100, center_us=1500, max_us=1800)
    path.write_text(json.dumps(dict(yaw=yaw)))
    assert eye.load_limits(path)[0] == "stage1"
    for inv, expected in [(False, [1100, 1500, 1800]), (True, [1800, 1500, 1100])]:
        assert [eye.norm_to_us(dict(yaw, invert=inv), n) for n in (-2, 0, 2)] == expected
    for invalid in ["{", "{}", *[json.dumps(dict(yaw=dict(yaw, **bad))) for bad in
                     [dict(ch=1), dict(min_us=1500), dict(max_us=2500), dict(invert="false")]]]:
        path.write_text(invalid)
        try:
            eye.load_limits(path)
        except RuntimeError:
            continue
        raise AssertionError(invalid)

    with (patch.object(eye, "Pin"), patch.object(eye, "I2C"),
          patch.object(eye, "PCA9685") as driver,
          patch.object(eye.time, "sleep_ms", create=True) as sleep):
        pca = driver.return_value
        for delay, error in [(0, RuntimeError), (True, ValueError), (601, ValueError)]:
            try:
                eye.beat(delay, path)
            except error:
                continue
            raise AssertionError("Motion allowed without valid limits or delay")
        driver.assert_not_called()
        for names in [("yaw",), eye.FULL_KEYS]:
            path.write_text(json.dumps({k: dict(yaw, ch=i) for i, k in enumerate(names)}))
            def play(delay):
                pca.reset_mock()
                sleep.reset_mock()
                eye.beat(delay, path)
                pca.release_all.assert_called_once()
                writes = [call.args for call in pca.write_us.call_args_list]
                assert [pulse for ch, pulse in writes if ch == 0] == (
                    [1500, 1260, 1500] if len(names) == 1 else [1500, 1260, 1260, 1500])
                for ch in (2, 3):
                    assert writes.count((ch, 1100)) == int(len(names) == 4)
                return writes, [call.args[0] for call in sleep.call_args_list]
            quick, times = play(0)
            held, longer = play(600)
            assert quick == held and times[3] == 0 and longer == times[:3] + [600] + times[4:]
        pca.reset_mock()
        eye.gaze_grid(path=path)
        assert [call.args for call in pca.write_us.call_args_list].count((2, 1100)) == 1
        pca.reset_mock()
        sleep.side_effect = KeyboardInterrupt
        try:
            eye.beat(0, path)
        except KeyboardInterrupt:
            pca.release_all.assert_called_once()
        else:
            raise AssertionError("interruption ignored")

archive = dest / "eye-firmware.zip"
if "--check" in sys.argv:
    with ZipFile(archive) as bundle:
        for code, name in scripts:
            assert bundle.read(name) == (dest / name).read_bytes() == code.encode()
else:
    with ZipFile(archive, "w") as bundle:
        for code, name in scripts:
            (dest / name).write_text(code)
            bundle.writestr(ZipInfo(name), code)
