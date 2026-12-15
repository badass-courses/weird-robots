import errno
import json
from pathlib import Path
import shlex
import subprocess
import sys
import time
from threading import Event, Thread
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import dispatch
import stages


class DispatchTest(unittest.TestCase):
    def setUp(self):
        scratch = self.enterContext(TemporaryDirectory())
        self.root = Path(scratch)
        self.source = self.root/'input.mp4'
        self.source.write_bytes(b'fixture source')
        fetched = self.root/'fetched'
        (fetched/'out').mkdir(parents=True)
        payload = fetched/'out'/'source.json'
        stages.write(payload, {'sha256': stages.sha(self.source)})
        stages.write(fetched/'manifest.json', {'source.json': stages.sha(payload)})
        self.host = {'ssh': 'fixture', 'driver': '/code/dispatch.py', 'scratchRoot': '/private/scratch',
                     'profile': 'cpu-service', 'archiveRoot': '/private/archive', 'gpuWindowFile': '/fixture/window'}
        self.config = {'placement': {'default': 'host'}, 'hosts': {'host': self.host}, 'gpu': 3}
        self.req = {'id': 'abcdefghijk', 'stage': 'archived', 'source': str(self.source),
                    'workRoot': str(self.root/'work'), 'inputs': {'fetched': {'directory': str(fetched)}}}

    def test_listing_automount_before_findmnt(self):
        mount = self.root/'mount'
        mount.mkdir()
        (mount/'child').touch()
        findmnt = ['findmnt', '-ln', '-M', mount, '-o', 'FSTYPE']
        mounted = False
        scandir = dispatch.os.scandir

        def access(path):
            nonlocal mounted
            self.assertEqual(path, mount)
            mounted = True
            return scandir(path)

        def filesystem(args, **kwargs):
            self.assertEqual(args, findmnt)
            return 'autofs\ncifs\n' if mounted else 'autofs\n'

        with patch.object(dispatch.os, 'scandir', side_effect=access), patch.object(dispatch, 'command', side_effect=filesystem):
            self.assertTrue(mount.stat())
            self.assertEqual(dispatch.command(findmnt), 'autofs\n')
            self.assertEqual(dispatch.mount_check(mount), {'ready': True})

    def test_parent_cifs_does_not_satisfy_child_mount(self):
        child = self.root/'archive'/'child'
        child.mkdir(parents=True)
        mountinfo = self.root/'mountinfo'
        mountinfo.write_text(f'100 100 0:1 / / rw - tmpfs tmpfs rw\n'
                             f'101 100 0:2 / {child.parent} rw - cifs //fixture/share rw\n')
        run = subprocess.run

        def use_mountinfo(args, **kwargs):
            return run([args[0], '--tab-file', mountinfo, *args[1:]], **kwargs)

        with patch.object(dispatch.subprocess, 'run', side_effect=use_mountinfo):
            self.assertEqual(dispatch.command(['findmnt', '-ln', '-T', child, '-o', 'FSTYPE'],
                                              stdout=subprocess.PIPE), 'cifs\n')
            with self.assertRaisesRegex(dispatch.Deferred, 'Private archive CIFS mount is unavailable'):
                dispatch.mount_check(child)
            with mountinfo.open('a') as table:
                table.write(f'102 101 0:3 / {child} rw - autofs systemd-1 rw\n'
                            f'103 102 0:4 / {child} rw - cifs //fixture/child rw\n')
            self.assertEqual(dispatch.mount_check(child), {'ready': True})
            with mountinfo.open('a') as table:
                table.write(f'104 103 0:5 / {child} rw - tmpfs tmpfs rw\n')
            with self.assertRaisesRegex(dispatch.Deferred, 'Private archive CIFS mount is unavailable'):
                dispatch.mount_check(child)

    def test_blocking_mount_and_ssh_are_bounded(self):
        blocker = self.root/'blocker.py'
        blocker.write_text('import time\ntime.sleep(30)\n')
        now = time.monotonic()
        with patch.object(dispatch, 'HERE', blocker), patch.object(dispatch, 'MOUNT_TIMEOUT', 0.1):
            self.assertEqual(dispatch.capture(lambda: dispatch.archive_root(self.host)),
                             {'kind': 'deferred', 'message': 'Private archive mount check timed out'})
        with patch.object(dispatch, 'ssh_args', return_value=[sys.executable, str(blocker)]), \
             patch.object(dispatch, 'PREFLIGHT_TIMEOUT', 0.1):
            self.assertEqual(dispatch.capture(lambda: dispatch.dispatch(self.req, self.config)),
                             {'kind': 'deferred', 'message': 'Remote preflight timed out'})
        self.assertLess(time.monotonic() - now, 5)
        self.assertFalse((self.root/'work').exists())

    def test_remote_preflight_deferral_never_creates_or_copies(self):
        # The fake SSH runner executes only the preflight verb, with target-side fixtures.
        def remote(args, *, input, stdout, timeout):
            self.assertEqual(args[:4], ['ssh', '-oBatchMode=yes', '-oConnectTimeout=8', 'fixture'])
            self.assertEqual(shlex.split(args[4]), ['python3', '-B', '/code/dispatch.py', 'preflight'])
            self.assertEqual(timeout, dispatch.PREFLIGHT_TIMEOUT)
            req = json.loads(input)
            self.assertEqual(set(req), {'stage', 'host', 'gpu', 'parallel'})
            return json.dumps({'version': dispatch.PREFLIGHT_VERSION, **dispatch.capture(lambda: dispatch.preflight(req))})

        with patch.object(dispatch, 'command', side_effect=remote) as command, patch.object(dispatch, 'rsync') as rsync, \
             patch.object(dispatch.os, 'getloadavg', return_value=(0, 0, 0)), patch.object(dispatch.Path, 'home', return_value=self.root), \
             patch.object(dispatch, 'archive_root') as archive, patch.object(dispatch, 'cpu_ready') as cpu, \
             patch.object(dispatch, 'gpu_window_expiry', return_value=1001), patch.object(dispatch.time, 'time', return_value=1000):
            for gate, stage, profile, message in (
                (archive, 'archived', 'cpu-service', 'Private archive CIFS mount is unavailable'),
                (cpu, 'shots', 'cpu-service', 'CPU load or memory outside admission limits'),
                (None, 'separated', 'gpu-workstation', 'GPU window active'),
            ):
                with self.subTest(stage=stage, message=message):
                    if gate is not None:
                        gate.side_effect = dispatch.Deferred(message)
                    self.host['profile'] = profile
                    result = dispatch.dispatch({**self.req, 'stage': stage}, self.config)
                    self.assertEqual(result, {'kind': 'deferred', 'message': message})
                    if gate is not None:
                        gate.side_effect = None
            self.assertEqual(command.call_count, 3)
            rsync.assert_not_called()
            self.assertFalse((self.root/'.cache').exists())
            self.assertFalse((self.root/'work').exists())

    def test_asr_defers_before_transferring_vocals_from_an_unavailable_archive(self):
        separated = self.root/'separated'
        out = separated/'out'
        out.mkdir(parents=True)
        digest = 'a' * 64
        stages.write(out/'stems.json', {'hasAudio': True, 'files': [{'file': 'vocals.flac', 'sha256': digest}]})
        stages.write(out/'stem-archive.json', {'vocals.flac': f'stems/{digest}/vocals.flac'})
        stages.write(separated/'manifest.json', dispatch.files(out))
        config = {'placement': {'default': 'local', 'separated': 'archive'},
                  'hosts': {'local': {}, 'archive': self.host}}
        req = {**self.req, 'stage': 'asr', 'inputs': {'separated': {'directory': str(separated)}}}
        failure = {'kind': 'deferred', 'message': 'Private archive CIFS mount is unavailable'}
        with patch.object(dispatch, 'command', return_value=json.dumps({'version': dispatch.PREFLIGHT_VERSION, **failure})) as command, patch.object(dispatch, 'rsync') as rsync:
            self.assertEqual(dispatch.dispatch(req, config), failure)
            command.assert_called_once()
            self.assertEqual(shlex.split(command.call_args.args[0][-1])[-1], 'archive-check')
            rsync.assert_not_called()
            self.assertFalse((self.root/'work').exists())

    def test_archive_check_cli_returns_versioned_deferral(self):
        result = subprocess.run([sys.executable, '-B', str(dispatch.HERE), 'archive-check'],
                                input=json.dumps({'archiveRoot': str(self.root/'missing')}),
                                capture_output=True, text=True, check=True, timeout=5)
        self.assertEqual(json.loads(result.stdout), {'version': dispatch.PREFLIGHT_VERSION,
                         'kind': 'deferred', 'message': 'Private archive mount path is unavailable'})

    def test_untrusted_preflight_replies_pause_before_creating_anything(self):
        for reply in ({'ready': True}, {'version': 0, 'ready': True},
                      {'version': True, 'ready': True},
                      {'version': dispatch.PREFLIGHT_VERSION, 'kind': 'invalid', 'message': 'bad config'},
                      {'version': dispatch.PREFLIGHT_VERSION, 'kind': 'deferred', 'message': 42}):
            with self.subTest(reply=reply), patch.object(dispatch, 'command', return_value=json.dumps(reply)) as command:
                result = dispatch.capture(lambda: dispatch.dispatch(self.req, self.config))
                self.assertEqual(result['kind'], 'paused')
                command.assert_called_once()
        self.assertFalse((self.root/'work').exists())

    def test_busy_slot_preflight_does_not_create_lockfiles(self):
        locks = self.root/'.cache'/'rea-video-queue-locks'
        req = {'host': self.host, 'stage': 'shots', 'parallel': 1, 'gpu': None}
        with patch.object(dispatch.Path, 'home', return_value=self.root), patch.object(dispatch, 'cpu_ready'), \
             patch.object(dispatch.os, 'getloadavg', return_value=(0, 0, 0)):
            self.assertEqual(dispatch.preflight(req), {'ready': True})
            self.assertFalse(locks.exists())
            with dispatch.slot(locks, 'cpu', 1):
                with self.assertRaisesRegex(dispatch.Deferred, 'No cpu slot'):
                    dispatch.preflight(req)
            self.assertEqual(list(locks.iterdir()), [locks/'cpu-0.lock'])

    def test_worker_retries_when_probe_briefly_holds_the_only_slot(self):
        locks = self.root/'locks'
        with dispatch.slot(locks, 'gpu-3', 1):
            pass
        probe_locked, worker_contended = Event(), Event()
        real_flock = dispatch.fcntl.flock
        errors = []

        def probe():
            try:
                with dispatch.slot(locks, 'gpu-3', 1, probe=True):
                    pass
            except Exception as e:
                errors.append(e)

        # Hold the real lock until the worker has seen contention, then allow the probe to unlock it.
        def coordinated_flock(fd, op):
            if op == dispatch.fcntl.LOCK_UN:
                probe_locked.set()
                if not worker_contended.wait(1):
                    raise AssertionError('worker never tried to acquire the slot')
            try:
                real_flock(fd, op)
            except BlockingIOError:
                worker_contended.set()
                raise

        with patch.object(dispatch.fcntl, 'flock', side_effect=coordinated_flock):
            probe_thread = Thread(target=probe)
            probe_thread.start()
            try:
                self.assertTrue(probe_locked.wait(1))
                with dispatch.slot(locks, 'gpu-3', 1) as fd:
                    self.assertIsInstance(fd, int)
            finally:
                probe_thread.join(2)
        self.assertTrue(worker_contended.is_set())
        self.assertFalse(probe_thread.is_alive())
        self.assertEqual(errors, [])

    def test_gpu_probe_releases_real_slot_before_running_gpu_checks(self):
        locks = self.root/'.cache'/'rea-video-queue-locks'
        with dispatch.slot(locks, 'gpu-3', 1):
            pass

        def admit_worker(gpu, host):
            self.assertEqual(gpu, 3)
            with dispatch.slot(locks, 'gpu-3', 1) as fd:
                self.assertIsInstance(fd, int)
            return 'fixture-gpu'

        host = {**self.host, 'profile': 'gpu-workstation'}
        with patch.object(dispatch.Path, 'home', return_value=self.root), \
             patch.object(dispatch, 'archive_root'), patch.object(dispatch, 'gpu_ready', side_effect=admit_worker), \
             patch.object(dispatch.os, 'getloadavg', return_value=(0, 0, 0)):
            for stage, gpu in (('separated', 3), ('shots', None)):
                with self.subTest(stage=stage):
                    req = {'host': host, 'stage': stage, 'gpu': gpu, 'parallel': 1}
                    self.assertEqual(dispatch.preflight(req), {'ready': True})

    def test_local_deferral_discards_downloaded_voice_copy(self):
        separated = self.root/'separated'
        out = separated/'out'
        out.mkdir(parents=True)
        source = self.root/'original-voice.flac'
        source.write_bytes(b'fixture voice')
        digest = stages.sha(source)
        stages.write(out/'stems.json', {'hasAudio': True, 'files': [{'file': 'vocals.flac', 'sha256': digest}]})
        stages.write(out/'stem-archive.json', {'vocals.flac': f'stems/{digest}/vocals.flac'})
        stages.write(separated/'manifest.json', dispatch.files(out))
        config = {'placement': {'default': 'local', 'separated': 'archive'},
                  'hosts': {'local': {}, 'archive': self.host}}
        req = {**self.req, 'stage': 'asr', 'inputs': {'separated': {'directory': str(separated)}}}
        failure = {'kind': 'deferred', 'message': 'CPU gate closed'}

        def copy_voice(remote, target):
            self.assertTrue(remote.startswith('fixture:'))
            target.write_bytes(source.read_bytes())

        def late_defer(request):
            self.assertEqual(Path(request['voice']).read_bytes(), source.read_bytes())
            return failure

        with patch.object(dispatch, 'command', return_value=json.dumps({'version': dispatch.PREFLIGHT_VERSION, 'ready': True})), \
             patch.object(dispatch, 'rsync', side_effect=copy_voice), patch.object(dispatch, 'hosted', side_effect=late_defer):
            self.assertEqual(dispatch.dispatch(req, config), failure)
        self.assertEqual(list((Path(req['workRoot'])/'artifacts'/req['id']).iterdir()), [])
        self.assertTrue(source.exists())

    def test_worker_timeout_stops_only_its_attempt_service_and_keeps_evidence(self):
        for mode in ('stopped', 'unreachable'):
            with self.subTest(mode=mode):
                unit = None

                def remote(args, **kwargs):
                    nonlocal unit
                    cmd = shlex.split(args[-1])
                    if cmd[-1] == 'preflight':
                        return json.dumps({'version': dispatch.PREFLIGHT_VERSION, 'ready': True})
                    if cmd[0] == 'mkdir':
                        return None
                    if cmd[-1] == 'remote-worker':
                        unit = next(arg.removeprefix('--unit=') for arg in cmd if arg.startswith('--unit='))
                        request = json.loads(kwargs['input'])
                        name = Path(request['out']).parent.name
                        self.assertEqual(unit, f"rea-video-{self.req['id']}-{name}.service")
                        self.assertIn('KillMode=control-group', cmd)
                        self.assertIn('MemoryMax=32G', cmd)
                        self.assertGreaterEqual(kwargs['timeout'], dispatch.TASK_TIMEOUT + dispatch.STOP_GRACE + 300)
                        raise subprocess.TimeoutExpired(cmd, kwargs['timeout'])
                    self.assertEqual(cmd, ['systemctl', '--user', 'stop', '--', unit])
                    self.assertEqual(kwargs['timeout'], dispatch.PREFLIGHT_TIMEOUT)
                    if mode == 'unreachable':
                        raise subprocess.TimeoutExpired(cmd, kwargs['timeout'])
                    return None

                with patch.object(dispatch, 'command', side_effect=remote) as command, patch.object(dispatch, 'rsync'):
                    result = dispatch.dispatch(self.req, self.config)
                self.assertEqual(command.call_count, 5)
                self.assertEqual(result['kind'], 'retryable')
                self.assertIn('Remote worker timed out', result['message'])
                self.assertIn('attempt retained for diagnosis', result['message'])
                self.assertIn('remote service stopped' if mode == 'stopped' else 'could not verify remote stop', result['message'])

    def test_late_deferral_removes_only_the_attempt_and_other_failures_retain_it(self):
        for mode in ('worker deferral', 'transport deferral', 'retryable', 'cleanup unavailable', 'cleanup timeout'):
            with self.subTest(mode=mode):
                root = None
                events = []
                message = 'gate closed during transfer'

                def remote(args, **kwargs):
                    nonlocal root
                    cmd = shlex.split(args[-1])
                    if cmd[-1] == 'preflight':
                        events.append('preflight')
                        return json.dumps({'version': dispatch.PREFLIGHT_VERSION, 'ready': True})
                    if cmd[0] == 'mkdir':
                        events.append('mkdir')
                        if root is None:
                            root = Path(cmd[-1])
                        return None
                    if cmd[-1] == 'remote-worker':
                        events.append('worker')
                        kind = 'retryable' if mode == 'retryable' else 'deferred'
                        return json.dumps({'kind': kind, 'message': message})
                    events.append('cleanup')
                    self.assertEqual(cmd, ['rm', '-rf', '--', str(root)])
                    if mode == 'cleanup unavailable':
                        raise RuntimeError('SSH unavailable')
                    if mode == 'cleanup timeout':
                        raise subprocess.TimeoutExpired(cmd, kwargs['timeout'])
                    return None

                def copy(source, dest):
                    events.append('rsync')
                    if mode == 'transport deferral' and source == self.source:
                        raise OSError(errno.EHOSTDOWN, message)

                with patch.object(dispatch, 'command', side_effect=remote), patch.object(dispatch, 'rsync', side_effect=copy):
                    result = dispatch.dispatch(self.req, self.config)
                self.assertIsNotNone(root)
                self.assertEqual(root.parent, Path(self.host['scratchRoot'])/self.req['id'])
                self.assertTrue(root.name.startswith('archived-'))
                self.assertEqual(events[:6], ['preflight', 'mkdir', 'mkdir', 'rsync', 'rsync', 'rsync'])
                local = Path(self.req['workRoot'])/'artifacts'/self.req['id']/root.name
                self.assertEqual(local.exists(), mode == 'retryable')
                if mode == 'retryable':
                    self.assertEqual(result, {'kind': 'retryable', 'message': message})
                    self.assertEqual(events[6:], ['worker'])
                else:
                    self.assertEqual(result['kind'], 'deferred')
                    self.assertIn(message, result['message'])
                    self.assertEqual(events[6:], ['cleanup'] if mode == 'transport deferral' else ['worker', 'cleanup'])
                    if mode.startswith('cleanup '):
                        self.assertIn('cleanup failed', result['message'])
                        self.assertIn(str(root), result['message'])
                    if mode == 'cleanup timeout':
                        self.assertIn('Remote cleanup timed out', result['message'])
