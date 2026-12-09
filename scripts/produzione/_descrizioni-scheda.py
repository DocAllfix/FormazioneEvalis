"""Descrizione di catalogo (un paragrafo) per i corsi del catalogo di dicembre e FAD-AI-04, dai materiali del corso:
titolo, ore, destinatari, obiettivi e moduli. Stile delle schede già online. Scrive produzione/<c>/_scheda.json.
Uso: python scripts/produzione/_descrizioni-scheda.py <corso> [...]"""
import asyncio, json, re, sys
from pathlib import Path
sys.path.insert(0, "scripts/produzione"); sys.stdout.reconfigure(encoding="utf-8")
import orchestratore as O
ESEMPIO = ("Il corso di base sulla sicurezza informatica dei sistemi di automazione e controllo industriale secondo la serie IEC 62443, "
  "per responsabili di impianto e di manutenzione, responsabili IT e OT, integratori, fornitori di automazione e consulenti: che cosa sono "
  "i sistemi IACS e perché l'OT è diverso dall'IT, come è organizzata la serie e chi fa che cosa, difesa in profondità, zone, condotti e "
  "livelli di sicurezza, la valutazione del rischio, il programma di sicurezza e il quadro normativo. Un caso di studio guida tutto il "
  "percorso, con esercitazioni da provare sullo schermo, esame finale e certificato.")
SIS = ("Scrivi la descrizione di catalogo di un corso online professionale, in italiano. Un solo paragrafo di 70-110 parole, nello stile "
  "dell'esempio: a chi si rivolge, che cosa si impara (temi concreti dei moduli, non slogan), come si studia (relatore su ogni slide, "
  "esercitazioni, esame finale e certificato). Niente superlativi, niente promesse non verificabili, niente elenchi puntati, niente "
  "prezzo. Non citare Anthropic come promotore. Rispondi SOLO JSON {\"description\": \"...\"}.\nESEMPIO: " + ESEMPIO)
reg = {r["corso"]: r for r in json.load(open("produzione/_catalogo-dic2026.json", encoding="utf-8"))["registro"]}
async def main():
    env = O.carica_env(); mdl = O.Modello(O.client_azure(env), env, {"input": 0, "output": 0, "chiamate": 0}); sem = asyncio.Semaphore(8)
    async def uno(c):
        P = Path(f"produzione/{c}"); d = json.loads((P / "_docx.json").read_text(encoding="utf-8"))
        st = (P / "struttura.md").read_text(encoding="utf-8")
        moduli = re.findall(r"\|\s*M\d+\s*\|([^|]+)\|([^|]+)\|", st)
        u = (f"TITOLO: {d.get('titolo_sintesi')}\nORE: {d.get('ore')}\nDETTAGLI: {'; '.join(d.get('dettagli', []))}\n"
             f"OBIETTIVI: {'; '.join(d.get('obiettivi', []))}\nMODULI:\n" + "\n".join(f"- {a.strip()}: {b.strip()[:300]}" for a, b in moduli))
        async with sem:
            r = await mdl.chiama([{"role": "system", "content": SIS}, {"role": "user", "content": u}], {"type": "json_object"})
        r = r if isinstance(r, dict) else json.loads(r)
        (P / "_scheda.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{c}: {len(r['description'].split())} parole", flush=True)
    await asyncio.gather(*(uno(c) for c in sys.argv[1:]))
asyncio.run(main())
