"""Controller/worker transport; only the controller writes the queue database."""
from contextlib import contextmanager
import errno
import fcntl
import json
import math
import os
from pathlib import Path
import re
import shlex
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import time

from stages import read, sha, write

HERE = Path(__file__).resolve()
KERNEL = HERE.with_name('stages.py')
DEPS = {
    'fetched': (), 'archived': ('fetched',), 'separated': ('fetched',), 'shots': ('fetched',),
    'asr': ('separated',), 'measures': ('fetched', 'shots', 'asr'), 'tags': ('asr', 'measures'),
    'checked': ('shots', 'asr', 'measures', 'tags'), 'published-private': ('checked',),
}
SOURCE = {'fetched', 'archived', 'separated', 'shots'}
PREFLIGHT_VERSION = 2
MOUNT_TIMEOUT = 15
PREFLIGHT_TIMEOUT = 45
TASK_TIMEOUT = 1800
STOP_GRACE = 15
WORKER_TIMEOUT = TASK_TIMEOUT + STOP_GRACE + 300
SLOT_RETRY = 2
SLOT_POLL = 0.05
CPU_PROPERTIES = ('Nice=10', 'CPUWeight=20', 'MemoryMax=32G', 'IOWeight=20')
MOUNT_UNAVAILABLE = {errno.ENOENT, errno.ENOTDIR, errno.EACCES, errno.EPERM, errno.ENODEV,
                     errno.ETIMEDOUT, errno.ESTALE, errno.EHOSTDOWN, errno.EIO}


class Deferred(Exception):
    """Capacity or transient storage unavailability; does not spend retry budget."""


class QueuePaused(Exception):
    """A preflight protocol or configuration failure; do not spend a row budget."""


def bounded_run(args, *, timeout, input=None, stdout=None):
    child = subprocess.Popen(args, stdin=subprocess.PIPE if input is not None else None,
                             stdout=stdout, stderr=subprocess.PIPE, text=True, start_new_session=True)
    try:
        output, err = child.communicate(input, timeout=timeout)
    except BaseException:
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        finally:
            for pipe in (child.stdin, child.stdout, child.stderr):
                if pipe is not None:
                    pipe.close()
            # Reap a killed child when possible, but a hard CIFS syscall can outlast SIGKILL.
            try:
                child.wait(timeout=0.1)
            except subprocess.TimeoutExpired:
                pass
        raise
    if child.returncode:
        raise subprocess.CalledProcessError(child.returncode, args, output=output, stderr=err)
    return output


def command(args, *, allow_no_match=False, timeout=None, **kw):
    try:
        if timeout is not None:
            return bounded_run(args, timeout=timeout, **kw)
        return subprocess.run(args, check=True, stderr=subprocess.PIPE, text=True, **kw).stdout
    except subprocess.CalledProcessError as e:
        msg = e.stderr.strip()[-300:] if e.stderr else ''
        if allow_no_match and e.returncode == 1 and not msg:
            return ''
        if 'Host is down' in msg or 'EHOSTDOWN' in msg:
            raise Deferred('Private archive host is down') from e
        raise RuntimeError(f'{Path(args[0]).name} exit {e.returncode}: {msg}') from e


def absolute(raw):
    path = Path(raw)
    if not path.is_absolute() or '..' in path.parts or '\n' in raw:
        raise ValueError('Expected an absolute path without parent traversal')
    return path


def files(p):
    result = {}
    for f in sorted(p.rglob('*')):
        if f.is_symlink() or not (f.is_dir() or f.is_file()):
            raise ValueError('Artifact must contain only regular files or directories')
        if f.is_file():
            result[f.relative_to(p).as_posix()] = sha(f)
    return result


def validate(output):
    if files(output/'out') != read(output/'manifest.json'):
        raise ValueError('Artifact manifest mismatch')


