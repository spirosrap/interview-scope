"""Interview Scope's local, frozen ranking models. No training on user clips."""

import json
import os
import sys
from pathlib import Path

import numpy as np
from scipy.special import logit, softmax

ROOT = Path(__file__).resolve().parent
DATA = ROOT / ".local"
PARAMS = DATA / "speech-model" / "params.npz"
DEFAULT = "v7_size"
sys.path[:0] = [
    str(ROOT.parent / "interview-scope-research"),
    str(ROOT / "workers"),
]
import evaluate as v
import v6
import v7
import within
from features import acoustics, language
from within import require


def logits(params, rows, refs, method):
    if method == "v7_size":
        # The length-only fit never sees the voice, wording or reference key.
        x = v6.design(rows, refs, ())[0]
        return params[method].predict(params["blocks"][-1].predict(x))
    if method == "v7":
        return params[method].predict(
            v7.margins(rows, refs, v.SPEECH, params["blocks"])
        )
    require(method == "v5", "Unknown method")
    shared = (
        np.column_stack([within.enrollment(rows, refs, ch) for ch in v.SPEECH])
        @ params["coef"]
    )
    voice, lang = np.split(params["scale"], [len(v.FIELDS["voice"].split())])
    personal = np.mean(
        [
            within.personal_contributions(rows, refs, ch, scale)
            for ch, scale in zip(v.SPEECH, (voice, lang), strict=True)
        ],
        axis=0,
    )
    mapping = params["mapping"]
    return mapping[0] + np.arcsinh(np.column_stack([shared, personal])) @ mapping[1:]


def load(path=PARAMS):
    # Numeric arrays only. Restore the frozen predictors without executing
    # pickles, fitting on startup or reading any labelled tables at runtime.
    with np.load(path, allow_pickle=False) as src:
        data = dict(src)

    def take(key, shape):
        a = data[key]
        require(a.shape == shape and np.isfinite(a).all(), "Bad parameters")
        return a

    params = {
        k: take(k, (n,)) for k, n in [("coef", 16), ("scale", 16), ("mapping", 3)]
    }
    params["blocks"] = []
    for i, n in enumerate((11, 5, 4)):
        block = v6.Block.__new__(v6.Block)
        block.cols = np.arange(n)
        block.center = take(f"{i}_center", (n,))
        block.scale = take(f"{i}_scale", (n,))
        block.train = take(f"{i}_train", (1176, n))
        block.alpha = take(f"{i}_alpha", (2, 1176))
        block.width = float(take(f"{i}_width", ()))
        require(block.width > 0 and np.all(block.scale > 0), "Bad scale")
        params["blocks"].append(block)
    for name, n in (("v7_size", 2), ("v7", 8)):
        rank = v7.Rank.__new__(v7.Rank)
        rank.mean = take(f"{name}_mean", (n,))
        rank.scale = take(f"{name}_scale", (n,))
        rank.weights = take(f"{name}_weights", (n,))
        require(np.all(rank.scale > 0), "Bad rank scale")
        params[name] = rank
    return params


