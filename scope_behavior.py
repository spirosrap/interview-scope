"""Local V3 applied to separate statements. No output of frames or keypoints."""

import io
import json
import sys

import numpy as np

from scope_rank import DATA, ROOT, extract, require, v

# scope_rank registers the sibling research modules.
import features  # isort: skip
import v3_followup as formula  # isort: skip
import vision  # isort: skip

CACHE = DATA / "behavior" / "v3.npz"


def prepare():
    raw = json.loads((DATA / "v2/bench/ctl.json").read_text())
    train, ctx, _ = v.controlled(raw, True)
    require((len(train), len(ctx)) == (92, 16), "Training set changed")
    params = formula.fit(train, ctx)
    CACHE.parent.mkdir(mode=0o700, exist_ok=True, parents=True)
    tmp = CACHE.with_suffix(".tmp")
    with tmp.open("wb") as f:
        np.savez(f, **params)
    with np.load(tmp, allow_pickle=False) as f:
        params = dict(f)
    for name, hits, n in [("v2/bench/gr", 19, 24), ("newgr/new", 9, 16)]:
        raw = json.loads((DATA / (name + ".json")).read_text())
        _, rows, refs = v.greek([r for r in raw if r.get("format", "pair") == "pair"])
        p, votes = formula.predict(params, rows, refs)
        original = v.stack(
            formula.replication.design(train, ctx),
            *v.labels(train),
            formula.replication.design(rows, refs),
        )
        for a, b in zip([p, votes], original, strict=True):
            np.testing.assert_allclose(a, b, atol=1e-10, rtol=0)
        require(
            len(rows) == n and int(((p >= 0.5) == v.labels(rows)[0]).sum()) == hits,
            "Greek results changed",
        )
        print("V3 checked against", n, "statements:", hits, "correct")
    tmp.replace(CACHE)


def load():
    with np.load(CACHE, allow_pickle=False) as f:
        params = dict(f)
    require(
        params["stack"].shape == (5,)
        and all(np.isfinite(a).all() for a in params.values()),
        "Invalid V3 fit",
    )
    return params


def summarize(w, pitch, level, t, face, pt, pose, multiple):
    a, b = round(w["start"] * 50), round(w["end"] * 50)
    d = (b - a) / 50
    _, speech = features.acoustics(
        {"duration": d, "pitch": pitch[a:b], "level": level[a:b], "step": 0.02}
    )
    # Same descriptors as in the study. In-memory archive for features.visual.
    data = io.BytesIO()
    np.savez(data, ft=t, pt=pt, dur=d, face=face, pose=pose)
    data.seek(0)
    visual, q = features.visual(data, speech, d)
    # Approximate the study's separate 6 Hz quality pass using the closest
    # tracked frame. Never count an observation twice, or bridge a gap.
    times = np.asarray(t)
    seen = set()
    count = max(4, int(np.ceil(6 * d)))
    for j in range(count):
        target = (j + 0.4) * d / count
        k = int(np.argmin(abs(times - target)))
        center = round(target * 50)
        if (
            abs(times[k] - target) < 0.085
            and np.isfinite(face[k]).all()
            and any(pitch[max(a, a + center - 2) : min(b, a + center + 3)])
        ):
            seen.add(k)
    reason = (
        "multiple"
        if multiple
        else "face"
        if q["face"] < 8
        else "joint"
        if len(seen) < 8
        else None
    )
    return {
        **w,
        "x": {**w["x"], **visual},
        "joint": len(seen),
        "pose": q["pose"],
        "reason": reason,
    }


