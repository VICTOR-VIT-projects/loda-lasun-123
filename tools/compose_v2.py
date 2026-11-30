"""Classroom-demo style video v2: 1 original | 2 point map | 3 colour render, then 3 segmented render in sync, then an orbit of the labelled model.
usage: python compose_v2.py CLIP SCENE OUT.mp4 [--speed 2] [--stills DIR]"""
import argparse, json, os, sys
from pathlib import Path
import numpy as np, cv2, imageio, open3d as o3d
from open3d.visualization import rendering
from scipy.spatial import cKDTree
sys.path.insert(0, str(Path(__file__).parent))
import compose3 as C

W, H = 1280, 720; PW, PH = 640, 300; F = C.F; BG = (14, 10, 8); BLUE = (246, 130, 59)
VIVID = {"wall": (205, 210, 225), "floor": (120, 190, 255), "ceiling": (150, 160, 200), "windowpane": (80, 225, 245),
         "door": (60, 150, 255), "table": (250, 120, 80), "desk": (250, 120, 80), "chair": (200, 110, 240), "person": (170, 170, 170),
         "curtain": (90, 220, 140), "screen": (60, 230, 120), "box": (255, 140, 200), "cabinet": (80, 200, 255), "bench": (255, 200, 90)}

def splat(pts, col, eye, Rgl, fovy, w, h, size=2):
    Rcv = Rgl @ np.diag([1.0, -1.0, -1.0]); X = (pts - eye) @ Rcv; z = X[:, 2]; m = (z > 0.15) & (z < 30)
    f = (h / 2) / np.tan(np.radians(fovy) / 2)
    u = (X[m, 0] / z[m] * f + w / 2).astype(np.int32); v = (X[m, 1] / z[m] * f + h / 2).astype(np.int32); zz = z[m]; cc = col[m]
    k = (u >= 0) & (u < w - size) & (v >= 0) & (v < h - size); u, v, zz, cc = u[k], v[k], zz[k], cc[k]
    o = np.argsort(-zz); u, v, cc = u[o], v[o], cc[o]
    img = np.zeros((h, w, 3), np.uint8); hit = np.zeros((h, w), bool)
    for dy in range(size):
        for dx in range(size):
            img[v + dy, u + dx] = cc; hit[v + dy, u + dx] = True
    return img, hit

def mrender(mesh, w, h):
    r = rendering.OffscreenRenderer(w, h); r.scene.set_background([0, 0, 0, 1])
    r.scene.view.set_color_grading(rendering.ColorGrading(rendering.ColorGrading.Quality.HIGH, rendering.ColorGrading.ToneMapping.LINEAR))
    m = rendering.MaterialRecord(); m.shader = "defaultUnlit"; r.scene.add_geometry("m", mesh, m); return r

def lin(mesh, vc):  # filament re-encodes to sRGB: feed it linear colours so the output matches the video
    m2 = o3d.geometry.TriangleMesh(mesh); m2.vertex_colors = o3d.utility.Vector3dVector(np.clip(vc, 0, 1) ** 2.2); return m2

