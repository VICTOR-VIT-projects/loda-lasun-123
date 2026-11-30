import cv2, numpy as np, imageio, glob, os
fs = sorted(glob.glob("footage/cands2/*.mp4")); CW, CH = 480, 270; T = 15 * 30
caps = [cv2.VideoCapture(f) for f in fs]; info = []
for f, c in zip(fs, caps):
    info.append((c.get(cv2.CAP_PROP_FRAME_COUNT) / (c.get(cv2.CAP_PROP_FPS) or 30), c.get(cv2.CAP_PROP_FPS) or 30))
wr = imageio.get_writer("demos/candidates2_16.mp4", fps=30, codec="libx264", quality=7, macro_block_size=1)
last = [np.zeros((CH, CW, 3), np.uint8)] * len(fs); pos = [0.0] * len(fs)
for t in range(T):
    can = np.zeros((CH * 4, CW * 4, 3), np.uint8)
    for k, c in enumerate(caps):
        pos[k] += info[k][1] / 30
        while c.get(cv2.CAP_PROP_POS_FRAMES) < pos[k]:
            ok, fr = c.read()
            if not ok: c.set(cv2.CAP_PROP_POS_FRAMES, 0); pos[k] = 0; break
            last[k] = cv2.resize(fr, (CW, CH), interpolation=cv2.INTER_AREA) if fr.shape[0] < fr.shape[1] else cv2.copyMakeBorder(cv2.resize(fr, (int(fr.shape[1] * CH / fr.shape[0]), CH)), 0, 0, 0, 0, cv2.BORDER_CONSTANT)
        img = last[k]
        if img.shape[1] != CW: pad = np.zeros((CH, CW, 3), np.uint8); x = (CW - img.shape[1]) // 2; pad[:, x:x + img.shape[1]] = img; img = pad
        y, x = (k // 4) * CH, (k % 4) * CW; can[y:y + CH, x:x + CW] = img
        cv2.rectangle(can, (x + 6, y + 6), (x + 62, y + 52), (0, 0, 0), -1)
        cv2.putText(can, str(k + 1), (x + 12, y + 44), cv2.FONT_HERSHEY_DUPLEX, 1.3, (80, 230, 255), 2, cv2.LINE_AA)
        cv2.putText(can, f"{info[k][0]:.0f}s", (x + CW - 52, y + CH - 10), cv2.FONT_HERSHEY_DUPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
        cv2.rectangle(can, (x, y), (x + CW - 1, y + CH - 1), (40, 40, 40), 1)
    wr.append_data(cv2.cvtColor(can, cv2.COLOR_BGR2RGB))
wr.close()
for k, f in enumerate(fs): print(k + 1, os.path.basename(f), f"{info[k][0]:.0f}s")
