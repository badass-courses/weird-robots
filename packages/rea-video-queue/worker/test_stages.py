import errno
from pathlib import Path
import signal
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import dispatch
import stages


class EvidenceTest(unittest.TestCase):
    def test_reviews_bind_source_timestamp_and_exact_quote(self):
        transcript = {'lines': [{'start': 2, 'text': 'Today we build a test fixture.'}]}
        report = {'source': {'duration_seconds': 10}, 'first_stake_or_promise': {'status': 'needs_review'}}
        review = {
            'video_id': 'fixture', 'source_sha256': 'fixture-hash',
            'measures': {'first_stake_or_promise': {'value': 2, 'evidence': [
                {'interval_seconds': [2, 3], 'quote': 'we build a test fixture.'},
            ]}},
        }
        with self.assertRaises(ValueError):
            stages.reviewed(review, 'fixture', {'sha256': 'different'}, report, transcript)
        self.assertEqual(stages.reviewed(review, 'fixture', {'sha256': 'fixture-hash'}, report, transcript), [])
        self.assertEqual(report['first_stake_or_promise']['status'], 'reviewed')
        with self.assertRaises(ValueError):
            stages.validate_evidence({'interval_seconds': [1, 2], 'quote': 'Today we build'}, 10, transcript['lines'])
        with self.assertRaises(ValueError):
            stages.validate_evidence({'interval_seconds': [2, 3], 'quote': 'Today we built'}, 10, transcript['lines'])

    def test_candidates_keep_verbatim_25_word_limit(self):
        text = 'Let me know in the comments ' + 'word ' * 40
        match, = stages.tags({'lines': [{'start': 17, 'text': text}]})
        self.assertEqual(match['status'], 'candidate')
        self.assertTrue(text.startswith(match['quote']))
        self.assertEqual(len(match['quote'].split()), 25)