def label(img, s, x, y):
    tw = cv2.getTextSize(s, F, 0.5, 1)[0][0]
    cv2.rectangle(img, (x + 8, y + 6), (x + 22 + tw, y + 30), (30, 24, 20), -1); C.text(img, s, (x + 15, y + 24), 0.5, (255, 255, 255))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("clip"); ap.add_argument("scene"); ap.add_argument("out")
    ap.add_argument("--speed", type=float, default=2.0); ap.add_argument("--stills", default=""); ap.add_argument("--orbit", type=float, default=8)
    a = ap.parse_args(); sd = Path(a.scene)
    cap = cv2.VideoCapture(a.clip); frames = []
    while True:
        ok, fr = cap.read()
        if not ok: break
        frames.append(fr)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(len(frames) / fps / a.speed * 30)
    P, R, fovy, pts, col, mesh = C.load(sd)
    sub = np.random.default_rng(0).choice(len(pts), min(len(pts), 4_000_000), replace=False); pts, col = pts[sub], col[sub][:, ::-1].copy()
    # labels: mesh vertices -> cloud points
    lab = np.fromfile(sd / "labels.bin", np.uint8); cls = json.loads((sd / "classes.json").read_text())["classes"]
    lut = np.zeros((256, 3)); has = np.zeros(256, bool); names = {}
    for c in cls:
        cc = VIVID.get(c["name"], tuple(c["color"])); lut[c["id"]] = np.array(cc) / 255; has[c["id"]] = True; names[c["id"]] = c["name"]
    V = np.asarray(mesh.vertices); vc = np.asarray(mesh.vertex_colors)
    _, nn = cKDTree(V).query(pts, k=1, distance_upper_bound=0.08, workers=-1)
    ok = nn < len(V); pl = np.full(len(pts), 255, np.uint8); pl[ok] = lab[nn[ok]]
    segc = col.astype(np.float32) / 255; kk = has[pl]; segc[kk] = 0.2 * segc[kk] + 0.8 * lut[pl[kk]][:, ::-1]
    segc = (segc * 255).astype(np.uint8)
    vseg = vc.copy(); kv = has[lab]; vseg[kv] = 0.2 * vseg[kv] + 0.8 * lut[lab[kv]]
    rc = mrender(lin(mesh, vc), PW, PH); rs = mrender(lin(mesh, vseg), PW, PH)
    pmc = (0.55 * 235 + 0.45 * col.astype(np.float32)).astype(np.uint8)
    Pi, Ri = C.path(P, R, n)
    legend = sorted([c for c in cls if c["verts"] > 1500 and c["name"] != "person"], key=lambda c: -c["verts"])[:10]
    stills = [int(n * q) for q in (0.2, 0.5, 0.8)]
    if a.stills: Path(a.stills).mkdir(parents=True, exist_ok=True)
    wr = imageio.get_writer(a.out, fps=30, codec="libx264", quality=8, macro_block_size=1)
    def frame_base():
        can = np.full((H, W, 3), BG, np.uint8); cv2.rectangle(can, (0, 0), (W, 50), (26, 18, 12), -1)
        C.text(can, "NAMMA SPACE", (18, 34), 0.8, (255, 255, 255), 2); return can
    for i in range(n):
        can = frame_base(); C.text(can, "one phone video  to  a navigable, labelled 3D model  -  all four views in sync", (215, 32), 0.48, (200, 190, 180))
        f = cv2.resize(frames[min(int(i / n * len(frames)), len(frames) - 1)], (PW, PH), interpolation=cv2.INTER_AREA)
        eye, Rg = Pi[i], Ri[i]
        pm, _ = splat(pts, pmc, eye, Rg, fovy, PW, PH, 1)
        for r_ in (rc, rs): r_.setup_camera(fovy, eye - Rg[:, 2], eye, Rg[:, 1])
        mc = cv2.cvtColor(np.asarray(rc.render_to_image()), cv2.COLOR_RGB2BGR); ms = cv2.cvtColor(np.asarray(rs.render_to_image()), cv2.COLOR_RGB2BGR)
        fc, hc = splat(pts, col, eye, Rg, fovy, PW, PH, 2); fs, _ = splat(pts, segc, eye, Rg, fovy, PW, PH, 2)
        hole = mc.max(2) < 4
        mc[hole] = fc[hole]; ms[hole] = fs[hole]
        panels = [(f, "1  ORIGINAL VIDEO"), (pm, "2  POINT MAP / MESH GRID  (VGGT-1B)"), (mc, "3  RENDERED MESH"), (ms, "4  AI SEGMENTATION")]
        for k, (img, lb) in enumerate(panels):
            x = (k % 2) * PW; y = 56 + (k // 2) * (PH + 4)
            can[y:y + PH, x:x + PW] = img; label(can, lb, x, y)
        cv2.line(can, (PW, 56), (PW, 56 + 2 * PH + 4), BLUE, 2)
        lx = 18
        for c in legend:
            cc = tuple(int(v) for v in np.array(VIVID.get(c["name"], c["color"]))[::-1])
            cv2.rectangle(can, (lx, H - 46), (lx + 12, H - 34), cc, -1); C.text(can, c["name"], (lx + 16, H - 35), 0.42, (215, 205, 195))
            lx += 26 + cv2.getTextSize(c["name"], F, 0.42, 1)[0][0]
        C.text(can, "Panels 2-4 are rendered from the solved camera poses  |  black = never seen by the camera", (18, H - 14), 0.42, (170, 160, 150))
        if a.stills and i in stills:
            j = stills.index(i)
            for nm, im in (("original", f), ("mesh_grid", pm), ("render", mc), ("segment", ms)): cv2.imwrite(f"{a.stills}/{nm}_{j}.png", im)
        wr.append_data(cv2.cvtColor(can, cv2.COLOR_BGR2RGB))
    # orbit of the labelled model
    ob = mrender(lin(mesh, vseg), W, H - 120); c0 = V.mean(0); ext = np.percentile(V, 95, 0) - np.percentile(V, 5, 0); rad = max(ext[0], ext[2]) * 1.1
    nl = json.loads((sd / "pois.json").read_text()); npl = len([p for p in nl if p["kind"] == "object"])
    seen = json.loads((sd / "semantics_stats.json").read_text()).get("seen2", 0.9)
    for i in range(int(a.orbit * 30)):
        t = i / (a.orbit * 30) * 2 * np.pi
        eye = c0 + np.array([rad * np.cos(t), ext[1] * 1.6 + 2.0, rad * np.sin(t)])
        ob.setup_camera(50, c0, eye, [0, 1, 0])
        img = cv2.cvtColor(np.asarray(ob.render_to_image()), cv2.COLOR_RGB2BGR)
        can = frame_base(); can[60:H - 60] = img
        C.text(can, f"{npl} PLACES", (W - 250, 110), 1.1, (120, 230, 140), 2)
        C.text(can, f"{seen*100:.0f}% SURFACE LABELLED", (W - 290, 145), 0.6, (255, 255, 255), 1)
        s = "Walls, floors, doors, windows, tables, chairs: all labelled by AI"
        tw = cv2.getTextSize(s, F, 0.8, 2)[0][0]; C.text(can, s, ((W - tw) // 2, H - 25), 0.8, (255, 255, 255), 2)
        wr.append_data(cv2.cvtColor(can, cv2.COLOR_BGR2RGB))
    wr.close(); print("wrote", a.out, round((n + a.orbit * 30) / 30, 1), "s", flush=True); os._exit(0)

if __name__ == "__main__":
    main()