def sync_tree(root):
    for p in sorted(root.rglob('*'), key=lambda p: -len(p.parts)) + [root, root.parent]:
        fd = os.open(p, os.O_RDONLY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def rsync(source, dest):
    command(['rsync', '-rt', '--secluded-args', '--chmod=D700,F600', '--ignore-existing', '--', str(source), str(dest)])


def archive_mount(root):
    try:
        # Traversing the directory triggers systemd automount; stat(root) does not.
        with os.scandir(root) as entries:
            next(entries, None)
    except OSError as e:
        if isinstance(e, (FileNotFoundError, NotADirectoryError, PermissionError)) or e.errno in MOUNT_UNAVAILABLE:
            raise Deferred('Private archive mount path is unavailable') from e
        raise
    # --mountpoint matches the exact directory, never its containing filesystem.
    kinds = command(['findmnt', '-ln', '-M', root, '-o', 'FSTYPE'],
                    stdout=subprocess.PIPE, allow_no_match=True)
    if kinds.split()[-1:] != ['cifs']:
        raise Deferred('Private archive CIFS mount is unavailable')


def archive_root(host):
    root = absolute(host['archiveRoot'])
    args = [sys.executable, '-B', str(HERE), 'mount-check', str(root)]
    try:
        reply = json.loads(command(args, stdout=subprocess.PIPE, timeout=MOUNT_TIMEOUT))
    except subprocess.TimeoutExpired as e:
        raise Deferred('Private archive mount check timed out') from e
    if reply.get('kind') == 'deferred':
        raise Deferred(reply['message'])
    if reply != {'ready': True}:
        raise RuntimeError(f"Private archive mount check failed: {reply['message']}")
    return root


def archive_one(src, dest, digest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    rsync(src, dest)
    if sha(dest) != digest:
        raise ValueError('Archived file failed SHA-256 readback; destination was not replaced')
    if dest.stat().st_mode & 0o077:
        raise ValueError('Archive file is not private')


def archive_stems(req, out):
    root = archive_root(req['host']) / req['id'] / 'stems'
    stems = read(out/'stems.json')
    archive = {}
    for item in stems['files']:
        dest = root / item['sha256'] / item['file']
        archive_one(out.parent/'scratch'/item['file'], dest, item['sha256'])
        archive[item['file']] = str(dest.relative_to(root.parent))
    write(out/'stem-archive.json', archive)


def task(req):
    stage, host = req['stage'], req['host']
    out = Path(req['out'])
    if stage in SOURCE and (stage != 'fetched' or req.get('source_expected')):
        expected = (req['source_expected'] if stage == 'fetched'
                    else read(Path(req['inputs']['fetched'])/'source.json')['sha256'])
        if sha(Path(req['source'])) != expected:
            raise ValueError('Source hash changed or transfer mismatch')
    if stage == 'archived':
        root = archive_root(host)
        dest = root/req['id']/f'{expected}.mp4'
        archive_one(Path(req['source']), dest, expected)
        out.mkdir()
        write(out/'archive.json', {'sha256': expected, 'file': dest.name})
    elif stage == 'published-private':
        package = Path(req['inputs']['checked'])
        digest = hashlib_tree(package)
        dest = absolute(host['publishRoot'])/req['id']/digest
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists():
            temp = Path(tempfile.mkdtemp(prefix='.incoming-', dir=dest.parent))
            rsync(str(package)+'/', str(temp)+'/')
            if files(package) != files(temp):
                raise ValueError('Private package failed SHA-256 readback')
            sync_tree(temp)
            try:
                temp.rename(dest)
            except OSError as e:
                if e.errno not in (errno.EEXIST, errno.ENOTEMPTY):
                    raise
                command(['gio', 'trash', temp])
        if files(package) != files(dest):
            raise ValueError('Published private package differs from verified checkpoint')
        if dest.stat().st_mode & 0o077:
            raise ValueError('Publish root did not preserve private permissions')
        sync_tree(dest)
        out.mkdir()
        write(out/'published.json', {'path': str(dest), 'sha256': digest})
    else:
        if req.get('voice') and sha(Path(req['voice'])) != req['voice_sha256']:
            raise ValueError('ASR vocal FLAC failed SHA-256 readback')
        env = dict(os.environ, TMPDIR=str(out.parent/'tmp'), OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1')
        env.pop('PYTHONPATH', None)
        env['PATH'] = str(HERE.parent/'bin') + ':' + env['PATH']
        env['REA_VIDEO_MODELS'] = str(absolute(host['modelRoot']))
        env['CUDA_DEVICE_ORDER'] = 'PCI_BUS_ID'
        env['CUDA_VISIBLE_DEVICES'] = str(req['gpu']) if req['gpu'] is not None else ''
        if req['gpu'] is not None:
            env['PYTHONPATH'] = str(absolute(host['cudaPackages']))
        (out.parent/'tmp').mkdir()
        req['gpu'] = req['gpu'] is not None
        write(out.parent/'kernel.json', req)
        command([absolute(host['python']), KERNEL, out.parent/'kernel.json'], env=env, stdout=subprocess.DEVNULL)
        if stage == 'separated':
            archive_stems(req, out)
        scratch = out.parent/'scratch'
        if scratch.exists():
            command(['gio', 'trash', scratch])


def hashlib_tree(p):
    import hashlib
    return hashlib.sha256(json.dumps(files(p), sort_keys=True).encode()).hexdigest()


@contextmanager
def slot(root, name, count, *, probe=False):
    if not probe:
        root.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + SLOT_RETRY
    while True:
        for n in range(count):
            try:
                handle = (root/f'{name}-{n}.lock').open('r' if probe else 'a')
            except FileNotFoundError:
                if not probe:
                    raise
                yield None  # An unused slot needs no lockfile yet.
                return
            with handle as f:
                try:
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError:
                    continue
                if probe:
                    fcntl.flock(f, fcntl.LOCK_UN)
                    yield None
                else:
                    yield f.fileno()
                return
        remaining = deadline - time.monotonic()
        if probe or remaining <= 0:
            raise Deferred(f'No {name} slot')
        time.sleep(min(SLOT_POLL, remaining))


def only_window_expiry(pairs):
    expiry = [value for key, value in pairs if key == 'endsAt']
    return {'endsAt': expiry[0]} if len(expiry) == 1 else {}


def gpu_window_expiry(window):
    try:
        fd = os.open(window, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return None
    except OSError:
        raise Deferred('GPU window unreadable') from None
    try:
        with os.fdopen(fd, 'rb') as handle:
            if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
                raise ValueError('not a regular flag')
            data = handle.read(4097)
        if len(data) > 4096:
            raise ValueError('flag too large')
        expiry = json.loads(data, object_pairs_hook=only_window_expiry)['endsAt']
        if type(expiry) not in (int, float) or not math.isfinite(expiry):
            raise ValueError('invalid expiry')
        return expiry
    except (OSError, ValueError, TypeError, KeyError, OverflowError, RecursionError):
        raise Deferred('GPU window invalid or unreadable') from None


def gpu_window(host):
    expiry = gpu_window_expiry(absolute(host['gpuWindowFile']))
    if expiry is not None and expiry > time.time():
        raise Deferred('GPU window active')

    unit = host.get('gpuServingUnit')
    if not isinstance(unit, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.@-]*\.service', unit):
        raise ValueError('Configure the exact live system GPU serving unit')
    try:
        state = subprocess.run(['systemctl', 'is-active', '--', unit], capture_output=True, text=True, timeout=2)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise Deferred('GPU serving state could not be checked') from e
    if state.returncode != 0 or state.stdout.strip() != 'active':
        raise Deferred('GPU serving unit is not active; yield to a possible bench lease')


def gpu_ready(index, host):
    gpu_window(host)
    table = command(['nvidia-smi', '--query-gpu=index,pci.bus_id,uuid,memory.free', '--format=csv,noheader,nounits'], stdout=subprocess.PIPE)
    ordered = sorted([line.split(', ') for line in table.splitlines()], key=lambda row: int(row[1].replace(':','').replace('.',''),16))
    if index not in (2, 3) or len(ordered) != 4 or int(ordered[index][0]) != index:
        raise Deferred('Physical GPU index not in allowed PCI order')
    uuid = ordered[index][2]
    used = command(['nvidia-smi', '--query-compute-apps=gpu_uuid', '--format=csv,noheader'], stdout=subprocess.PIPE)
    if uuid in used.splitlines() or int(ordered[index][3]) < (7168 if index == 3 else 3072):
        raise Deferred(f'GPU {index} has foreign workload or insufficient free memory')
    return uuid


def gpu_command(args, fd, host, uuid):
    with tempfile.TemporaryFile(mode='w+t') as err, subprocess.Popen(
        args, stdout=subprocess.DEVNULL, stderr=err, pass_fds=(fd,), start_new_session=True,
    ) as child:
        try:
            while True:
                try:
                    code = child.wait(timeout=3)
                    break
                except subprocess.TimeoutExpired:
                    gpu_window(host)
                    active = command(['nvidia-smi', '--query-compute-apps=gpu_uuid,pid', '--format=csv,noheader'], stdout=subprocess.PIPE)
                    for row in active.splitlines():
                        dev, pid = row.split(', ')
                        if dev == uuid:
                            try:
                                if os.getpgid(int(pid)) != child.pid:
                                    raise Deferred('Foreign GPU process appeared during separation')
                            except ProcessLookupError:
                                pass
        except BaseException:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGTERM)
                try:
                    child.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    os.killpg(child.pid, signal.SIGKILL)
            raise
        if code:
            err.seek(0)
            raise RuntimeError(f'GPU stage exited {code}: {err.read()[-300:]}')


def cpu_ready(load, meminfo):
    memory = re.search(r'^MemAvailable:\s+(\d+) kB$', meminfo, re.M)
    if load > 64 or memory is None or int(memory[1]) < 31_250_000:
        raise Deferred('CPU load or memory outside admission limits')


@contextmanager
def admission(req, *, probe=False, remote_service=False):
    host, stage, gpu = req['host'], req['stage'], req['gpu']
    if stage in ('archived', 'separated'):
        archive_root(host)
    profile = host['profile']
    load = os.getloadavg()[0]
    if profile == 'cpu-service':
        cpu_ready(load, Path('/proc/meminfo').read_text())
        if gpu is not None:
            raise ValueError('CPU service profile cannot dispatch GPU work')
        prefix = [] if remote_service else service_args((*CPU_PROPERTIES, f'RuntimeMaxSec={TASK_TIMEOUT}'))
        count = req.get('parallel', 6)
        if type(count) is not int or count < 1:
            raise ValueError('parallel must be a positive integer')
        name = 'cpu'
    elif profile == 'gpu-workstation':
        if load > 80:
            raise Deferred('Workstation one-minute load above 80')
        prefix = ['muster-heavy', '--'] if gpu is None else []
        name, count = ('cpu' if gpu is None else f'gpu-{gpu}'), 1
    else:
        raise ValueError('Unknown host profile')
    locks = Path.home()/'.cache'/'rea-video-queue-locks'
    with slot(locks, name, count, probe=probe) as fd:
        if gpu is not None and stage != 'separated':
            raise ValueError('GPU profile is only valid for separation')
        yield prefix, fd, gpu_ready(gpu, host) if gpu is not None else None


def preflight(req):
    with admission(req, probe=True):
        return {'ready': True}


def hosted(req, *, remote_service=False):
    directory = Path(req['out']).parent
    for name in req['inputs']:
        validate(Path(req['inputs'][name]).parent)
    started = time.monotonic()
    with admission(req, remote_service=remote_service) as (prefix, fd, uuid):
        write(directory/'task.json', req)
        clock = directory/'time.txt'
        failure = directory/'failure.json'
        args = prefix + ['timeout', f'--kill-after={STOP_GRACE}s', f'{TASK_TIMEOUT}s', '/usr/bin/time', '-f', '%M', '-o', str(clock),
                         sys.executable, '-B', str(HERE), 'task', str(directory/'task.json')]
        if uuid is not None:
            gpu_command(args, fd, req['host'], uuid)
        else:
            command(args, pass_fds=(fd,), stdout=subprocess.DEVNULL)
        if failure.exists():
            return read(failure)
    output = directory/'out'
    write(directory/'manifest.json', files(output))
    if not read(directory/'manifest.json'):
        raise ValueError('Empty stage output')
    metrics = {'host': socket.gethostname(), 'wallSeconds': round(time.monotonic()-started, 3),
               'peakRssKiB': int(clock.read_text().strip())}
    write(directory/'metrics.json', metrics)
    sync_tree(directory/'out')
    sync_tree(directory)
    return metrics


def get_voice(separation):
    stems = read(separation/'stems.json')
    if not stems['hasAudio']:
        return None, None
    key = next(item['sha256'] for item in stems['files'] if item['file'] == 'vocals.flac')
    rel = read(separation/'stem-archive.json')['vocals.flac']
    if not re.fullmatch(r'stems/[a-f0-9]{64}/vocals\.flac', rel) or rel.split('/')[1] != key:
        raise ValueError('Invalid vocal archive receipt')
    return key, rel


def dispatch(req, config):
    stage = req['stage']
    if not re.fullmatch(r'[A-Za-z0-9_-]{11}', req['id']):
        raise ValueError('Invalid video ID')
    placement = config['placement']
    location = placement.get(stage, placement['default'])
    host = config['hosts'][location]
    remote = host.get('ssh')
    gpu = config.get('gpu') if stage == 'separated' else None
    req = {**req, 'host': host, 'gpu': gpu, 'parallel': config.get('parallel', 6)}
    if remote:
        blocked = remote_probe(host, 'preflight', {key: req[key] for key in ('stage', 'host', 'gpu', 'parallel')})
        if blocked is not None:
            return blocked
    voice = None
    if stage == 'asr':
        separated = Path(req['inputs']['separated']['directory'])
        validate(separated)
        key, rel = get_voice(separated/'out')
        if key:
            archive_host = config['hosts'][placement.get('separated', placement['default'])]
            if archive_host.get('ssh'):
                blocked = remote_probe(archive_host, 'archive-check', archive_host)
                if blocked is not None:
                    return blocked
                archive = absolute(archive_host['archiveRoot'])
            else:
                archive = archive_root(archive_host)
            voice = (archive_host.get('ssh'), archive/req['id']/rel, key)
    work_root = absolute(req['workRoot'])/'artifacts'/req['id']
    work_root.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix=stage+'-', dir=work_root))
    root = absolute(host['scratchRoot'])/req['id']/work.name if remote else work
    # Catch both typed worker replies and transport deferrals after staging starts.
    result = capture(lambda: attempt(req, config, work, root, voice))
    if result.get('kind') == 'deferred':
        cleanup = []
        if remote:
            # Only the generated attempt is disposable. Trash would retain its bytes.
            args = ssh_args(remote) + [shlex.join(['rm', '-rf', '--', str(root)])]
            error = capture(lambda: cleanup_remote(args))
            if error:
                cleanup.append(f"cleanup failed for {root}: {error['message']}")
        try:
            shutil.rmtree(work)
        except OSError as e:
            cleanup.append(f'local cleanup failed for {work}: {e}')
        if cleanup:
            return {**result, 'message': '; '.join([result['message'], *cleanup])}
    return result


def ssh_args(remote):
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._@-]*', remote):
        raise ValueError('Invalid SSH destination')
    return ['ssh', '-oBatchMode=yes', '-oConnectTimeout=8', remote]