def scan(path, windows, pitch, level, progress):
    import cv2 as cv
    import mediapipe as mp

    api = mp.tasks.vision
    cv.setNumThreads(1)
    cap = cv.VideoCapture(str(path), cv.CAP_FFMPEG)
    require(cap.isOpened(), "Cannot decode video")
    fps = cap.get(cv.CAP_PROP_FPS)
    require(0 < fps <= 240 and 0 < cap.get(3) * cap.get(4) <= 34000000, "Invalid video")

    def asset(path):
        return mp.tasks.BaseOptions(model_asset_path=str(path))

    opts = api.FaceLandmarkerOptions(
        base_options=asset(ROOT / "public/face_landmarker.task"),
        num_faces=2,
        min_face_detection_confidence=0.42,
    )
    body_opts = api.PoseLandmarkerOptions(
        base_options=asset(DATA / "v2/pose.task"), min_pose_detection_confidence=0.45
    )

    def xy(points, idx, w, h):
        return [[points[j].x * w, points[j].y * h] for j in idx]

    out = []
    with (
        api.FaceLandmarker.create_from_options(opts) as detector,
        api.PoseLandmarker.create_from_options(body_opts) as body,
    ):
        n = 0
        prev = -1
        more = cap.grab()

        def timestamp():
            ts = cap.get(cv.CAP_PROP_POS_MSEC) / 1000
            return ts if np.isfinite(ts) and ts > prev else max(n / fps, prev + 1 / fps)

        for i, w in enumerate(windows):
            t, pt, faces, poses = [], [], [], []
            multiple = False
            baseline = None
            changed = 0
            start, end = w["start"], w["end"]
            sample = start
            while more and n < 72500:
                ts = timestamp()
                if ts >= end:
                    break
                if ts + 1e-6 >= sample:
                    ok, img = cap.retrieve()
                    if ok:
                        h, width = img.shape[:2]
                        scale = min(1, 720 / max(h, width))
                        if scale < 1:
                            img = cv.resize(
                                img,
                                None,
                                fx=scale,
                                fy=scale,
                                interpolation=cv.INTER_AREA,
                            )
                            h, width = img.shape[:2]
                        image = mp.Image(
                            image_format=mp.ImageFormat.SRGB,
                            data=cv.cvtColor(img, cv.COLOR_BGR2RGB),
                        )
                        res = detector.detect(image).face_landmarks
                        multiple |= len(res) > 1
                        faces.append(
                            xy(res[0], vision.IDX, width, h)
                            if len(res) == 1
                            else np.full((len(vision.IDX), 2), np.nan)
                        )
                        # A photo can pass the landmark checks. Compare a fixed
                        # region around the first face so changing captions alone
                        # do not count as motion. This is a quality check only.
                        if len(res) == 1:
                            if baseline is None:
                                marks = np.array(faces[-1])
                                x0, y0 = np.maximum(0, marks.min(0).astype(int))
                                x1, y1 = marks.max(0).astype(int)
                            crop = img[y0:y1, x0:x1]
                            if crop.size:
                                pixels = cv.resize(
                                    cv.cvtColor(crop, cv.COLOR_BGR2GRAY),
                                    (64, 64),
                                    interpolation=cv.INTER_AREA,
                                )
                                if (
                                    baseline is not None
                                    and cv.absdiff(pixels, baseline).mean() >= 0.75
                                ):
                                    changed += 1
                                baseline = pixels
                        if len(t) % 5 == 0:
                            pt.append(ts - start)
                            r = body.detect(image).pose_landmarks
                            seen = (
                                r
                                and min(r[0][j].visibility for j in vision.POSE) >= 0.5
                            )
                            poses.append(
                                xy(r[0], vision.POSE, width, h)
                                if seen
                                else np.full((3, 2), np.nan)
                            )
                        t.append(ts - start)
                    while sample <= ts + 1e-6:
                        sample += 1 / 15
                prev = ts
                more = cap.grab()
                n += 1
            if len(t) >= 8 and t[-1] >= end - start - 0.2:
                row = summarize(
                    w,
                    pitch,
                    level,
                    t,
                    vision.face_measures(np.array(faces)),
                    pt,
                    vision.pose_measures(np.array(poses)),
                    multiple,
                )
            else:
                row = {**w, "joint": 0, "pose": 0, "reason": "frames"}
            if not row["reason"] and changed < 3:
                row["reason"] = "still"
            out.append(row)
            progress(i + 1, len(windows))
    cap.release()
    return out


def score(params, windows, selected=None):
    # Reject ambiguous tracking. Never replace a missing channel with a
    # different model. The original stack handles missing shoulder features.
    valid = [i for i, w in enumerate(windows) if not w["reason"]]
    if selected is None:
        refs = valid[:3]
    else:
        require(
            isinstance(selected, list)
            and len(selected) == 3
            and all(type(i) is int and i in valid for i in selected)
            and selected == sorted(set(selected)),
            "Invalid reference",
        )
        refs = selected
    targets = [i for i in valid if i > refs[-1]] if len(refs) == 3 else []
    rows = [
        {k: w[k] for k in ("line", "start", "end", "joint", "pose", "reason")}
        for w in windows
    ]
    if targets:

        def row(i):
            return {"group": 0, "x": windows[i]["x"]}

        p, votes = formula.predict(
            params, [row(i) for i in targets], {0: [row(i) for i in refs]}
        )
        for i, value, channels in zip(targets, p, votes, strict=True):
            rows[i].update(
                falseScore=float(value),
                directions=np.sign(channels).astype(int).tolist(),
            )
    return {"model": "v3_unlabelled", "references": refs, "statements": rows}


def analyze(path, body, progress):
    params = load()
    windows = [w for w in extract(body) if w["words"]]
    if len(windows) < 4:
        return {"model": "v3_unlabelled", "references": [], "statements": []}
    sides = scan(path, windows, body["pitch"], body["level"], progress)
    return score(params, sides, body.get("references"))


if __name__ == "__main__":
    import os

    os.umask(0o077)
    if sys.argv[1:] == ["--prepare"]:
        prepare()
    elif len(sys.argv) == 3 and sys.argv[1] == "--scan":

        def send(event):
            print(json.dumps(event, allow_nan=False), flush=True)

        send(
            analyze(
                sys.argv[2],
                json.load(sys.stdin),
                lambda done, total: send({"done": done, "total": total}),
            )
        )
    else:
        raise SystemExit("Expected --prepare or --scan")