def prepare():
    """Rebuild the original fits and check both external tests, without tuning."""
    import calibrate
    import compare_v8 as study

    train, base, _ = v.controlled(
        json.loads((DATA / "v2/bench/ctl.json").read_text()), False
    )
    require((len(train), len(base)) == (1176, 196), "Unexpected training data")
    scale, coef = within.fit_paired(
        np.column_stack([within.enrollment(train, base, ch) for ch in v.SPEECH]),
        within.pair_indices(train),
    )
    # V5's affine mapping from two transformed features to log odds.
    maps = calibrate.fit_maps(train, base, v.SPEECH, 1)
    basis = np.zeros((3, 4))
    basis[1, 0] = basis[2, 1] = np.sinh(1)
    mapping = logit(maps(basis)["personalized"])
    mapping[1:] -= mapping[0]
    arrays = {"scale": scale, "coef": coef, "mapping": mapping}
    fitted = v7.Formula(train, base, v.SPEECH)
    for i, block in enumerate(fitted.blocks):
        np.testing.assert_array_equal(block.cols, np.arange((11, 5, 4)[i]))
        for k in ("center", "scale", "train", "alpha", "width"):
            arrays[f"{i}_{k}"] = getattr(block, k)
    for name in ("v7_size", "v7"):
        for k in ("mean", "scale", "weights"):
            arrays[f"{name}_{k}"] = getattr(fitted.ranks[name], k)
    PARAMS.parent.mkdir(parents=True, exist_ok=True)
    temp = PARAMS.with_suffix(".tmp")
    with temp.open("wb") as f:
        np.savez_compressed(f, **arrays)
    params = load(temp)
    original = study.baseline(DATA)
    for name in ("development", "en", "pt"):
        history = name == "development"
        records = (
            study.historical(DATA)
            if history
            else json.loads((DATA / "v8" / (name + ".json")).read_text())
        )
        rows, refs = study.allocate(records, not history)
        blind = [{k: r[k] for k in ("round", "group", "x")} for r in rows]
        expected = original(blind, refs, "later")
        for method in ("v7_size", "v7", "v5"):
            result = logits(params, blind, refs, method)
            np.testing.assert_allclose(result, expected[method], rtol=0, atol=1e-10)
            print(name, method, len(result) // 3, "rounds matched the frozen formula")
        # Test the actual one-speaker, six-window application path too.
        for j in range(0, len(rows), 3):
            r = refs[rows[j]["group"]]
            key = next(i for i, a in enumerate(r) if a["y"] == 1)
            six = [{"x": a["x"]} for a in r + blind[j : j + 3]]
            scores = scenarios(params, six, list(range(6)))[0]["shares"]
            for method, choices in scores.items():
                index = 0 if method == "v7_size" else key
                np.testing.assert_allclose(
                    choices[index],
                    softmax(expected[method][j : j + 3]),
                    rtol=0,
                    atol=1e-10,
                )
    temp.replace(PARAMS)


def extract(payload):
    pitch = payload["pitch"]
    level = payload["level"]
    lines = payload["captions"]
    require(
        isinstance(pitch, list)
        and isinstance(level, list)
        and len(level) == len(pitch) <= 15010,
        "Length",
    )
    require(isinstance(lines, list) and len(lines) <= 1500, "Lines")
    require(
        all(type(n) in (float, int) and (n == 0 or 65 <= n <= 420) for n in pitch),
        "Pitch",
    )
    require(all(type(n) in (float, int) and -100 <= n <= 50 for n in level), "Level")
    windows = []
    last = 0
    for index, c in enumerate(lines):
        start, end, text = c["start"], c["end"], c["text"]
        require(
            type(start) in (float, int)
            and type(end) in (float, int)
            and 0 <= start <= end <= 360
            and isinstance(text, str)
            and len(text) <= 8192,
            "Line",
        )
        a, b = round(start * 50), min(len(pitch), round(end * 50))
        # A caption is a candidate, not necessarily a whole utterance. Keep
        # usable, nonoverlapping voiced windows in chronological order.
        if a < last or b - a < 20 or not text.strip():
            continue
        b = min(b, a + 400)
        hz = pitch[a:b]
        if sum(value > 0 for value in hz) < 8:
            continue
        d = (b - a) / 50
        voice, _ = acoustics(
            {"duration": d, "pitch": hz, "level": level[a:b], "step": 0.02}
        )
        # Preserve moments, but exclude truncated captions from comparisons.
        # The length model needs a word count for the same time window.
        lang, n = language(
            text if end - start <= 8 and end <= len(pitch) / 50 + 0.02 else "", d
        )
        windows.append(
            {
                "line": index,
                "start": a / 50,
                "end": b / 50,
                "hz": round(100 * 2 ** (voice["pitch"] / 12), 1),
                "rate": round(n / d, 2) if n else None,
                "pause": round(voice["longest_break"] * d, 2),
                "words": n or None,
                "x": {
                    "voice": voice,
                    "language": lang,
                    "size": {"log_duration": np.log(d), "log_words": np.log1p(n)},
                },
            }
        )
        last = b
    return windows


def scenarios(params, windows, indices):
    require(
        len(indices) >= 6
        and len(indices) % 3 == 0
        and all(type(i) is int and 0 <= i < len(windows) for i in indices)
        and indices == sorted(set(indices)),
        "Select six in order",
    )
    ref = [{"group": 0, "round": 0, "x": windows[i]["x"]} for i in indices[:3]]
    rows = [
        {"group": 0, "round": 1 + j // 3, "x": windows[i]["x"]}
        for j, i in enumerate(indices[3:])
    ]

    def weights(method, anchors):
        return softmax(logits(params, rows, anchors, method).reshape(-1, 3), axis=1)

    # The default has one outcome irrespective of any key. Only the other
    # models condition on a labelled reference. Keep each possibility separate.
    scores = {"v7_size": weights("v7_size", {0: ref})[:, None, :]}
    for method in ("v7", "v5"):
        trials = []
        for key in range(3):
            anchors = {0: [{**r, "y": int(i == key)} for i, r in enumerate(ref)]}
            trials.append(weights(method, anchors))
        scores[method] = np.stack(trials, axis=1)
    require(all(np.isfinite(s).all() for s in scores.values()), "Nonfinite score")
    return [
        {
            "indices": indices[:3] + indices[3 + j * 3 : 6 + j * 3],
            "shares": {k: s[j].tolist() for k, s in scores.items()},
        }
        for j in range(len(rows) // 3)
    ]


def analyze(params, payload):
    windows = extract(payload)
    eligible = [i for i, w in enumerate(windows) if w["words"]]
    selected = payload.get("selection")
    if selected is not None:
        require(isinstance(selected, list) and len(selected) == 6, "Selection")
        require(all(i in eligible for i in selected), "Word count unavailable")
        ids = selected
    else:
        ids = eligible[: len(eligible) // 3 * 3]
    result = scenarios(params, windows, ids) if len(ids) >= 6 else []
    return {
        "model": DEFAULT,
        "windows": [{k: z for k, z in r.items() if k != "x"} for r in windows],
        "rounds": result,
    }


def serve():
    params = load()
    print(json.dumps({"ready": DEFAULT}), flush=True)
    for line in sys.stdin:
        try:
            request = json.loads(line)
            result = analyze(params, request)
            encoded = json.dumps(result, allow_nan=False)
        except (
            TypeError,
            ValueError,
            KeyError,
            IndexError,
            AttributeError,
            OverflowError,
        ):
            encoded = '{"error":"invalid"}'
        except (OSError, RuntimeError, FloatingPointError):
            encoded = '{"error":"unavailable"}'
        print(encoded, flush=True)
        # Release the last review while idle, including after invalid requests.
        line = request = result = encoded = None


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1:] == ["--prepare"]:
        prepare()
    elif sys.argv[1:] == ["--serve"]:
        serve()
    else:
        raise SystemExit("Expected --prepare or --serve")