def cleanup_remote(args):
    try:
        command(args, timeout=PREFLIGHT_TIMEOUT)
    except subprocess.TimeoutExpired as e:
        raise RuntimeError('Remote cleanup timed out') from e


def service_args(properties):
    return ['systemd-run', '--user', '--collect', '--wait', '--pipe', '--quiet',
            *(part for setting in properties for part in ('-p', setting))]


def worker_service(host, req):
    attempt_name = absolute(req['out']).parent.name
    if not re.fullmatch(r'[a-z-]+-[a-z0-9_]{8}', attempt_name):
        raise ValueError('Invalid remote attempt name')
    unit = f"rea-video-{req['id']}-{attempt_name}.service"
    # Keep detached GPU/CPU subprocesses and the slot holder in one killable cgroup.
    properties = (f'RuntimeMaxSec={WORKER_TIMEOUT + PREFLIGHT_TIMEOUT}', f'TimeoutStopSec={STOP_GRACE}',
                  'KillMode=control-group')
    if host['profile'] == 'cpu-service':
        properties += CPU_PROPERTIES
    return unit, service_args(properties) + ['--setenv=PATH', f'--unit={unit}']


def stop_remote_worker(ssh, unit):
    try:
        command(ssh + [shlex.join(['systemctl', '--user', 'stop', '--', unit])], timeout=PREFLIGHT_TIMEOUT,
                stdout=subprocess.DEVNULL)
    except (Deferred, OSError, RuntimeError, subprocess.TimeoutExpired):
        return 'could not verify remote stop; host-side service deadline still applies'
    return 'remote service stopped'


