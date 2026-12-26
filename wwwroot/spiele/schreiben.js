// Wer hat's geschrieben?, Gleicher Gedanke und Schlechter Rat. Immer: alle schreiben gleichzeitig zur selben Aufgabe.
(() => {
  const { $, esc, sende, melden, spieler, kopf, aktionen, merk } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const istGedanke = () => Kiste.stand.spielId === 'gleicher-gedanke';
  const istRat = () => Kiste.stand.spielId === 'schlechter-rat';
  const fertigIch = () => sp().fertig.includes(ichId());
  const namen = ids => ids.map(i => esc(spieler(i).name)).join(', ').replace(/, ([^,]*)$/, ' und $1');

  // Was nur auf diesem Gerät gilt, wird jede Runde geleert.
  let runde = null, lokal = {}, tippTimer = 0;
  let versteckt = merk.lies('versteckt') ?? false;

  // ---------- Lobby ----------
  const wahl = (titel, feld, liste) => `<div class="zeile"><span>${titel}</span><div class="wahl" role="group" aria-label="${titel}">${liste.map(([w, t]) => `<button data-tu="sch-setz" data-feld="${feld}" data-wert="${w}">${t}</button>`).join('')}</div></div>`;
  function lobby(host) {
    if (!host) return '<p class="zusammen" id="zusammen"></p>';
    return `<div class="zeile"><span>Runden</span><div class="zaehler" role="group" aria-label="Runden">
        <button data-tu="sch-runden" data-d="-1" aria-label="Weniger Runden">−</button><output id="runden"></output>
        <button data-tu="sch-runden" data-d="1" aria-label="Mehr Runden">+</button></div></div>
      ${wahl('Zeit zum Schreiben', 'sekunden', istGedanke() ? [[20, '20 s'], [30, '30 s'], [60, '1 min'], [0, 'Ohne']] : [[60, '1 min'], [90, '90 s'], [180, '3 min'], [0, 'Ohne']])}
      ${istGedanke() || istRat() ? '' : wahl('Antworten pro Frage', 'hoechstens', [[3, '3'], [5, '5'], [8, '8'], [0, 'Alle']])}
      <div class="zeile"><span>Kategorien <small id="menge"></small></span><button class="textknopf" data-tu="sch-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="sch-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function lobbyNeu(el, host) {
    runde = null;
    const e = sp().einstellungen, kat = sp().kategorien, an = kat.filter(k => e.kategorien.includes(k.id));
    const alle = an.length === kat.length;
    if (!host) {
      $('#zusammen', el).textContent = `${e.runden} ${e.runden === 1 ? 'Runde' : 'Runden'}, ${e.sekunden ? e.sekunden + ' Sekunden zum Schreiben' : 'ohne Zeitlimit'}. ${alle ? 'Alle Kategorien.' : an.map(k => k.name).join(', ')}`;
      return;
    }
    $('#runden', el).textContent = e.runden;
    el.querySelectorAll('[data-tu=sch-setz]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.wert === e[b.dataset.feld]));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#menge', el).textContent = `${an.reduce((n, k) => n + k.anzahl, 0)} ${istGedanke() ? 'Begriffe' : istRat() ? 'Probleme' : 'Fragen'}`;
    $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['sch-runden'] = b => sende('einstellen', { runden: sp().einstellungen.runden + +b.dataset.d });
  aktionen['sch-setz'] = b => sende('einstellen', { [b.dataset.feld]: +b.dataset.wert });
  aktionen['sch-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['sch-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Bausteine ----------
  const frage = () => `<p class="kategorie">${esc(sp().kategorie)}</p><h1 class="frage">${esc(sp().frage)}</h1>`;
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;

  // ---------- Schreiben ----------
  function schreiben() {
    return {
      name: 'sch-schreiben-' + runde, grund: 'schreiben',
      html: rahmen(frage(), `<form id="antwortform" autocomplete="off">
          <label for="antwort">${istGedanke() ? 'Was schreiben wohl die anderen?' : istRat() ? 'Dein richtig mieser Rat' : 'Deine ehrliche Antwort'}</label>
          <input id="antwort" maxlength="${sp().maxLaenge}" placeholder="${istGedanke() ? 'Ein Wort' : istRat() ? 'Je schlechter, desto besser' : 'Keiner sieht, dass sie von dir ist'}" enterkeyhint="send">
          <button class="knopf breit" type="submit">Abschicken</button></form>
        <p class="stand" id="fertigstand"></p>`),
      fertig(el) {
        const f = $('#antwort', el);
        f.value = lokal.text || sp().meinText || '';
        lokal.text = f.value;
        f.addEventListener('input', () => {
          lokal.text = f.value;
          if (!lokal.tippt) { lokal.tippt = true; sende('tippt', { an: true }); }
          clearTimeout(tippTimer);
          tippTimer = setTimeout(() => { lokal.tippt = false; sende('tippt', { an: false }); }, 2500);
        });
        $('#antwortform', el).addEventListener('submit', e => {
          e.preventDefault();
          clearTimeout(tippTimer); lokal.tippt = false;
          if (!lokal.text.trim()) { melden('Da fehlt noch deine Antwort.'); return; }
          f.blur();
          sende('antwort', { text: lokal.text });
        });
        if (matchMedia('(hover: hover)').matches) f.focus();
      },
      neu(el) {
        const s = sp();
        $('#fertigstand', el).textContent = s.fertig.length ? `${s.fertig.length} von ${s.dabeiIds.length} sind fertig.` : '';
      },
    };
  }

  function warten() {
    const s = sp(), schreibt = s.phase === 'schreiben';
    return {
      name: `sch-warten-${s.phase}-${runde}`, grund: 'warten',
      html: rahmen(`<div class="warttext">${!s.dabei ? '<h1>Gleich bist du dabei.</h1><p>Zur nächsten Frage steigst du mit ein.</p>' : `<h1>${schreibt ? 'Wer tippt noch?' : 'Wer grübelt noch?'}</h1>`}</div><ul class="leute gross" id="leute"></ul>`,
        `${s.dabei && schreibt ? '<div class="meinwort"><p class="klein">Deine Antwort</p><p class="wort" id="wort"></p><div class="reihe"><button class="knopf zweit" data-tu="sch-verstecken" id="verstecken"></button><button class="knopf zweit" data-tu="sch-aendern" id="aendern">Ändern</button></div></div>' : ''}
        <div class="fragezettel"><p class="klein">${esc(s.kategorie)}</p><p>${esc(s.frage)}</p></div>`),
      neu(el) {
        const s = sp();
        $('#leute', el).innerHTML = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg).map(p => {
          const fertig = s.fertig.includes(p.id), t = !fertig && s.tippt?.includes(p.id);
          return `<li class="${!p.online ? 'weg' : fertig ? 'fertig' : t ? 'tippt' : 'denkt'}">${t ? '<b class="blase" aria-hidden="true"><i></i><i></i><i></i></b>' : ''}${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${!p.online ? 'ist kurz weg' : fertig ? 'fertig' : t ? 'tippt' : 'überlegt'}</small></li>`;
        }).join('');
        if ($('#wort', el)) wortMalen(el);
      },
    };
  }
  function wortMalen(el = document) {
    const w = $('#wort', el);
    w.textContent = versteckt ? '••••••' : sp().meinText || '';
    w.classList.toggle('zu', versteckt);
    $('#verstecken', el).textContent = versteckt ? 'Zeigen' : 'Verstecken';
    $('#aendern', el).hidden = versteckt;
  }
  aktionen['sch-verstecken'] = () => { versteckt = !versteckt; merk.schreib('versteckt', versteckt); wortMalen(); };
  aktionen['sch-aendern'] = () => sende('aendern');

  // ---------- Wer hat's geschrieben: zuordnen ----------
  function raten() {
    const s = sp(), leute = s.schreiber.filter(id => id !== ichId());
    return {
      name: 'sch-raten-' + runde, grund: 'waehlen',
      html: rahmen(frage(), `<p class="ansage">Von wem ist was?</p>
        <div class="blaetter">${s.blaetter.map((b, i) => `<article class="f${i % 6} ${b.meins ? 'meins' : ''}"><p class="wort">${esc(b.text)}</p>
          ${b.meins ? '<p>Das ist von dir. Pokerface!</p>' : `<div class="koepfe">${leute.map(id => `<button data-tu="sch-wer" data-nr="${b.nr}" data-id="${id}">${Figuren.bild(spieler(id).figur)}<span>${esc(spieler(id).name)}</span></button>`).join('')}</div>`}</article>`).join('')}</div>
        <div class="fuss klebt"><button class="knopf breit" data-tu="sch-raten" id="raten"></button></div>`, 'breiter'),
      fertig: ratenMalen,
    };
  }
  const offen = () => sp().blaetter.filter(b => !b.meins).length - Object.keys(lokal.wahl).length;
  function ratenMalen() {
    document.querySelectorAll('.koepfe button').forEach(b => {
      const hier = lokal.wahl[b.dataset.nr] === b.dataset.id;
      b.setAttribute('aria-pressed', hier);
      b.classList.toggle('vergeben', !hier && Object.values(lokal.wahl).includes(b.dataset.id));
    });
    $('#raten').disabled = offen() > 0;
    $('#raten').textContent = offen() > 0 ? `Noch ${offen()} offen` : 'So passt es';
  }
  aktionen['sch-wer'] = b => {
    const { nr, id } = b.dataset, war = lokal.wahl[nr] === id;
    // Jeder hat nur eine Antwort geschrieben: Wer woanders schon steht, zieht um.
    for (const n in lokal.wahl) if (lokal.wahl[n] === id) delete lokal.wahl[n];
    if (!war) lokal.wahl[nr] = id;
    ratenMalen();
  };
  aktionen['sch-raten'] = () => sende('raten', { wahl: lokal.wahl });

  // ---------- Schlechter Rat: Liebling wählen ----------
  function liebling() {
    const s = sp();
    return {
      name: 'sch-liebling-' + runde, grund: 'waehlen',
      html: rahmen(frage(), `<p class="ansage">Welcher Rat ist herrlich schlecht?</p>
        <div class="antworten">${s.blaetter.map((b, i) => `<button class="antwort f${i % 6}" data-tu="sch-liebling" data-nr="${b.nr}" ${b.meins ? 'disabled' : ''}><span>${esc(b.text)}</span>${b.meins ? '<small>von dir</small>' : ''}</button>`).join('')}</div>
        <div class="fuss klebt"><button class="knopf breit" data-tu="sch-stimme" id="stimme"></button></div>`, 'breiter'),
      fertig: lieblingMalen,
    };
  }
  function lieblingMalen() {
    document.querySelectorAll('.antwort').forEach(b => b.setAttribute('aria-pressed', +b.dataset.nr === lokal.liebling));
    $('#stimme').disabled = lokal.liebling == null;
    $('#stimme').textContent = lokal.liebling == null ? 'Tipp einen Rat an' : 'Der ist es';
  }
  aktionen['sch-liebling'] = b => { lokal.liebling = +b.dataset.nr; lieblingMalen(); };
  aktionen['sch-stimme'] = () => sende('liebling', { nr: lokal.liebling });

  // ---------- Auflösung ----------
  const kopfReihe = ids => ids.map(id => `<span title="${esc(spieler(id).name)}">${Figuren.bild(spieler(id).figur)}<small>${esc(spieler(id).name)}</small></span>`).join('');
  function blattListe() {
    const b = sp().blaetter, takt = Math.min(1.3, 8 / Math.max(1, b.length));
    if (!b.length) return '<p class="wartet">Keiner hat was geschrieben.</p>';
    return b.map((x, i) => {
      const richtig = Object.keys(x.tipps).filter(id => x.tipps[id] === x.von);
      const falsch = Object.keys(x.tipps).length - richtig.length;
      return `<article style="--spaeter:${(i * takt).toFixed(2)}s"><div class="autor">${Figuren.bild(spieler(x.von).figur)}<div><p class="wort">${esc(x.text)}</p><p class="von">von ${esc(spieler(x.von).name)}${falsch ? `, ${falsch} getäuscht` : ''}</p></div></div>
        <div class="waehler">${kopfReihe(richtig) || '<em>Keiner lag richtig</em>'}</div></article>`;
    }).join('');
  }
  function ratListe() {
    const b = sp().blaetter, takt = Math.min(.8, 6 / Math.max(1, b.length));
    if (!b.length) return '<p class="wartet">Keinem ist etwas eingefallen.</p>';
    const meiste = b[0].stimmen.length;
    return b.map((x, i) => `<article class="${meiste && x.stimmen.length === meiste ? 'echt' : ''}" style="--spaeter:${(i * takt).toFixed(2)}s"><div class="autor">${Figuren.bild(spieler(x.von).figur)}<div><p class="wort">${esc(x.text)}</p><p class="von">von ${esc(spieler(x.von).name)}${x.stimmen.length ? `, +${x.stimmen.length * 100}` : ''}</p></div></div>
        <div class="waehler">${kopfReihe(x.stimmen)}</div></article>`).join('');
  }
  function gruppenListe() {
    const g = sp().gruppen, takt = Math.min(.8, 6 / Math.max(1, g.length)), tag = Kiste.binHost() ? 'button' : 'article';
    if (!g.length) return '<p class="wartet">Keiner hat was geschrieben.</p>';
    return g.map((x, i) => `<${tag} class="gruppe ${x.von.length > 1 ? 'echt' : ''}" ${tag === 'button' ? `data-tu="sch-gruppe" data-wort="${esc(x.woerter[0])}" aria-pressed="false"` : ''} style="--spaeter:${(i * takt).toFixed(2)}s">
        <div><p class="wort">${x.woerter.map(esc).join(' / ')}</p><p class="von">${x.von.length > 1 ? `je +${(x.von.length - 1) * 50}` : 'ganz allein'}</p></div>
        <div class="waehler">${kopfReihe(x.von)}</div></${tag}>`).join('');
  }
  function aufloesung() {
    const gedanke = istGedanke();
    return {
      name: `sch-aufloesung-${runde}-${Kiste.binHost()}`, grund: 'aufloesung',
      html: rahmen(frage(), `<div class="enthuellung" id="liste"></div>
        ${gedanke && Kiste.binHost() ? '<button class="knopf zweit breit" data-tu="sch-gleich" id="gleich" hidden></button><p class="stand mitte" id="gleichtipp">Meint zweimal dasselbe? Tipp beide an.</p>' : ''}
        <ol class="tabelle" id="punkte"></ol><div class="fuss klebt" id="weiter"></div>`, 'breiter'),
      neu(el) {
        const s = sp(), html = gedanke ? gruppenListe() : istRat() ? ratListe() : blattListe(), liste = $('#liste', el);
        // Nur neu malen, wenn sich etwas geändert hat, sonst liefe die Enthüllung noch mal ab.
        if (lokal.liste !== html || !liste.innerHTML) {
          if (liste.innerHTML) liste.classList.add('ruhig');
          liste.innerHTML = lokal.liste = html;
          lokal.paar = [];
          if ($('#gleich', el)) paarMalen(el);
        }
        if ($('#gleichtipp', el)) $('#gleichtipp', el).hidden = s.gruppen.length < 2;
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="sch-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Runde'}</button>`
          : `<p class="wartet">${esc(spieler(Kiste.stand.host).name)} macht weiter.</p>`;
      },
    };
  }
  function paarMalen(el = document) {
    el.querySelectorAll('.gruppe').forEach(b => b.setAttribute('aria-pressed', lokal.paar.includes(b.dataset.wort)));
    $('#gleich', el).hidden = lokal.paar.length < 2;
    $('#gleich', el).textContent = lokal.paar.map(w => `„${w}“`).join(' = ');
  }
  aktionen['sch-gruppe'] = b => {
    const w = b.dataset.wort;
    lokal.paar = lokal.paar.includes(w) ? lokal.paar.filter(x => x !== w) : [...lokal.paar, w].slice(-2);
    paarMalen();
  };
  aktionen['sch-gleich'] = () => sende('gleich', { a: lokal.paar[0], b: lokal.paar[1] });
  aktionen['sch-weiter'] = () => sende('weiter', { runde: sp().runde });

  function schirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${Kiste.stand.spielId}-${s.runde}`;
    if (runde !== nr) { runde = nr; clearTimeout(tippTimer); lokal = { text: '', tippt: false, wahl: {}, liebling: null, paar: [], liste: '' }; }
    if (s.phase === 'aufloesung') return aufloesung();
    if (!s.dabei || fertigIch()) return warten();
    return s.phase === 'schreiben' ? schreiben() : istRat() ? liebling() : raten();
  }
  function zeitUm() {
    if (!Kiste.stand?.laeuft || !sp().dabei || fertigIch()) return;
    if (sp().phase === 'schreiben' && lokal.text.trim()) sende('antwort', { text: lokal.text });
    if (sp().phase === 'raten' && istRat()) { if (lokal.liebling != null) sende('liebling', { nr: lokal.liebling }); }
    else if (sp().phase === 'raten') sende('raten', { wahl: lokal.wahl });
  }

  Kiste.spiele['wer-hats-geschrieben'] = {
    name: "Wer hat's geschrieben?",
    satz: 'Anonym antworten, Schreiber erraten.',
    schritte: ['Beantworte eine persönliche Frage. Anonym!', 'Alle Antworten liegen auf dem Tisch.', 'Rate, von wem welche ist.'],
    punkte: '100 pro richtigem Namen, 50 für jeden, den du täuschst.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
  Kiste.spiele['gleicher-gedanke'] = {
    name: 'Gleicher Gedanke',
    satz: 'Schreib, was alle anderen schreiben.',
    schritte: ['Ein Begriff erscheint.', 'Schreib das Wort, das wohl alle nehmen.', 'Nur gleiche Wörter bringen Punkte.'],
    punkte: '50 für jeden, der dasselbe hat wie du.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
  Kiste.spiele['schlechter-rat'] = {
    name: 'Schlechter Rat',
    satz: 'Wer gibt den miesesten Tipp?',
    schritte: ['Jemand hat ein Problem.', 'Schreib anonym den schlechtesten Rat, der dir einfällt.', 'Wählt euren Liebling. Der eigene zählt nicht.'],
    punkte: '100 für jede Stimme, die dein Rat bekommt.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
})();
