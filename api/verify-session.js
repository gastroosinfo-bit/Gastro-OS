// api/verify-session.js
const crypto = require('crypto');
const SESSION_SECRET = process.env.SESSION_SECRET;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

function verifySession(token) {
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf8');
    const parts = decoded.split('|');
    if (parts.length !== 3) return null;
    const [email, expires, sig] = parts;
    if (Date.now() > parseInt(expires)) return null;
    const data = `${email}|${expires}`;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
    if (sig !== expected) return null;
    return email;
  } catch(e) {
    return null;
  }
}

// Zeitlich befristete Zugänge (z. B. kostenlose Testzugänge): ab dem
// hinterlegten Datum (inklusive) gilt die Sitzung als ungültig — greift
// zentral hier, also auf jeder Seite, die /api/verify-session nutzt.
// Ausnahme: Hat die E-Mail zusätzlich einen noch gültigen Eintrag in der
// Tabelle "testzugaenge", gilt der Zugang weiter (z. B. verlängerte Testzugänge).
const BEFRISTETE_ZUGAENGE = {
  'koslowski@progres.de': '2026-09-22',
  'z.asel@dehogabw.de': '2026-11-16',
  'natascha.kummer@wkbgld.at': '2026-09-15',
  'westerwinter@dehoga-nrw.de': '2026-09-15',
  'franz.perner@wkbgld.at': '2026-09-15',
  'info@gastronomen.koeln': '2026-11-01',
  'kahnert@kh-handwerk.de': '2026-10-15',
  'office@bvgg.eu': '2026-12-10',
  'info@avvazon.com': '2026-12-04',
  'veddel-diner@outlook.de': '2026-11-28',
  'sen@progres.de': '2026-12-08',
  'arda.rah.sueer@gmail.com': '2026-12-02',
  'ottensergastro@gmx.de': '2026-12-04',
  'servus@sorryjohnny.de': '2026-12-04',
  'info@schiffercafe.de': '2026-12-04',
  'info@sueden-cafe.de': '2026-12-04',
  'hausboehmer@web.de': '2026-12-13'
};

function heutigesDatumString() {
  const d = new Date();
  const j = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const t = String(d.getDate()).padStart(2, '0');
  return `${j}-${m}-${t}`;
}

// Hat diese E-Mail einen gültigen automatischen Testzugang (Tabelle "testzugaenge")?
// Bei jedem Fehler false.
async function hatTestzugang(email) {
  try {
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/testzugaenge?email=eq.${encodeURIComponent(email.toLowerCase())}&gueltig_bis=gte.${heute}&select=email&limit=1`,
      { headers: { 'apikey': SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}` } }
    );
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) { return false; }
}

export default async function handler(req, res) {
  // Antworten dieser Funktion nie zwischenspeichern
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  // Abmelden: Cookie serverseitig löschen (HttpOnly-Cookies kann die Seite selbst nicht löschen)
  if (req.query && req.query.logout === '1') {
    const weg = 'gastro_os_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
    res.setHeader('Set-Cookie', [
      weg,
      weg + '; Domain=mein-gastro-system.de',
      weg + '; Domain=www.mein-gastro-system.de'
    ]);
    return res.status(200).json({ ok: true });
  }

  const cookie = req.headers.cookie || '';
  const match = cookie.match(/gastro_os_session=([^;]+)/);
  if (!match) return res.status(401).json({ valid: false });

  const email = verifySession(decodeURIComponent(match[1]));
  if (!email) return res.status(401).json({ valid: false });

  // Merker, ob die Testzugang-Abfrage schon gelaufen ist (spart eine doppelte Abfrage)
  let testzugang = null;

  const ablaufDatum = BEFRISTETE_ZUGAENGE[email.toLowerCase()];
  if (ablaufDatum && heutigesDatumString() >= ablaufDatum) {
    testzugang = await hatTestzugang(email);
    if (!testzugang) {
      return res.status(401).json({ valid: false, zugangAbgelaufen: true });
    }
  }

  // Dashboard fragt nach, ob es ein automatischer Testzugang ist (dann alle Module offen)
  if (req.query && req.query.testcheck === '1') {
    if (testzugang === null) testzugang = await hatTestzugang(email);
    return res.status(200).json({ valid: true, email, testzugang });
  }

  return res.status(200).json({ valid: true, email });
}
