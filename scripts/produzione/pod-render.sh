#!/usr/bin/env bash
# Render di un corso su UNA GPU con N PROCESSI paralleli (satura la 4090: da sola MuseTalk
# usa 4-7GB su 24 ed e' spesso <50% util -> 2-3 processi ~raddoppiano la resa). Ogni processo
# prende una fetta delle slide pendenti, renderizza col worker (bbox fissa+naturalizza+gate),
# carica su R2. Idempotente: le clip gia' .ok su R2 si saltano.
#
# Uso: bash pod-render.sh <corso> <processi> [base]
# Flotta: esporta SHARD_INDEX=<i> SHARD_TOTAL=<N> per far prendere a questo pod solo
# la sua fetta (md5(id)%N==i). Il pod "finisher" gira con SHARD_TOTAL=1 (vede tutto il
# pendente) per chiudere i buchi dei pod revocati.
set -uo pipefail
CORSO="${1:?corso}"; NPROC="${2:-2}"; BASE="${3:-/workspace/asset/base-produzione.mp4}"
cd /workspace
source /workspace/r2.env
export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
       RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
       RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
       RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT" RCLONE_S3_NO_CHECK_BUCKET=true
R2="r2:${R2_BUCKET}"
export PRODUZIONE_ROOT=/workspace/produzione MUSETALK_DIR=/workspace/MuseTalk \
       R2_AUDIO_REMOTE="$R2/audio-master" R2_REMOTE="$R2" \
       MUSETALK_BBOX_SHIFT=-7 MUSETALK_EXTRA_MARGIN=8 MUSETALK_PARSING_MODE=jaw MUSETALK_FIXED_BBOX=0 \
       MUSETALK_DRIVE_DB=-12 POST_MODE=v1 FFMPEG=/usr/bin/ffmpeg FFPROBE=/usr/bin/ffprobe
export PATH=/workspace/bin:$PATH   # ffmpeg di sistema (libx264) davanti a quello di conda

mkdir -p /workspace/produzione/"$CORSO"
rclone copyto "$R2/audio-master/$CORSO/audio-map.json" /workspace/produzione/"$CORSO"/audio-map.json 2>/dev/null \
  || rclone copyto "$R2/../$CORSO/audio-map.json" /workspace/produzione/"$CORSO"/audio-map.json 2>/dev/null || true
# lista slide PENDENTI = attese, meno le .ok su R2, meno quelle di ALTRI shard.
# SHARD deterministico: con SHARD_TOTAL>1 questo pod prende SOLO gli id per cui
# md5(id) % SHARD_TOTAL == SHARD_INDEX. Fette disgiunte, nessun coordinamento, nessun
# doppione tra pod. I buchi di un pod morto li recupera un pod "finisher" (SHARD_TOTAL=1,
# che vede TUTTO il pendente) grazie ai marcatori .ok idempotenti.
python - "$CORSO" <<'PY' > /workspace/pending.txt
import json,sys,subprocess,os,hashlib
c=sys.argv[1]; b=os.environ["R2_BUCKET"]
# SHARD_INDEX puo essere un elenco "3,17": una macchina con piu schede prende piu fette (08/12/2026)
si={int(x) for x in os.environ.get("SHARD_INDEX","0").split(",")}; st=int(os.environ.get("SHARD_TOTAL","1"))
solo=os.environ.get("SOLO_MODULO","")  # es. m01 -> pilota su un solo modulo
am=json.load(open(f"/workspace/produzione/{c}/audio-map.json"))
ids=[k for k in am if not k.startswith("_")]
if solo: ids=[i for i in ids if f"_{solo}_" in i]
env=dict(os.environ)
out=subprocess.run(["rclone","lsf",f"r2:{b}/avatar-clips/{c}/","--include","*.mp4.ok"],
                   capture_output=True,text=True,env=env).stdout.split()
