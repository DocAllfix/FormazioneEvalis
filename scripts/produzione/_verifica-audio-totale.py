"""Verifica totale dei 41 corsi di dicembre: per ogni corso
 A  id: copioni = audio-map locale = audio-map su R2 = registri audio = file HTML delle slide (stesso insieme, tutti col prefisso del corso)
 B  ordine: moduli m01..mNN e slide s001..sNNN contigui, senza buchi né doppioni
 C  audio = testo ATTUALE: l'impronta del registro (testo parlato + voce + standard + lessico) coincide con quella ricalcolata ora
 D  durata reale vs stimata dal testo entro ±15% (un audio di un'altra slide/corso salterebbe)
 E  R2: per ogni slide esiste il wav (e il word.json) nella cartella del suo modulo, niente file estranei
 F  wav_sha dell'audio-map = wav_sha del registro
Uso (dalla radice del repo): python <questo file> [corsi...]"""
import json, re, subprocess, sys, importlib.util
from pathlib import Path
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, "scripts/produzione")
spec = importlib.util.spec_from_file_location("t", "scripts/produzione/azure_tts.py"); t = importlib.util.module_from_spec(spec); spec.loader.exec_module(t)
from batch_audio_catalogo import env_r2, rclone_bin
env = t.carica_env(); tts = t.BatchTTS(env)
env2, bucket = env_r2(); rcl = rclone_bin()
reg = json.load(open("produzione/_catalogo-dic2026.json", encoding="utf-8"))["registro"]
corsi = sys.argv[1:] or [r["corso"] for r in reg]
lessico_glob = t.carica_lessico()
tot_err = 0
for c in corsi:
    P = Path(f"produzione/{c}"); err = []
    cop = json.loads((P / "copioni.json").read_text(encoding="utf-8"))
    ids = [s["id"] for s in cop["slides"]]; testo = {s["id"]: s["testo"] for s in cop["slides"]}
    if len(set(ids)) != len(ids): err.append("id doppi nei copioni")
    if any(not i.startswith(c + "_m") for i in ids): err.append("id senza prefisso del corso")
    # B ordine
    per_mod = {}
    for i in ids:
        m, s = re.match(rf"{c}_(m\d\d)_s(\d\d\d)$", i).groups(); per_mod.setdefault(m, []).append(int(s))
    mods = sorted(per_mod)
    if mods != [f"m{k:02d}" for k in range(1, len(mods) + 1)]: err.append(f"moduli non contigui {mods}")
    for m, ss in per_mod.items():
        if ss != list(range(1, len(ss) + 1)): err.append(f"{m}: slide non contigue/ordinate")
    if mods != sorted(cop["budget"]["minutiPerModulo"]): err.append("moduli ≠ budget")
    # A id
    amap = json.loads((P / "audio-map.json").read_text(encoding="utf-8"))
    aid = {k for k in amap if not k.startswith("_")}
    if aid != set(ids): err.append(f"audio-map ≠ copioni ({len(aid ^ set(ids))} differenze)")
    r2 = subprocess.run([rcl, "cat", f"r2:{bucket}/audio-master/{c}/audio-map.json", "--s3-no-check-bucket"], env=env2, capture_output=True, text=True, encoding="utf-8")
    if r2.returncode or json.loads(r2.stdout) != amap: err.append("audio-map su R2 ≠ locale")
    html = {f.stem for f in Path(f"slide-in/{c}").glob("*.html")}
    if html != set(ids): err.append(f"slide HTML ≠ copioni ({len(html ^ set(ids))} differenze)")
    # C D F registri
    g = json.loads((P / "glossario-tts.json").read_text(encoding="utf-8"))
    lessico = {**lessico_glob, **g.get("lessico", {})}; lingua = g.get("lingua_en", [])
    regs = {}
    for m in mods:
        f = P / "_log" / f"audio-{m}.json"
        if not f.exists(): err.append(f"registro {m} mancante"); continue
        for k, v in json.loads(f.read_text(encoding="utf-8"))["slide"].items():
            if k in regs: err.append(f"{k} in due registri")
            regs[k] = (m, v)
    if set(regs) != set(ids): err.append(f"registri ≠ copioni ({len(set(regs) ^ set(ids))} differenze)")
    sha_ko, dur_ko, wav_ko, mod_ko = [], [], [], []
    for i in ids:
        if i not in regs: continue
        m, v = regs[i]
        if f"_{m}_" not in i: mod_ko.append(i)
        atteso = t.sha_slide(t.con_glossario(testo[i], g), tts.voce, tts.cfg, lessico, lingua)
        if v.get("sha") != atteso: sha_ko.append(i)
        if abs(v.get("delta_pct", 0)) > 15: dur_ko.append(f"{i} {v.get('delta_pct')}%")
        if amap.get(i, {}).get("wav_sha", amap.get(i, {}).get("sha")) != v.get("wav_sha"): wav_ko.append(i)
    if sha_ko: err.append(f"audio NON corrispondente al testo attuale: {len(sha_ko)} slide, es. {sha_ko[:3]}")
    if dur_ko: err.append(f"durata fuori ±15%: {dur_ko[:3]}")
    if wav_ko: err.append(f"wav_sha audio-map ≠ registro: {wav_ko[:3]}")
    if mod_ko: err.append(f"slide nel registro del modulo sbagliato: {mod_ko[:3]}")
    # E R2
    ls = subprocess.run([rcl, "lsf", "-R", "--files-only", f"r2:{bucket}/audio-master/{c}/audio", "--s3-no-check-bucket"], env=env2, capture_output=True, text=True, encoding="utf-8")
    files = set(ls.stdout.split())
    attesi = {f"{i.split('_')[-2]}/{i}.wav" for i in ids} | {f"{i.split('_')[-2]}/{i}.word.json" for i in ids}
    manc = attesi - files; extra = {f for f in files if f not in attesi}
    if manc: err.append(f"R2: {len(manc)} file mancanti, es. {sorted(manc)[:3]}")
    if extra: err.append(f"R2: {len(extra)} file estranei, es. {sorted(extra)[:3]}")
    durata = sum(x["duration"] for k, x in amap.items() if not k.startswith("_")) / 60
    stato = "OK" if not err else "ERRORI"
    print(f"{c:15} {len(ids):4} slide · {len(mods)} moduli · {durata:7.1f} min su {cop['budget']['minutiLegali']} · R2 {len(files)} file · {stato}", flush=True)
    for e in err: print("     ✗", e)
    tot_err += bool(err)
print(f"\n{len(corsi)} corsi verificati · con errori: {tot_err}")
