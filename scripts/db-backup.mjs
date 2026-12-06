/**
 * Резервная копия базы: npm run db:backup
 *
 * Делает согласованную копию data/iagency.db (или DATABASE_PATH) через VACUUM INTO — безопасно при работающем сайте —
 * в data/backups/iagency-ГГГГ-ММ-ДДTЧЧ-ММ-СС.db, проверяет её (integrity_check) и оставляет последние BACKUP_KEEP копий
 * (по умолчанию 30). Копии с другими именами (например, сделанные вручную) не удаляются.
 * В копии есть хеши паролей и брифы: храните её так же бережно, как саму базу.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const file = process.env.DATABASE_PATH || path.join(root, "data", "iagency.db");
const dir = process.env.BACKUP_DIR || path.join(path.dirname(file), "backups");
const keep = Math.max(1, Number(process.env.BACKUP_KEEP) || 30);

if (!existsSync(file)) {
  console.error(`База не найдена: ${file}`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
const target = path.join(dir, `iagency-${stamp}.db`);
const db = new DatabaseSync(file, { timeout: 10000 });
db.prepare("VACUUM INTO ?").run(target);
db.close();

const check = new DatabaseSync(target, { readOnly: true });
const ok = check.prepare("PRAGMA integrity_check").get().integrity_check;
check.close();
if (ok !== "ok") {
  console.error(`Копия повреждена (${ok}): ${target}`);
  process.exit(1);
}

const AUTO = /^iagency-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.db$/;
const old = readdirSync(dir).filter((f) => AUTO.test(f)).sort().reverse().slice(keep);
for (const f of old) rmSync(path.join(dir, f));

const kb = Math.round(statSync(target).size / 1024);
console.log(`Готово: ${target} (${kb} КБ). Удалено старых копий: ${old.length}. Хранится последних: ${keep}.`);
