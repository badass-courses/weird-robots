"""File-only kernels for the pinned rea-video API. No network source resolution."""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys


def read(path):
    return json.loads(path.read_text())


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + '\n')


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def probe(path):
    from rea_video.media import video_info
    return video_info(path)


def separate(source, out, gpu, soundtrack):
    from rea_video import effects, stems
    if gpu:
        import onnxruntime as ort
        ort.preload_dlls(directory='')

        def session():
            options = ort.SessionOptions()
            options.intra_op_num_threads = 2
            model = str(stems.ensure_model())
            result = ort.InferenceSession(model, sess_options=options, providers=[
                ('CUDAExecutionProvider', {'device_id': '0', 'arena_extend_strategy': 'kSameAsRequested',
                                           'gpu_mem_limit': str(3 * 1024**3)}), 'CPUExecutionProvider'])
            if result.get_providers()[0] != 'CUDAExecutionProvider':
                raise RuntimeError('CUDA provider unavailable; refusing silent CPU fallback')
            result.disable_fallback()
            return result

        stems._session = session
    if not soundtrack:
        effects.extract_effects = lambda *_: {'ok': False, 'reason': 'disabled'}
    if not probe(source).has_audio:
        write(out/'stems.json', {'hasAudio': False, 'files': []})
        return
    info = stems.extract_stems(source, out.parent/'scratch')
    if not info.get('ok') or (soundtrack and not info.get('effects')):
        raise RuntimeError(info.get('reason', 'requested soundtrack effects unavailable'))
    files = []
    for role in ('original', 'vocals', 'music', 'effects'):
        if role not in info:
            continue
        target = out.parent/'scratch'/f'{role}.flac'
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', info[role], '-c:a', 'flac', target], check=True)
        files.append({'file': target.name, 'sha256': sha(target)})
    write(out/'stems.json', {'hasAudio': True, 'files': files, 'backend': 'cuda' if gpu else 'cpu',
                             'soundtrack': soundtrack})


def shots(source, out, video):
    from rea_video import pipeline, layers
    # Detailed compositing-layer dumps aren't inputs to this queue's package or measures.
    layers.scene_frames = lambda *_a, **_kw: {'scenes': []}
    work = out.parent/'scratch'/'decompose'
    b = pipeline.decompose(source, work, use_vlm=False, whole_vlm=False, ocr=False,
                           workers=8, platform_meta={'id': video}, stems=False, memory=False,
                           packaging=False, asr=False, lang='en', speakers=False, survey=False, moments=False)
    b.pop('layer_scenes', None)
    b['source']['path'] = source.name
    if not b['shots']:
        raise RuntimeError('shot pass emitted no shots')
    write(out/'breakdown.json', b)
    # Keep no sampled frames by default. The native package is generated from the shot records.


def asr(separated, voice, out):
    from rea_video import speech
    info = read(separated/'stems.json')
    heard = (dict(speech.transcribe(voice or separated/'vocals.flac', language='auto'), source='vocals_stem')
             if info['hasAudio'] else {'ok': True, 'source': 'no_audio', 'lines': []})
    if not heard['ok']:
        raise RuntimeError(heard['reason'])
    write(out/'speech.json', heard)


RULES = {
    'ask-the-audience-mid-build': r'\b(?:let me know|tell me)\b.{0,50}\b(?:comments?|what you think)\b',
    'answer-the-comments-on-camera': r'\b(?:someone|viewer|commenter|you guys)\b.{0,50}\b(?:suggested|commented|recommended)\b',
    'numbered-series': r'\b(?:part|episode)\s+(?:[2-9]|two|three|four|five)\b',
}


def excerpt(line):
    # Match a substring of the ASR output, preserving spaces and punctuation.
    words = list(re.finditer(r'\S+', line['text']))
    return {'seconds': line['start'], 'quote': line['text'][:words[24].end()] if len(words) > 25 else line['text'],
            'transcription': 'local ASR, unreviewed'}


def measures(video, b, speech):
    lengths = sorted(s['end'] - s['start'] for s in b['shots'])
    duration = b['source']['duration']

    def percentile(p):
        i = (len(lengths) - 1) * p
        lower = int(i)
        return round(lengths[lower] + (i - lower) * (lengths[min(lower + 1, len(lengths)-1)] - lengths[lower]), 3)

    # The detector's live_action label can't distinguish shop work from talking heads.
    # Preserve honest abstentions and extract review leads, not invented visual claims.
    leads = [excerpt(line) for line in speech['lines'] if line['start'] <= 60 and re.search(
        r"\b(?:today|i(?:'m| am) going to|we(?:'re| are) going to|by the end|the goal)\b", line['text'], re.I)]
    return {
        'video_id': video, 'source': {'id': video, 'duration_seconds': duration},
        'first_stake_or_promise': {'status': 'needs_review', 'candidates': leads[:5]},
        'build_fraction': {'status': 'needs_review', 'reason': 'Build vs explanation requires visual review.'},
        'failures_and_recoveries': {'status': 'needs_review', 'reason': 'Speech alone does not verify a recovery.'},
        'lesson_stated_or_carried': {'status': 'needs_review'},
        'pacing': {'status': 'detected', 'shot_count': len(lengths), 'cuts_per_minute': round(60 * (len(lengths)-1)/duration, 3),
                   'median_shot_seconds': percentile(.5), 'p90_shot_seconds': percentile(.9), 'interval_seconds': [0, duration]},
        'ending_payoff': {'status': 'needs_review', 'interval_seconds': [max(0, duration-60), duration]},
    }


