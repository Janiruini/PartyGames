// Geheimzahl: Einer fragt, alle anderen kennen die Zahl und antworten passend dazu.
(() => {
  const { $, esc, sende, melden, spieler, kopf, aktionen } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const binRater = () => sp().rater === ichId();
  const rater = () => esc(spieler(sp().rater).name);

  // Was nur auf diesem Gerät gilt, wird mit jeder Frage geleert.
  let schritt = null, lokal = {}, tippTimer = 0;

  // ---------- Lobby ----------
  const wahl = (titel, feld, liste) => `<div class="zeile"><span>${titel}</span><div class="wahl" role="group" aria-label="${titel}">${liste.map(([w, t]) => `<button data-tu="gz-setz" data-feld="${feld}" data-wert="${w}">${t}</button>`).join('')}</div></div>`;
  function lobby(host) {
    if (!host) return '<p class="zusammen" id="zusammen"></p>';
    return `${wahl('Jeder rät', 'durchgaenge', [[1, '1×'], [2, '2×'], [3, '3×']])}
      ${wahl('Fragen pro Runde', 'fragenMax', [[2, '2'], [3, '3'], [4, '4'], [5, '5']])}
      ${wahl('Zeit pro Schritt', 'sekunden', [[30, '30 s'], [60, '1 min'], [120, '2 min'], [0, 'Ohne']])}
      <div class="zeile"><span>Fragevorschläge <small id="menge"></small></span><button class="textknopf" data-tu="gz-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="gz-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function lobbyNeu(el, host) {
    const e = sp().einstellungen, kat = sp().kategorien, an = kat.filter(k => e.kategorien.includes(k.id));
    const alle = an.length === kat.length;
    if (!host) {
      $('#zusammen', el).textContent = `Jeder rät ${e.durchgaenge === 1 ? 'einmal' : e.durchgaenge + '-mal'}, mit höchstens ${e.fragenMax} Fragen. ${e.sekunden ? e.sekunden + ' Sekunden pro Schritt' : 'Ohne Zeitlimit'}.`;
      return;
    }
    el.querySelectorAll('[data-tu=gz-setz]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.wert === e[b.dataset.feld]));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#menge', el).textContent = an.length ? an.reduce((n, k) => n + k.anzahl, 0) : 'nur eigene Fragen';
    $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['gz-setz'] = b => sende('einstellen', { [b.dataset.feld]: +b.dataset.wert });
  aktionen['gz-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['gz-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Bausteine ----------
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;
  const frageNr = () => `<p class="kategorie">Frage ${sp().frageNr} von ${sp().fragenMax}</p>`;
  const skala = (zahl, tipp) => `<ol class="skala" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<li class="${n === zahl ? 'gz-ziel' : ''} ${n === tipp ? 'gz-tipp' : ''}">${n}</li>`).join('')}</ol>`;
  const geheim = () => `<p class="kategorie">Pst, nur ${rater()} kennt sie nicht</p><p class="grosszahl">${sp().zahl}</p>`;
  // Neueste Frage zuerst, darum geht es gerade.
  const verhoer = () => !sp().bisher.length ? '' : `<div class="verhoer">${sp().bisher.map(f => `<article><h3>${esc(f.text)}</h3>${f.antworten.length
    ? `<ul>${f.antworten.map(a => `<li>${Figuren.bild(spieler(a.von).figur)}<div><b>${esc(a.text)}</b><small>${esc(spieler(a.von).name)}</small></div></li>`).join('')}</ul>`
    : '<p class="klein">Darauf hat keiner geantwortet.</p>'}</article>`).reverse().join('')}</div>`;

  function feldVerdrahten(el, typ, fehlt) {
    const f = $('#eingabe', el);
    f.value = lokal.text || sp().meinText || '';
    lokal.text = f.value;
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
      f.blur();
      sende(typ, { text: lokal.text });
    });
    if (matchMedia('(hover: hover)').matches) f.focus();
  }

  // ---------- Rater stellt eine Frage ----------
  function fragen() {
    const s = sp();
    return {
      name: 'gz-fragen-' + schritt, grund: 'schreiben',
      html: rahmen(`${frageNr()}<h1 class="frage">${s.bisher.length ? 'Was willst du noch wissen?' : 'Du rätst! Was fragst du die anderen?'}</h1>
          ${s.bisher.length ? '' : '<p class="klein">Alle anderen kennen eine Zahl von 1 bis 10. Ihre Antworten passen genau dazu.</p>'}`,
        `<form id="eingabeform" autocomplete="off">
          <label for="eingabe">Deine Frage</label>
          <input id="eingabe" maxlength="${s.maxLaenge}" placeholder="Ein Tier, von süß bis gefährlich" enterkeyhint="send">
          <button class="knopf breit" type="submit">Fragen</button></form>
        ${s.bisher.length ? '<button class="knopf zweit breit" data-tu="gz-festlegen">Ich weiß die Zahl schon</button>' : ''}
        <div id="ideen"></div>${verhoer()}`, 'breiter'),
      fertig: el => feldVerdrahten(el, 'frage', 'Da fehlt noch deine Frage.'),
      neu(el) {
        const v = sp().vorschlaege || [];
        $('#ideen', el).innerHTML = v.length ? `<div class="zeile"><span>Keine Idee?</span><button class="textknopf" data-tu="gz-mischen">Andere Vorschläge</button></div>
          <div class="vorschlaege">${v.map((t, i) => `<button class="f${i}" data-tu="gz-idee">${esc(t)}</button>`).join('')}</div>` : '';
      },
    };
  }
  aktionen['gz-mischen'] = () => sende('mischen');
  // Nur ins Feld übernehmen, dann lässt sich der Vorschlag noch umbauen.
  aktionen['gz-idee'] = b => { const f = $('#eingabe'); f.value = lokal.text = b.textContent; f.scrollIntoView({ block: 'center' }); };
  aktionen['gz-festlegen'] = () => sende('festlegen');

  // ---------- Die anderen warten auf den Rater ----------
  function zusehen() {
    const s = sp(), raet = s.phase === 'raten';
    return {
      name: `gz-zusehen-${s.phase}-${schritt}`, grund: 'warten',
      html: rahmen(geheim() + skala(s.zahl), `<p class="ansage" id="lage"></p>
        ${s.bisher.length ? '' : '<p>Gleich kommt eine Frage. Antworte mit etwas, das auf der Skala genau bei dieser Zahl liegt.</p>'}${verhoer()}`, 'breiter'),
      neu(el) {
        $('#lage', el).textContent = raet ? `${spieler(sp().rater).name} legt sich fest. Nichts verraten!`
          : `${spieler(sp().rater).name} ${sp().tippt.length ? 'tippt eine Frage' : 'überlegt sich eine Frage'} …`;
      },
    };
  }

  // ---------- Die anderen antworten ----------
  function antworten() {
    const s = sp();
    return {
      name: 'gz-antworten-' + schritt, grund: 'waehlen',
      html: rahmen(`<p class="kategorie">${rater()} fragt</p><h1 class="frage">${esc(s.frage)}</h1>${skala(s.zahl)}<p class="pole klein"><span>1 = ganz unten</span><span>10 = ganz oben</span></p>`,
        `<form id="eingabeform" autocomplete="off">
          <label for="eingabe">Was ist für dich eine ${s.zahl}?</label>
          <input id="eingabe" maxlength="${s.maxLaenge}" placeholder="Nur keine Zahl nennen" enterkeyhint="send">
          <button class="knopf breit" type="submit">Abschicken</button></form>
        <p class="stand" id="fertigstand"></p>${verhoer()}`),
      fertig: el => feldVerdrahten(el, 'antwort', 'Da fehlt noch deine Antwort.'),
      neu(el) {
        const s = sp();
        $('#fertigstand', el).textContent = s.fertig.length ? `${s.fertig.length} von ${s.dabeiIds.length} sind fertig.` : '';
      },
    };
  }
  function warten() {
    const s = sp();
    return {
      name: 'gz-warten-' + schritt, grund: 'warten',
      html: rahmen(`<div class="warttext"><h1>${binRater() ? 'Sie denken nach.' : 'Wer tippt noch?'}</h1></div><ul class="leute gross" id="leute"></ul>`,
        `${binRater() ? '' : `<div class="meinwort"><p class="klein">Deine Antwort für die ${s.zahl}</p><p class="wort" id="wort"></p><button class="knopf zweit breit" data-tu="gz-aendern">Ändern</button></div>`}
        <div class="fragezettel"><p class="klein">Frage ${s.frageNr} von ${s.fragenMax}</p><p>${esc(s.frage)}</p></div>${verhoer()}`),
      neu(el) {
        const s = sp();
        $('#leute', el).innerHTML = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg).map(p => {
          const fertig = s.fertig.includes(p.id), t = !fertig && s.tippt.includes(p.id);
          return `<li class="${!p.online ? 'weg' : fertig ? 'fertig' : t ? 'tippt' : 'denkt'}">${t ? '<b class="blase" aria-hidden="true"><i></i><i></i><i></i></b>' : ''}${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${!p.online ? 'ist kurz weg' : fertig ? 'fertig' : t ? 'tippt' : 'überlegt'}</small></li>`;
        }).join('');
        if ($('#wort', el)) $('#wort', el).textContent = s.meinText || '';
      },
    };
  }
  aktionen['gz-aendern'] = () => sende('aendern');

  // ---------- Rater legt sich fest ----------
  function raten() {
    return {
      name: 'gz-raten-' + schritt, grund: 'waehlen',
      html: rahmen('<h1 class="frage">Welche Zahl ist es?</h1>',
        `<div class="zahlenfeld" role="group" aria-label="Zahl von 1 bis 10">${Array.from({ length: 10 }, (_, i) => `<button data-tu="gz-zahl" data-n="${i + 1}">${i + 1}</button>`).join('')}</div>
        ${verhoer()}<div class="fuss klebt"><button class="knopf breit" data-tu="gz-raten" id="raten"></button></div>`, 'breiter'),
      fertig: ratenMalen,
    };
  }
  function ratenMalen() {
    document.querySelectorAll('.zahlenfeld button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === lokal.zahl));
    $('#raten').disabled = !lokal.zahl;
    $('#raten').textContent = lokal.zahl ? `Ich sage ${lokal.zahl}` : 'Tipp eine Zahl an';
  }
  aktionen['gz-zahl'] = b => { lokal.zahl = +b.dataset.n; ratenMalen(); };
  aktionen['gz-raten'] = () => sende('raten', { zahl: lokal.zahl });

  // ---------- Auflösung ----------
  function aufloesung() {
    const s = sp(), weit = Math.abs(s.tipp - s.zahl);
    const titel = s.ausgefallen ? `${rater()} ist weg. Die Runde fällt aus.`
      : s.tipp == null ? 'Zeit um, kein Tipp!'
      : ['Volltreffer!', 'Knapp daneben!', 'Fast!'][weit] || 'Voll daneben!';
    return {
      name: `gz-aufloesung-${schritt}-${Kiste.binHost()}`, grund: 'aufloesung',
      html: rahmen(`<p class="kategorie">${s.tipp == null ? 'Die Zahl war' : `${rater()} sagt ${s.tipp}, die Zahl war`}</p><p class="grosszahl">${s.zahl}</p><h1 class="frage">${titel}</h1>${skala(s.zahl, s.tipp)}`,
        `<ol class="tabelle" id="punkte"></ol>${verhoer()}<div class="fuss klebt" id="weiter"></div>`, 'breiter'),
      neu(el) {
        const s = sp();
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="gz-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Runde'}</button>`
          : `<p class="wartet">${esc(spieler(Kiste.stand.host).name)} macht weiter.</p>`;
      },
    };
  }
  aktionen['gz-weiter'] = () => sende('weiter', { runde: sp().runde });

  function schirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${s.partie}-${s.runde}-${s.frageNr}-${binRater()}`;
    if (schritt !== nr) { schritt = nr; clearTimeout(tippTimer); lokal = { text: '', tippt: false, zahl: 0 }; }
    if (s.phase === 'aufloesung') return aufloesung();
    if (s.phase === 'antworten') return binRater() || s.fertig.includes(ichId()) ? warten() : antworten();
    if (!binRater()) return zusehen();
    return s.phase === 'fragen' ? fragen() : raten();
  }
  function zeitUm() {
    if (!Kiste.stand?.laeuft) return;
    const s = sp(), text = lokal.text?.trim();
    if (s.phase === 'fragen' && binRater() && text) sende('frage', { text });
    if (s.phase === 'antworten' && !binRater() && !s.fertig.includes(ichId()) && text) sende('antwort', { text });
    if (s.phase === 'raten' && binRater() && lokal.zahl) sende('raten', { zahl: lokal.zahl });
  }

  Kiste.spiele['geheimzahl'] = {
    name: 'Geheimzahl',
    satz: 'Fragen stellen, Zahl von 1 bis 10 erraten.',
    schritte: ['Alle außer einem sehen eine Zahl von 1 bis 10.', 'Der Rater fragt, zum Beispiel: „Ein Tier, von süß bis gefährlich“.', 'Antwortet mit etwas, das genau zur Zahl passt.', 'Der Rater tippt auf die Zahl. Dann ist der Nächste dran.'],
    punkte: 'Rater 300 bei Volltreffer, 150 bei einem daneben, 50 bei zwei. Plus 50 pro gesparter Frage beim Volltreffer. Helfer 100 oder 50.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
})();
