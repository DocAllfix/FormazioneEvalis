#!/usr/bin/env python3
"""Supervisore unico delle flotte avatar (sostituisce coda + guardie). Legge <dir>/flotte.json = {nome: {"corsi": [...], "mappa": {shard: istanza}}}
e ogni 2 minuti: entra via ssh in OGNI pod, applica il pre-flight di FLOTTA-CRITERI e sostituisce (con blacklist) chi è lento o fermo;
spegne subito chi ha finito la sua fetta; spegne la flotta a corso completo; se restano buchi lancia un finisher.
Tocca SOLO le istanze presenti nelle sue mappe. Uso: python -u _supervisore-avatar.py <dir>"""
import json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, "scripts/produzione")
from batch_audio_catalogo import env_r2, rclone_bin
D = Path(sys.argv[1]); REG = D / "flotte.json"; BLF = D / "blacklist.json"
renv, bucket = env_r2(); rcl = rclone_bin()
IMG = "pytorch/pytorch:2.1.2-cuda12.1-cudnn8-runtime"; MAXP = 0.65; CREDITO_MIN = 1.5
def log(m): print(f"[{time.strftime('%H:%M')}] {m}", flush=True)
def scrivi(p, d): t = p.with_suffix(".tmp"); t.write_text(json.dumps(d, indent=1), encoding="utf-8"); t.replace(p)
def leggi(p, v): return json.loads(p.read_text(encoding="utf-8")) if p.exists() else v
def vast(*a, t=150): return subprocess.run(["vastai", *a], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=t, input="y\n").stdout
att = {}
for c in {c for f in leggi(REG, {}).values() for c in f["corsi"]}:
    att[c] = {k for k in json.loads(Path(f"produzione/{c}/audio-map.json").read_text(encoding="utf-8")) if not k.startswith("_")}
def attese(c):
    if c not in att: att[c] = {k for k in json.loads(Path(f"produzione/{c}/audio-map.json").read_text(encoding="utf-8")) if not k.startswith("_")}
    return att[c]
NOTE = {}   # ultime clip note per corso: se R2 non risponde si usa quelle (mai di più del vero: le clip non spariscono)
def fatte(c):
    for _ in range(2):
        try: r = subprocess.run([rcl, "lsf", f"r2:{bucket}/avatar-clips/{c}/", "--include", "*.mp4.ok", "--s3-no-check-bucket", "--contimeout", "15s", "--timeout", "30s"], env=renv, capture_output=True, text=True, timeout=45)
        except subprocess.TimeoutExpired: continue
        if r.returncode == 0: NOTE[c] = {x[:-7] for x in r.stdout.split()}
        break
    return NOTE.get(c, set())
SONDA = r"""cd /workspace 2>/dev/null; n=$(date +%s); t0=$(stat -c %Y r2.env 2>/dev/null || echo $n)
pr=0; [ "$(tail -n1 setup.log 2>/dev/null)" = "pod pronto" ] && pr=1
pp=0; tp=0; if grep -q "validate" render-prep.log 2>/dev/null; then pp=1; tp=$(stat -c %Y render-prep.log); fi
fd=0; [ -f FLEET_DONE ] && fd=1
u=$(stat -c %Y setup.log render*.log loop.log 2>/dev/null | sort -n | tail -1)
v=$(( $(find MuseTalk/results -path '*vid_output*' -name '*.mp4' 2>/dev/null | wc -l) + $(find produzione \( -name '*.mp4.ok' -o -name '*.raw.mp4' \) 2>/dev/null | wc -l) ))
# più corsi in fila: a ogni corso la prima clip riscrive render-prep.log, ma la preparazione è già fatta
ls render-shard-* >/dev/null 2>&1 && pp=1
g=$(nvidia-smi -L | grep -c ^GPU); w=$(pgrep -fc 'toolkit/render-avatar.py'); du=$(df -BM / | tail -1 | awk '{print $3}' | tr -d M)
echo "SONDA $((n-t0)) $pr $pp $(( tp>0 ? n-tp : 0 )) $fd $((n-${u:-$n})) $v $g $w $du" """
def sonda(i):
    try:
        h, p = i["ssh_host"], str(i["ssh_port"])   # dall'elenco istanze: una chiamata ssh-url per pod sfora il limite di Vast
        r = subprocess.run(["ssh", "-n", "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "LogLevel=ERROR", "-o", "BatchMode=yes",
                            "-o", "ConnectTimeout=15", "-p", p, f"root@{h}", SONDA], capture_output=True, text=True, timeout=60).stdout
        m = re.search(r"SONDA (.+)", r); k = "eta pronto prep dopoprep finito fermo clip gpu proc disco".split()
        return dict(zip(k, map(int, m.group(1).split())))
    except Exception: return None
