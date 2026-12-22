// Glatt gelogen: Frage beantworten, die echte Antwort zwischen den Lügen finden.
(() => {
  const { $, esc, sende, melden, spieler, kopf, aktionen, merk } = Kiste;
  let entwurf = '', entwurfRunde = '', tippt = false, tippTimer = 0, auswahl = -1;
  let versteckt = merk.lies('versteckt') ?? false;

  const sp = () => Kiste.stand.spiel;
  const zeiten = [[45, '45 s'], [90, '90 s'], [150, '2:30'], [0, 'Ohne']];

  // ---------- Lobby ----------
  function lobby(host) {
    const n = Kiste.info.gesamt.toLocaleString('de-DE');
    if (!host) return `<p class="zusammen" id="zusammen"></p>`;
    return `
      <div class="zeile"><span id="l-runden">Runden</span><div class="zaehler" role="group" aria-labelledby="l-runden">
        <button data-tu="gg-runden" data-d="-1" aria-label="Weniger Runden">−</button><output id="runden"></output>
        <button data-tu="gg-runden" data-d="1" aria-label="Mehr Runden">+</button></div></div>
      <div class="zeile"><span id="l-zeit">Zeit zum Tippen</span><div class="wahl" id="zeiten" role="group" aria-labelledby="l-zeit">
        ${zeiten.map(([s, t]) => `<button data-tu="gg-zeit" data-s="${s}">${t}</button>`).join('')}</div></div>
      <div class="zeile"><span>Kategorien <small>${n} Fragen</small></span><button class="textknopf" data-tu="gg-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${Kiste.info.kategorien.map((k, i) => `<button data-tu="gg-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function lobbyNeu(el, host) {
    const e = sp().einstellungen;
    const alle = e.kategorien.length === Kiste.info.kategorien.length;
    if (!host) {
      const namen = Kiste.info.kategorien.filter(k => e.kategorien.includes(k.id)).map(k => k.name);
      $('#zusammen', el).textContent = `${e.runden} ${e.runden === 1 ? 'Runde' : 'Runden'}, ${e.sekunden ? e.sekunden + ' Sekunden zum Tippen' : 'ohne Zeitlimit'}. ${alle ? 'Alle Kategorien.' : namen.join(', ') + '.'}`;
      return;
    }
    $('#runden', el).textContent = e.runden;
    el.querySelectorAll('#zeiten button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === e.sekunden));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['gg-runden'] = b => sende('einstellen', { runden: sp().einstellungen.runden + +b.dataset.d });
  aktionen['gg-zeit'] = b => sende('einstellen', { sekunden: +b.dataset.s });
  aktionen['gg-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === Kiste.info.kategorien.length ? [] : Kiste.info.kategorien.map(k => k.id) });
  aktionen['gg-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Spielschirme ----------
  const runde = () => `<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`;
  const frage = () => `<p class="kategorie">${esc(sp().kategorie)}</p><h1 class="frage ${sp().frage.length > 95 ? 'lang' : ''}">${esc(sp().frage)}</h1>`;
  const uhr = '<span class="uhr" hidden></span>';
  const rahmen = (oben, unten, klasse = '') => `${kopf(runde())}<main class="teilung ${klasse}"><section class="oben">${uhr}${oben}</section><section class="unten">${unten}</section></main>`;

  function schirm() {
    const s = sp(), ich = Kiste.stand.ich;
    const nr = `${Kiste.stand.code}-${s.runde}-${s.frage}`;
    if (entwurfRunde !== nr) { entwurfRunde = nr; entwurf = ''; auswahl = -1; tippt = false; }
    if (s.phase === 'aufloesung') return aufloesung(nr);
    if (s.phase === 'schreiben') return s.dabei && !s.fertig.includes(ich) ? schreiben(nr) : warten(nr);
    return s.dabei && !s.fertig.includes(ich) ? waehlen(nr) : warten(nr);
  }

  function schreiben(nr) {
    return {
      name: 'schreiben-' + nr, grund: 'schreiben',
      html: rahmen(frage(), `<form id="antwortform" autocomplete="off">
          <label for="antwort">Was ist deine Antwort?</label>
          <input id="antwort" maxlength="${sp().maxLaenge}" placeholder="Kurz und glaubwürdig" enterkeyhint="send" autocorrect="off">
          <button class="knopf breit" type="submit">Abschicken</button></form>
        <p class="stand" id="fertigstand"></p>`),
      fertig(el) {
        const f = $('#antwort', el);
        f.value = entwurf || sp().meinText || '';
        entwurf = f.value;
        f.addEventListener('input', () => {
          entwurf = f.value;
          if (!tippt) { tippt = true; sende('tippt', { an: true }); }
          clearTimeout(tippTimer);
          tippTimer = setTimeout(() => { tippt = false; sende('tippt', { an: false }); }, 2500);
        });
        $('#antwortform', el).addEventListener('submit', e => { e.preventDefault(); abschicken(); });
        if (matchMedia('(hover: hover)').matches) f.focus();
      },
      neu(el) {
        const s = sp();
        $('#fertigstand', el).textContent = s.fertig.length ? `${s.fertig.length} von ${s.dabeiIds.length} sind fertig.` : '';
      },
    };
  }
  function abschicken() {
    clearTimeout(tippTimer); tippt = false;
    if (!entwurf.trim()) { melden('Da fehlt noch eine Antwort.'); return; }
    document.activeElement?.blur();
    sende('antwort', { text: entwurf });
  }

  function warten(nr) {
    const s = sp(), schreibphase = s.phase === 'schreiben';
    const hinweis = !s.dabei ? '<h1>Gleich bist du dabei.</h1><p>Zur nächsten Frage steigst du mit ein.</p>'
      : schreibphase ? '<h1>Wer tippt noch?</h1>'
      : s.gewusst ? '<h1>Du hast es gewusst!</h1><p>Lass dir nichts anmerken. Die Punkte sind dir sicher.</p>'
      : s.meineStimme < 0 ? '<h1>Kurze Pause.</h1><p>Hier gibt es für dich nichts zu wählen.</p>'
      : '<h1>Wer grübelt noch?</h1>';
    const karte = !s.dabei ? '' : schreibphase
      ? `<div class="meinwort"><p class="klein">Deine Antwort</p><p class="wort" id="wort"></p><div class="reihe"><button class="knopf zweit" data-tu="gg-verstecken" id="verstecken"></button><button class="knopf zweit" data-tu="gg-aendern" id="aendern">Ändern</button></div></div>`
      : '';
    return {
      name: `warten-${s.phase}-${nr}`, grund: 'warten',
      html: rahmen(`<div class="warttext">${hinweis}</div><ul class="leute gross" id="leute"></ul>`,
        `${karte}<div class="fragezettel"><p class="klein">${esc(s.kategorie)}</p><p>${esc(s.frage)}</p></div>`),
      neu(el) {
        const s = sp();
        $('#leute', el).innerHTML = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg).map(p => {
          const fertig = s.fertig.includes(p.id), t = s.tippt?.includes(p.id);
          const wort = !p.online ? 'ist kurz weg' : fertig ? 'fertig' : t ? 'tippt' : 'überlegt';
          return `<li class="${!p.online ? 'weg' : fertig ? 'fertig' : t ? 'tippt' : 'denkt'}">${t && !fertig ? '<b class="blase" aria-hidden="true"><i></i><i></i><i></i></b>' : ''}${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${wort}</small></li>`;
        }).join('');
        if ($('#wort', el)) wortMalen(el);
      },
    };
  }
  function wortMalen(el = document) {
    const w = $('#wort', el);
    // Versteckt heißt: das Wort steht auch nicht mehr im Hintergrund auf der Seite.
    w.textContent = versteckt ? '••••••' : sp().meinText || '';
    w.classList.toggle('zu', versteckt);
    $('#verstecken', el).textContent = versteckt ? 'Zeigen' : 'Verstecken';
    $('#aendern', el).hidden = versteckt;
  }
  aktionen['gg-verstecken'] = () => { versteckt = !versteckt; merk.schreib('versteckt', versteckt); wortMalen(); };
  aktionen['gg-aendern'] = () => sende('aendern');

  function waehlen(nr) {
    const s = sp();
    return {
      name: 'waehlen-' + nr, grund: 'waehlen',
      html: rahmen(frage(), `<p class="ansage">Welche Antwort ist echt?</p>
        <div class="antworten">${s.antworten.map((a, i) => `<button class="antwort f${i % 6}" data-tu="gg-waehl" data-nr="${a.nr}" ${a.meine ? 'disabled' : ''} aria-pressed="false"><span>${esc(a.text)}</span>${a.meine ? '<small>von dir</small>' : ''}</button>`).join('')}</div>
        <div class="fuss klebt"><button class="knopf breit" data-tu="gg-stimme" id="stimme" disabled>Such dir eine aus</button></div>`),
      fertig: auswahlMalen,
    };
  }
  function auswahlMalen() {
    document.querySelectorAll('.antwort').forEach(b => b.setAttribute('aria-pressed', +b.dataset.nr === auswahl));
    const k = $('#stimme');
    k.disabled = auswahl < 0;
    k.textContent = auswahl < 0 ? 'Such dir eine aus' : 'Die nehm ich';
  }
  aktionen['gg-waehl'] = b => { auswahl = +b.dataset.nr; auswahlMalen(); };
  aktionen['gg-stimme'] = () => { if (auswahl >= 0) sende('stimme', { nr: auswahl }); };

  const namen = ids => ids.map(i => esc(spieler(i).name)).join(', ').replace(/, ([^,]*)$/, ' und $1');

  function aufloesung(nr) {
    const s = sp(), n = s.antworten.length;
    const takt = Math.min(1.3, 8 / n); // auch bei vielen Leuten nach 8 Sekunden durch
    return {
      name: 'aufloesung-' + nr, grund: 'aufloesung',
      html: rahmen(frage(), `<div class="enthuellung">${s.antworten.map((a, i) => `<article class="${a.echt ? 'echt' : 'luege'}" style="--spaeter:${(i * takt + (a.echt ? .5 : 0)).toFixed(2)}s">
          <div><p class="wort">${esc(a.text)}</p><p class="von">${a.echt ? (a.von.length ? `Stimmt! ${namen(a.von)} ${a.von.length > 1 ? 'haben' : 'hat'} es gewusst.` : 'Das ist die echte Antwort.') : `Gelogen von ${namen(a.von)}`}</p></div>
          <div class="waehler">${a.stimmen.map(id => `<span title="${esc(spieler(id).name)}">${Figuren.bild(spieler(id).figur)}<small>${esc(spieler(id).name)}</small></span>`).join('') || `<em>${a.echt ? 'Keiner lag richtig' : 'Keiner fiel drauf rein'}</em>`}</div>
        </article>`).join('')}</div>
        <div class="danach" style="--spaeter:${(n * takt + .9).toFixed(2)}s"><ol class="tabelle" id="punkte"></ol><div class="fuss klebt" id="weiter"></div></div>`, 'breiter'),
      neu(el) {
        const s = sp();
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === Kiste.stand.ich ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="gg-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Frage'}</button>`
          : `<p class="wartet">${esc(spieler(Kiste.stand.host).name)} macht weiter.</p>`;
      },
    };
  }
  aktionen['gg-weiter'] = () => sende('weiter');

  Kiste.spiele['glatt-gelogen'] = {
    name: 'Glatt gelogen',
    kurz: 'Alle beantworten dieselbe Frage. Danach findet ihr die echte Antwort: 100 Punkte, wenn du richtig liegst, 50 für jeden, der auf deine reinfällt.',
    lobby, lobbyNeu, schirm,
    zeitUm() {
      if (!Kiste.stand?.laeuft || sp().fertig?.includes(Kiste.stand.ich)) return;
      if (sp().phase === 'schreiben' && entwurf.trim()) sende('antwort', { text: entwurf });
      if (sp().phase === 'waehlen' && auswahl >= 0) sende('stimme', { nr: auswahl });
    },
  };
})();
