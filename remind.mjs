// Rutia：毎晩、Discordに「今日まだのもの」を流すスクリプト（GitHub Actionsで動かす）
import admin from 'firebase-admin';

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = admin.firestore();
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
const okHook = u => /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u || '');
const clean = t => String(t || '').replace(/[*_`~|@<>\\]/g, '').slice(0, 40);

const groups = (await db.collection('groups').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(g => okHook(g.webhook));
const members = (await db.collection('members').get()).docs.map(d => ({ id: d.id, ...d.data() }));

for (const g of groups) {
  const lines = [], mentions = [];
  let total = 0, done = 0;
  for (const m of members) {
    if (!(m.joined || []).includes(g.id)) continue;
    const hs = Object.values(m.habits || {}).filter(h =>
      (h.groups || []).includes(g.id) && !h.grad && h.unit !== '週' &&
      !(h.start && h.start > today) && !(h.brk && h.brk >= today) && !(h.until && h.until < today));
    if (!hs.length) continue;
    total++;
    const notYet = hs.filter(h => !(h.recent || []).includes(today));
    if (!notYet.length) { done++; continue; }
    const d = m.discord || {};
    if (!d.remind) continue;
    const id = /^\d{17,20}$/.test(d.id || '') ? d.id : '';
    if (id) mentions.push(id);
    lines.push(`${id ? `<@${id}>` : `**${clean(m.nick) || 'メンバー'}**`}：${notYet.map(h => clean(h.title)).join('、')}`);
  }
  if (!total) continue;
  let content = null;
  if (lines.length) content = `🌙 **${clean(g.name)}** 今日まだのもの（${done}/${total}人がぜんぶできた）\n${lines.join('\n')}\nあと少し、いっしょにがんばろう！`;
  else if (done === total) content = `🎉 **${clean(g.name)}** 今日は全員ぜんぶできた！`;
  if (!content) continue;
  const r = await fetch(g.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { users: mentions } }) });
  console.log(g.name, r.status);
}