def offerta(n, usate, bl):
    for g in [n] if n == 1 else [n, 4, 2, 1] if n > 2 else [2, 1]:
        q = (f"gpu_name=RTX_4090 num_gpus={g} verified=true reliability>=0.995 cpu_cores_effective>={max(14, 10*g)} pcie_bw>=12 disk_bw>=800 "
             f"inet_down>=800 disk_space>=150 rentable=true") + (" cpu_cores>=32" if g == 1 else "")
        try: d = json.loads(vast("search", "offers", q, "-o", "dph_total", "--raw"))
        except Exception: continue
        for o in sorted(d, key=lambda o: o["dph_total"]):
            if (o["machine_id"] not in usate and o["machine_id"] not in bl and o["dph_total"] / g <= MAXP and (o.get("inet_down_cost") or 0) <= 0.02
                    and (o.get("inet_up_cost") or 0) <= 0.02 and not str(o.get("geolocation") or "").endswith("CN")): return o
def crea(onstart, n, usate, bl):
    o = offerta(n, usate, bl)
    if not o: return None
    try: r = json.loads(vast("create", "instance", str(o["id"]), "--image", IMG, "--disk", "90" if n == 1 else "150", "--onstart", str(onstart), "--raw", t=200)); iid = r.get("new_contract")
    except Exception: iid = None
    if iid: usate.add(o["machine_id"]); log(f"   nuova istanza {iid} · macchina {o['machine_id']} {o.get('geolocation')} · {o['num_gpus']} schede a {o['dph_total']:.2f} $/h")
    return iid
nato, storia, ultimo_rapporto, giri_rotti = {}, {}, 0, {}
def giudica(i, s):
    "motivo di sostituzione, o None. Soglie: FLOTTA-CRITERI con un po' di tolleranza"
    iid = i["id"]; eta = (time.time() - nato.setdefault(iid, i.get("start_date") or time.time())) / 60; st = i.get("actual_status")
    if st != "running":
        return f"avvio lento ({st} da {eta:.0f} min)" if eta > 12 or st in ("exited", "offline") else None
    if s is None:
        giri_rotti[iid] = giri_rotti.get(iid, 0) + 1
        return "non risponde via ssh da oltre 20 min" if giri_rotti[iid] > 10 and eta > 20 and (i.get("gpu_util") or 0) < 5 else None
    giri_rotti[iid] = 0
    if s["finito"]: return None
    if not s["pronto"]: return f"ripristino lento ({s['eta']//60} min)" if s["eta"] > 14 * 60 else None
    if not s["prep"]: return f"preparazione lenta ({s['eta']//60} min)" if s["eta"] > 32 * 60 else None
    if s["fermo"] > 20 * 60 and (i.get("gpu_util") or 0) < 5: return f"fermo da {s['fermo']//60} min"
    # ritmo: clip rese dopo la preparazione × 4,8 min di video, per scheda (criterio 2,24×; sotto 1× nella prima ora si cambia)
    if 30 * 60 < s["dopoprep"] < 65 * 60 and s["eta"] < 100 * 60 and s["clip"] * 4.8 / (s["dopoprep"] / 60) / max(1, s["gpu"]) < 1.5:
        return f"ritmo basso ({s['clip']} clip in {s['dopoprep']//60} min su {s['gpu']} schede)"
