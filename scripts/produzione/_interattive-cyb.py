# Slide interattive «Prova tu» dei corsi FAD-CYB (IEC 62443) dalle attività del committente:
# domande di controllo (step, una scelta), classificazioni (una tendina per voce), ordinamenti (posizione
# da 1 a N per voce) e selezioni (sì/no per voce). Ogni attività va su una slide del SUO
# modulo: quella il cui parlato richiama di più l'attività, mai due sulla stessa.
# Scrive produzione/<corso>/_esercizi-interattivi.json nel formato di _slide-interattive.py.
# Uso: python scripts/produzione/_interattive-cyb.py <corso>
import json, re, sys
from pathlib import Path

corso = sys.argv[1]
P = Path(f"produzione/{corso}")
cop = json.loads((P / "copioni.json").read_text(encoding="utf-8"))
quiz = json.loads((P / "_fonte/quiz.json").read_text(encoding="utf-8"))
att = json.loads((P / "_fonte/attivita.json").read_text(encoding="utf-8"))

slide_mod = {}
for s in cop["slides"]:
    slide_mod.setdefault(s["id"].split("_")[1], []).append(s)

parole = lambda t: {w for w in re.findall(r"[a-zà-ù]{5,}", t.lower())}

def assegna(attivita):
    """Abbinamento sull'INTERO modulo (il parlato può spostare l'esercizio rispetto alla fonte): punteggio =
    parole in comune col titolo e il parlato della slide, più un premio alle slide di esercizio guidato;
    si assegnano prima le coppie più sicure, una attività per slide."""
    coppie = []
    for i, (modulo, testo) in enumerate(attivita):
        chiave = parole(testo)
        for s in slide_mod[modulo]:
            titolo = s.get("titolo", "").lower()
            punti = len(chiave & parole(s["testo"])) + 3 * len(chiave & parole(titolo))
            if "esercizio" in titolo or "prova a" in s["testo"].lower() or "allenamento" in titolo:
                punti += 8
            coppie.append((punti, i, s["id"]))
    scelta, usate = {}, set()
    for punti, i, sid in sorted(coppie, reverse=True):
        if i not in scelta and sid not in usate:
            scelta[i] = sid; usate.add(sid)
    return scelta

out = {}
step = [c for c in quiz["checkpoint"] if c["fonte"] == "step"]
testi = [(a["modulo"], a["titolo"] + " " + a["consegna"] + " " + " ".join(v[0] if isinstance(v, list) else v for v in a["voci"])) for a in att]
testi += [(c["modulo"], c["domanda"] + " " + " ".join(c["opzioni"])) for c in step]
scelta = assegna(testi)
for j, c in enumerate(step):
    sid = scelta[len(att) + j]
    out[sid] = {"titolo": "Prova tu", "intro": (c["scenario"] + " " if c.get("scenario") else "") + c["domanda"], "campi": [
        {"h": "La tua risposta", "tipo": "scelta", "opzioni": c["opzioni"], "giuste": [c["opzioni"][0]], "spiega": c["spiegazione"]}]}
for j, a in enumerate(att):
    sid = scelta[j]
    titolo = "Prova tu: " + re.sub(r"^Esercitazione( pratica)?:\s*", "", a["titolo"])
    if a["tipo"] == "cls":
        campi = [{"h": t, "tipo": "scelta", "opzioni": a["categorie"], "giuste": [a["categorie"][c]], "spiega": f"{t}: {a['categorie'][c]}."} for t, c in a["voci"]]
    elif a["tipo"] == "ord":
        n = len(a["voci"]); num = [str(i + 1) for i in range(n)]
        campi = [{"h": t, "tipo": "scelta", "opzioni": num, "giuste": [str(i + 1)], "spiega": f"È il passo {i + 1} di {n}."} for i, t in enumerate(a["voci"])]
        campi = campi[1::2] + campi[0::2]  # le voci mescolate: l'ordine giusto non si legge dall'alto in basso
    else:  # pick
        campi = [{"h": t, "tipo": "scelta", "opzioni": ["Sì", "No"], "giuste": ["Sì" if v else "No"], "spiega": "Sì." if v else "No."} for t, v in a["voci"]]
    out[sid] = {"titolo": titolo, "intro": a["consegna"], "colonne": 1 if a["tipo"] == "ord" else 2, "campi": campi}

json.dump({"nota": f"Attività del committente {corso}: domande di controllo, classificazioni, ordinamenti e selezioni come slide «Prova tu» (non bloccanti).",
           "slide": dict(sorted(out.items()))}, open(P / "_esercizi-interattivi.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(f"{corso}: {len(out)} slide interattive ({len(step)} domande, {len(att)} esercitazioni)")
