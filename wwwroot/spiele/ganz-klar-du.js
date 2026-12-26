// Ganz klar du!: Wer aus der Runde passt am ehesten zur Frage? Gleiche Wahl bringt Punkte.
(() => {
  const { $, esc, sende, spieler, kopf, aktionen } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const name = id => esc(spieler(id).name);

  // Wen man gerade angetippt hat. Gilt nur auf diesem Gerät und nur für diese Frage.
  let runde = null, wen = null;

  // ---------- Lobby ----------
  function lobby(host) {
    if (!host) return '<p class="zusammen" id="zusammen"></p>';
    return `<div class="zeile"><span>Fragen</span><div class="zaehler" role="group" aria-label="Fragen">
        <button data-tu="gk-runden" data-d="-1" aria-label="Weniger Fragen">−</button><output id="runden"></output>
        <button data-tu="gk-runden" data-d="1" aria-label="Mehr Fragen">+</button></div></div>
      <div class="zeile"><span>Zeit pro Frage</span><div class="wahl" role="group" aria-label="Zeit pro Frage">${[[15, '15 s'], [30, '30 s'], [60, '1 min'], [0, 'Ohne']].map(([w, t]) => `<button data-tu="gk-zeit" data-wert="${w}">${t}</button>`).join('')}</div></div>
      <div class="zeile"><span>Kategorien <small id="menge"></small></span><button class="textknopf" data-tu="gk-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="gk-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function lobbyNeu(el, host) {
    runde = null;
    const e = sp().einstellungen, kat = sp().kategorien, an = kat.filter(k => e.kategorien.includes(k.id));
    const alle = an.length === kat.length;
    if (!host) {
      $('#zusammen', el).textContent = `${e.runden} ${e.runden === 1 ? 'Frage' : 'Fragen'}, ${e.sekunden ? e.sekunden + ' Sekunden pro Frage' : 'ohne Zeitlimit'}. ${alle ? 'Alle Kategorien.' : an.map(k => k.name).join(', ')}`;
      return;
    }
    $('#runden', el).textContent = e.runden;
    el.querySelectorAll('[data-tu=gk-zeit]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.wert === e.sekunden));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#menge', el).textContent = `${an.reduce((n, k) => n + k.anzahl, 0)} Fragen`;
    $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['gk-runden'] = b => sende('einstellen', { runden: sp().einstellungen.runden + +b.dataset.d });
  aktionen['gk-zeit'] = b => sende('einstellen', { sekunden: +b.dataset.wert });
  aktionen['gk-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['gk-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Bausteine ----------
  const frage = () => `<p class="kategorie">${esc(sp().kategorie)}</p><h1 class="frage">${esc(sp().frage)}</h1>`;
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Frage ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;

  // ---------- Wählen ----------
  function waehlen() {
    return {
      name: 'gk-waehlen-' + runde, grund: 'waehlen',
      html: rahmen(frage(), `<p class="ansage">Wen nehmen wohl die meisten?</p><div class="gk-leute" id="auswahl"></div>
        <p class="stand" id="fertigstand"></p><div class="fuss klebt"><button class="knopf breit" data-tu="gk-fest" id="fest"></button></div>`),
      neu: waehlenMalen,
    };
  }
  function waehlenMalen(el = document) {
    const s = sp(), leute = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg);
    if (!leute.some(p => p.id === wen)) wen = null;
    $('#auswahl', el).innerHTML = leute.map(p => `<button data-tu="gk-wen" data-id="${p.id}" aria-pressed="${p.id === wen}">${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${p.id === ichId() ? '<small>Du</small>' : ''}</button>`).join('');
    $('#fertigstand', el).textContent = s.fertig.length ? `${s.fertig.length} von ${s.dabeiIds.length} sind fertig.` : '';
    $('#fest', el).disabled = !wen;
    $('#fest', el).textContent = !wen ? 'Tipp jemanden an' : wen === ichId() ? 'Ganz klar ich!' : `Ganz klar ${spieler(wen).name}!`;
  }
  const abschicken = () => sende('waehlen', { wen, runde: sp().runde });
  aktionen['gk-wen'] = b => { wen = b.dataset.id; waehlenMalen(); };
  aktionen['gk-fest'] = abschicken;

  function warten() {
    const s = sp();
    return {
      name: `gk-warten-${runde}`, grund: 'warten',
      html: rahmen(`<div class="warttext">${s.dabei ? '<h1>Wer grübelt noch?</h1>' : '<h1>Gleich bist du dabei.</h1><p>Zur nächsten Frage steigst du mit ein.</p>'}</div><ul class="leute gross" id="leute"></ul>`,
        `${s.dabei ? '<div class="meinwort"><p class="klein">Deine Wahl</p><p class="wort" id="wort"></p><button class="knopf zweit breit" data-tu="gk-aendern">Ändern</button></div>' : ''}
        <div class="fragezettel"><p class="klein">${esc(s.kategorie)}</p><p>${esc(s.frage)}</p></div>`),
      neu(el) {
        const s = sp();
        $('#leute', el).innerHTML = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg).map(p => {
          const fertig = s.fertig.includes(p.id);
          return `<li class="${!p.online ? 'weg' : fertig ? 'fertig' : 'denkt'}">${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${!p.online ? 'ist kurz weg' : fertig ? 'fertig' : 'überlegt'}</small></li>`;
        }).join('');
        if ($('#wort', el)) $('#wort', el).textContent = s.meinText ? spieler(s.meinText).name : '';
      },
    };
  }
  aktionen['gk-aendern'] = () => sende('aendern');

  // ---------- Auflösung ----------
  function titel(g) {
    if (!g.length) return 'Keiner hat gewählt.';
    const vorn = g.filter(x => x.von.length === g[0].von.length);
    if (vorn.length > 1) return 'Da seid ihr euch nicht einig.';
    return vorn[0].wen === ichId() ? 'Ganz klar du!' : `Ganz klar ${name(vorn[0].wen)}!`;
  }
  function aufloesung() {
    const s = sp(), takt = Math.min(.6, 4 / Math.max(1, s.gruppen.length));
    return {
      name: `gk-aufloesung-${runde}-${Kiste.binHost()}`, grund: 'aufloesung',
      html: rahmen(`<p class="kategorie">${esc(s.frage)}</p><h1 class="frage">${titel(s.gruppen)}</h1>`,
        `<div class="enthuellung">${s.gruppen.map((g, i) => `<article class="gruppe ${g.von.length > 1 ? 'echt' : ''}" style="--spaeter:${(i * takt).toFixed(2)}s">
          <div class="autor">${Figuren.bild(spieler(g.wen).figur)}<div><p class="wort">${name(g.wen)}</p><p class="von">${g.von.length > 1 ? `${g.von.length} Stimmen, je +${(g.von.length - 1) * 50}` : '1 Stimme, keine Punkte'}</p></div></div>
          <div class="waehler">${g.von.map(id => `<span title="${name(id)}">${Figuren.bild(spieler(id).figur)}<small>${name(id)}</small></span>`).join('')}</div></article>`).join('')}</div>
        <ol class="tabelle" id="punkte"></ol><div class="fuss klebt" id="weiter"></div>`, 'breiter'),
      neu(el) {
        const s = sp();
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="gk-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Frage'}</button>`
          : `<p class="wartet">${name(Kiste.stand.host)} macht weiter.</p>`;
      },
    };
  }
  aktionen['gk-weiter'] = () => sende('weiter', { runde: sp().runde });

  function schirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${s.runde}-${s.frage}`;
    if (runde !== nr) { runde = nr; wen = s.meinText || null; }
    if (s.phase === 'aufloesung') return aufloesung();
    return !s.dabei || s.fertig.includes(ichId()) ? warten() : waehlen();
  }
  function zeitUm() {
    if (Kiste.stand?.laeuft && sp().phase === 'schreiben' && sp().dabei && !sp().fertig.includes(ichId()) && wen) abschicken();
  }

  Kiste.spiele['ganz-klar-du'] = {
    name: 'Ganz klar du!',
    satz: 'Wer von euch passt zur Frage?',
    schritte: ['Eine Frage erscheint, zum Beispiel: Wer isst am meisten Kekse?', 'Wähl aus eurer Runde, wer am ehesten passt. Du selbst gehst auch.', 'Wer dieselbe Person nimmt wie andere, bekommt Punkte.'],
    punkte: '50 für jeden, der dieselbe Person gewählt hat wie du.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
})();