while True:
    try:
        fl = leggi(REG, {}); bl = set(leggi(BLF, []))
        ins = {i["id"]: i for i in json.loads(vast("show", "instances", "--raw"))}; credito = json.loads(vast("show", "user", "--raw"))["credit"]
        usate = {i["machine_id"] for i in ins.values()}
        aperte = {n: f for n, f in fl.items() if not f.get("chiusa")}
        with ThreadPoolExecutor(12) as ex:
            corsi = sorted({c for f in aperte.values() for c in f["corsi"]}); fc = dict(zip(corsi, ex.map(fatte, corsi)))
            vivi = [ins[x] for f in aperte.values() for x in f["mappa"].values() if x in ins and ins[x].get("actual_status") == "running"]
            sn = dict(zip([i["id"] for i in vivi], ex.map(sonda, vivi)))
        righe, rese = [], 0
        for nome, f in aperte.items():
            manca = sum(len(attese(c) - fc[c]) for c in f["corsi"]); tot = sum(len(attese(c)) for c in f["corsi"])
            if manca == 0:
                for x in f["mappa"].values(): vast("destroy", "instance", str(x))
                log(f"{nome}: COMPLETA {tot}/{tot}, flotta spenta"); f["mappa"] = {}; f["chiusa"] = True; scrivi(REG, fl); continue
            for sh, iid in list(f["mappa"].items()):
                i = ins.get(iid); n = len(sh.split(",")); s = sn.get(iid)
                if s: rese += s["clip"]
                if s and s["finito"]:
                    vast("destroy", "instance", str(iid)); log(f"{nome} fetta {sh}: finita, istanza {iid} spenta"); del f["mappa"][sh]; scrivi(REG, fl); continue
                motivo = "istanza sparita" if i is None and time.time() - f.get("creato", {}).get(sh, 0) > 400 else (giudica(i, s) if i else None)
                if not motivo: continue
                if credito < CREDITO_MIN: log(f"{nome} fetta {sh}: {motivo} ma credito {credito:.1f}: non sostituisco"); continue
                if f.setdefault("cambi", {}).get(sh, 0) >= 5: log(f"ATTENZIONE {nome} fetta {sh}: {motivo}, già 5 sostituzioni"); continue
                if i: bl.add(i["machine_id"]); scrivi(BLF, sorted(bl))
                log(f"{nome} fetta {sh}: istanza {iid} {motivo} -> sostituisco")
                nuova = crea(D / f["dir"] / f"onstart-s{sh}.sh", n, usate, bl)
                if nuova:
                    f["mappa"][sh] = nuova; f["cambi"][sh] = f["cambi"].get(sh, 0) + 1; f.setdefault("creato", {})[sh] = time.time(); scrivi(REG, fl)
                    if i: vast("destroy", "instance", str(iid))
                else: log("   nessuna macchina adatta ora: riprovo al prossimo giro")
            if not f["mappa"]:
                if f.get("finisher", 0) >= 3: log(f"ATTENZIONE {nome}: mancano {manca} clip dopo 3 finisher"); 
                elif credito >= CREDITO_MIN:
                    t = next((D / f["dir"]).glob("onstart-s*.sh")).read_text(encoding="utf-8")
                    t = re.sub(r"SHARD_INDEX=.*", "SHARD_INDEX=0", t); t = re.sub(r"SHARD_TOTAL=.*", "SHARD_TOTAL=1", t)
                    p = D / f["dir"] / "onstart-s0.sh"; p.write_text(t, encoding="utf-8", newline="\n"); x = crea(p, 1, usate, bl)
                    if x: f["mappa"] = {"0": x}; f["finisher"] = f.get("finisher", 0) + 1; f.setdefault("creato", {})["0"] = time.time(); scrivi(REG, fl); log(f"{nome}: finisher per {manca} clip")
            righe.append(f"{nome} {tot-manca}/{tot} (pod {len(f['mappa'])})")
        n_ist = [ins[x] for f in aperte.values() for x in f["mappa"].values() if x in ins]
        if time.time() - ultimo_rapporto > 600:
            ultimo_rapporto = time.time()
            log(f"RAPPORTO credito {credito:.1f} · {len(n_ist)} macchine {sum(i['num_gpus'] for i in n_ist)} schede {sum(i['dph_total'] for i in n_ist):.1f} $/h · clip rese sui pod {rese} · " + " · ".join(righe))
            if credito < 25: log(f"ATTENZIONE credito {credito:.1f}")
        if fl and all(f.get("chiusa") for f in fl.values()): log("TUTTE LE FLOTTE COMPLETE"); break
    except Exception as e: log(f"giro saltato: {type(e).__name__} {str(e)[:150]}")
    time.sleep(120)