done={x[:-7] for x in out if x.endswith(".mp4.ok")}
def inshard(x): return st<=1 or (int(hashlib.md5(x.encode()).hexdigest(),16) % st) in si
for i in ids:
    if i not in done and inshard(i): print(i)
PY
# macchine con piu schede: NPROC processi PER SCHEDA, ognuno vede solo la sua (CUDA_VISIBLE_DEVICES).
# Con una scheda sola il comportamento e identico a prima.
NGPU=$(nvidia-smi -L 2>/dev/null | grep -c "^GPU" || true); [ "${NGPU:-0}" -ge 1 ] || NGPU=1
NTOT=$((NPROC * NGPU))
N=$(wc -l < /workspace/pending.txt)
echo "== $CORSO: $N slide pendenti, $NPROC processi per scheda su $NGPU schede"
[ "$N" -eq 0 ] && { echo "niente da fare"; exit 0; }

# PREP BASE UNA VOLTA prima di sdoppiare: se N processi partono insieme, tutti vedono la base
# "non preparata" e la preparano sulla STESSA cartella results/.../avatars/<id> -> corruzione.
# Renderizzo la prima clip da solo (fa la prep + 1 clip), poi le altre in parallelo (prep gia' fatta).
if [ "$NTOT" -gt 1 ]; then
  FIRST=$(head -1 /workspace/pending.txt)
  echo "== prep base una volta (render della prima clip $FIRST) ..."
  python /workspace/toolkit/render-avatar.py "$CORSO" --only "$FIRST" --base "$BASE" --batch 20 --purge-local \
    > /workspace/render-prep.log 2>&1 || { echo "PREP BASE FALLITA"; tail -20 /workspace/render-prep.log; exit 1; }
  tail -n +2 /workspace/pending.txt > /workspace/pending.next && mv /workspace/pending.next /workspace/pending.txt
  N=$(wc -l < /workspace/pending.txt)
  [ "$N" -eq 0 ] && { echo "solo 1 clip, gia' fatta in prep"; exit 0; }
fi

# split in NPROC fette e lancia — OGNI PROCESSO CON LA SUA COPIA AVATAR (hardlink prep):
# i processi paralleli sullo stesso avatar condividono results/.../avatars/<id>/tmp/ e
# temp.mp4 -> si corrompono a vicenda (scoperto al pilota 2026-07-19). Base+pingpong+dir
# avatar clonati per-processo: la prep (latents/imgs/mask) e' riusata via hardlink, 0 disco.
AV="$MUSETALK_DIR/results/v15/avatars"
BSTEM=$(basename "$BASE" .mp4)
split -n l/"$NTOT" -d -a 3 /workspace/pending.txt /workspace/shard-
pids=()
i=0
for f in /workspace/shard-*; do
  ids=$(paste -sd, "$f")
  [ -z "$ids" ] && continue
  if [ "$i" -eq 0 ]; then
    PBASE="$BASE"    # il primo processo usa l'avatar master (gia' preparato)
  else
    PBASE="$(dirname "$BASE")/$BSTEM-w$i.mp4"
    cp -n "$BASE" "$PBASE"
    cp -n "$(dirname "$BASE")/$BSTEM-pingpong.mp4" "$(dirname "$BASE")/$BSTEM-w$i-pingpong.mp4"
    [ -d "$AV/evalis_$BSTEM-w$i-pingpong" ] || cp -al "$AV/evalis_$BSTEM-pingpong" "$AV/evalis_$BSTEM-w$i-pingpong"
  fi
  ( CUDA_VISIBLE_DEVICES=$((i % NGPU)) python /workspace/toolkit/render-avatar.py "$CORSO" --only "$ids" --base "$PBASE" --batch 20 --purge-local \
      > "/workspace/render-$(basename $f).log" 2>&1 ) &
  pids+=($!)
  i=$((i+1))
done
rc=0; for p in "${pids[@]}"; do wait "$p" || rc=1; done
echo "== $CORSO render finito (rc=$rc). Clip su $R2/avatar-clips/$CORSO/"
exit $rc
