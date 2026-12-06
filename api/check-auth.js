// api/check-auth.js
const crypto = require('crypto');

const WHOP_API_KEY = process.env.WHOP_API_KEY;
const WHOP_PRODUCT_ID = process.env.WHOP_PRODUCT_ID;
const SESSION_SECRET = process.env.SESSION_SECRET;
const BYPASS_EMAILS = process.env.BYPASS_EMAILS || '';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const SESSION_DAYS = 30;

// Zeitlich begrenzte Demo-Zugänge (z.B. für Kooperationspartner)
// expires im Format 'YYYY-MM-DD'
const DEMO_ACCESS = {
  'westerwinter@dehoga-nrw.de': { expires: '2026-08-15' },
  'franz.perner@wkbgld.at': { expires: '2026-08-15' },
  'z.asel@dehogabw.de': { expires: '2026-11-15' },
  'natascha.kummer@wkbgld.at': { expires: '2026-09-02' },
  'info@gastronomen.koeln': { expires: '2026-10-31' },
  'koslowski@progres.de': { expires: '2026-09-16' },
  'kahnert@kh-handwerk.de': { expires: '2026-10-14' },
  'office@bvgg.eu': { expires: '2026-12-09' },
  'info@avvazon.com': { expires: '2026-12-03' },
  'veddel-diner@outlook.de': { expires: '2026-11-27' },
  'sen@progres.de': { expires: '2026-12-07' },
  'arda.rah.sueer@gmail.com': { expires: '2026-12-01' },
  'ottensergastro@gmx.de': { expires: '2026-12-03' },
  'servus@sorryjohnny.de': { expires: '2026-12-03' },
  'info@schiffercafe.de': { expires: '2026-12-03' },
  'info@sueden-cafe.de': { expires: '2026-12-03' },
  'hausboehmer@web.de': { expires: '2026-12-12' }
};

// Dauerhaft freie Zugänge (kein Ablaufdatum). Wichtig: Sie müssen sich trotzdem
// mit ihrem eigenen Passwort anmelden (anders als die befristeten Demo-Zugänge).
const DAUERZUGAENGE = [
  'elpis.ai2025@gmail.com'
];

function getDemoAccess(email) {
  const entry = DEMO_ACCESS[email.toLowerCase()];
  if (!entry) return null;
  const expiryMs = new Date(entry.expires + 'T23:59:59').getTime();
  if (Date.now() > expiryMs) return null; // abgelaufen
  return { expiryMs };
}

// Automatische 7-Tage-Testzugänge aus der Supabase-Tabelle "testzugaenge"
// (wird von der Telefonliste per Google Apps Script befüllt, Spalte gueltig_bis = letzter gültiger Tag).
// Gleiche Logik wie DEMO_ACCESS; bei jedem Fehler einfach null, damit der Login nie dadurch blockiert wird.
async function getTestzugang(email) {
  try {
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/testzugaenge?email=eq.${encodeURIComponent(email.toLowerCase())}&gueltig_bis=gte.${heute}&select=gueltig_bis&limit=1`,
      { headers: { 'apikey': SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}` } }
    );
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const expiryMs = new Date(rows[0].gueltig_bis + 'T23:59:59').getTime();
    if (Date.now() > expiryMs) return null; // abgelaufen
    return { expiryMs };
  } catch (e) { return null; }
}

// Zugänge, die in filial_gruppen als "nur Zentrale" markiert sind (eigenständiges Zentrale-Produkt, ohne normales Abo)
async function istNurZentrale(email) {
  try {
    // Ablaufdatum (Spalte gueltig_bis, leer = unbegrenzt; der letzte Tag gilt noch)
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/zentrale_plaene?zentrale_email=eq.${encodeURIComponent(email.toLowerCase())}&nur_zentrale=eq.true&or=(gueltig_bis.is.null,gueltig_bis.gte.${heute})&select=zentrale_email&limit=1`,
      { headers: { 'apikey': SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}` } }
    );
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) { return false; }
}

function signSession(email, customExpiryMs) {
  const expires = customExpiryMs || (Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const data = `${email}|${expires}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
  return Buffer.from(`${data}|${sig}`).toString('base64');
}

function hashPassword(password) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(password).digest('hex');
}

async function getProfile(email) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?email=eq.${encodeURIComponent(email.toLowerCase())}&select=password_hash`,
    {
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      }
    }
  );
  if (!response.ok) return null;
  const data = await response.json();
  return data && data.length > 0 ? data[0] : null;
}

// Protokolliert jeden erfolgreichen Login (auch Demo-/Bypass-Zugänge) in der Tabelle login_log.
// Fehler beim Protokollieren dürfen den Login selbst niemals blockieren, daher try/catch ohne throw.
async function logLogin(email) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/login_log`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.toLowerCase() }),
    });
  } catch (e) {
    // bewusst stumm — Logging darf den Login nicht gefährden
  }
}

// Hat diese E-Mail ein Abo beim Whop-Produkt? true / false / 'fehler' (Whop nicht erreichbar)
async function whopHatAbo(email) {
  try {
    const membershipRes = await fetch(
      `https://api.whop.com/v5/company/memberships?product_id=${WHOP_PRODUCT_ID}`,
      { headers: { 'Authorization': `Bearer ${WHOP_API_KEY}`, 'Content-Type': 'application/json' } }
    );
    if (!membershipRes.ok) return 'fehler';
    const membershipData = await membershipRes.json();
    const memberships = membershipData.data || [];
    for (const membership of memberships) {
      const userId = membership.user_id;
      if (!userId) continue;
      const userRes = await fetch(
        `https://api.whop.com/v5/company/users/${userId}`,
        { headers: { 'Authorization': `Bearer ${WHOP_API_KEY}`, 'Content-Type': 'application/json' } }
      );
      if (!userRes.ok) continue;
      const user = await userRes.json();
      if (user.email?.toLowerCase() === email.toLowerCase()) return true;
    }
    return false;
  } catch (e) { return 'fehler'; }
}

