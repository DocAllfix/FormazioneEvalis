"""Per OGNI slide di OGNI corso: scarica da R2 il word.json (le parole che Azure ha davvero pronunciato nel wav caricato)
e lo confronta parola per parola col testo della SUA slide nei copioni. Somiglianza < 0,85 → sospetto (audio di un'altra slide).
In più verifica che la somiglianza con la slide giusta sia più alta che con le slide vicine (stesso modulo).
I file scaricati vanno in una cartella temporanea e si cancellano corso per corso.
Uso (dalla radice del repo): python <questo file> <cartella temporanea> [corsi...]"""
import difflib, json, re, shutil, subprocess, sys
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, "scripts/produzione")
from batch_audio_catalogo import env_r2, rclone_bin
env, bucket = env_r2(); rcl = rclone_bin()
tmp = Path(sys.argv[1]); reg = json.load(open("produzione/_catalogo-dic2026.json", encoding="utf-8"))["registro"]
corsi = sys.argv[2:] or [r["corso"] for r in reg]
parole = lambda s: re.findall(r"\w+", s.lower())
sospetti_tot = 0
for c in corsi:
    d = tmp / c; shutil.rmtree(d, ignore_errors=True)
    subprocess.run([rcl, "copy", f"r2:{bucket}/audio-master/{c}/audio", str(d), "--include", "*.word.json", "--transfers", "32", "--s3-no-check-bucket"], env=env, check=True)
    cop = json.loads(Path(f"produzione/{c}/copioni.json").read_text(encoding="utf-8"))["slides"]
    testo = {s["id"]: parole(s["testo"]) for s in cop}
    ratios, sospetti = [], []
    for i, s in enumerate(cop):
        sid = s["id"]; m = sid.split("_")[-2]
        f = d / m / f"{sid}.word.json"
        w = json.loads(f.read_text(encoding="utf-8"))
        audio = [re.sub(r"\W", "", x["Text"].lower()) for x in w if " " not in x["Text"].strip() and re.search(r"\w", x["Text"])]
        r = difflib.SequenceMatcher(None, testo[sid], audio, autojunk=False).quick_ratio()
        r = difflib.SequenceMatcher(None, testo[sid], audio, autojunk=False).ratio() if r > 0.5 else r
        vicine = [cop[j]["id"] for j in (i - 1, i + 1) if 0 <= j < len(cop)]
        rv = max((difflib.SequenceMatcher(None, testo[v], audio, autojunk=False).ratio() for v in vicine), default=0)
        ratios.append(r)
        if r < 0.85 or rv >= r: sospetti.append(f"{sid} somiglianza {r:.2f} (vicina {rv:.2f})")
    shutil.rmtree(d, ignore_errors=True)
    print(f"{c:15} {len(cop):4} slide · somiglianza min {min(ratios):.3f} media {sum(ratios)/len(ratios):.3f} · sospetti {len(sospetti)}", flush=True)
    for x in sospetti[:10]: print("     ✗", x)
    sospetti_tot += len(sospetti)
print(f"\n{len(corsi)} corsi · slide sospette in tutto: {sospetti_tot}")
