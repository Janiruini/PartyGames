// Schon gesagt!: Reihum Wörter zu einer Kategorie nennen, nichts doppelt.
(() => {
  const { $, esc, sende, melden, spieler, kopf, aktionen } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const name = id => esc(spieler(id).name);

  // Was nur auf diesem Gerät gilt, wird mit jedem Zug geleert.
  let schritt = null, lokal = {}, tippTimer = 0;

  // ---------- Lobby ----------
  const wahl = (titel, feld, liste) => `<div class="zeile"><span>${titel}</span><div class="wahl" role="group" aria-label="${titel}">${liste.map(([w, t]) => `<button data-tu="sg-setz" data-feld="${feld}" data-wert="${w}">${t}</button>`).join('')}</div></div>`;
  function lobby(host) {
    if (!host) return '<p class="zusammen" id="zusammen"></p>';
    return `${wahl('Runden', 'runden', [[1, '1'], [3, '3'], [5, '5'], [10, '10']])}
      ${wahl('Zeit pro Wort', 'sekunden', [[10, '10 s'], [20, '20 s'], [30, '30 s'], [0, 'Ohne']])}
      ${wahl('Genannte Wörter', 'sichtbar', [[0, 'Merken'], [1, 'Anzeigen']])}
      <div class="zeile"><span>Vorschläge <small id="menge"></small></span><button class="textknopf" data-tu="sg-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="sg-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>
      <p class="klein">Eigene Kategorien tippt ihr im Spiel ein: Vor jeder Runde darf jemand anders bestimmen.</p>`;
  }
  function lobbyNeu(el, host) {
    const e = sp().einstellungen, kat = sp().kategorien, an = kat.filter(k => e.kategorien.includes(k.id));
    if (!host) {
      $('#zusammen', el).textContent = `${e.runden} ${e.runden === 1 ? 'Runde' : 'Runden'}, ${e.sekunden ? e.sekunden + ' Sekunden pro Wort' : 'ohne Zeitlimit'}. ${e.sichtbar ? 'Genannte Wörter bleiben sichtbar.' : 'Genannte Wörter müsst ihr euch merken.'}`;
      return;
    }
    el.querySelectorAll('[data-tu=sg-setz]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.wert === e[b.dataset.feld]));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#menge', el).textContent = an.length ? an.reduce((n, k) => n + k.anzahl, 0) : 'nur eigene Kategorien';
    $('#alle', el).textContent = an.length === kat.length ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['sg-setz'] = b => sende('einstellen', { [b.dataset.feld]: +b.dataset.wert });
  aktionen['sg-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['sg-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Bausteine ----------
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;
  function rausText(r) {
    const w = `„${esc(r.wort)}“`;
    const warum = {
      doppelt: r.zuerst === r.id ? `${w} kam schon, sogar von derselben Person` : `${w} hatte ${name(r.zuerst)} schon`,
      zeit: 'Zeit abgelaufen', passt: 'keine Idee mehr', zweifel: `${w} zählt nicht`, weg: 'nicht mehr da',
    }[r.grund];
    return `${name(r.id)} ist raus: ${warum}.`;
  }

  function feldVerdrahten(el, senden, fehlt) {
    const f = $('#eingabe', el);
    f.value = lokal.text;
    f.addEventListener('input', () => {
      lokal.text = f.value;
      if (!lokal.tippt) { lokal.tippt = true; sende('tippt', { an: true }); }
      clearTimeout(tippTimer);
      tippTimer = setTimeout(() => { lokal.tippt = false; sende('tippt', { an: false }); }, 2500);
    });
    $('#eingabeform', el).addEventListener('submit', e => {
      e.preventDefault();
      clearTimeout(tippTimer); lokal.tippt = false;
      if (!lokal.text.trim()) { melden(fehlt); return; }
      senden();
    });
    return f;
  }

  // ---------- Kategorie bestimmen ----------
  const themaSenden = () => sende('thema', { text: lokal.text });
  function auswahl() {
    const s = sp();
    return {
      name: 'sg-auswahl-' + schritt, grund: 'schreiben',
      html: rahmen('<p class="kategorie">Du bestimmst</p><h1 class="frage">Was zählt ihr auf?</h1>',
        `<form id="eingabeform" autocomplete="off">
          <label for="eingabe">Eigene Kategorie</label>
          <input id="eingabe" maxlength="${s.maxLaenge}" placeholder="Zum Beispiel Automarken" enterkeyhint="go">
          <button class="knopf breit" type="submit">Los geht's</button></form>
        <div id="ideen"></div>`),
      fertig(el) {
        const f = feldVerdrahten(el, themaSenden, 'Da fehlt noch die Kategorie.');
        if (matchMedia('(hover: hover)').matches) f.focus();
      },
      neu(el) {
        const v = sp().vorschlaege || [];
        $('#ideen', el).innerHTML = v.length ? `<div class="zeile"><span>Oder eine von diesen</span><button class="textknopf" data-tu="sg-mischen">Andere</button></div>
          <div class="sg-ideen">${v.map((t, i) => `<button class="f${i}" data-tu="sg-idee">${esc(t)}</button>`).join('')}</div>` : '';
      },
    };
  }
  aktionen['sg-mischen'] = () => sende('mischen');
  aktionen['sg-idee'] = b => { const f = $('#eingabe'); f.value = lokal.text = b.textContent; f.scrollIntoView({ block: 'center' }); };

  function auswahlWarten() {
    return {
      name: 'sg-auswahlwarten-' + schritt, grund: 'warten',
      html: rahmen(`<div class="warttext"><h1>${name(sp().waehler)} sucht die Kategorie aus.</h1></div><div class="siegerbild">${Figuren.bild(spieler(sp().waehler).figur)}</div>`,
        '<p class="ansage" id="lage"></p><p>Reihum nennt jeder ein Wort dazu. Wer etwas sagt, das schon da war, fliegt raus.</p>'),
      neu(el) { $('#lage', el).textContent = sp().tippt ? 'Da wird schon getippt …' : 'Gleich geht es los.'; },
    };
  }

  // ---------- Reihum nennen ----------
  function leute() {
    const s = sp();
    return s.folge.filter(id => !spieler(id).weg || s.raus.some(r => r.id === id)).map(id => {
      const p = spieler(id), drin = s.lebend.includes(id), dran = id === s.amZug, tippt = dran && s.tippt;
      return `<li class="${!drin ? 'weg' : dran ? 'sg-dran tippt' : ''}">${tippt ? '<b class="blase" aria-hidden="true"><i></i><i></i><i></i></b>' : ''}${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${!drin ? 'raus' : dran ? 'ist dran' : p.online === false ? 'ist kurz weg' : 'dabei'}</small></li>`;
    }).join('');
  }
  function zuletzt() {
    const s = sp();
    if (!s.anzahl) return '<p class="klein">Noch kein Wort gefallen.</p>';
    return `<ul class="sg-zuletzt">${s.woerter.slice(-2).reverse().map(w => {
      const z = s.zweifel.find(z => z.nr === w.nr);
      return `<li>${Figuren.bild(spieler(w.von).figur)}<div><b>${esc(w.text)}</b><small>${name(w.von)}</small></div>${z ? `<button data-tu="sg-zweifeln" data-nr="${w.nr}" aria-pressed="${z.meins}">Zählt nicht${z.stimmen ? ` ${z.stimmen}/${z.noetig}` : ''}</button>` : ''}</li>`;
    }).join('')}</ul>`;
  }
  const chips = liste => `<ul class="sg-woerter">${liste.map(w => `<li>${Figuren.bild(spieler(w.von).figur)}<span>${esc(w.text)}</span></li>`).join('')}</ul>`;
  function verlaufMalen(el) {
    const s = sp(), r = s.raus.at(-1);
    $('#rausmeldung', el).hidden = !r;
    if (r) $('#rausmeldung', el).innerHTML = rausText(r);
    $('#zuletzt', el).innerHTML = zuletzt();
    $('#alleworte', el).innerHTML = s.sichtbar && s.anzahl > 2 ? chips(s.woerter.slice(0, -2)) : '';
    $('#anzahl', el).textContent = s.anzahl === 1 ? '1 Wort' : `${s.anzahl} Wörter`;
  }
  const verlauf = '<p class="sg-raus" id="rausmeldung" hidden></p><div class="zeile"><span>Zuletzt genannt</span><small id="anzahl"></small></div><div id="zuletzt"></div><div id="alleworte"></div>';

  const wortSenden = () => sende('wort', { text: lokal.text, zug: sp().zug });
  function dran() {
    const s = sp();
    return {
      name: 'sg-dran-' + schritt, grund: 'waehlen',
      html: rahmen(`<p class="kategorie">Du bist dran!</p><h1 class="frage">${esc(s.thema)}</h1>`,
        `<form id="eingabeform" autocomplete="off">
          <label for="eingabe">Was gab es noch nicht?</label>
          <input id="eingabe" maxlength="${s.maxLaenge}" placeholder="Ein Wort" enterkeyhint="send" autocorrect="off">
          <button class="knopf breit" type="submit">Sagen</button></form>
        <button class="textknopf" data-tu="sg-passen">Mir fällt nichts mehr ein</button>${verlauf}`),
      fertig(el) {
        feldVerdrahten(el, wortSenden, 'Da fehlt noch dein Wort.').focus({ preventScroll: true });
        try { navigator.vibrate?.(80); } catch {}
      },
      neu: verlaufMalen,
    };
  }
  aktionen['sg-passen'] = () => { if (confirm('Wirklich aufgeben? Dann bist du für diese Runde raus.')) sende('passen', { zug: sp().zug }); };
  aktionen['sg-zweifeln'] = b => sende('zweifeln', { nr: +b.dataset.nr });

  function zusehen() {
    const s = sp();
    return {
      name: `sg-zusehen-${Kiste.stand.code}-${s.partie}-${s.runde}`, grund: 'warten',
      html: rahmen(`<p class="kategorie" id="lage"></p><h1 class="frage">${esc(s.thema)}</h1><ul class="leute gross" id="leute"></ul>`, verlauf),
      neu(el) {
        const s = sp(), dabei = s.lebend.includes(ichId()), war = s.raus.some(r => r.id === ichId());
        $('#lage', el).textContent = dabei ? `${spieler(s.amZug).name} ist dran` : war ? 'Du bist raus' : 'Nächste Runde spielst du mit';
        $('#leute', el).innerHTML = leute();
        verlaufMalen(el);
      },
    };
  }

  // ---------- Auflösung ----------
  function aufloesung() {
    const s = sp();
    return {
      name: `sg-aufloesung-${schritt}-${Kiste.binHost()}`, grund: 'aufloesung',
      html: rahmen(`<p class="kategorie">${esc(s.thema)}</p><h1 class="frage">${s.sieger === ichId() ? 'Du bleibst übrig!' : `${name(s.sieger)} bleibt übrig!`}</h1>`,
        `${s.raus.length ? `<p class="sg-raus">${s.raus.map(rausText).join('<br>')}</p>` : ''}
        <ol class="tabelle" id="punkte"></ol>
        ${s.anzahl ? `<div class="zeile"><span>Alles, was fiel</span><small>${s.anzahl === 1 ? '1 Wort' : `${s.anzahl} Wörter`}</small></div>${chips(s.woerter)}` : ''}
        <div class="fuss klebt" id="weiter"></div>`, 'breiter'),
      neu(el) {
        const s = sp();
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="sg-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Kategorie'}</button>`
          : `<p class="wartet">${name(Kiste.stand.host)} macht weiter.</p>`;
      },
    };
  }
  aktionen['sg-weiter'] = () => sende('weiter', { runde: sp().runde });

  function schirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${s.partie}-${s.runde}-${s.phase === 'auswahl' ? 'w' + s.waehler : s.zug}`;
    if (schritt !== nr) { schritt = nr; clearTimeout(tippTimer); lokal = { text: '', tippt: false }; }
    if (s.phase === 'auswahl') return s.waehler === ichId() ? auswahl() : auswahlWarten();
    if (s.phase === 'aufloesung') return aufloesung();
    return s.amZug === ichId() ? dran() : zusehen();
  }
  function zeitUm() {
    if (!Kiste.stand?.laeuft || !lokal.text?.trim()) return;
    const s = sp();
    if (s.phase === 'auswahl' && s.waehler === ichId()) themaSenden();
    if (s.phase === 'spielen' && s.amZug === ichId()) wortSenden();
  }

  Kiste.spiele['schon-gesagt'] = {
    name: 'Schon gesagt!',
    satz: 'Reihum aufzählen, nichts doppelt.',
    schritte: ['Einer bestimmt die Kategorie, zum Beispiel Automarken.', 'Reihum nennt jeder ein Wort dazu.', 'War das Wort schon da oder ist die Zeit um, fliegst du raus.', 'Wer als Letzter übrig ist, gewinnt die Runde.'],
    punkte: '50 für jeden, der vor dir rausfliegt. 100 extra für den Rundensieg. Passt ein Wort nicht zur Kategorie, tippt auf „Zählt nicht“: Ist mehr als die Hälfte dafür, fliegt der raus, der es gesagt hat.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
})();