def tags(speech):
    return [{'pattern': pattern, 'status': 'candidate', **excerpt(line)}
            for pattern, rule in RULES.items()
            for line in speech['lines'] if re.search(rule, line['text'], re.I)]


def validate_evidence(evidence, duration, lines):
    lo, hi = evidence['interval_seconds']
    if not all(type(t) in (int, float) and math.isfinite(t) for t in (lo, hi)) or not 0 <= lo <= hi <= duration:
        raise ValueError('Evidence interval must lie within the video')
    if 'quote' in evidence:
        if not (0 < len(evidence['quote'].split()) <= 25 and any(
                abs(lo - line['start']) < .001 and evidence['quote'] in line['text'] for line in lines)):
            raise ValueError('Review quote must be verbatim at its ASR timestamp and at most 25 words')


def reviewed(review, video, source, report, speech):
    if review['video_id'] != video or review['source_sha256'] != source['sha256']:
        raise ValueError('Review belongs to a different video or source version')
    duration = report['source']['duration_seconds']
    lines = speech['lines']
    for key, field in review.get('measures', {}).items():
        if key not in report or report[key]['status'] != 'needs_review' or not field['evidence']:
            raise ValueError(f'Field {key} is not an editable measure with evidence')
        for evidence in field['evidence']:
            validate_evidence(evidence, duration, lines)
        value = field['value']
        if key == 'build_fraction':
            if set(value) != {'hands_on_build', 'explanation', 'other'} or not all(
                type(v) in (int, float) and 0 <= v <= 1 for v in value.values()
            ) or not math.isclose(sum(value.values()), 1, abs_tol=.001):
                raise ValueError('Reviewed build fractions must sum to 1')
        if key == 'lesson_stated_or_carried' and value not in ('stated', 'carried', 'both'):
            raise ValueError('Unknown lesson measure')
        if key == 'first_stake_or_promise' and not any('quote' in e for e in field['evidence']):
            raise ValueError('The reviewed first stake needs a timestamped ASR quote')
        report[key] = {'value': value, 'evidence': field['evidence'], 'status': 'reviewed'}
    found = []
    for row in review.get('tags', []):
        if not re.fullmatch(r'[a-z][a-z0-9-]{1,63}', row['pattern']) or not row['evidence']:
            raise ValueError('Review tag must have a pattern slug and evidence')
        for evidence in row['evidence']:
            validate_evidence(evidence, duration, lines)
        found.append({'pattern': row['pattern'], 'evidence': row['evidence'], 'status': 'reviewed'})
    return found


def checked(b, speech, measures_path, tags_path, out):
    from rea_video import videomd
    from rea_video.i18n import set_lang
    import shutil
    set_lang('en')
    b['speech'] = speech
    for record in b['shots']:
        record['assets'] = {'sheet': '_DISCARDED_SHEET_'}
    videomd.write(b, out)
    for shot in (out/'video'/'shots').glob('*.md'):
        shot.write_text(''.join('frames: {}\n' if line == 'frames:\n' else line
                                for line in shot.read_text().splitlines(keepends=True) if '_DISCARDED_SHEET_' not in line))
    errors = videomd.check(out)
    if errors:
        raise RuntimeError(f'VIDEO.md check failed: {errors}')
    lines = speech['lines']
    candidates = [tag for tag in read(tags_path) if tag['status'] == 'candidate']
    candidates.extend(read(measures_path)['first_stake_or_promise'].get('candidates', []))
    for sample in candidates:
        if not (0 < len(sample['quote'].split()) <= 25 and any(
            sample['seconds'] == line['start'] and sample['quote'] in line['text'] for line in lines)):
            raise ValueError('Excerpt is not a timestamped ASR substring of at most 25 words')
    shutil.copyfile(measures_path, out/'measures.json')
    shutil.copyfile(tags_path, out/'tags.json')
    (out/'videomd.check.txt').write_text('PASS: rea-video videomd.check; measures and tags JSON parse; excerpts match ASR.\n')


def main(req):
    from rea_video.util import setup_logging
    setup_logging(False)
    stage, video = req['stage'], req['id']
    out = Path(req['out'])
    out.mkdir()
    source = Path(req['source'])
    ins = {name: Path(path) for name, path in req['inputs'].items()}
    if stage == 'fetched':
        info = probe(source)
        write(out/'source.json', {'sha256': sha(source), 'duration': info.duration})
    elif stage == 'separated':
        separate(source, out, req['gpu'], req['soundtrack'])
    elif stage == 'shots':
        shots(source, out, video)
    elif stage == 'asr':
        asr(ins['separated'], req.get('voice'), out)
    elif stage == 'measures':
        b = read(ins['shots']/'breakdown.json')
        speech = read(ins['asr']/'speech.json')
        report = measures(video, b, speech)
        edits = reviewed(req['review'], video, read(ins['fetched']/'source.json'), report, speech) if 'review' in req else []
        write(out/'measures.json', report)
        write(out/'reviewed-tags.json', edits)
    elif stage == 'tags':
        edits = read(ins['measures']/'reviewed-tags.json')
        write(out/'tags.json', edits + tags(read(ins['asr']/'speech.json')))
    elif stage == 'checked':
        checked(read(ins['shots']/'breakdown.json'), read(ins['asr']/'speech.json'),
                ins['measures']/'measures.json', ins['tags']/'tags.json', out)
    else:
        raise ValueError(f'Unsupported kernel {stage}')


if __name__ == '__main__':
    os.umask(0o077)
    main(json.loads(Path(sys.argv[1]).read_text()))