class BoundaryTest(unittest.TestCase):
    def test_hash_mismatch_fails_closed(self):
        with TemporaryDirectory() as p:
            attempt = Path(p)
            (attempt/'out').mkdir()
            payload = attempt/'out'/'file'
            payload.write_text('valid')
            stages.write(attempt/'manifest.json', {'file': stages.sha(payload)})
            dispatch.validate(attempt)
            payload.write_text('corrupted')
            with self.assertRaisesRegex(ValueError, 'manifest mismatch'):
                dispatch.validate(attempt)

    def test_archive_never_falls_back_to_local_disk_and_hostdown_is_deferred(self):
        with TemporaryDirectory() as p, patch.object(dispatch, 'command', return_value='ext4\n'):
            self.assertEqual(dispatch.capture(lambda: dispatch.mount_check(Path(p)))['kind'], 'deferred')
        for code in (errno.EACCES, errno.EPERM, errno.ENODEV, errno.ETIMEDOUT, errno.ESTALE,
                     errno.EHOSTDOWN, errno.EIO, errno.ENOENT, errno.ENOTDIR):
            with self.subTest(errno=code), patch.object(dispatch.os, 'scandir', side_effect=OSError(code, 'fixture')):
                self.assertEqual(dispatch.capture(lambda: dispatch.mount_check(Path('/fixture'))),
                                 {'kind': 'deferred', 'message': 'Private archive mount path is unavailable'})
        with TemporaryDirectory() as p:
            missing = Path(p)/'missing'
            self.assertEqual(dispatch.capture(lambda: dispatch.archive_root({'archiveRoot': str(missing)}))['kind'], 'deferred')
            self.assertFalse(missing.exists())

    def test_cpu_admission_boundaries(self):
        dispatch.cpu_ready(64, 'MemAvailable:    31250000 kB\n')
        for load, meminfo in ((64.01, 'MemAvailable: 40000000 kB'),
                              (0, 'MemAvailable: 31249999 kB'), (0, '')):
            with self.assertRaises(dispatch.Deferred):
                dispatch.cpu_ready(load, meminfo)

    def test_active_gpu_window_yields_before_reading_serving_state(self):
        with TemporaryDirectory() as p, patch.object(dispatch.subprocess, 'run') as ctl, patch.object(dispatch.time, 'time', return_value=1000):
            window = Path(p)/'window'
            stages.write(window, {'endsAt': 1001, 'token': 'fixture-not-retained'})
            self.assertEqual(dispatch.gpu_window_expiry(window), 1001)
            result = dispatch.capture(lambda: dispatch.gpu_window({'gpuWindowFile': str(window), 'gpuServingUnit': 'fixture.service'}))
            self.assertEqual(result, {'kind': 'deferred', 'message': 'GPU window active'})
            ctl.assert_not_called()

    def test_expired_window_continues_to_system_unit_check(self):
        with TemporaryDirectory() as p, patch.object(dispatch.subprocess, 'run') as ctl, patch.object(dispatch.time, 'time', return_value=1000):
            window = Path(p)/'window'
            host = {'gpuWindowFile': str(window), 'gpuServingUnit': 'fixture.service'}
            ctl.return_value = subprocess.CompletedProcess([], 0, 'active\n', '')
            for expires in (999, 1000):
                stages.write(window, {'endsAt': expires, 'token': 'fixture-not-retained'})
                dispatch.gpu_window(host)
            self.assertEqual(ctl.call_count, 2)

    def test_bad_flags_defer_without_emitting_contents(self):
        with TemporaryDirectory() as p, patch.object(dispatch.subprocess, 'run') as ctl:
            window = Path(p)/'window'
            host = {'gpuWindowFile': str(window), 'gpuServingUnit': 'fixture.service'}
            for invalid in ('{', '{}', '{"endsAt": true}', '{"endsAt": NaN}', '{"endsAt": 1, "endsAt": 2}', '{"endsAt": "tomorrow", "token": "fixture-not-retained"}'):
                window.write_text(invalid)
                self.assertEqual(dispatch.capture(lambda: dispatch.gpu_window(host)),
                                 {'kind': 'deferred', 'message': 'GPU window invalid or unreadable'})
            ctl.assert_not_called()

    def test_live_serving_unit_must_be_active_or_gpu_work_is_deferred(self):
        with TemporaryDirectory() as p, patch.object(dispatch.subprocess, 'run') as ctl:
            args = ['systemctl', 'is-active', '--', 'fixture.service']
            host = {'gpuWindowFile': str(Path(p)/'absent'), 'gpuServingUnit': 'fixture.service'}
            ctl.return_value = subprocess.CompletedProcess(args, 0, 'active\n', '')
            dispatch.gpu_window(host)
            ctl.assert_called_once_with(args, capture_output=True, text=True, timeout=2)
            for state in ('inactive', 'activating', 'failed', 'unknown'):
                ctl.return_value = subprocess.CompletedProcess(args, 3, state+'\n', '')
                result = dispatch.capture(lambda: dispatch.gpu_window(host))
                self.assertEqual(result['kind'], 'deferred')
            ctl.side_effect = subprocess.TimeoutExpired(args, 2)
            self.assertEqual(dispatch.capture(lambda: dispatch.gpu_window(host))['kind'], 'deferred')

    def test_gpu_job_yields_when_a_lease_starts_mid_run(self):
        args = ['fixture-task']
        with patch.object(dispatch.subprocess, 'Popen') as spawn, patch.object(dispatch, 'gpu_window') as gate, patch.object(dispatch.os, 'killpg') as stop:
            child = spawn.return_value.__enter__.return_value
            child.pid = 123
            child.poll.return_value = None
            child.wait.side_effect = [subprocess.TimeoutExpired(args, 3), 0]
            gate.side_effect = dispatch.Deferred('fixture lease')
            result = dispatch.capture(lambda: dispatch.gpu_command(args, 4, {}, 'fixture-gpu'))
            self.assertEqual(result['kind'], 'deferred')
            stop.assert_called_once_with(123, signal.SIGTERM)
