// Imposter, Zeichen-Imposter, Circa-Imposter und Zeit-Imposter. Alle teilen sich Diskussion, Abstimmung und Auflösung.
(() => {
  const { $, esc, sende, melden, spieler, kopf, aktionen } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const istCirca = () => Kiste.stand.spielId === 'circa-imposter';
  const istZeichen = () => Kiste.stand.spielId === 'zeichen-imposter';
  const istZeit = () => Kiste.stand.spielId === 'zeit-imposter';
  const fertigIch = () => sp().fertig.includes(ichId());
  const namen = ids => ids.map(i => esc(spieler(i).name)).join(', ').replace(/, ([^,]*)$/, ' und $1');
  const mehrere = () => sp().imposterZahl > 1;

  // Was nur auf diesem Gerät gilt, wird jede Runde geleert.
  let runde = null, lokal = {};
  const neuLokal = () => ({ gesehen: false, wahl: [], hinweis: '', tipp: '', zahl: null, schritt: null, sichtbar: false, strich: null, nurVon: null, start: null });

  // ---------- Lobby ----------
  const knoepfe = (feld, liste) => `<div class="wahl" role="group" data-feld="${feld}">${liste.map(([w, t]) => `<button data-tu="imp-setz" data-feld="${feld}" data-wert="${esc(JSON.stringify(w))}">${t}</button>`).join('')}</div>`;
  const zeile = (titel, feld, liste) => `<div class="zeile"><span>${titel}</span>${knoepfe(feld, liste)}</div>`;
  const rundenZeile = `<div class="zeile"><span>Runden</span><div class="zaehler" role="group" aria-label="Runden">
    <button data-tu="imp-runden" data-d="-1" aria-label="Weniger Runden">−</button><output id="runden"></output>
    <button data-tu="imp-runden" data-d="1" aria-label="Mehr Runden">+</button></div></div>`;
  const anAus = [[true, 'An'], [false, 'Aus']];
  const imposterZeile = zeile('Wie viele Imposter', 'imposter', [[1, '1'], [2, '2'], [3, '3']]);
  const redeZeile = zeile('Zeit zum Diskutieren', 'redezeit', [[60, '1 min'], [120, '2 min'], [240, '4 min'], [0, 'Ohne']]);

  const lobbyWort = host => !host ? '<p class="zusammen" id="zusammen"></p>' : `
    ${rundenZeile}${imposterZeile}
    ${istZeichen() ? '' : zeile('Hinweise', 'tippen', [[false, 'Laut sagen'], [true, 'Eintippen']])}
    ${zeile(istZeichen() ? 'Striche pro Person' : 'Hinweise pro Person', 'durchgaenge', [[1, '1'], [2, '2'], [3, '3']])}
    ${zeile('Hilfswort für den Imposter', 'hilfswort', anAus)}
    ${zeile('Imposter sieht die Kategorie', 'kategorieZeigen', anAus)}
    ${redeZeile}
    <div class="zeile"><span>Kategorien <small id="wortzahl"></small></span><button class="textknopf" data-tu="imp-alle" id="alle"></button></div>
    <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="imp-kat" data-id="${esc(k.id)}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;

  const lobbyCirca = host => !host ? '<p class="zusammen" id="zusammen"></p>' : `
    ${rundenZeile}${imposterZeile}
    ${zeile('Der Imposter bekommt', 'andereFrage', [[true, 'Andere Frage'], [false, 'Nur Hinweis']])}
    <p class="erklaer" id="variante"></p>
    ${zeile('Fragen', 'fragenart', [['alle', 'Gemischt'], ['fakten', 'Fakten'], ['meinung', 'Über euch']])}
    ${zeile('Zeit zum Schätzen', 'schaetzzeit', [[30, '30 s'], [60, '1 min'], [120, '2 min']])}
    ${redeZeile}`;

  const lobbyZeit = host => !host ? '<p class="zusammen" id="zusammen"></p>' : `
    ${rundenZeile}${imposterZeile}
    ${zeile('Zielzeit', 'laenge', [['kurz', '3–9 s'], ['mittel', '5–15 s'], ['lang', '10–25 s']])}
    ${zeile('Versuche pro Person', 'durchgaenge', [[1, '1'], [2, '2'], [3, '3']])}
    ${zeile('Imposter darf anfangen', 'darfAnfangen', [[false, 'Nie'], [true, 'Ja']])}
    <p class="erklaer" id="variante"></p>
    ${redeZeile}`;

  function lobbyNeu(el, host) {
    runde = null; // neue Partie, alles Lokale vergessen
    const e = sp().einstellungen, kat = sp().kategorien;
    const alle = kat && e.kategorien.length === kat.length;
    if (!host) {
      const teile = [`${e.runden} ${e.runden === 1 ? 'Runde' : 'Runden'}, ${e.imposter === 1 ? 'ein' : e.imposter} Imposter.`];
      if (kat) teile.push(istZeichen() ? `Jeder zieht ${e.durchgaenge} ${e.durchgaenge === 1 ? 'Strich' : 'Striche'}.` : e.tippen ? 'Hinweise werden getippt.' : 'Hinweise werden laut gesagt.', alle ? 'Alle Kategorien.' : kat.filter(k => e.kategorien.includes(k.id)).map(k => k.name).join(', ') + '.');
      else if (istZeit()) teile.push(`Jeder stoppt ${e.durchgaenge === 1 ? 'einmal' : e.durchgaenge + '-mal'}.`, e.darfAnfangen ? 'Auch der Imposter kann anfangen.' : 'Wer anfängt, ist nie der Imposter.');
      else teile.push(e.andereFrage ? 'Der Imposter bekommt heimlich eine andere Frage.' : 'Der Imposter sieht nur einen Hinweis.');
      $('#zusammen', el).textContent = teile.join(' ');
      return;
    }
    $('#runden', el).textContent = e.runden;
    el.querySelectorAll('[data-tu=imp-setz]').forEach(b => b.setAttribute('aria-pressed', JSON.parse(b.dataset.wert) === e[b.dataset.feld]));
    if (kat) {
      el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
      $('#wortzahl', el).textContent = `${kat.filter(k => e.kategorien.includes(k.id)).reduce((n, k) => n + k.anzahl, 0).toLocaleString('de-DE')} Wörter`;
      $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
    } else if (istZeit()) {
      $('#variante', el).textContent = e.darfAnfangen
        ? 'Fängt der Imposter an, muss er blind raten.'
        : 'So hat der Imposter immer mindestens eine Zeit zum Orientieren.';
    } else {
      $('#variante', el).textContent = e.andereFrage
        ? 'Keiner weiß, ob er der Imposter ist. Das merkt man erst, wenn die Zahlen aufgedeckt sind.'
        : 'Der Imposter weiß Bescheid und muss mit Hinweis und Einheit eine glaubwürdige Zahl erfinden.';
    }
  }
  aktionen['imp-runden'] = b => sende('einstellen', { runden: sp().einstellungen.runden + +b.dataset.d });
  aktionen['imp-setz'] = b => sende('einstellen', { [b.dataset.feld]: JSON.parse(b.dataset.wert) });
  aktionen['imp-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['imp-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };
  aktionen['imp-weiter'] = () => sende('weiter', { schritt: sp().schritt });

  // ---------- Bausteine ----------
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung imp ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;
  const titel = (h, p = '') => `<div class="warttext"><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>`;
  const frage = f => `<h1 class="frage ${f.length > 95 ? 'lang' : ''}">${esc(f)}</h1>`;
  const draengeln = text => Kiste.binHost() ? `<button class="textknopf draengeln" data-tu="imp-weiter">${text}</button>` : '';
  const schirm = (name, grund, html, mehr = {}) => ({ name: `${name}-${runde}-${Kiste.binHost()}`, grund, html, ...mehr });

  function leute(el, text, klasse = () => '') {
    const s = sp();
    $('#leute', el).innerHTML = s.dabeiIds.map(id => ({ id, ...spieler(id) })).filter(p => !p.weg).map(p =>
      `<li class="${p.online ? klasse(p.id) : 'weg'}">${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${p.online ? esc(text(p.id)) : 'ist kurz weg'}</small></li>`).join('');
  }
  const zuschauer = () => schirm('zuschauen', 'warten', rahmen(titel('Gleich bist du dabei.', 'Zur nächsten Runde steigst du mit ein.') + '<ul class="leute gross" id="leute"></ul>', '<p class="wartet">Schau den anderen auf die Finger.</p><div id="zettel"></div>' + draengeln('Phase überspringen')),
    { neu: el => { leute(el, () => ''); if (istZeichen() || istZeit()) $('#zettel', el).innerHTML = zettel(); } });

  // Karte mit dem Geheimnis. Der Inhalt steht nur auf der Seite, solange jemand draufdrückt.
  const karte = (klein = false) => `<button class="geheimkarte ${klein ? 'klein-karte' : ''}" id="karte" aria-label="Gedrückt halten, um dein Wort zu sehen"></button>`;
  const rueckseite = klein => `<span class="rueck"><b>?</b><small>${klein ? 'Halten zum Spicken' : 'Gedrückt halten'}</small></span>`;
  function vorderseite() {
    const s = sp();
    return s.binImposter
      ? `<span class="vorn ist-imposter"><small>Du bist der</small><b>Imposter</b>${s.hilfe ? `<em>Hilfswort: <strong>${esc(s.hilfe)}</strong></em>` : ''}${s.kategorie ? `<small>Kategorie: ${esc(s.kategorie)}</small>` : ''}</span>`
      : `<span class="vorn"><small>${esc(s.kategorie)}</small><b class="${s.wort.length > 14 ? 'langes' : ''}">${esc(s.wort)}</b></span>`;
  }
  function karteScharf(el, beimZeigen) {
    const k = $('#karte', el), klein = k.classList.contains('klein-karte');
    const zu = () => { k.classList.remove('offen'); k.innerHTML = rueckseite(klein); };
    const auf = () => { if (k.classList.contains('offen')) return; k.classList.add('offen'); k.innerHTML = vorderseite(); beimZeigen?.(); };
    zu();
    k.addEventListener('pointerdown', e => { k.setPointerCapture(e.pointerId); auf(); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'keyup']) k.addEventListener(t, zu);
    k.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); auf(); } });
    k.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ---------- Imposter: Karte und Hinweise ----------
  function karteSchirm() {
    if (fertigIch()) return schirm('karte-fertig', 'warten', rahmen(titel('Wer spickt noch?') + '<ul class="leute gross" id="leute"></ul>', karte(true) + draengeln('Ohne die anderen anfangen')), {
      fertig: el => karteScharf(el),
      neu: el => leute(el, id => sp().fertig.includes(id) ? 'bereit' : 'schaut nach', id => sp().fertig.includes(id) ? 'fertig' : 'denkt'),
    });
    return schirm('karte', 'schreiben', rahmen(titel('Deine Karte', 'Dreh das Handy weg von den anderen, dann halt sie gedrückt.'),
      `${karte()}<button class="knopf breit" data-tu="imp-gesehen" id="gesehen" disabled>Hab ich mir gemerkt</button>`), {
      fertig: el => {
        karteScharf(el, () => { lokal.gesehen = true; $('#gesehen', el).disabled = false; });
        $('#gesehen', el).disabled = !lokal.gesehen;
      },
    });
  }
  aktionen['imp-gesehen'] = () => sende('gesehen');

  const zettel = () => {
    const s = sp();
    if (istZeichen()) return bild();
    if (istZeit()) return zeitenListe();
    if (!s.tippen || !s.hinweise.length) return '';
    return `<ul class="zettel">${s.dabeiIds.filter(id => s.hinweise.some(h => h.id === id)).map(id => `<li>${Figuren.bild(spieler(id).figur)}<span>${esc(spieler(id).name)}</span><b>${s.hinweise.filter(h => h.id === id).map(h => h.text ? esc(h.text) : '–').join(', ')}</b></li>`).join('')}</ul>`;
  };

  function hinweisSchirm() {
    const s = sp(), dran = s.dran === ichId();
    const wer = esc(spieler(s.dran).name);
    const oben = dran ? titel('Du bist dran!', `${s.tippen ? 'Tipp' : 'Sag laut'} ein Wort, das passt. Nicht zu deutlich! ${s.durchgaenge > 1 ? `(Hinweis ${s.durchgang} von ${s.durchgaenge})` : ''}`)
      : titel(`${wer} ist dran.`, s.tippen ? 'Gleich steht hier ein Hinweis.' : 'Hör gut zu.');
    const tun = !dran ? draengeln(`${wer} überspringen`)
      : s.tippen ? `<form id="hinweisform" autocomplete="off"><label for="hinweis">Dein Hinweis</label><input id="hinweis" maxlength="30" enterkeyhint="send" autocorrect="off"><button class="knopf breit" type="submit">Abschicken</button></form>`
        : '<button class="knopf breit" data-tu="imp-gesagt">Gesagt, weiter</button>';
    return schirm(`hinweis-${s.durchgang}-${s.dran}`, dran ? 'waehlen' : 'warten',
      rahmen(oben + '<ul class="leute gross" id="leute"></ul>', `${tun}<div id="zettel"></div>${karte(true)}`), {
        fertig(el) {
          karteScharf(el);
          const f = $('#hinweis', el);
          if (!f) return;
          f.value = lokal.hinweis;
          f.addEventListener('input', () => { lokal.hinweis = f.value; });
          $('#hinweisform', el).addEventListener('submit', e => { e.preventDefault(); sende('hinweis', { text: f.value }); });
          if (matchMedia('(hover: hover)').matches) f.focus();
        },
        neu(el) {
          const s = sp(), jetzt = s.dabeiIds.indexOf(s.dran);
          leute(el, id => id === s.dran ? 'ist dran' : s.dabeiIds.indexOf(id) < jetzt ? 'war schon' : 'wartet',
            id => id === s.dran ? 'tippt' : s.dabeiIds.indexOf(id) < jetzt ? 'fertig' : 'denkt');
          $('#zettel', el).innerHTML = zettel();
          if (!dran) lokal.hinweis = '';
        },
      });
  }
  aktionen['imp-gesagt'] = () => sende('gesagt');

  // ---------- Zeichen-Imposter: reihum ein Strich ----------
  const farbeVon = id => Figuren.farbe(spieler(id).figur);
  const punkteText = p => p.map((z, i) => z + (i % 2 ? ' ' : ',')).join('');
  const strichHtml = s => `<polyline data-von="${s.id}" class="${lokal.nurVon && lokal.nurVon !== s.id ? 'blass' : ''}" stroke="${farbeVon(s.id)}" points="${punkteText(s.p)}"/>`;
  const bild = (meins = false) => `<div><svg class="blatt ${meins ? 'meins' : ''}" id="blatt" viewBox="0 0 1000 1000" role="img" aria-label="Euer Bild"><g id="striche">${sp().striche.map(strichHtml).join('')}</g><polyline id="live"/></svg>
    ${meins ? '' : `<div class="farben">${sp().dabeiIds.map(id => `<button data-tu="imp-nur" data-id="${id}" aria-pressed="${lokal.nurVon === id}"><i style="background:${farbeVon(id)}"></i>${esc(spieler(id).name)}</button>`).join('')}</div>`}</div>`;
  // Tipp auf einen Namen: nur dessen Striche bleiben kräftig.
  aktionen['imp-nur'] = b => {
    lokal.nurVon = lokal.nurVon === b.dataset.id ? null : b.dataset.id;
    document.querySelectorAll('.farben button').forEach(k => k.setAttribute('aria-pressed', k.dataset.id === lokal.nurVon));
    document.querySelectorAll('#striche polyline').forEach(p => p.classList.toggle('blass', !!lokal.nurVon && p.dataset.von !== lokal.nurVon));
  };
  function liveMalen(id, p) {
    const l = $('#live');
    if (!l) return;
    l.setAttribute('stroke', farbeVon(id));
    l.setAttribute('points', punkteText(p));
  }

  function zeichenSchirm() {
    const s = sp(), dran = s.dran === ichId(), wer = esc(spieler(s.dran).name);
    const zug = s.striche.length + '-' + s.durchgang + '-' + s.dran;
    if (lokal.zug !== zug) { lokal.zug = zug; lokal.strich = null; }
    return schirm(`zeichnen-${s.durchgang}-${s.dran}`, dran ? 'waehlen' : 'warten',
      rahmen(titel(dran ? 'Du bist dran!' : `${wer} zeichnet.`, dran ? 'Ein Strich, ohne abzusetzen. Nicht zu deutlich!' : `Strich ${s.durchgang} von ${s.durchgaenge}.`),
        `${bild(dran)}${dran ? '<button class="knopf breit" data-tu="imp-strich" id="strichfertig" disabled></button>' : draengeln(`${wer} überspringen`)}${karte(true)}`), {
        fertig(el) { karteScharf(el); if (dran) stiftScharf(el); },
        neu(el) { $('#striche', el).innerHTML = sp().striche.map(strichHtml).join(''); },
      });
  }

  const MAX_ZAHLEN = 400; // mehr nimmt der Server nicht
  function stiftScharf(el) {
    const blatt = $('#blatt', el), knopf = $('#strichfertig', el);
    let finger = null, abstand = 8, gesendet = 0;
    const malen = () => {
      const da = !!lokal.strich;
      if (da) liveMalen(ichId(), lokal.strich);
      knopf.disabled = !da || finger != null;
      knopf.textContent = da ? 'Strich passt' : 'Zeichne einen Strich';
    };
    const punkt = e => {
      const r = blatt.getBoundingClientRect(), hier = (v, a, b) => Math.max(0, Math.min(1000, Math.round((v - a) / b * 1000)));
      return [hier(e.clientX, r.left, r.width), hier(e.clientY, r.top, r.height)];
    };
    const funken = () => { gesendet = performance.now(); sende('live', { p: lokal.strich }); };
    blatt.addEventListener('pointerdown', e => {
      if (finger != null || e.button > 0) return;
      e.preventDefault();
      finger = e.pointerId; abstand = 8;
      blatt.setPointerCapture(finger);
      // Der zweite Versuch ersetzt den ersten.
      const [x, y] = punkt(e);
      lokal.strich = [x, y, x, y];
      malen();
    });
    blatt.addEventListener('pointermove', e => {
      if (e.pointerId !== finger) return;
      for (const t of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const [x, y] = punkt(t), p = lokal.strich;
        if (Math.hypot(x - p.at(-2), y - p.at(-1)) < abstand) continue;
        p.push(x, y);
        // Zu lang geworden: jeden zweiten Punkt weglassen und ab jetzt gröber messen.
        if (p.length >= MAX_ZAHLEN) { lokal.strich = p.filter((_, i) => i % 4 < 2); abstand *= 2; }
      }
      malen();
      if (performance.now() - gesendet > 150) funken();
    });
    const los = e => { if (e.pointerId !== finger) return; finger = null; funken(); malen(); };
    blatt.addEventListener('pointerup', los);
    blatt.addEventListener('pointercancel', los);
    malen();
  }
  aktionen['imp-strich'] = () => { if (lokal.strich) sende('strich', { p: lokal.strich }); };

  // ---------- Zeit-Imposter: blind eine Uhr stoppen ----------
  const zeitText = ms => ms == null ? 'nicht gestoppt' : `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
  const zeitenVon = id => sp().zeiten.filter(z => z.id === id);
  function zeitenListe(markiert = () => '') {
    const s = sp(), hoch = Math.max(1, ...s.zeiten.map(z => z.ms ?? 0));
    if (!s.zeiten.length) return '';
    return `<ul class="zahlen">${s.dabeiIds.filter(id => zeitenVon(id).length).map(id => `<li class="${markiert(id)}">${Figuren.bild(spieler(id).figur)}<div><p><span>${esc(spieler(id).name)}</span><b>${zeitenVon(id).map(z => zeitText(z.ms)).join(' · ')}</b></p>${zeitenVon(id).map(z => `<i style="width:${z.ms == null ? 0 : z.ms / hoch * 100}%;background:${Figuren.farbe(spieler(id).figur)}"></i>`).join('')}</div></li>`).join('')}</ul>`;
  }
  function stoppSchirm() {
    const s = sp(), dran = s.dran === ichId(), wer = esc(spieler(s.dran).name);
    const versuch = s.durchgaenge > 1 ? `Versuch ${s.durchgang} von ${s.durchgaenge}.` : '';
    const zug = `${s.durchgang}-${s.dran}`;
    if (lokal.zug !== zug) { lokal.zug = zug; lokal.start = null; }
    return schirm(`stoppen-${zug}`, dran ? 'waehlen' : 'warten',
      rahmen(dran ? titel('Du bist dran!', `Zähl im Kopf mit und stopp genau bei deiner Zeit. ${versuch}`) : `<div class="warttext"><h1 id="wer"></h1><p>${versuch}</p></div>`,
        `${dran ? '<button class="stoppuhr" id="stoppuhr"></button>' : draengeln(`${wer} überspringen`)}<div id="zettel"></div>${karte(true)}`), {
        fertig(el) { karteScharf(el); if (dran) uhrScharf(el); },
        neu(el) {
          if ($('#wer', el)) $('#wer', el).textContent = `${spieler(sp().dran).name} ${sp().laeuft ? 'zählt …' : 'ist dran.'}`;
          $('#zettel', el).innerHTML = zettel();
        },
      });
  }
  function uhrScharf(el) {
    const k = $('#stoppuhr', el);
    // Hier bewegt sich absichtlich nichts, sonst könnte man danach mitzählen.
    const malen = () => { k.textContent = lokal.start == null ? 'Start' : 'Stopp'; k.classList.toggle('laeuft', lokal.start != null); };
    const druck = () => {
      const jetzt = performance.now();
      if (lokal.start == null) { lokal.start = jetzt; malen(); sende('los'); return; }
      const ms = Math.round(jetzt - lokal.start);
      if (ms < 300 || k.disabled) return; // Doppeltipp
      k.disabled = true;
      sende('stopp', { ms });
      // Ging die Nachricht im Funkloch verloren, darf man noch mal.
      setTimeout(() => { if (k.isConnected) { k.disabled = false; lokal.start = null; malen(); melden('Das kam nicht an. Stopp bitte noch mal.'); } }, 4000);
    };
    // Beim Aufsetzen des Fingers zählen, nicht erst beim Loslassen.
    k.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); druck(); });
    k.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); druck(); } });
    k.addEventListener('contextmenu', e => e.preventDefault());
    malen();
  }

  // ---------- Circa: Schätzen am Drehrad ----------
  const istJahr = () => !sp().einheit && sp().min >= 1000;
  const zahlText = n => istJahr() ? String(n) : n.toLocaleString('de-DE');
  const mitEinheit = n => `${zahlText(n)}${sp().einheit ? ' ' + esc(sp().einheit) : ''}`;

  function schaetzOben() {
    const s = sp();
    return s.binImposter
      ? `<p class="kategorie">Du bist der Imposter. Lass dir nichts anmerken.</p><h1 class="frage">Hinweis: ${esc(s.hinweis)}</h1>`
      : frage(s.frage);
  }

  function schaetzSchirm() {
    const s = sp();
    if (fertigIch()) return schirm('geschaetzt', 'warten', rahmen(titel('Wer dreht noch?') + '<ul class="leute gross" id="leute"></ul>',
      `<div class="meinwort"><p class="klein">Deine Zahl</p><p class="wort" id="wort"></p><div class="reihe"><button class="knopf zweit" data-tu="imp-zeigen" id="zeigen"></button><button class="knopf zweit" data-tu="imp-aendern">Ändern</button></div></div>${draengeln('Ohne die anderen aufdecken')}`), {
      fertig: zahlMalen,
      neu: el => leute(el, id => sp().fertig.includes(id) ? 'fertig' : 'dreht', id => sp().fertig.includes(id) ? 'fertig' : 'denkt'),
    });

    const spanne = s.max - s.min;
    const grund = Math.max(1, 10 ** Math.floor(Math.log10(spanne / 60)));
    const schritte = [grund / 100, grund / 10, grund, grund * 10].filter(x => x >= 1 && x <= spanne / 5);
    lokal.schritt ??= grund;
    lokal.zahl ??= s.meineZahl ?? (s.min === 0 ? 0 : Math.round((s.min + s.max) / 2 / grund) * grund);
    return schirm('schaetzen', 'schreiben', rahmen(schaetzOben(), `
      <div class="anzeige"><input id="zahl" inputmode="numeric" aria-label="Deine Zahl" autocomplete="off"><span>${esc(s.einheit)}</span></div>
      <div class="rad" id="rad" tabindex="0" role="slider" aria-label="Drehrad" aria-valuemin="${s.min}" aria-valuemax="${s.max}">
        <div class="scheibe" id="scheibe">${Array.from({ length: 30 }, (_, i) => `<i style="rotate:${i * 12}deg"></i>`).join('')}<b></b></div>
        <div class="nabe" aria-hidden="true"><span>dreh</span></div></div>
      <div class="stufen" role="group" aria-label="Schrittweite"><span>Pro Klick</span>${schritte.map(x => `<button data-tu="imp-schritt" data-s="${x}">${x >= 1e9 ? `${x / 1e9} Mrd.` : x >= 1e6 ? `${x / 1e6} Mio.` : x.toLocaleString('de-DE')}</button>`).join('')}</div>
      <button class="knopf breit" data-tu="imp-einloggen">Einloggen</button>`), { fertig: radScharf });
  }

  function radScharf(el) {
    const rad = $('#rad', el), scheibe = $('#scheibe', el), feld = $('#zahl', el), { min, max } = sp();
    const RASTE = 12;
    let winkel = 0, rest = 0, letzter = null, tempo = 0, zeit = 0, schwung = 0;
    const begrenzt = n => Math.min(max, Math.max(min, n));
    const malen = () => {
      if (document.activeElement !== feld) feld.value = zahlText(lokal.zahl);
      rad.setAttribute('aria-valuenow', lokal.zahl);
      el.querySelectorAll('.stufen button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === lokal.schritt));
    };
    const drehe = grad => {
      rest += grad;
      const klicks = Math.trunc(rest / RASTE);
      if (klicks) {
        rest -= klicks * RASTE;
        const neu = begrenzt(lokal.zahl + klicks * lokal.schritt);
        if (neu === lokal.zahl) { schwung = 0; return; } // Anschlag: Rad bleibt stehen
        lokal.zahl = neu;
        navigator.vibrate?.(5);
        malen();
      }
      winkel += grad;
      scheibe.style.rotate = winkel + 'deg';
    };
    const zeigerWinkel = e => {
      const r = rad.getBoundingClientRect();
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
    };
    rad.addEventListener('pointerdown', e => {
      feld.blur();
      rad.setPointerCapture(e.pointerId);
      letzter = zeigerWinkel(e); zeit = e.timeStamp; tempo = schwung = 0;
    });
    rad.addEventListener('pointermove', e => {
      if (letzter == null) return;
      const w = zeigerWinkel(e);
      const d = ((w - letzter + 540) % 360) - 180;
      const dt = Math.max(1, e.timeStamp - zeit);
      letzter = w; zeit = e.timeStamp;
      tempo = tempo * .6 + (d / dt) * .4;
      drehe(d);
    });
    const los = e => {
      if (letzter == null) return;
      letzter = null;
      // Ein schneller Dreh läuft kurz nach, wie bei einem echten Rad.
      if (e.timeStamp - zeit > 60 || Math.abs(tempo) < .25 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      schwung = Math.max(-2, Math.min(2, tempo));
      let vorher = performance.now();
      requestAnimationFrame(function weiter(jetzt) {
        if (!rad.isConnected || Math.abs(schwung) < .03) return;
        const dt = Math.max(0, Math.min(40, jetzt - vorher)); vorher = jetzt;
        drehe(schwung * dt);
        schwung *= Math.exp(-dt / 220);
        requestAnimationFrame(weiter);
      });
    };
    rad.addEventListener('pointerup', los);
    rad.addEventListener('pointercancel', los);
    rad.addEventListener('wheel', e => { e.preventDefault(); schwung = 0; drehe(Math.sign(e.deltaY || e.deltaX) * RASTE); }, { passive: false });
    rad.addEventListener('keydown', e => {
      const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (k) { e.preventDefault(); schwung = 0; for (let i = 0; i < Math.abs(k); i++) drehe(Math.sign(k) * RASTE); }
    });
    const lesen = () => { const z = feld.value.replace(/\D/g, ''); if (z) lokal.zahl = begrenzt(Number(z)); };
    feld.addEventListener('focus', () => { schwung = 0; feld.select(); });
    feld.addEventListener('input', lesen);
    feld.addEventListener('blur', () => { lesen(); feld.value = zahlText(lokal.zahl); malen(); });
    feld.addEventListener('keydown', e => { if (e.key === 'Enter') feld.blur(); });
    lokal.malen = malen;
    lokal.anhalten = () => { schwung = 0; };
    malen();
  }
  aktionen['imp-schritt'] = b => { lokal.schritt = +b.dataset.s; lokal.malen(); };
  aktionen['imp-einloggen'] = () => { lokal.anhalten?.(); sende('zahl', { wert: lokal.zahl }); };
  aktionen['imp-aendern'] = () => sende('aendern');
  aktionen['imp-zeigen'] = () => { lokal.sichtbar = !lokal.sichtbar; zahlMalen(); };
  function zahlMalen(el = document) {
    const w = $('#wort', el);
    w.innerHTML = lokal.sichtbar ? mitEinheit(sp().meineZahl) : '••••••';
    w.classList.toggle('zu', !lokal.sichtbar);
    $('#zeigen', el).textContent = lokal.sichtbar ? 'Verstecken' : 'Zeigen';
  }

  /** Alle Zahlen der Größe nach, damit Ausreißer sofort auffallen. */
  function zahlenListe(markiert = () => '') {
    const s = sp();
    const reihe = s.dabeiIds.map(id => [id, s.zahlen[id]]).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
    const hoch = Math.max(...reihe.map(r => r[1] ?? 0)), tief = istJahr() ? s.min : 0;
    return `<ul class="zahlen">${reihe.map(([id, z]) => `<li class="${markiert(id)}">${Figuren.bild(spieler(id).figur)}<div><p><span>${esc(spieler(id).name)}</span><b>${z == null ? 'keine Zahl' : mitEinheit(z)}</b></p><i style="width:${z == null || hoch <= tief ? 0 : Math.max(1, (z - tief) / (hoch - tief) * 100)}%;background:${Figuren.farbe(spieler(id).figur)}"></i></div></li>`).join('')}</ul>`;
  }

  // ---------- Gemeinsam: Diskussion, Abstimmung, Rettung, Auflösung ----------
  function diskussion() {
    const s = sp(), circa = istCirca();
    const geplatzt = circa && s.meineFrage ? `<div class="meinefrage"><p class="klein">Pst, nur du siehst das: Deine Frage war</p><p><b>${esc(s.meineFrage)}</b></p><p class="klein">Du bist der Imposter. Red dich raus!</p></div>` : '';
    // Wer nichts Besonderes hat, sieht an derselben Stelle auch etwas. Sonst verrät ein Blick aufs Handy alles.
    const ruhig = circa && !s.meineFrage && s.andereFrage ? '<div class="meinefrage"><p class="klein">Pst, nur du siehst das: Deine Frage war</p><p><b>dieselbe wie oben</b></p><p class="klein">Du bist kein Imposter. Finde ihn!</p></div>' : '';
    return schirm('diskussion', 'waehlen', rahmen(circa ? frage(s.frage) : titel(mehrere() ? 'Wer sind die Imposter?' : 'Wer ist der Imposter?', 'Diskutiert, was euch komisch vorkam.'),
      `${circa ? zahlenListe() + geplatzt + ruhig : zettel() + karte(true)}
       <div class="fuss klebt"><button class="knopf breit" data-tu="imp-bereit" id="bereit"></button><p class="stand mitte" id="bereitstand"></p>${draengeln('Sofort abstimmen')}</div>`), {
      fertig: el => { if (!circa) karteScharf(el); },
      neu(el) {
        const ja = fertigIch();
        $('#bereit', el).textContent = ja ? 'Doch noch reden' : 'Ich will abstimmen';
        $('#bereit', el).classList.toggle('zweit', ja);
        $('#bereitstand', el).textContent = `${sp().fertig.length} von ${sp().dabeiIds.length} wollen abstimmen. Ab der Mehrheit geht es los.`;
      },
    });
  }
  aktionen['imp-bereit'] = () => sende('bereit');

  function abstimmung() {
    const s = sp();
    if (fertigIch()) return schirm('gestimmt', 'warten', rahmen(titel('Wer grübelt noch?') + '<ul class="leute gross" id="leute"></ul>',
      `<p class="wartet">Du hast ${namen(s.meineStimme)} gewählt.</p>${draengeln('Ohne die anderen auszählen')}`), {
      neu: el => leute(el, id => sp().fertig.includes(id) ? 'fertig' : 'überlegt', id => sp().fertig.includes(id) ? 'fertig' : 'denkt'),
    });
    const beleg = id => istCirca() ? (s.zahlen[id] == null ? 'keine Zahl' : mitEinheit(s.zahlen[id]))
      : istZeit() ? zeitenVon(id).map(z => zeitText(z.ms)).join(' · ')
      : s.tippen ? s.hinweise.filter(h => h.id === id && h.text).map(h => esc(h.text)).join(', ') : '';
    return schirm('abstimmen', 'waehlen', rahmen(titel(mehrere() ? `Wer sind die ${s.imposterZahl} Imposter?` : 'Wer ist der Imposter?') + (istCirca() ? `<p>${esc(s.frage)}</p>` : ''),
      `${istZeichen() ? bild() : ''}<div class="verdacht">${s.dabeiIds.filter(id => id !== ichId() && !spieler(id).weg).map(id => `<button data-tu="imp-waehl" data-id="${id}" aria-pressed="false">${Figuren.bild(spieler(id).figur)}<span>${esc(spieler(id).name)}</span><small>${beleg(id)}</small></button>`).join('')}</div>
      <div class="fuss klebt"><button class="knopf breit" data-tu="imp-stimme" id="stimme"></button></div>`), { fertig: verdachtMalen });
  }
  function verdachtMalen() {
    const n = sp().imposterZahl, fehlt = n - lokal.wahl.length;
    document.querySelectorAll('.verdacht button').forEach(b => b.setAttribute('aria-pressed', lokal.wahl.includes(b.dataset.id)));
    $('#stimme').disabled = fehlt > 0;
    $('#stimme').textContent = !fehlt ? `${lokal.wahl.map(id => spieler(id).name).join(' & ')} anklagen` : n === 1 ? 'Such dir jemanden aus' : `Noch ${fehlt} auswählen`;
  }
  aktionen['imp-waehl'] = b => {
    const id = b.dataset.id;
    if (lokal.wahl.includes(id)) lokal.wahl = lokal.wahl.filter(x => x !== id);
    else lokal.wahl = [...lokal.wahl, id].slice(-sp().imposterZahl);
    verdachtMalen();
  };
  aktionen['imp-stimme'] = () => sende('stimme', { ids: lokal.wahl });

  function rettung() {
    const s = sp(), viele = s.erwischt.length > 1;
    const bilder = `<div class="siegerbild">${s.erwischt.map(id => Figuren.bild(spieler(id).figur)).join('')}</div>`;
    if (s.darfRaten && !fertigIch()) return schirm('retten', 'aufloesung', rahmen(bilder + titel('Erwischt!', 'Letzte Chance: Errätst du das Wort, gibt es trotzdem 100 Punkte.'),
      `${zettel()}<form id="tippform" autocomplete="off"><label for="tipp">Was war das Wort?</label><input id="tipp" maxlength="40" enterkeyhint="send" autocorrect="off"><button class="knopf breit" type="submit">Das war's</button></form>`), {
      fertig(el) {
        const f = $('#tipp', el);
        f.value = lokal.tipp;
        f.addEventListener('input', () => { lokal.tipp = f.value; });
        $('#tippform', el).addEventListener('submit', e => { e.preventDefault(); f.value.trim() ? sende('tipp', { text: f.value }) : melden('Rate einfach irgendwas.'); });
      },
    });
    return schirm('rettung', 'aufloesung', rahmen(bilder + titel(`${namen(s.erwischt)} ${viele ? 'waren' : 'war'} Imposter!`),
      `<p class="wartet">${viele ? 'Sie dürfen' : `${namen(s.erwischt)} darf`} noch das Wort raten. Nichts verraten!</p>${draengeln('Nicht länger warten')}`));
  }

  function aufloesung() {
    const s = sp(), circa = istCirca();
    const entkommen = s.imposter.filter(id => !s.angeklagt.includes(id));
    const unschuldig = s.angeklagt.filter(id => !s.imposter.includes(id));
    const satz = s.abgebrochen ? 'Es sind zu wenige übrig, die Runde zählt nicht.'
      : !entkommen.length ? 'Ihr habt richtig getippt.'
      : unschuldig.length ? `Angeklagt wurde ${namen(unschuldig)}, völlig zu Unrecht.` : 'Ihr konntet euch nicht einigen.';
    const inhalt = circa ? `
        <div class="loesung"><p class="klein">Die Frage war</p><p>${esc(s.frage)}</p>${s.antwort == null ? '' : `<p class="wort">${mitEinheit(s.antwort)}</p>`}
        ${s.naechste.length ? `<p class="klein">Am nächsten dran: ${namen(s.naechste)}, +50</p>` : ''}</div>
        <div class="loesung falsch"><p class="klein">${s.imposterFrage ? 'Der Imposter hatte' : 'Der Imposter sah nur'}</p><p>${esc(s.imposterFrage || 'Hinweis: ' + s.hinweis)}</p>${s.imposterAntwort == null ? '' : `<p class="klein">Richtig wäre hier ${mitEinheit(s.imposterAntwort)}.</p>`}</div>
        ${zahlenListe(id => s.imposter.includes(id) ? 'schuldig' : '')}`
      : istZeit() ? `<div class="loesung"><p class="klein">Die Zielzeit war</p><p class="wort">${esc(s.wort)}</p>${s.naechste.length ? `<p class="klein">Am genauesten: ${namen(s.naechste)}, +50</p>` : ''}</div>
        ${zeitenListe(id => s.imposter.includes(id) ? 'schuldig' : '')}`
      : `<div class="loesung"><p class="klein">${esc(s.kategorie)}</p><p class="wort">${esc(s.wort)}</p>${s.hilfe ? `<p class="klein">Hilfswort war „${esc(s.hilfe)}“</p>` : ''}</div>
        <div id="tipps"></div>${zettel()}`;
    const wahl = Object.entries(s.stimmen);
    return schirm('aufloesung', 'aufloesung', rahmen(`<div class="siegerbild">${s.imposter.map(id => Figuren.bild(spieler(id).figur)).join('')}</div>
        ${titel(`${namen(s.imposter)} ${s.imposter.length > 1 ? 'waren' : 'war'} Imposter!`, satz)}`,
      `${inhalt}
       ${wahl.length ? `<ul class="stimmen">${wahl.map(([von, fuer]) => `<li>${Figuren.bild(spieler(von).figur)}<span>${esc(spieler(von).name)} wählte <b class="${fuer.some(x => s.imposter.includes(x)) ? 'treffer' : ''}">${namen(fuer)}</b></span></li>`).join('')}</ul>` : ''}
       <ol class="tabelle" id="punkte"></ol><div class="fuss" id="weiter"></div>`, 'breiter'), {
      neu(el) {
        const s = sp();
        if ($('#tipps', el)) $('#tipps', el).innerHTML = Object.entries(s.tipps).map(([id, t]) => `<div class="tipp"><p>${esc(spieler(id).name)} tippte auf <b>${esc(t)}</b>. ${s.erraten.includes(id) ? 'Stimmt, +100!' : 'Daneben.'}</p>${!s.erraten.includes(id) && Kiste.binHost() ? `<button class="textknopf" data-tu="imp-gilt" data-id="${id}">Zählt trotzdem</button>` : ''}</div>`).join('');
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="imp-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Runde'}</button>`
          : `<p class="wartet">${esc(spieler(Kiste.stand.host).name)} macht weiter.</p>`;
      },
    });
  }
  aktionen['imp-gilt'] = b => sende('gilt', { id: b.dataset.id });

  function spielSchirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${Kiste.stand.spielId}-${s.runde}`;
    if (runde !== nr) { runde = nr; lokal = neuLokal(); }
    if (lokal.phase !== s.phase) { lokal.phase = s.phase; lokal.nurVon = null; }
    if (s.phase === 'aufloesung') return aufloesung();
    if (!s.dabei) return zuschauer();
    return { karte: karteSchirm, hinweise: istZeichen() ? zeichenSchirm : istZeit() ? stoppSchirm : hinweisSchirm, schaetzen: schaetzSchirm, diskussion, abstimmung, rettung }[s.phase]();
  }

  function zeitUm() {
    if (!Kiste.stand?.laeuft || !sp().dabei || fertigIch()) return;
    const s = sp();
    if (s.phase === 'schaetzen' && lokal.zahl != null) sende('zahl', { wert: lokal.zahl });
    if (s.phase === 'hinweise' && s.dran === ichId() && lokal.hinweis.trim()) sende('hinweis', { text: lokal.hinweis });
    if (s.phase === 'hinweise' && s.dran === ichId() && lokal.strich) sende('strich', { p: lokal.strich });
    if (s.phase === 'abstimmung' && lokal.wahl.length === s.imposterZahl) sende('stimme', { ids: lokal.wahl });
    if (s.phase === 'rettung' && s.darfRaten && lokal.tipp.trim()) sende('tipp', { text: lokal.tipp });
  }

  Kiste.spiele['wort-imposter'] = {
    name: 'Imposter',
    satz: 'Einer kennt das Wort nicht. Wer?',
    schritte: ['Alle sehen das geheime Wort, nur der Imposter nicht.', 'Gebt reihum einen Hinweis. Nicht zu deutlich!', 'Stimmt ab, wer geblufft hat.'],
    punkte: '100 für den richtigen Verdacht, 200 fürs Davonkommen.',
    lobby: lobbyWort, lobbyNeu, schirm: spielSchirm, zeitUm,
  };
  Kiste.spiele['zeichen-imposter'] = {
    name: 'Zeichen-Imposter',
    satz: 'Ein Bild, ein Strich pro Zug, ein Bluffer.',
    schritte: ['Alle sehen das geheime Wort, nur der Imposter nicht.', 'Malt reihum am selben Bild, jeder einen Strich.', 'Stimmt ab, wer keinen Plan hatte.'],
    punkte: '100 für den richtigen Verdacht, 200 fürs Davonkommen.',
    lobby: lobbyWort, lobbyNeu, schirm: spielSchirm, zeitUm,
    live: p => liveMalen(p.id, p.p),
  };
  Kiste.spiele['circa-imposter'] = {
    name: 'Circa-Imposter',
    satz: 'Eine Zahl passt nicht. Wessen?',
    schritte: ['Alle schätzen eine Zahl. Der Imposter kennt eure Frage nicht.', 'Die Zahlen werden aufgedeckt.', 'Stimmt ab, wer danebenliegt.'],
    punkte: '100 für den richtigen Verdacht, 200 fürs Davonkommen, 50 für die beste Schätzung.',
    lobby: lobbyCirca, lobbyNeu, schirm: spielSchirm, zeitUm,
  };
  Kiste.spiele['zeit-imposter'] = {
    name: 'Zeit-Imposter',
    satz: 'Stoppt blind die Uhr. Einer kennt die Zeit nicht.',
    schritte: ['Alle sehen eine Zielzeit, zum Beispiel 5 Sekunden. Nur der Imposter nicht.', 'Stoppt reihum die Uhr, ohne sie zu sehen. Zählt im Kopf!', 'Jede Zeit wird aufgedeckt. Der Imposter muss sich daran orientieren.', 'Stimmt ab, wer keine Ahnung hatte.'],
    punkte: '100 für den richtigen Verdacht, 200 fürs Davonkommen, 50 für die genaueste Zeit.',
    lobby: lobbyZeit, lobbyNeu, schirm: spielSchirm, zeitUm,
  };
})();
