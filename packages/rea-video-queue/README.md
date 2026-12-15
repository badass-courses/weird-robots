# Private rea-video queue

A Linux operator CLI for already-staged video files. This is a separate workspace package so CI checks its contracts and lifecycle without adding a worker, a dependency, or a route to the website. It cannot download source videos or publish to the site. The only publication stage installs a private directory.

## Setup

Use Node 24 with `node:sqlite` and `process.execve`, pnpm, Python 3.12, `flock`, GNU `timeout` and `time`, `ffmpeg`/`ffprobe`, `rsync`, and `gio`. Every remote worker needs a reachable systemd user manager for its per-attempt service. The controller DB and its `artifacts/` directory must be on a private local filesystem; do not move one without the other. Mount the private CIFS archive on the archive worker. Neither the controller nor the site needs archive credentials.

On every compute host, install rea-video at `fc69e194bdb4da91f72420c58debbc38eee647f5` into its own venv (clone the public upstream and check out that revision):

```sh
uv venv --python 3.12
uv pip install '.[asr]' 'videomd==1.2.0' 'sherpa-onnx==2.0.3'
```

On the workstation, install CUDA ONNX Runtime into a separate target so it doesn't replace the CPU wheel in the venv. The worker supplies this target only to the separation task. Confirm the host driver supports the CUDA runtime before using the target.

```sh
uv pip install --target /absolute/private/ort-cuda 'onnxruntime-gpu[cuda,cudnn]==1.32.0'
pnpm --filter @rat-stack/capability build
```

The pinned package may fetch hash-verified model weights on first use. For an offline worker, preseed `modelRoot` before running; never give the worker YouTube credentials. The stage code imports the pinned detector, speech recognizer and stem tools; it does not patch the installed tree. Update the pin only after testing native output and the separation adapter.

## Private config and commands

Set `REA_QUEUE_CONFIG` to a JSON file **outside the repo**. Example field values are placeholders:

```json
{
  "queueRoot": "/absolute/private/queue",
  "sourceRoot": "/absolute/private/downloads",
  "reviewRoot": "/absolute/private/reviews",
  "parallel": 1,
  "gpu": 3,
  "placement": { "default": "local" },
  "hosts": {
    "local": {
      "profile": "gpu-workstation",
      "python": "/absolute/private/rea-video/.venv/bin/python",
      "modelRoot": "/absolute/private/models",
      "cudaPackages": "/absolute/private/ort-cuda",
      "gpuWindowFile": "/run/operator-gpu-window",
      "gpuServingUnit": "model-serving.service",
      "archiveRoot": "/absolute/private/cifs-mount",
      "publishRoot": "/absolute/private/packages"
    }
  }
}
```

`reviewRoot` is optional. `gpu: null` uses CPU separation. For CUDA, configure `gpuWindowFile` and the exact live **system** `gpuServingUnit`. An active window defers GPU work. The worker projects only the numeric Unix timestamp `endsAt` from the flag JSON. `endsAt <= now` is expired; a present invalid or unreadable flag defers work. The worker never keeps the ownership token, logs flag contents, or writes the flag. An inactive or unreadable serving unit also defers work: a bench lease can stop serving before it claims a card. The worker only runs `systemctl is-active`; it never claims GPUs or starts or stops the service. Confirm the unit and flag path with the workstation owner. Honor lease notices before the live signals change.

For a split placement, set `placement` to `{"default":"cpu","archived":"gpu","separated":"gpu"}`. Set `hosts.cpu.profile` to `cpu-service`. `parallel` defaults to 6. Raise it above 6 only while measured load and available memory leave headroom; it controls controller concurrency and the CPU service's locked slot count. Set `run --max` at least as high as `parallel` to make that many rows eligible for a tick. Set `hosts.gpu.profile` to `gpu-workstation` and add `ssh` (an already-authorized destination), `driver` (the absolute path to this package's `worker/dispatch.py` from the same checkout revision), and `scratchRoot` (absolute private worker scratch). Use a private local CPU `publishRoot`. The controller initiates all transfers. CPU hosts don't need the archive mount. The source is staged to the archive/separation worker with rsync and checked against the `fetched` hash, and ASR pulls only the archived vocal FLAC. The controller checks stage manifests after every remote return. No service or timer is installed by this package.

```sh
queue() { node packages/rea-video-queue/src/cli.ts "$@"; }
queue enqueue VIDEO_ID_01 VIDEO_ID_02
queue run --max 2
queue status
queue retry VIDEO_ID_01
queue drop VIDEO_ID_01
# If the operator provides a file with one pre-fetched ID per line:
xargs -r -n 50 node packages/rea-video-queue/src/cli.ts enqueue < /absolute/private/fetched-ids.txt
```

`enqueue` is idempotent by ID. The source must be `<sourceRoot>/<id>/<id>.mp4`; the worker never moves downloader-owned inputs. `--soundtrack` opts newly enqueued IDs into the optional CPU BandIt effects/music rewrite inside separation. It is off by default and not needed for measures. `run` takes up to 100 eligible rows by default, emits JSON, and exits nonzero on terminal failures (an already-held controller lock exits 75). `status` shows the next stage, stage attempts, typed last error and receipt per checkpoint. `retry` clears a failed/deferred row's budget, without rewinding earlier checkpoints. `drop` only forgets the DB row; it does not delete archives, original inputs or packages. Re-enqueue does not reuse a dropped row's attempts.