def remote_call(host, verb, req, *, timeout):
    driver = absolute(host['driver'])
    ssh = ssh_args(host['ssh'])
    unit, prefix = worker_service(host, req) if verb == 'remote-worker' else (None, [])
    args = ssh + [shlex.join(prefix + ['python3', '-B', str(driver), verb])]
    try:
        return json.loads(command(args, input=json.dumps(req), stdout=subprocess.PIPE, timeout=timeout))
    except subprocess.TimeoutExpired as e:
        if unit is None:
            raise Deferred(f'Remote {verb} timed out') from e
        detail = stop_remote_worker(ssh, unit)
        raise RuntimeError(f'Remote worker timed out; {detail}; attempt retained for diagnosis') from e


def remote_probe(host, verb, req):
    try:
        reply = remote_call(host, verb, req, timeout=PREFLIGHT_TIMEOUT)
    except (ValueError, KeyError, OSError, RuntimeError) as e:
        raise QueuePaused(f'Remote {verb} could not be verified: {e}') from e
    if (not isinstance(reply, dict) or type(reply.get('version')) is not int or
            reply['version'] != PREFLIGHT_VERSION):
        raise QueuePaused(f'Remote {verb} protocol mismatch; update controller and remote drivers together '
                          f'(expected version {PREFLIGHT_VERSION})')
    if reply == {'version': PREFLIGHT_VERSION, 'ready': True}:
        return None
    if reply.get('kind') == 'deferred' and isinstance(reply.get('message'), str):
        return {'kind': 'deferred', 'message': reply['message']}
    detail = reply.get('message', 'unexpected response')
    raise QueuePaused(f'Remote {verb} rejected: {detail}')


