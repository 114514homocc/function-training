#!/usr/bin/env node
/**
 * 函数实验室 · 统一题库「每周更新」发布脚本
 * ------------------------------------------------------------------
 * 纯静态：不依赖服务器 / 后端。它只做两件事：
 *   1) 写入 bank/weeks/<周次>.json（本周新增 / 替换的题目包）
 *   2) 更新 bank/manifest.json（当前周次、更新日期、更新记录）
 * 部署（Netlify / GitHub Pages / 任意静态托管 / 甚至直接覆盖文件夹）
 * 之后，用户下次打开页面会自动拉取 manifest + 新周包并热应用。
 *
 * 用法：
 *   node bank/tools/publish-week.mjs --week 2026-W53 --updated 2027-01-02 \
 *        --note "新增高三 2 题，替换精修 1 题" --items path/to/items.json
 *
 * items.json 结构（两种写法都支持）：
 *   [ { "op": "add", "q": { ...完整题目 } },
 *     { "op": "replace", "q": { ...完整题目（同 uid 覆盖） } } ]
 *   或 { "items": [ ... ] }
 *
 * 选项：
 *   --week       必填，ISO 周次，如 2026-W53
 *   --updated    必填，更新日期 YYYY-MM-DD
 *   --note       本周更新说明（可含简单 HTML，如 <sup>）
 *   --items      必填，题目包 JSON 文件路径
 *   --dir        题库目录，默认脚本所在目录的上一级（即 bank/）
 *   --force      允许覆盖已存在的周包 / 把已存在的 uid 当新增写入
 *   --dry-run    只校验并打印结果，不写文件
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf('--' + name);
  if (i < 0) return def;
  const v = args[i + 1];
  return v && !v.startsWith('--') ? v : true;
}
const week = arg('week');
const updated = arg('updated');
const note = arg('note', '');
const itemsFile = arg('items');
const dir = path.resolve(arg('dir', path.join(HERE, '..')));
const force = !!arg('force', false);
const dry = !!arg('dry-run', false);

function fail(msg) { console.error('✗ ' + msg); process.exit(1); }
if (!week || week === true) fail('缺少 --week，例如 --week 2026-W53');
if (!/^\d{4}-W\d{2}$/.test(String(week))) fail('--week 格式应为 YYYY-Www，例如 2026-W53');
if (!updated || updated === true) fail('缺少 --updated，例如 --updated 2027-01-02');
if (!/^\d{4}-\d{2}-\d{2}$/.test(String(updated))) fail('--updated 格式应为 YYYY-MM-DD');
if (!itemsFile || itemsFile === true) fail('缺少 --items，例如 --items new-items.json');

const manifestPath = path.join(dir, 'manifest.json');
if (!fs.existsSync(manifestPath)) fail('找不到 ' + manifestPath);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(manifest.weeks)) fail('manifest.json 缺少 weeks 数组');

const rawItems = JSON.parse(fs.readFileSync(path.resolve(String(itemsFile)), 'utf8'));
const list = Array.isArray(rawItems) ? rawItems : (rawItems && Array.isArray(rawItems.items) ? rawItems.items : null);
if (!list || !list.length) fail('items 文件里没有题目（应为数组或 { items: [...] }）');

const existingPack = path.join(dir, 'weeks', week + '.json');
if (fs.existsSync(existingPack) && !force) fail('周包已存在：' + existingPack + '（如需覆盖请加 --force）');
if (manifest.weeks.some(w => w && w.week === week) && !force) fail('manifest 已记录 ' + week + '（如需覆盖请加 --force）');

// 收集已有 uid，便于提示 add/replace 是否合理
const known = new Set();
function collect(q) { if (q && q.uid) known.add(q.uid); }
try {
  const base = JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
  (base.questions || []).forEach(collect);
  for (const f of fs.readdirSync(path.join(dir, 'weeks'))) {
    if (!f.endsWith('.json')) continue;
    try { const p = JSON.parse(fs.readFileSync(path.join(dir, 'weeks', f), 'utf8')); (p.items || []).forEach(it => collect(it.q || it)); } catch (e) { }
  }
} catch (e) { }

function stripTags(s) {
  return String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}
const norm = [];
const problems = [];
for (const it of list) {
  const op = it && it.op === 'replace' ? 'replace' : 'add';
  const q = it && it.q ? it.q : it;
  if (!q || typeof q !== 'object') { problems.push('条目不是题目对象'); continue; }
  if (!q.uid || !/^[a-z0-9][a-z0-9\-]*$/i.test(String(q.uid))) { problems.push('条目缺少合法 uid（字母/数字/连字符）'); continue; }
  if (!q.stem) problems.push(q.uid + ' 缺少题干 stem');
  if (!q.topic) problems.push(q.uid + ' 缺少考点 topic');
  if (!['高一', '高二', '高三'].includes(q.grade)) problems.push(q.uid + ' 的 grade 应为 高一/高二/高三');
  if (op === 'replace' && !known.has(q.uid)) problems.push(q.uid + ' 未在 base.json / 既有周包中出现，无法作为「替换」命中已有题');
  const isChoice = q.type === 'single' || q.type === 'multi' || (!q.type && Array.isArray(q.opts));
  if (isChoice) {
    if (!Array.isArray(q.opts) || q.opts.length < 2) problems.push(q.uid + ' 缺少 opts');
    if (q.ans == null) problems.push(q.uid + ' 缺少 ans');
    else if (q.type === 'multi' || Array.isArray(q.ans)) {
      if (!Array.isArray(q.ans) || q.ans.some(k => !(Number(k) >= 0 && Number(k) < (q.opts || []).length))) problems.push(q.uid + ' 的 ans 越界');
    } else if (!(Number(q.ans) >= 0 && Number(q.ans) < (q.opts || []).length)) problems.push(q.uid + ' 的 ans 越界');
  } else if (!q.answer) problems.push(q.uid + '（填空/解答）缺少 answer');
  if (!q.an || !q.an.idea) problems.push(q.uid + ' 缺少 an.idea（思路分析）');
  norm.push({ op, q: Object.assign({ since: week }, it.q ? q : Object.assign({}, q, { since: q.since || week })) });
}
if (problems.length) {
  console.error('校验未通过：');
  problems.forEach(p => console.error('  - ' + p));
  if (!force) process.exit(1);
  console.warn('已带 --force，忽略上述问题继续写入。');
}

const st = norm.filter(x => x.op === 'replace').length;
const ad = norm.length - st;
const items = norm.map(x => ({ op: x.op, q: x.q }));
const pack = { schema: 1, week, updated, note: String(note || ('新增 ' + ad + ' 题' + (st ? '，替换 ' + st + ' 题' : ''))), items };
const entry = {
  week, updated, kind: 'weekly', note: pack.note, added: ad, replaced: st,
  file: 'weeks/' + week + '.json',
  items: norm.map(x => ({ op: x.op, uid: x.q.uid, title: stripTags(x.q.topic || x.q.uid), grade: x.q.grade || '' }))
};
const weeks = manifest.weeks.filter(w => w && w.week !== week);
weeks.unshift(entry);
weeks.sort((a, b) => String(b.week).localeCompare(String(a.week)));
manifest.weeks = weeks;
manifest.current = week;
manifest.updated = updated;

if (dry) {
  console.log('[dry-run] 将写入 ' + path.relative(dir, existingPack));
  console.log('[dry-run] manifest → current=' + week + ' updated=' + updated + ' weeks=' + weeks.length);
  console.log(JSON.stringify(entry, null, 2));
  process.exit(0);
}
fs.mkdirSync(path.join(dir, 'weeks'), { recursive: true });
fs.writeFileSync(existingPack, JSON.stringify(pack, null, 1) + '\n', 'utf8');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('✓ 已发布 ' + week + '（' + updated + '）：新增 ' + ad + ' 题，替换 ' + st + ' 题');
console.log('  · ' + path.relative(dir, existingPack));
console.log('  · ' + path.relative(dir, manifestPath) + '（current = ' + week + '）');
console.log('把整个站点目录重新部署（或覆盖上传）后，用户打开页面即自动生效。');

// ---- 供其它模块复用（如果被 import）----
export { };