## Checkpoints, admission and retention

Each video actor enters its named SQLite checkpoint, invokes one stage effect, then records a receipt and advances. The checkpoint is the last completed stage, not the process's volatile XState snapshot. After a kill, the operator invokes `run` again. The kernel releases the controller lock, and SQLite recovers the interrupted row without changing earlier receipts. If an orphan task still runs, its host slot remains occupied and its attempt directory cannot satisfy a later actor's checkpoint. The task is bounded at 30 minutes. A kind `deferred` (capacity, GPU window or unavailable archive) does not spend the three-attempt retry budget. The next tick can claim the stage after 1, 2, 4, 8, 16, then 30 minutes per deferral. The 48th deferral, or the first deferral at least 24 hours into an uninterrupted series on that stage, marks the row `failed` with `deferred too long: <message>`. A gap of more than an hour between deferrals restarts the clock but keeps the count. A gate that stays closed for about 21.5 hours of on-time retries can hit the count cap first. A successful stage or explicit `retry` clears the deferral count and clock. The operator owns any recurring `run` schedule.

Upgrade the controller and every remote driver together before resuming a split queue. If a driver returns an incompatible or rejected preflight reply, `run` stops scheduling rows and exits nonzero with `Queue paused`, without charging the rejected claim. Fix the driver or configuration before restarting. SQLite adds the deferral budget in place. Existing deferred rows keep their checkpoints and next eligible time. The first deferral after the upgrade starts their new budget. Use `status` to inspect the rows and resume with the same `REA_QUEUE_CONFIG` and `run --max` settings. No `retry` is needed for legacy deferred rows.

- CPU service: `parallel` locked slots (six by default), with `systemd-run --user --collect` accounting (`Nice=10`, `CPUWeight=20`, `MemoryMax=32G`, `IOWeight=20`). Admission defers above 64 one-minute load or below 32 GB `MemAvailable` (31,250,000 kernel kB). These gates avoid adding work during CPU or memory pressure. Point queue and worker scratch at the operator's designated private scratch location.
- Workstation: one CPU slot via `muster-heavy`, load at most 80. CUDA requires PCI order and explicit selection of physical 2 or 3. One job per card is deliberately stricter than a two-job cap. The CUDA arena uses `kSameAsRequested` with a 3 GiB model-sized allocator cap (not a total-device quota). Admission checks free memory, leaves at least 4 GiB outside that cap on card 3, and refuses foreign compute. During separation it also checks the live stop-file and serving signals or a new foreign process. A stop or lease defers the attempt without spending its retry budget. Never use cards 0 or 1.
- Remote preflight checks admission before creating an attempt directory or transferring files. The worker checks again at execution because load, slots, mounts and leases can change during transfer. A real worker retries slot acquisition for up to two seconds so a brief preflight lock does not cause a deferral. Archive access wakes the automount before requiring CIFS at that exact mountpoint. The archive check has a 15-second deadline, and remote preflight has a 45-second deadline. The controller gives a remote worker five minutes beyond the task and its stop grace for admission and artifact verification. On timeout it stops the named attempt service, including detached children. If SSH cannot verify the stop, the service's own deadline still applies. A late deferral removes the current local and remote attempt, including any local vocal copy. The queue keeps the failure reason and reports any cleanup failure. Other failures still retain their attempt for diagnosis.
- Archive uses immutable content-addressed filenames under the video ID and checks SHA-256 after rsync. A mismatched pre-existing file is not overwritten. Stage outputs and the checked text package have their own manifests. The publish stage checks the copy and renames it into a content-addressed private directory.
- Derived WAV/FLAC scratch is trashed only after the archive readback passes. Transferred vocal copies and remote staging are trashed after their outputs are checked; incomplete attempts can remain for diagnosis. Use the approved janitor or reversible trash for abandoned attempt directories, never delete a directory named in a committed receipt. Keep the controller and site artifact paths separate. Stage peak RSS is GNU time's maximum child RSS on the execution host, not combined cgroup peak. Stage wall excludes controller-side rsync and queue wait.

## Research status

The private package contains native `VIDEO.md` and `video/`, `measures.json`, `tags.json`, and `videomd.check.txt`. Nothing here auto-assigns visual meaning to detector labels or turns a viewer suggestion into a claim of implementation. Pacing is computed; speech can suggest opening stakes and candidate tags. The other fields retain `needs_review` where the tool lacks evidence. In particular, an empty tag list is not proof that a pattern is absent. `checked` means package validity, not that research is ready for the site.

Optional `<reviewRoot>/<id>.json` is read when the measures stage starts. It must bind `video_id` and `source_sha256`, and can carry `measures` (`field: {value, evidence: [...]}`) and `tags` (`[{pattern, evidence: [...]}]`). Each evidence item has `interval_seconds: [start, end]` and can have a verbatim `quote` of at most 25 words at the ASR line start. Timeline and quote validation doesn't replace human confirmation of the claim. Adding an annotation after the measures checkpoint does not change existing receipts. Publish only explicitly reviewed evidence through the separate site workflow; keep full transcripts and packages private.