// Sammel-Abo: Standort einer Zentrale, deren Chef ein Sammel-Abo hat (zentrale_plaene.sammel = true)
// und selbst ein gültiges Whop-Abo besitzt. Der Standort braucht dann kein eigenes Abo.
async function istSammelStandort(email) {
  try {
    const h = { 'apikey': SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}` };
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/filial_gruppen?filiale_email=eq.${encodeURIComponent(email.toLowerCase())}&status=neq.getrennt&select=zentrale_email&limit=10`,
      { headers: h }
    );
    if (!r.ok) return false;
    const rows = await r.json();
    if (!Array.isArray(rows)) return false;
    for (const row of rows) {
      const zEmail = String(row.zentrale_email || '').toLowerCase();
      if (!zEmail || zEmail === email.toLowerCase()) continue;
      const pr = await fetch(
        `${SUPABASE_URL}/rest/v1/zentrale_plaene?zentrale_email=eq.${encodeURIComponent(zEmail)}&sammel=eq.true&select=zentrale_email&limit=1`,
        { headers: h }
      );
      if (!pr.ok) continue;
      const plan = await pr.json();
      if (!Array.isArray(plan) || plan.length === 0) continue;
      if ((await whopHatAbo(zEmail)) === true) return true;
    }
    return false;
  } catch (e) { return false; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, password, step } = req.body;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Ungültige E-Mail-Adresse' });
  }

  const bypassList = BYPASS_EMAILS.split(',').map(e => e.trim().toLowerCase());
  const isBypass = bypassList.includes(email.toLowerCase());
  // null wenn weder Demo-Zugang (Liste oben) noch automatischer Testzugang (Tabelle) gültig ist
  const demoAccess = getDemoAccess(email) || await getTestzugang(email);
  const isDemo = !!demoAccess;
  const hasFreeAccess = isBypass || isDemo;
  const nurZentrale = hasFreeAccess ? false : await istNurZentrale(email);

  // SCHRITT: check_email — prüft Whop + ob Passwort bereits gesetzt
  if (step === 'check_email') {

    const istDauerzugang = DAUERZUGAENGE.includes(email.toLowerCase());
    if (!hasFreeAccess && !nurZentrale && !istDauerzugang) {
      // Whop-Prüfung (eigenes Abo) oder Standort eines Sammel-Abos
      let found = await whopHatAbo(email);
      if (found === 'fehler') {
        return res.status(500).json({ error: 'Whop API nicht erreichbar' });
      }
      if (!found) found = await istSammelStandort(email);
      if (!found) {
        return res.status(403).json({ error: 'Kein aktives Gastro-OS Abonnement für diese E-Mail gefunden.' });
      }
    }

    const profile = await getProfile(email);
    const hasPassword = !!(profile && profile.password_hash);
    return res.status(200).json({ hasPassword });
  }

  // SCHRITT: login — Passwort prüfen + Session setzen
  if (step === 'login') {
    if (!password) {
      return res.status(400).json({ error: 'Passwort fehlt.' });
    }

    if (hasFreeAccess) {
      // Bei Demo-Zugang: Session darf nicht länger laufen als der Demo-Zeitraum
      const customExpiryMs = isDemo ? demoAccess.expiryMs : null;
      const token = signSession(email, customExpiryMs);
      const maxAge = isDemo
        ? Math.floor((demoAccess.expiryMs - Date.now()) / 1000)
        : SESSION_DAYS * 86400;
      res.setHeader('Set-Cookie',
        `gastro_os_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
      );
      await logLogin(email);
      return res.status(200).json({ success: true });
    }

    const profile = await getProfile(email);
    if (!profile || !profile.password_hash) {
      return res.status(403).json({ error: 'Kein Passwort gesetzt. Bitte neu anmelden.' });
    }

    const hash = hashPassword(password);
    if (hash !== profile.password_hash) {
      return res.status(403).json({ error: 'Falsches Passwort. Bitte versuche es erneut.' });
    }

    // Zentrale-Zugänge: Session-Cookie (endet beim Schließen des Browsers), serverseitig max. 1 Tag
    const kurz = nurZentrale;
    const token = signSession(email, kurz ? Date.now() + 86400000 : null);
    res.setHeader('Set-Cookie',
      `gastro_os_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax${kurz ? '' : `; Max-Age=${SESSION_DAYS * 86400}`}`
    );
    await logLogin(email);
    return res.status(200).json({ success: true, ziel: kurz ? '/zentrale.html' : '/dashboard.html' });
  }

  return res.status(400).json({ error: 'Ungültiger Schritt.' });
}
