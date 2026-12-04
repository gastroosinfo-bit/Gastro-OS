// api/buch-public.js
// Öffentlicher Zugang per Code + persönlicher Mitarbeiter-PIN — ohne normales
// GASTRO-OS-Login. Der "Code" identifiziert den Betrieb/Bereich (per Link/QR-Code
// geteilt), die PIN identifiziert automatisch, WER genau fragt: jeder Mitarbeiter
// hat in der Team-Mitarbeiterliste ('schichtplan-mitarbeiter') eine eigene,
// persönliche PIN plus Häkchen, welche Bereiche er nutzen darf. So kann sich
// niemand mehr für einen Kollegen ausgeben (frühere Version nutzte eine einzige,
// geteilte PIN pro Bereich — das ließ genau das zu).
// Deckt sechs Bereiche ab: uebergabe, reservierung (Eintragen durch Mitarbeiter,
// Name kommt automatisch aus der erkannten Person), schichtplan (nur lesend),
// zeiterfassung (Mitarbeiter tragen Kommen/Pause/Gehen ein, sehen aber nur ihre
// eigenen Zeiten), belege (Mitarbeiter laden Belege/Z-Bons hoch) und
// temperaturen (Mitarbeiter tragen HACCP-Temperaturen ein).
// Dazu kommt reinigung (Reinigungspläne Toiletten/Küche/Gastraum: der Chef pflegt Aufgaben und
// Mittel in 'reinigung-daten', Mitarbeiter haken pro Tag ab, Einträge in 'reinigung-protokoll').
// Dazu kommt aufgaben (Abhak-Listen wie "Öffnen"/"Schließen": der Chef legt Listen an,
// Mitarbeiter haken sie pro Tag ab, der Verlauf wird 60 Tage aufbewahrt).

const { sendPushToAll, sendPushNurAnChef } = require('../lib/push-helper');
const { sbHeaders, findOwnerByCode, loadMitarbeiter } = require('../lib/pin-auth');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const TOOL_NAME_BY_TYPE = {
  uebergabe: 'tagesgeschaeft-schicht',
  reservierung: 'reservierungen',
  schichtplan: 'schichtplaene',
  zeiterfassung: 'zeiterfassung',
  belege: 'tagesgeschaeft-belege',
  temperaturen: 'tagesgeschaeft-haccp',
  aufgaben: 'aufgaben-protokoll',
  reinigung: 'reinigung-protokoll'
};