def archive_check(host):
    archive_root(host)
    return {'ready': True}


def mount_check(root):
    archive_mount(root)
    return {'ready': True}


def attempt(req, config, work, root, voice):
    stage, host = req['stage'], req['host']
    remote = host.get('ssh')
    ssh = ssh_args(remote) if remote else None
    if remote:
        command(ssh + [shlex.join(['mkdir', '-m', '700', '-p', '--', str(root)])])
    inputs = {}
    for name in DEPS[stage]:
        receipt = Path(req['inputs'][name]['directory'])
        validate(receipt)
        if remote:
            target = root/'inputs'/name
            command(ssh + [shlex.join(['mkdir', '-m', '700', '-p', '--', str(target)])])
            rsync(str(receipt/'out'), f'{remote}:{target}/')
            rsync(receipt/'manifest.json', f'{remote}:{target}/')
            inputs[name] = str(target/'out')
        else:
            inputs[name] = str(receipt/'out')
    source = absolute(req['source'])
    if stage in SOURCE and (source.is_symlink() or not source.is_file()):
        raise ValueError('Source must be an already downloaded regular file')
    source_expected = None
    if stage in SOURCE and remote:
        if stage == 'fetched':
            source_expected = sha(source)
        rsync(source, f'{remote}:{root}/{source.name}')
        source = root/source.name
    request = {**req, 'source': str(source), 'inputs': inputs,
               'source_expected': source_expected, 'out': str(root/'out')}
    if voice is not None:
        archive_ssh, local_voice, key = voice
        if archive_ssh:
            target = work/'voice.flac'
            rsync(f'{archive_ssh}:{local_voice}', target)
            if sha(target) != key:
                raise ValueError('Vocal FLAC failed SHA-256 on arrival')
            local_voice = target
        request['voice'] = str(local_voice)
        request['voice_sha256'] = key
        if remote:
            rsync(local_voice, f'{remote}:{root}/voice.flac')
            request['voice'] = str(root/'voice.flac')
    if stage == 'measures' and config.get('reviewRoot'):
        review = absolute(config['reviewRoot'])/f"{req['id']}.json"
        if review.is_file():
            request['review'] = read(review)
    if remote:
        metrics = remote_call(host, 'remote-worker', request, timeout=WORKER_TIMEOUT)
        if 'kind' in metrics:
            return metrics
        rsync(f'{remote}:{root}/out', str(work)+'/')
        rsync(f'{remote}:{root}/manifest.json', str(work)+'/')
        rsync(f'{remote}:{root}/metrics.json', str(work)+'/')
        validate(work)
        sync_tree(work)
        # Local readback is verified; the remote attempt contained no unique files.
        command(ssh + [shlex.join(['gio', 'trash', str(root)])])
    else:
        metrics = hosted(request)
        if 'kind' in metrics:
            return metrics
        validate(work)
    if (work/'voice.flac').exists():
        command(['gio', 'trash', work/'voice.flac'])
    return {**metrics, 'directory': str(work)}


