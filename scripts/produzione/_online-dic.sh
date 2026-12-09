#!/usr/bin/env bash
# Messa in catalogo IN BOZZA di un corso del catalogo di dicembre (09/12/2026), dopo il caricamento su Stream:
# riconcilia (0 doppioni) → manifest col titolo del registro → prova a secco → ingest sviluppo e produzione → scheda.
# Si ferma al primo errore. Uso: bash scripts/produzione/_online-dic.sh <corso>   (registro: produzione/<corso>/_log-online.txt)
set -u; c="$1"; cd "$(dirname "$0")/../.."; L="produzione/$c/_log-online.txt"
log(){ echo "[$(date +%H:%M)] $*" | tee -a "$L"; }
prod=$(grep -E '^PROD_DATABASE_URL=' .env | cut -d= -f2- | tr -d '"')
r=$(node scripts/produzione/_riconcilia.mjs $c --elimina-doppioni 2>&1 | tail -1); log "riconcilia: $r"
echo "$r" | grep -q "durate anomale 0" || { log "FERMO: riconciliazione"; exit 1; }
node scripts/produzione/make-manifest.mjs $c --slides-dir slide-in/$c > /dev/null 2>>"$L" || { log "FERMO: manifest"; exit 1; }
python - "$c" <<'PY'
import json,sys
c=sys.argv[1]; t=json.load(open("produzione/_pubblica-dic2026.json",encoding="utf-8"))[c]["titolo"]
p=f"produzione/{c}/manifest.json"; m=json.load(open(p,encoding="utf-8")); m["title"]=t
json.dump(m,open(p,"w",encoding="utf-8"),ensure_ascii=False,indent=2)
PY
# niente prova a secco: l'ingest vero fa gli stessi controlli (schema, durate ±1s, monte ore) PRIMA di scrivere
# l'ingest crea il corso GIÀ PUBBLICATO: subito in bozza, prima che compaia in catalogo senza prezzo né ok dell'utente
# 09/12: prima la produzione (lo sviluppo si allinea dopo, con --sviluppo)
if [ "${2:-}" = "--sviluppo" ]; then
id=$(npx tsx scripts/produzione/build-course.ts $c 2>&1 | tee -a "$L" | grep -oE "Corso ingestato: [0-9a-f-]+" | cut -d' ' -f3); [ -n "$id" ] || { log "FERMO: ingest sviluppo"; exit 1; }
log "sviluppo: $(npx tsx scripts/produzione/_bozza.ts $id 2>&1 | tail -1)"
log "scheda: $(npx tsx scripts/produzione/_scheda-dic.ts $c 2>&1 | tail -1)"; exit 0
fi
id=$(DATABASE_URL="$prod" npx tsx scripts/produzione/build-course.ts $c 2>&1 | tee -a "$L" | grep -oE "Corso ingestato: [0-9a-f-]+" | cut -d' ' -f3); [ -n "$id" ] || { log "FERMO: ingest produzione"; exit 1; }
log "produzione: $(npx tsx scripts/produzione/_bozza.ts $id --prod 2>&1 | tail -1) · id $id"
log "scheda: $(npx tsx scripts/produzione/_scheda-dic.ts $c --prod 2>&1 | tail -1)"
log "=== IN CATALOGO (bozza) $c"