async function loadRaw(userId, toolName) {
  const r = await fetch(
    SUPABASE_URL + '/rest/v1/user_tool_data?user_id=eq.' + encodeURIComponent(userId) +
    '&tool_name=eq.' + toolName + '&select=data&order=updated_at.desc&limit=1',
    { headers: sbHeaders() }
  );
  const rows = await r.json();
  return (rows && rows.length > 0 && rows[0].data) ? rows[0].data : {};
}
async function saveRaw(userId, toolName, data) {
  const existingRes = await fetch(
    SUPABASE_URL + '/rest/v1/user_tool_data?user_id=eq.' + encodeURIComponent(userId) +
    '&tool_name=eq.' + toolName + '&select=id&order=updated_at.desc',
    { headers: sbHeaders() }
  );
  const existingRows = await existingRes.json();
  const payload = { data, updated_at: new Date().toISOString() };

  if (existingRows && existingRows.length > 0) {
    await fetch(SUPABASE_URL + '/rest/v1/user_tool_data?id=eq.' + existingRows[0].id, {
      method: 'PATCH', headers: sbHeaders(), body: JSON.stringify(payload)
    });
  } else {
    await fetch(SUPABASE_URL + '/rest/v1/user_tool_data', {
      method: 'POST',
      headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
      body: JSON.stringify({ user_id: userId, tool_name: toolName, data })
    });
  }
}
async function loadItems(userId, toolName) {
  const data = await loadRaw(userId, toolName);
  return data.items || [];
}
async function saveItems(userId, toolName, items) {
  await saveRaw(userId, toolName, { items });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Methode nicht erlaubt.' });
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return res.status(500).json({ error: 'Server nicht konfiguriert.' });

  const { code, pin, bookType, action, text, eintrag, datum, zeit, werte, korrekturId, korrekturStart, korrekturEnde, korrekturPausen, loeschId, listId, punktId, erledigt } = req.body || {};
  if (!code || !pin) return res.status(400).json({ error: 'Code oder PIN fehlt.' });

  // ─── "team": nur Person + ihre Rechte ermitteln (für die Team-Zugang-Startseite
  // mit den Bereichs-Buttons) — prüft absichtlich KEIN einzelnes rechte[bookType],
  // da hier ja erst rausgefunden werden soll, was die Person überhaupt darf. ──
  if (bookType === 'team') {
    const owner = await findOwnerByCode('team-zugang', code);
    if (!owner) return res.status(401).json({ error: 'Ungültiger Code.' });
    const mitarbeiterListe = await loadMitarbeiter(owner.user_id);
    const person = mitarbeiterListe.find(m => m.pin && String(m.pin) === String(pin));
    if (!person) return res.status(401).json({ error: 'Falsche PIN.' });
    return res.status(200).json({ meinName: person.name, rechte: person.rechte || {} });
  }

  if (!TOOL_NAME_BY_TYPE[bookType]) return res.status(400).json({ error: 'Ungültiger bookType.' });

  const zugangTool = bookType + '-zugang';
  const owner = await findOwnerByCode(zugangTool, code);
  if (!owner) {
    return res.status(401).json({ error: 'Ungültiger Code.' });
  }

  // Die persönliche PIN identifiziert automatisch, wer fragt — kein Namens-Eintippen
  // oder -Auswählen mehr nötig, und niemand kann sich mehr für einen Kollegen ausgeben.
  const mitarbeiterListe = await loadMitarbeiter(owner.user_id);
  const person = mitarbeiterListe.find(m => m.pin && String(m.pin) === String(pin));
  if (!person) {
    return res.status(401).json({ error: 'Falsche PIN.' });
  }
  if (!person.rechte || !person.rechte[bookType]) {
    return res.status(403).json({ error: 'Für diesen Bereich nicht freigeschaltet. Bitte den Chef fragen.' });
  }
  const name = person.name;

  const toolName = TOOL_NAME_BY_TYPE[bookType];

  // ─── Übergabebuch: Mitarbeiter dürfen eintragen ────────────────────────
  if (bookType === 'uebergabe' && action === 'add') {
    if (!text || !text.trim()) return res.status(400).json({ error: 'Text fehlt.' });
    const items = await loadItems(owner.user_id, toolName);
    items.push({ id: Date.now(), text: text.trim(), zeitpunkt: new Date().toISOString(), autor: name });
    await saveItems(owner.user_id, toolName, items);
    await sendPushNurAnChef(owner.user_id, '📋 Neuer Übergabe-Eintrag', text.trim().slice(0, 120), '/uebergabe.html?u=' + code);
    return res.status(200).json({ items, meinName: name });
  }

  // ─── Reservierungsbuch: Mitarbeiter dürfen eintragen ───────────────────
  if (bookType === 'reservierung' && action === 'add') {
    if (!eintrag || !eintrag.name || !eintrag.datum) return res.status(400).json({ error: 'Name oder Datum fehlt.' });
    const items = await loadItems(owner.user_id, toolName);
    items.push({ id: Date.now(), ...eintrag, erfasstVon: name });
    await saveItems(owner.user_id, toolName, items);
    await sendPushNurAnChef(owner.user_id, '📅 Neue Reservierung', `${eintrag.name}, ${eintrag.datum}${eintrag.uhrzeit ? ' ' + eintrag.uhrzeit : ''}${eintrag.personen ? ', ' + eintrag.personen + ' Personen' : ''}`, '/reservierung.html?u=' + code);
    return res.status(200).json({ items, meinName: name });
  }

  // ─── Belege: Mitarbeiter dürfen Belege/Z-Bons eintragen (Datei kommt vorher
  // separat über api/beleg-upload.js — hier wird nur der Metadaten-Eintrag mit
  // dem bereits hochgeladenen storagePath gespeichert). ──────────────────────
  if (bookType === 'belege' && action === 'add') {
    if (!eintrag || !eintrag.plattform || !eintrag.datum) return res.status(400).json({ error: 'Anbieter oder Datum fehlt.' });
    const items = await loadItems(owner.user_id, toolName);
    items.push({ id: Date.now(), ...eintrag, erfasstVon: name });
    await saveItems(owner.user_id, toolName, items);
    await sendPushNurAnChef(owner.user_id, '🧾 Neuer Beleg', name + ' hat einen Beleg (' + eintrag.plattform + ') hochgeladen.', '/belegablage.html');
    return res.status(200).json({ items, meinName: name });
  }

  // ─── Temperaturen: Mitarbeiter tragen HACCP-Werte für vorhandene Geräte ein.
  // Werte werden pro Tag zusammengeführt (nicht überschrieben), damit nicht ein
  // Mitarbeiter die Einträge eines anderen für denselben Tag versehentlich löscht. ─
  if (bookType === 'temperaturen') {
    const raw = await loadRaw(owner.user_id, toolName);
    const geraete = raw.geraete || [];
    if (action === 'eintragen') {
      if (!datum || !werte || typeof werte !== 'object') return res.status(400).json({ error: 'Datum oder Werte fehlen.' });
      const eintraege = raw.eintraege || {};
      eintraege[datum] = { ...(eintraege[datum] || {}), ...werte };
      await saveRaw(owner.user_id, toolName, { geraete, eintraege });
      // Eigenes Meldungs-Log, damit das Dashboard eine Zahl anzeigen kann (die Push-Nachricht
      // allein verschwindet schnell). Bewusst in einem separaten Tool gespeichert, damit das
      // Speichern der Temperaturen durch den Chef dieses Log nicht überschreibt.
      try {
        const meldungen = await loadItems(owner.user_id, 'temperaturen-meldungen');
        meldungen.push({ id: Date.now(), name, datum });
        await saveItems(owner.user_id, 'temperaturen-meldungen', meldungen.slice(-100));
      } catch (e) {}
      await sendPushNurAnChef(owner.user_id, '🌡️ Temperaturen eingetragen', name + ' hat Temperaturen für ' + datum + ' eingetragen.', '/tagesgeschaeft.html');
    }
    return res.status(200).json({ geraete, meinName: name });
  }

  // ─── Zeiterfassung: Mitarbeiter tragen Kommen/Pause/Gehen für sich selbst ein ──
  // Wichtig: hier wird — anders als bei uebergabe/reservierung/schichtplan — NICHT die
  // komplette Liste zurückgegeben, sondern nur die Einträge des anfragenden Mitarbeiters
  // (Datenschutz: Kollegen sollen die Zeiten der anderen nicht sehen können).
  if (bookType === 'zeiterfassung') {
    let items = await loadItems(owner.user_id, toolName);

    if (['kommen', 'pause_start', 'pause_ende', 'gehen'].includes(action)) {
      if (!datum || !zeit) return res.status(400).json({ error: 'Datum oder Zeit fehlt.' });

      if (action === 'kommen') {
        const bereitsOffen = items.find(i => i.name === name && i.datum === datum && !i.ende);
        if (!bereitsOffen) {
          items.push({ id: Date.now(), name, datum, start: zeit, pausen: [], pauseLaufend: null, ende: null, status: 'offen' });
          await saveItems(owner.user_id, toolName, items);
          await sendPushNurAnChef(owner.user_id, '⏱️ Kommt', name + ' hat sich um ' + zeit + ' Uhr eingetragen.', '/dashboard.html');
        }
      } else {
        const eintragZe = items.find(i => i.name === name && i.datum === datum && !i.ende);
        if (eintragZe) {
          if (action === 'pause_start' && !eintragZe.pauseLaufend) {
            eintragZe.pauseLaufend = zeit;
            await saveItems(owner.user_id, toolName, items);
          } else if (action === 'pause_ende' && eintragZe.pauseLaufend) {
            eintragZe.pausen.push({ von: eintragZe.pauseLaufend, bis: zeit });
            eintragZe.pauseLaufend = null;
            await saveItems(owner.user_id, toolName, items);
          } else if (action === 'gehen') {
            if (eintragZe.pauseLaufend) {
              eintragZe.pausen.push({ von: eintragZe.pauseLaufend, bis: zeit });
              eintragZe.pauseLaufend = null;
            }
            eintragZe.ende = zeit;
            await saveItems(owner.user_id, toolName, items);
            await sendPushNurAnChef(owner.user_id, '⏱️ Feierabend', name + ' hat sich um ' + zeit + ' Uhr ausgetragen — bitte im Dashboard genehmigen.', '/dashboard.html');
          }
        }
      }
    }

    if (action === 'korrigieren') {
      if (!korrekturId) return res.status(400).json({ error: 'Eintrag-ID fehlt.' });
      const eintragKorr = items.find(i => i.id === korrekturId && i.name === name);
      if (!eintragKorr) return res.status(404).json({ error: 'Eintrag nicht gefunden.' });
      if (eintragKorr.status !== 'abgelehnt') return res.status(400).json({ error: 'Nur abgelehnte Einträge können korrigiert werden.' });
      if (korrekturStart) eintragKorr.start = korrekturStart;
      if (korrekturEnde) eintragKorr.ende = korrekturEnde;
      if (Array.isArray(korrekturPausen)) eintragKorr.pausen = korrekturPausen;
      eintragKorr.status = 'offen';
      delete eintragKorr.notiz;
      await saveItems(owner.user_id, toolName, items);
      await sendPushNurAnChef(owner.user_id, '✏️ Korrigiert', name + ' hat einen abgelehnten Eintrag korrigiert und erneut eingereicht.', '/dashboard.html');
    }

    const meineItems = items.filter(i => i.name === name);
    return res.status(200).json({ items: meineItems, meinName: name });
  }

  // ─── Schichtplan: normale Mitarbeiter dürfen NUR lesen. Wer zusätzlich das
  // Recht "schichtplanBearbeiten" hat (separat vom normalen Lese-Recht "schichtplan"),
  // darf Schichten eintragen und löschen — z. B. eine Schichtführerin. ──────────
  if (bookType === 'schichtplan') {
    const darfBearbeiten = !!(person.rechte && person.rechte.schichtplanBearbeiten);
    let items = await loadItems(owner.user_id, toolName);

    if (darfBearbeiten && action === 'add') {
      if (!eintrag || !eintrag.name || !eintrag.datum) return res.status(400).json({ error: 'Name oder Datum fehlt.' });
      items.push({ id: Date.now(), ...eintrag, erfasstVon: name });
      await saveItems(owner.user_id, toolName, items);
      await sendPushToAll(owner.user_id, '🗂️ Schichtplan aktualisiert', name + ' hat eine Schicht eingetragen.', '/schichtplan.html', 'schichtplan');
    } else if (darfBearbeiten && action === 'loeschen') {
      items = items.filter(i => i.id !== loeschId);
      await saveItems(owner.user_id, toolName, items);
      // Bewusst KEINE Push-Benachrichtigung beim Löschen: nur neue Einträge sollen das Team informieren.
    }

    // Eigenes Soll (Wochenstunden aus "Dein Team") und eigene abgeschlossene Stempelzeiten —
    // bewusst NUR die der anfragenden Person, nie die von Kollegen.
    let sollStd = null;
    try {
      const rohRaw = await loadRaw(owner.user_id, 'schichtplan-mitarbeiter');
      const roh = (rohRaw.mitarbeiter || []).find(m => m.pin && String(m.pin) === String(pin)) || {};
      const z = parseFloat(roh.sollStd);
      if (z > 0) sollStd = z;
    } catch (e) {}
    let meineZeiten = [];
    try {
      const zeAlle = await loadItems(owner.user_id, 'zeiterfassung');
      meineZeiten = zeAlle.filter(i => i.name === name && i.ende).slice(-200)
        .map(i => ({ id: i.id, name: i.name, datum: i.datum, start: i.start, ende: i.ende, pausen: i.pausen || [] }));
    } catch (e) {}

    return res.status(200).json({
      items, meinName: name, kannBearbeiten: darfBearbeiten, sollStd, meineZeiten,
      mitarbeiterNamen: darfBearbeiten ? mitarbeiterListe.map(m => m.name) : undefined
    });
  }

  // ─── Aufgaben-Listen (z. B. "Öffnen", "Schließen"): Der Chef legt Listen und Punkte im
  // Tool 'aufgaben-listen' an (über die normale Tool-Speicherung im Dashboard/auf aufgaben.html).
  // Hier haken Mitarbeiter die Punkte für HEUTE ab. Jeder Tag wird einzeln im Tool
  // 'aufgaben-protokoll' gespeichert (inkl. Kopie der Listen vom jeweiligen Tag, damit der Chef
  // auch später sieht, was damals zu tun war). Tage älter als 60 Tage werden automatisch gelöscht.
  // Der Chef schreibt NIE ins Protokoll, nur hier — so überschreiben sich beide nicht gegenseitig. ──
  if (bookType === 'aufgaben') {
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const uhrzeit = new Date().toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
    const listenRaw = await loadRaw(owner.user_id, 'aufgaben-listen');
    const alleListen = Array.isArray(listenRaw.listen) ? listenRaw.listen : [];
    const meineListen = alleListen.filter(l => !Array.isArray(l.fuer) || l.fuer.length === 0 || l.fuer.includes(name));
    const kopie = () => alleListen.map(l => ({ id: l.id, name: l.name, punkte: (l.punkte || []).map(p => ({ id: p.id, text: p.text })) }));

    const prot = await loadRaw(owner.user_id, toolName);
    const tage = (prot && prot.tage && typeof prot.tage === 'object') ? prot.tage : {};
    let geaendert = false;

    if (!tage[heute]) { tage[heute] = { listen: kopie(), erledigt: {} }; geaendert = true; }

    if (action === 'abhaken') {
      const liste = meineListen.find(l => String(l.id) === String(listId));
      const punkt = liste && (liste.punkte || []).find(p => String(p.id) === String(punktId));
      if (!liste || !punkt) return res.status(404).json({ error: 'Liste oder Punkt nicht gefunden.' });
      const tag = tage[heute];
      tag.listen = kopie(); // Stand der Listen von heute aktuell halten
      tag.erledigt = tag.erledigt || {};
      const eintr = tag.erledigt[liste.id] = tag.erledigt[liste.id] || {};
      const vorherAlleFertig = (liste.punkte || []).length > 0 && (liste.punkte || []).every(p => eintr[p.id]);
      if (erledigt === false) {
        delete eintr[punkt.id];
      } else {
        eintr[punkt.id] = { von: name, zeit: uhrzeit, ts: Date.now() }; // ts = für die rote Zahl im Dashboard
      }
      const jetztAlleFertig = (liste.punkte || []).length > 0 && (liste.punkte || []).every(p => eintr[p.id]);
      geaendert = true;
      // Alte Tage (über 60 Tage) wegräumen
      const grenze = new Date(Date.now() - 60 * 24 * 3600 * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
      Object.keys(tage).forEach(k => { if (k < grenze) delete tage[k]; });
      await saveRaw(owner.user_id, toolName, { tage });
      geaendert = false;
      if (jetztAlleFertig && !vorherAlleFertig) {
        await sendPushNurAnChef(owner.user_id, '✅ Liste erledigt', 'Liste "' + liste.name + '" ist komplett abgehakt (zuletzt von ' + name + ').', '/aufgaben.html');
      }
    }
    if (geaendert) await saveRaw(owner.user_id, toolName, { tage });

    return res.status(200).json({ listen: meineListen, heute, erledigt: (tage[heute] && tage[heute].erledigt) || {}, meinName: name });
  }

  // ─── Reinigung: Mitarbeiter haken Aufgaben der Reinigungspläne pro Tag ab.
  // Pläne und Mittel pflegt der Chef (Tool 'reinigung-daten'), die Abhak-Einträge liegen
  // getrennt in 'reinigung-protokoll' (so überschreiben sich Chef-Speichern und
  // Mitarbeiter-Einträge nie gegenseitig). Name und Uhrzeit kommen automatisch. ──────
  if (bookType === 'reinigung') {
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const uhrzeit = new Date().toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
    const cfg = await loadRaw(owner.user_id, 'reinigung-daten');
    const plaene = (cfg && cfg.plaene && typeof cfg.plaene === 'object') ? cfg.plaene : {};
    const prot = await loadRaw(owner.user_id, toolName);
    const tage = (prot && prot.tage && typeof prot.tage === 'object') ? prot.tage : {};

    if (action === 'abhaken') {
      const plan = plaene[listId];
      let gefunden = false;
      if (plan && Array.isArray(plan.abschnitte)) {
        plan.abschnitte.forEach(a => (a.aufgaben || []).forEach(t => { if (String(t.id) === String(punktId)) gefunden = true; }));
      }
      if (!gefunden) return res.status(404).json({ error: 'Plan oder Aufgabe nicht gefunden.' });
      const tag = tage[heute] = tage[heute] || {};
      const eintr = tag[listId] = tag[listId] || {};
      if (erledigt === false) delete eintr[punktId];
      else eintr[punktId] = { von: name, zeit: uhrzeit, ts: Date.now() };
      const grenze = new Date(Date.now() - 400 * 24 * 3600 * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
      Object.keys(tage).forEach(k => { if (k < grenze) delete tage[k]; });
      await saveRaw(owner.user_id, toolName, { tage });
    }

    // Für wöchentliche/monatliche Aufgaben: wann und von wem zuletzt erledigt (neuester Tag zuerst)
    const zuletzt = {};
    Object.keys(tage).sort().reverse().forEach(datumKey => {
      const t = tage[datumKey] || {};
      Object.keys(t).forEach(pk => {
        Object.keys(t[pk] || {}).forEach(id => {
          zuletzt[pk] = zuletzt[pk] || {};
          if (!zuletzt[pk][id]) zuletzt[pk][id] = { datum: datumKey, von: t[pk][id].von };
        });
      });
    });
    return res.status(200).json({ plaene, mittel: cfg.mittel || {}, mittelPlan: cfg.mittelPlan || {}, heute, erledigt: tage[heute] || {}, zuletzt, meinName: name });
  }

  // ─── Default (auch für uebergabe/reservierung ohne action="add"): nur lesen ──
  const items = await loadItems(owner.user_id, toolName);
  return res.status(200).json({ items, meinName: name });
}
