"""Convert local time traces to motion, prosody and non-topical language descriptors."""

import itertools
import re
import unicodedata

import numpy as np
from scipy.ndimage import binary_closing
from vision import FACENAMES, POSENAMES


def segments(active):
    return np.flatnonzero(np.diff(np.r_[False, active, False])).reshape(-1, 2)


def mid(x):
    return float(np.median(x)) if len(x) else np.nan


def shift(x, t, duration):
    return mid(x[t >= duration * 0.60]) - mid(x[t <= duration * 0.40])


def span(x):
    return float(np.diff(np.quantile(x, [0.1, 0.9]))[0]) if len(x) >= 4 else np.nan


def words(text):
    s = unicodedata.normalize("NFD", text.lower())
    return re.findall(r"[^\W_]+", "".join(x for x in s if not unicodedata.combining(x)))


def language(text, d):
    toks = words(text)
    n = len(toks)
    repeated = sum(a == b for a, b in itertools.pairwise(toks))
    fillers = sum(
        bool(re.fullmatch(r"uh+|um+|hmm+|eh+|em+|ee+|anu|εε+|εμ+|χμ+|μμ+", w))
        for w in toks
    )
    hedges = sum(
        w
        in {
            "maybe",
            "probably",
            "perhaps",
            "mungkin",
            "kayaknya",
            "sepertinya",
            "ισως",
            "μαλλον",
            "πιθανον",
        }
        for w in toks
    )
    s = " " + " ".join(toks) + " "
    repairs = sum(
        s.count(" " + phr + " ")
        for phr in (
            "i mean",
            "let me rephrase",
            "correction",
            "i meant",
            "rather",
            "maksud saya",
            "maksudnya",
            "ralat",
            "εννοω",
            "διορθωση",
            "ηθελα να πω",
            "για την ακριβεια",
        )
    )
    lang = {
        "rate": n / d,
        "adjacent_repeat": repeated / max(n, 1),
        "filler": fillers / max(n, 1),
        "hedge": hedges / max(n, 1),
        "repair": repairs / max(n, 1),
    }
    return (lang if n else {k: np.nan for k in lang}), n


def acoustics(a):
    d = a["duration"]
    step = a["step"]
    hz = np.array(a["pitch"], float)
    db = np.array(a["level"], float)
    times = np.arange(len(db)) * step
    mask = hz > 0
    st = 12 * np.log2(hz[mask] / 100)
    # Bridge dropouts shorter than 0.16 s. Ignore leading and trailing silence when counting breaks.
    speech = binary_closing(mask, structure=np.ones(8, dtype=bool))
    run = segments(speech)
    gap = np.array([], dtype=float)
    if len(run):
        gap = (run[1:, 0] - run[:-1, 1]) * step
        gap = gap[gap >= 0.24]
    pitchok = len(st) >= 8
    voice = {
        "pitch": mid(st) if pitchok else np.nan,
        "pitch_span": span(st) if pitchok else np.nan,
        "pitch_shift": shift(st, times[mask], d) if pitchok else np.nan,
        "loudness_span": span(db[mask]),
        "loudness_shift": shift(db[mask], times[mask], d),
        "voiced_fraction": mask.mean(),
        "leading_unvoiced": (run[0, 0] * step / d) if len(run) else np.nan,
        "breaks_per_sec": len(gap) / d,
        "longest_break": gap.max(initial=0) / d,
        "break_fraction": gap.sum() / d,
        "voicing_shift": mask[times >= d * 0.6].mean() - mask[times <= d * 0.4].mean(),
    }
    return voice, speech


def series(t, v, key, block, d, features, speech=None):
    good = np.isfinite(v)
    gap = np.diff(t)
    valid = (
        good[:-1] & good[1:] & (gap > 0) & (gap < (0.6 if block == "posture" else 0.16))
    )
    if key in ["roll", "shoulderRoll"]:
        valid &= abs(np.diff(v)) < np.pi / 2
        v = v.copy()
        v[good] = np.unwrap(v[good])
    vals = v[good]
    speed = abs(np.diff(v)[valid]) / gap[valid]
    # Robust dispersion and signed early-to-late movement, avoiding levels of fixed anatomy.
    features[key + "_span"] = span(vals)
    if key in ["brow", "mouth", "yaw", "nod", "roll", "lean", "shoulderRoll"]:
        features[key + "_speed"] = mid(speed)
    if key in ["mouth", "brow", "yaw", "nod", "smile"]:
        features[key + "_shift"] = shift(vals, t[good], d)
    if key in ["brow", "mouth", "nod"] and speech is not None:
        voicing = speech[np.clip((t[1:][valid] / 0.02).astype(int), 0, len(speech) - 1)]
        features[key + "_speech_motion"] = (
            mid(speed[voicing]) - mid(speed[~voicing])
            if min(voicing.sum(), (~voicing).sum()) >= 3
            else np.nan
        )


def blinks(times, aperture):
    good = np.isfinite(aperture)
    if good.sum() < 8:
        return {"blink_rate": np.nan, "blink_duration": np.nan}
    base = np.quantile(aperture[good], 0.8)
    # Count only closed runs bracketed by open readings with no tracking gap.
    closed = good & (aperture < 0.60 * base)
    lengths = []
    for i, j in segments(closed):
        if i == 0 or j >= len(good) or not good[i - 1] or not good[j]:
            continue
        if np.diff(times[i - 1 : j + 1]).max() > 0.15:
            continue
        seconds = times[j] - times[i]
        if 0.05 <= seconds <= 0.55:
            lengths.append(seconds)
    valid_seconds = good.sum() * mid(np.diff(times))
    return {
        "blink_rate": len(lengths) / max(0.1, valid_seconds),
        "blink_duration": mid(lengths) if lengths else 0.0,
    }


def visual(path, speech, d):
    with np.load(path) as raw:
        t = raw["ft"]
        pt = raw["pt"]
        face = raw["face"]
        pose = raw["pose"]
        assert abs(float(raw["dur"]) - d) < max(0.5, 0.08 * d), (
            "Visual/audio duration discrepancy"
        )
    fg = np.isfinite(face).all(axis=1)
    pg = np.isfinite(pose).all(axis=1)
    if fg.sum() < 8:
        face[:] = np.nan
    if pg.sum() < 3:
        pose[:] = np.nan
    features = {"eyes": blinks(t, face[:, 0]), "face": {}, "head": {}, "posture": {}}
    for k, v in zip(FACENAMES, face.T):
        typ = (
            "eyes"
            if k.startswith("eye")
            else "head"
            if k in ["yaw", "nod", "roll"]
            else "face"
        )
        series(t, v, k, typ, d, features[typ], speech)
    for k, v in zip(POSENAMES, pose.T):
        series(pt, v, k, "posture", d, features["posture"])
    return features, {
        "face": int(fg.sum()),
        "pose": int(pg.sum()),
        "samples": len(t),
        "pose_samples": len(pt),
    }
