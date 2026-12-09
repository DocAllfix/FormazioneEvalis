// Mette IN BOZZA un corso appena ingestato (l'ingest lo crea già pubblicato). Uso: npx tsx scripts/produzione/_bozza.ts <id> [--prod]
import postgres from "postgres";
import "dotenv/config";
const id = process.argv[2]; const prod = process.argv.includes("--prod");
const sql = postgres((prod ? process.env.PROD_DATABASE_URL : process.env.DEV_DATABASE_URL)!, { prepare: false, max: 1 });
const r = await sql`update course set status = 'draft', updated_at = now() where id = ${id} returning slug, status`;
console.log(`${prod ? "PRODUZIONE" : "sviluppo"}: ${r.length ? `${r[0].slug} → ${r[0].status}` : "corso non trovato"}`);
await sql.end();
