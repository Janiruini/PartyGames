// Rahmen für alle Spiele: Verbindung, Startseite, Lobby, Spielerliste, Uhr.
// Ein Spiel meldet sich über Kiste.spiele['id'] = { name, satz, schritte, punkte, lobby(), lobbyNeu(), schirm() } an.
const Kiste = (() => {
  const $ = (s, e = document) => e.querySelector(s);
  const buehne = $('#buehne');
  const spiele = {};
  const aktionen = {};
  let ws = null, stand = null, info = { gesamt: 0, kategorien: [] };
  let schirmName = '', uhrEnde = null, uhrGesamt = 0, uhrLief = false, versuch = 0, wiederTimer = 0, letztesPaket = 0;
  let ausstehend = null;

  const merk = {
    lies(k) { try { return JSON.parse(localStorage.getItem('kk-' + k)); } catch { return null; } },
    schreib(k, v) { try { v == null ? localStorage.removeItem('kk-' + k) : localStorage.setItem('kk-' + k, JSON.stringify(v)); } catch {} },
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Verbindung ----------
  function verbinden(erste) {
    clearTimeout(wiederTimer);
    if (ws) { ws.onclose = ws.onmessage = null; ws.close(); }
    const neu = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    neu.onopen = () => { versuch = 0; letztesPaket = Date.now(); neu.send(JSON.stringify(erste)); };
    neu.onmessage = e => { letztesPaket = Date.now(); empfangen(JSON.parse(e.data)); };
    neu.onclose = e => {
      if (ws !== neu) return;
      ws = null;
      if (e.code === 4001) { stand = null; startseite(); melden('Du spielst jetzt in einem anderen Tab weiter.'); return; }
      if (!merk.lies('raum')) { if (ausstehend) melden('Keine Verbindung zum Spiel. Läuft es noch?'); ausstehend = null; return; }
      $('#funkloch').hidden = false;
      wiederTimer = setTimeout(zurueck, Math.min(5000, 600 * ++versuch));
    };
  }
  function zurueck() {
    const r = merk.lies('raum');
    if (r) verbinden({ t: 'rein', code: r.code, geheimnis: r.geheimnis, name: r.name });
  }
  function sende(t, daten = {}) {
    if (ws?.readyState === 1) ws.send(JSON.stringify({ t, ...daten }));
  }
  setInterval(() => {
    if (ws?.readyState !== 1) return;
    if (Date.now() - letztesPaket > 25000) zurueck(); else sende('ping');
  }, 8000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !merk.lies('raum')) return;
    if (ws?.readyState !== 1) { zurueck(); return; }
    // Nach dem Entsperren wirkt eine tote Leitung oft noch offen.
    const vorher = letztesPaket;
    sende('ping');
    setTimeout(() => { if (letztesPaket === vorher) zurueck(); }, 2500);
  });

  function empfangen(p) {
    if (p.t === 'drin') {
      ausstehend = null;
      const platz = { code: p.code, geheimnis: p.geheimnis, name: p.name };
      merk.schreib('raum', platz);
      // Bleibt auch nach "Raus" stehen, damit man mit einem Tipp zurückkommt.
      merk.schreib('letzter', { ...platz, zeit: Date.now() });
      merk.schreib('name', p.name);
      $('#funkloch').hidden = true;
      history.replaceState(null, '', '/?code=' + p.code);
    } else if (p.t === 'stand') {
      const vorher = stand;
      stand = p;
      if (vorher?.laeuft && vorher.spiel.phase !== 'ende' && !p.laeuft && !binHost()) melden(`${spieler(p.host).name} hat alle zurück in die Lobby geholt.`);
      const rest = p.spiel?.restMs;
      uhrEnde = rest == null ? null : performance.now() + rest;
      zeichnen();
    } else if (p.t === 'live') {
      if (stand?.laeuft) spiele[stand.spielId]?.live?.(p);
    } else if (p.t === 'fehler') {
      const wollte = ausstehend;
      ausstehend = null;
      if (p.raumWeg) {
        const war = merk.lies('raum'), letzter = merk.lies('letzter')?.code;
        if (letzter && letzter === (war || wollte)?.code) { merk.schreib('letzter', null); if (!war && !stand) startseite(); }
        merk.schreib('raum', null);
        $('#funkloch').hidden = true;
        if (stand || war) { stand = null; history.replaceState(null, '', '/'); startseite(); melden(war ? 'Der Raum ist nicht mehr offen.' : p.text); return; }
      }
      melden(p.text);
    }
  }

  // ---------- Anzeigen ----------
  let meldTimer;
  function melden(text) {
    const m = $('#meldung');
    m.textContent = text; m.classList.add('da');
    clearTimeout(meldTimer);
    meldTimer = setTimeout(() => m.classList.remove('da'), Math.max(3500, text.length * 65));
  }

  // Baut einen Schirm nur neu auf, wenn sich sein Name ändert. So bleibt beim Tippen alles stehen.
  function zeige(s) {
    if (s.name !== schirmName) {
      // Beim Durchtippen der Spiele in der Lobby soll die Seite nicht nach oben springen.
      const hoehe = schirmName?.startsWith('lobby-') && s.name.startsWith('lobby-') ? scrollY : 0;
      schirmName = s.name;
      uhrGesamt = 0; uhrLief = false;
      document.body.dataset.grund = s.grund;
      buehne.innerHTML = s.html;
      const farbe = getComputedStyle(document.body).backgroundColor;
      $('meta[name=theme-color]').content = farbe;
      s.fertig?.(buehne);
      s.neu?.(buehne);
      scrollTo(0, hoehe);
    } else s.neu?.(buehne);
    uhrMalen();
  }

  function kopf(mitte = '') {
    return `<header class="kopf"><span class="marke">${stand ? 'PartyGames' : ''}</span>${mitte}<span class="kopf-knoepfe">
      <button class="leise" data-tu="licht" aria-label="Hell oder dunkel umschalten"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.500"/><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg></button>
      ${!stand ? '' : stand.laeuft ? '<button class="leise" data-tu="menue">Menü</button>' : '<button class="leise" data-tu="gehen">Raus</button>'}</span></header>`;
  }

  const ich = () => stand?.spieler.find(s => s.id === stand.ich);
  const binHost = () => stand?.host === stand?.ich;
  const spieler = id => stand.spieler.find(s => s.id === id) || { name: 'Jemand', figur: 7, punkte: 0 };

  function startseite() {
    const code = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    const l = letzter(), zurueckIn = l && (!code || code === l.code) ? l.code : '';
    menueZu();
    zeige({
      name: 'start-' + zurueckIn, grund: 'start',
      html: `${kopf()}<main class="teilung">
        <section class="oben start-oben">
          <h1 class="logo"><span>Party</span><span>Games</span></h1>
          <div class="bande" aria-hidden="true">${[0, 81, 34, 67, 52].map(n => Figuren.bild(n)).join('')}</div>
        </section>
        <section class="unten">
          ${zurueckIn ? `<button class="knopf breit" data-tu="wieder">Zurück in Raum ${esc(zurueckIn)}</button><p class="oder">Oder woanders mitspielen:</p>` : ''}
          <form id="reinform" autocomplete="off">
            <label for="name">Wie heißt du?</label>
            <input id="name" maxlength="14" value="${esc(merk.lies('name') || '')}" autocapitalize="words" enterkeyhint="next">
            <label for="code">Partycode</label>
            <div class="reihe"><input id="code" class="code-feld" maxlength="4" value="${esc(code)}" placeholder="K7PX" autocapitalize="characters" spellcheck="false" enterkeyhint="go">
            <button class="knopf" type="submit">Mitspielen</button></div>
          </form>
          <p class="oder">Noch kein Code da?</p>
          <button class="knopf zweit breit" data-tu="neu">Eigene Runde aufmachen</button>
        </section></main>`,
      fertig(el) {
        $('#code', el).addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
        $('#reinform', el).addEventListener('submit', e => { e.preventDefault(); beitreten(); });
        if (code && !$('#name', el).value) $('#name', el).focus();
      },
    });
  }
  function letzter() {
    const l = merk.lies('letzter');
    return l && Date.now() - l.zeit < 12 * 3600e3 ? l : null;
  }
  aktionen.wieder = () => {
    const l = letzter();
    if (l) verbinden(ausstehend = { t: 'rein', code: l.code, geheimnis: l.geheimnis, name: l.name });
  };
  function name() {
    const n = $('#name').value.trim();
    if (!n) { melden('Du brauchst noch einen Namen.'); $('#name').focus(); }
    return n;
  }
  function beitreten() {
    const n = name(); if (!n) return;
    const code = $('#code').value;
    if (code.length !== 4) { melden('Der Code hat 4 Zeichen.'); $('#code').focus(); return; }
    merk.schreib('raum', null);
    const l = letzter();
    verbinden(ausstehend = { t: 'rein', code, name: n, ...(l?.code === code && l.name === n && { geheimnis: l.geheimnis }) });
  }
  aktionen.neu = () => { const n = name(); if (n) { merk.schreib('raum', null); verbinden(ausstehend = { t: 'neu', name: n }); } };
  aktionen.licht = () => {
    const d = document.documentElement.dataset;
    d.licht = d.licht === 'dunkel' ? 'hell' : 'dunkel';
    try { localStorage.setItem('kk-licht', d.licht); } catch {}
    $('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  };
  aktionen.gehen = () => {
    if (stand.laeuft && !confirm('Wirklich aus der Runde raus?')) return;
    sende('gehen');
    merk.schreib('raum', null);
    const alt = ws; ws = null; if (alt) { alt.onclose = alt.onmessage = null; setTimeout(() => alt.close(), 200); }
    stand = null; uhrEnde = null;
    history.replaceState(null, '', '/');
    startseite();
  };

  // ---------- Menü während des Spiels ----------
  const menue = $('#menue');
  let menueStand = '';
  const menueZu = () => { if (menue.open) menue.close(); };
  function menueMalen() {
    const host = binHost(), neu = `${host}-${stand.spielId}-${stand.host}`;
    if (menueStand === neu && menue.innerHTML) return;
    menueStand = neu;
    menue.innerHTML = `<div class="menue">
      <div class="zeile"><h2>Partycode ${esc(stand.code)}</h2><button class="textknopf" data-tu="teilen">Link schicken</button></div>
      ${host ? `<h3>Anderes Spiel?</h3><p class="klein">Alle kommen mit. Die Punkte bis hier zählen für die Session.</p>
        <div class="modi">${reihenfolge.map((id, i) => `<button class="f${i % 6}" data-tu="zurlobby" data-id="${id}" aria-pressed="${id === stand.spielId}"><b>${esc(spiele[id].name)}</b></button>`).join('')}</div>
        <button class="knopf zweit breit" data-tu="zurlobby">Alle zurück in die Lobby</button>`
        : `<p class="klein">${esc(spieler(stand.host).name)} kann für alle das Spiel wechseln.</p>`}
      <button class="knopf breit" data-tu="menuezu">Schließen</button>
      <button class="textknopf" data-tu="gehen">Nur ich gehe raus</button></div>`;
  }
  aktionen.menue = () => { menueStand = ''; menueMalen(); menue.showModal(); };
  aktionen.menuezu = menueZu;
  menue.addEventListener('click', e => { if (e.target === menue) menueZu(); });

  // ---------- Session ----------
  function sessionTabelle() {
    const t = stand.session.tabelle, meiner = ich()?.name;
    return `<ol class="tabelle">${t.map(k => `<li class="${k.name === meiner ? 'ich' : ''} ${k.da ? '' : 'weg'}"><i>${t.findIndex(x => x.punkte === k.punkte) + 1}.</i>${Figuren.bild(k.figur)}<span>${esc(k.name)}${k.siege ? ` <small>${k.siege} ${k.siege === 1 ? 'Sieg' : 'Siege'}</small>` : ''}</span>${k.zuletzt ? `<em>+${k.zuletzt}</em>` : ''}<b>${k.punkte}</b></li>`).join('')}</ol>`;
  }
  const spieleZahl = n => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`;
  function sessionLobby(host) {
    const s = stand.session;
    if (!s.spiele) return '<p class="klein">Ab dem ersten Spiel steht hier der Gesamtstand über alle Spiele.</p>';
    return `<div class="zeile"><h2>Session <small>${spieleZahl(s.spiele)}</small></h2>${host ? '<button class="textknopf" data-tu="neuesession">Auf null setzen</button>' : ''}</div>
      ${sessionTabelle()}
      <ul class="verlauf">${s.verlauf.slice(-5).reverse().map(v => `<li><b>${esc(spiele[v.spielId]?.name)}</b> ${v.abgebrochen ? 'abgebrochen' : `${v.sieger.map(esc).join(' & ')} mit ${v.punkte}`}</li>`).join('')}</ul>`;
  }
  aktionen.neuesession = () => { if (confirm('Alle Punkte und Siege der Session löschen?')) sende('neuesession'); };

  // ---------- Lobby ----------
  const reihenfolge = ['glatt-gelogen', 'wort-imposter', 'zeichen-imposter', 'circa-imposter', 'zeit-imposter', 'wer-hats-geschrieben', 'gleicher-gedanke', 'geheimzahl', 'schon-gesagt', 'ganz-klar-du', 'schlechter-rat', 'rangliste'];
  function link() {
    const lokal = ['localhost', '127.0.0.1'].includes(location.hostname);
    const basis = stand.teilen?.startsWith('https') || lokal ? stand.teilen || location.origin : location.origin;
    return `${basis}/?code=${stand.code}`;
  }
  function lobby() {
    const spiel = spiele[stand.spielId];
    const host = binHost();
    zeige({
      name: `lobby-${stand.code}-${stand.spielId}-${host}`, grund: 'lobby',
      html: `${kopf()}<main class="teilung">
        <section class="oben">
          <p class="klein">Partycode</p>
          <p class="riesencode">${[...stand.code].map(c => `<span>${c}</span>`).join('')}</p>
          <button class="linkknopf" data-tu="teilen"><span id="linktext"></span><b>Link schicken</b></button>
          <ul class="leute" id="leute"></ul>
          <p class="klein">Tipp auf deine Figur für ein anderes Gesicht.</p>
        </section>
        <section class="unten">
          <div class="session" id="session"></div>
          ${host ? `<h2 class="spielfrage">Was spielt ihr?</h2><div class="modi">${reihenfolge.map((id, i) => `<button class="f${i % 6}" data-tu="spielwahl" data-id="${id}" aria-pressed="${id === stand.spielId}"><b>${esc(spiele[id].name)}</b><span>${esc(spiele[id].satz)}</span></button>`).join('')}</div>` : ''}
          <div class="anleitung f${reihenfolge.indexOf(stand.spielId) % 6}"><h2>${host ? "So geht's" : esc(spiel.name)}</h2><ol>${spiel.schritte.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p><b>Punkte:</b> ${esc(spiel.punkte)}</p></div>
          <div id="optionen">${spiel.lobby(host)}</div>
          <div class="fuss" id="lobbyfuss"></div>
        </section></main>`,
      neu(el) {
        $('#linktext', el).textContent = link().replace(/^https?:\/\//, '');
        $('#leute', el).innerHTML = stand.spieler.map(s => `<li class="${s.online ? '' : 'weg'}">
          ${s.id === stand.ich ? `<button data-tu="figur" aria-label="Andere Figur">${Figuren.bild(s.figur)}</button>` : Figuren.bild(s.figur)}
          <span>${esc(s.name)}</span>${s.id === stand.host ? '<small>Host</small>' : ''}</li>`).join('');
        $('#session', el).innerHTML = sessionLobby(host);
        spiel.lobbyNeu(el, host);
        const da = stand.spieler.filter(s => s.online).length;
        $('#lobbyfuss', el).innerHTML = host
          ? `<button class="knopf breit" data-tu="start" ${da < stand.minSpieler ? 'disabled' : ''}>${da < stand.minSpieler ? 'Warte auf Mitspieler' : `Los geht's zu ${zahlwort(da)}`}</button>`
          : `<p class="wartet">${esc(spieler(stand.host).name)} startet gleich.</p>`;
      },
    });
  }
  const zahlwort = n => ['', '', 'zweit', 'dritt', 'viert', 'fünft', 'sechst', 'siebt', 'acht', 'neunt', 'zehnt', 'elft', 'zwölft'][n] || n;
  aktionen.figur = () => sende('figur');
  aktionen.start = () => sende('start');
  aktionen.zurlobby = el => { menueZu(); sende('lobby', el.dataset.id ? { id: el.dataset.id } : {}); };
  aktionen.nochmal = () => sende('nochmal');
  aktionen.spielwahl = el => sende('spiel', { id: el.dataset.id });
  aktionen.teilen = async () => {
    const url = link();
    menueZu(); // sonst liegt das Menü über der Meldung
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'PartyGames', text: `Komm in die Runde, Code ${stand.code}`, url }); return; }
      await navigator.clipboard.writeText(url);
      melden('Link kopiert.');
    } catch (e) {
      if (e.name === 'AbortError') return;
      // Ohne HTTPS sperren Browser die Zwischenablage, dann der alte Weg.
      const t = document.createElement('textarea');
      t.value = url; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
      melden(document.execCommand('copy') ? 'Link kopiert.' : url); t.remove();
    }
  };

  // ---------- Bausteine für Spiele ----------
  function siegerehrung() {
    const reihe = stand.spieler.filter(s => !s.weg || s.punkte).sort((a, b) => b.punkte - a.punkte);
    const platz = s => reihe.findIndex(x => x.punkte === s.punkte) + 1;
    const sieger = reihe.filter(s => platz(s) === 1);
    zeige({
      name: `ende-${binHost()}`, grund: 'ende',
      html: `${kopf()}<main class="teilung"><section class="oben ehrung">
          <div class="siegerbild">${sieger.slice(0, 4).map(s => Figuren.bild(s.figur)).join('')}</div>
          <h1>${sieger.map(s => esc(s.name)).join(' & ')} ${sieger.length > 1 ? 'gewinnen' : 'gewinnt'}!</h1></section>
        <section class="unten"><ol class="tabelle">${reihe.map(s => `<li class="${s.id === stand.ich ? 'ich' : ''}"><i>${platz(s)}.</i>${Figuren.bild(s.figur)}<span>${esc(s.name)}</span><b>${s.punkte}</b></li>`).join('')}</ol>
        <div class="fuss">${binHost() ? '<div class="reihe"><button class="knopf" data-tu="nochmal">Nochmal</button><button class="knopf zweit" data-tu="menue">Anderes Spiel</button></div>' : `<p class="wartet">${esc(spieler(stand.host).name)} macht die nächste Runde auf.</p>`}</div>
        ${stand.session.spiele > 1 ? `<div class="session"><h2>Session <small>${spieleZahl(stand.session.spiele)}</small></h2>${sessionTabelle()}</div>` : ''}</section></main>`,
    });
  }

  function uhrMalen() {
    const u = $('.uhr');
    if (!u) return;
    u.hidden = uhrEnde == null;
    if (uhrEnde == null) return;
    const rest = Math.max(0, uhrEnde - performance.now());
    uhrGesamt = Math.max(uhrGesamt, rest);
    u.textContent = Math.ceil(rest / 1000);
    u.classList.toggle('knapp', rest < 10500);
    if (rest > 0) uhrLief = true;
    else if (uhrLief) { uhrLief = false; spiele[stand?.spielId]?.zeitUm?.(); }
  }
  setInterval(uhrMalen, 200);

  function zeichnen() {
    if (!stand) return startseite();
    if (!stand.laeuft) { menueZu(); return lobby(); }
    if (menue.open) menueMalen();
    if (stand.spiel.phase === 'ende') return siegerehrung();
    zeige(spiele[stand.spielId].schirm());
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-tu]');
    if (el && !el.disabled) aktionen[el.dataset.tu]?.(el);
  });

  async function los() {
    try { info = await (await fetch('/api/info')).json(); } catch {}
    const url = new URLSearchParams(location.search).get('code');
    const r = merk.lies('raum');
    startseite();
    // Ein Einladungslink zu einem anderen Raum geht vor dem alten Raum.
    if (r && (!url || url.toUpperCase() === r.code)) zurueck(); else merk.schreib('raum', null);
  }

  return { los, spiele, aktionen, sende, melden, zeige, kopf, esc, merk, $, ich, binHost, spieler,
    get stand() { return stand; }, get info() { return info; }, neuZeichnen: zeichnen };
})();
