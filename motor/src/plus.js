// Abonnement+: én time med Thomas pr. kvartal. Brugeren bestiller timen, Thomas får en mail, status følges i appen.
// Motoren ser aldrig papiret; brugeren sender det selv, hvis brugeren vil.
import { json, fail, readJson, now, newId } from './util.js';
import { requireUser, isActive } from './auth.js';
import { sendMail } from './mail.js';

// Kvartalsnøgle, fx 2026-Q4.
export function kvartalKey(ts = now()) {
  const d = new Date(ts * 1000);
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

export function planNavn(plan) {
  return plan === 'plus' ? 'Abonnement+' : 'Abonnement';
}

async function planFor(env, user) {
  const sub = await env.DB.prepare('SELECT status, current_period_end, plan FROM subscriptions WHERE user_id = ?').bind(user.id).first();
  return { sub, plan: sub?.plan || 'basis', active: isActive(sub, user) };
}

// GET /plus/samtaler: brugerens egne samtaler, nyeste først.
export async function listSamtaler(request, env) {
  const user = await requireUser(request, env);
  const { plan } = await planFor(env, user);
  const rows = await env.DB.prepare('SELECT id, kvartal, status, note, requested_at, booked_at, held_at FROM samtaler WHERE user_id = ? ORDER BY requested_at DESC LIMIT 20').bind(user.id).all();
  return json({ plan, kvartal: kvartalKey(), samtaler: rows.results || [] });
}

// POST /plus/samtale {note}: bestil kvartalets time. Én pr. kvartal; findes den, returneres den.
export async function bestilSamtale(request, env) {
  const user = await requireUser(request, env);
  const { plan, active } = await planFor(env, user);
  if (!active) return fail(402, 'no_subscription', 'Timen kræver et aktivt abonnement.');
  if (plan !== 'plus' && !user.admin) return fail(403, 'no_plus', 'Timen med Thomas hører til Abonnement+.');
  const body = await readJson(request, 20_000).catch(() => ({}));
  const note = String(body.note || '').replace(/[»«“”]/g, '"').slice(0, 1000);
  const kvartal = kvartalKey();
  const existing = await env.DB.prepare('SELECT id, kvartal, status, note, requested_at, booked_at, held_at FROM samtaler WHERE user_id = ? AND kvartal = ?').bind(user.id, kvartal).first();
  if (existing) return json({ samtale: existing, ny: false });
  const s = { id: newId(), kvartal, status: 'bestilt', note: note || null, requested_at: now(), booked_at: null, held_at: null };
  await env.DB.prepare('INSERT INTO samtaler (id, user_id, kvartal, status, note, requested_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(s.id, user.id, kvartal, 'bestilt', s.note, s.requested_at, now()).run();
  // Mail til Thomas og kvittering til brugeren. Fejler mailen, står bestillingen stadig.
  const admins = String(env.ADMIN_EMAILS || '').split(',').map(x => x.trim()).filter(Boolean);
  const mails = [];
  for (const to of admins) mails.push(sendMail(env, { to, subject: `Time bestilt: ${user.email}, ${kvartal}`, text: `${user.email} har bestilt kvartalets time (${kvartal}).\n\nBesked fra brugeren: ${note || '(ingen)'}\n\nSvar brugeren direkte med tider. Markér timen som booket eller afholdt via POST /admin/samtale med id ${s.id}.` }));
  mails.push(sendMail(env, { to: user.email, subject: 'Din time med Thomas er bestilt', text: `Du har bestilt kvartalets time (${kvartal}).\n\nThomas vender tilbage med tider inden for to hverdage. Har du sendt dit papir med, læser han det først. Ellers tag det med til samtalen.\n\nThomas Friisnæs · friisnaes.com` }));
  const results = await Promise.allSettled(mails);
  const mailOk = results.every(r => r.status === 'fulfilled');
  return json({ samtale: s, ny: true, mail: mailOk ? 'sendt' : 'fejlede' });
}

// POST /admin/samtale {id, status: booket|afholdt|aflyst, note}
export async function adminSamtale(request, env) {
  const user = await requireUser(request, env);
  if (!user.admin) return fail(403, 'forbidden', 'Kun admin.');
  const body = await readJson(request, 20_000).catch(() => ({}));
  const status = String(body.status || '');
  if (!['bestilt', 'booket', 'afholdt', 'aflyst'].includes(status)) return fail(400, 'bad_status', 'Status skal være bestilt, booket, afholdt eller aflyst.');
  const id = String(body.id || '');
  const row = await env.DB.prepare('SELECT id FROM samtaler WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'not_found', 'Ingen samtale med det id.');
  await env.DB.prepare('UPDATE samtaler SET status = ?, booked_at = CASE WHEN ? = ? THEN ? ELSE booked_at END, held_at = CASE WHEN ? = ? THEN ? ELSE held_at END, note = COALESCE(?, note), updated_at = ? WHERE id = ?')
    .bind(status, status, 'booket', now(), status, 'afholdt', now(), body.note ? String(body.note).slice(0, 1000) : null, now(), id).run();
  return json({ ok: true, id, status });
}

// POST /admin/plan {email, plan: basis|plus}: sæt plan, indtil Stripe gør det.
export async function adminPlan(request, env) {
  const user = await requireUser(request, env);
  if (!user.admin) return fail(403, 'forbidden', 'Kun admin.');
  const body = await readJson(request, 20_000).catch(() => ({}));
  const plan = String(body.plan || '');
  if (!['basis', 'plus'].includes(plan)) return fail(400, 'bad_plan', 'Plan skal være basis eller plus.');
  const email = String(body.email || '').trim().toLowerCase();
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (!u) return fail(404, 'not_found', 'Ingen bruger med den mail.');
  await env.DB.prepare('INSERT INTO subscriptions (user_id, status, plan, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at')
    .bind(u.id, 'none', plan, now()).run();
  return json({ ok: true, email, plan });
}

// GET /admin/samtaler: alle bestilte og bookede samtaler, med mail.
export async function adminSamtaler(request, env) {
  const user = await requireUser(request, env);
  if (!user.admin) return fail(403, 'forbidden', 'Kun admin.');
  const rows = await env.DB.prepare('SELECT s.id, s.kvartal, s.status, s.note, s.requested_at, s.booked_at, s.held_at, u.email FROM samtaler s JOIN users u ON u.id = s.user_id ORDER BY s.requested_at DESC LIMIT 200').all();
  return json({ samtaler: rows.results || [] });
}
