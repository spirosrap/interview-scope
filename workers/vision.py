"""Per-frame relative motion and posture. Do not export identifying coordinates."""

import numpy as np

# MediaPipe canonical coordinates. Rotate each observation into its own eye-line frame.
LEFT = [33, 133, 159, 145, 158, 153, 160, 144, 105, 61]
RIGHT = [362, 263, 386, 374, 385, 380, 387, 373, 334, 291]
IDX = LEFT + RIGHT + [13, 14, 1, 152, 10, 468, 473]
POSE = [0, 11, 12]
FACENAMES = [
    "eye",
    "brow",
    "browAsym",
    "mouth",
    "smile",
    "lipAsym",
    "yaw",
    "nod",
    "roll",
    "eyeAsym",
]
POSENAMES = ["lean", "shoulderRoll", "headHeight"]


def norm(x):
    return np.linalg.norm(x, axis=-1)


def face_measures(points):
    if points.ndim == 2:
        points = points[None]
    a, b = points[:, :10], points[:, 10:20]
    eye1, eye2 = a[:, :2].mean(1), b[:, :2].mean(1)
    center = (eye1 + eye2) * 0.5
    vector = eye2 - eye1
    size = norm(vector)
    safe = np.maximum(size, 0.00001)
    u = vector / safe[:, None]
    v = np.stack([-u[:, 1], u[:, 0]], axis=1)

    def project(p, axis):
        return ((p - center) * axis).sum(1) / safe

    def opening(side):
        return norm(side[:, 2:8:2] - side[:, 3:8:2]).mean(1) / np.maximum(
            norm(side[:, 0] - side[:, 1]), 0.00001
        )

    el, er = opening(a), opening(b)
    bl, br = norm(a[:, 8] - eye1) / safe, norm(b[:, 8] - eye2) / safe
    cl, cr = project(a[:, 9], v), project(b[:, 9], v)
    mouth = points[:, 20:22].mean(1)
    vals = np.column_stack(
        [
            (el + er) / 2,
            (bl + br) / 2,
            abs(bl - br),
            norm(points[:, 20] - points[:, 21]) / safe,
            project(mouth, v) - (cl + cr) / 2,
            abs(cl - cr),
            project(points[:, 22], u),
            project(points[:, 22], v),
            np.arctan2(vector[:, 1], vector[:, 0]),
            abs(el - er),
        ]
    )
    # A valid frontal layout requires the chin below the eyes and irises near eye centers.
    ok = (
        (size > 0.0001)
        & (project(points[:, 23], v) > 0.40)
        & (project(points[:, 24], v) < 0)
        & (norm(points[:, 25] - eye1) < 0.28 * size)
        & (norm(points[:, 26] - eye2) < 0.28 * size)
    )
    vals[~ok] = np.nan
    return vals


def pose_measures(points):
    if points.ndim == 2:
        points = points[None]
    nose, l, r = points[:, 0], points[:, 1], points[:, 2]
    line = l - r
    size = norm(line)
    off = nose - (r + l) * 0.5
    vals = np.column_stack(
        [
            (off * line).sum(1) / np.maximum(size**2, 1e-8),
            np.arctan2(line[:, 1], line[:, 0]),
            norm(off) / np.maximum(size, 1e-5),
        ]
    )
    vals[(size < 0.001) | (vals[:, 2] > 2)] = np.nan
    return vals
