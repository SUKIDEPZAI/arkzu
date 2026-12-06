// Kiểm tra: mọi import tương đối trỏ tới file tồn tại, và tên named-import có được export.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const root = resolve(new URL('../src', import.meta.url).pathname);
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p); } })(root);

const exportsOf = (src) => {
  const s = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:class|function|const|let)\s+([A-Za-z0-9_$]+)/g)) s.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((n) => s.add(n.trim().split(/\s+as\s+/).pop()));
  return s;
};
let errors = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/import\s+(?:([\s\S]*?)\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
    const target = resolve(dirname(f), m[2]);
    if (m[2].endsWith('.css')) { if (!existsSync(target)) { console.error(`✗ ${f}: thiếu ${m[2]}`); errors++; } continue; }
    if (!existsSync(target)) { console.error(`✗ ${f}: không tìm thấy ${m[2]}`); errors++; continue; }
    const named = /\{([^}]+)\}/.exec(m[1] || '');
    if (named) {
      const ex = exportsOf(readFileSync(target, 'utf8'));
      for (const n of named[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean))
        if (!ex.has(n)) { console.error(`✗ ${f}: '${n}' không được export bởi ${m[2]}`); errors++; }
    }
  }
}
console.log(errors ? `Import check: ${errors} lỗi` : `Import check OK (${files.length} file)`);
process.exit(errors ? 1 : 0);