def capture(fn):
    try:
        return fn()
    except Deferred as e:
        return {'kind': 'deferred', 'message': str(e)}
    except QueuePaused as e:
        return {'kind': 'paused', 'message': str(e)}
    except (KeyError, ValueError) as e:
        return {'kind': 'invalid', 'message': str(e)}
    except OSError as e:
        return {'kind': 'deferred' if e.errno == errno.EHOSTDOWN else 'retryable', 'message': str(e)}
    except RuntimeError as e:
        return {'kind': 'retryable', 'message': str(e)}


def main():
    os.umask(0o077)
    if sys.argv[1] == 'mount-check':
        print(json.dumps(capture(lambda: mount_check(absolute(sys.argv[2])))))
    elif sys.argv[1] == 'task':
        req = read(Path(sys.argv[2]))
        failure = capture(lambda: task(req))
        if failure:
            write(Path(req['out']).parent/'failure.json', failure)
    else:
        req = json.load(sys.stdin)
        if sys.argv[1] == 'preflight':
            result = {'version': PREFLIGHT_VERSION, **capture(lambda: preflight(req))}
        elif sys.argv[1] == 'archive-check':
            result = {'version': PREFLIGHT_VERSION, **capture(lambda: archive_check(req))}
        elif sys.argv[1] == 'remote-worker':
            result = capture(lambda: hosted(req, remote_service=True))
        else:
            result = capture(lambda: dispatch(req, read(Path(sys.argv[1]))))
        print(json.dumps(result))


if __name__ == '__main__':
    main()
