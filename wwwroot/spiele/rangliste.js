// Rangliste: Einer sortiert fünf Dinge nach Geschmack, die anderen versuchen seine Reihenfolge zu treffen.
(() => {
  const { $, esc, sende, spieler, kopf, aktionen } = Kiste;
  const sp = () => Kiste.stand.spiel;
  const ichId = () => Kiste.stand.ich;
  const name = id => esc(spieler(id).name);
  const binPerson = () => sp().person === ichId();

  // Die eigene Reihenfolge, solange sie noch nicht abgeschickt ist. Wird jede Runde geleert.
  let schritt = null, folge = [];

  // ---------- Lobby ----------
  const wahl = (titel, feld, liste) => `<div class="zeile"><span>${titel}</span><div class="wahl" role="group" aria-label="${titel}">${liste.map(([w, t]) => `<button data-tu="rl-setz" data-feld="${feld}" data-wert="${w}">${t}</button>`).join('')}</div></div>`;
  function lobby(host) {
    if (!host) return '<p class="zusammen" id="zusammen"></p>';
    return `${wahl('Jeder ist dran', 'durchgaenge', [[1, '1×'], [2, '2×'], [3, '3×']])}
      ${wahl('Zeit zum Sortieren', 'sekunden', [[30, '30 s'], [60, '1 min'], [120, '2 min'], [0, 'Ohne']])}
      <div class="zeile"><span>Themen <small id="menge"></small></span><button class="textknopf" data-tu="rl-alle" id="alle"></button></div>
      <div class="katzen" id="kategorien">${sp().kategorien.map((k, i) => `<button data-tu="rl-kat" data-id="${k.id}" class="f${i % 6}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function lobbyNeu(el, host) {
    const e = sp().einstellungen, kat = sp().kategorien, an = kat.filter(k => e.kategorien.includes(k.id));
    const alle = an.length === kat.length;
    if (!host) {
      $('#zusammen', el).textContent = `Jeder ist ${e.durchgaenge === 1 ? 'einmal' : e.durchgaenge + '-mal'} dran, ${e.sekunden ? e.sekunden + ' Sekunden zum Sortieren' : 'ohne Zeitlimit'}. ${alle ? 'Alle Themen.' : an.map(k => k.name).join(', ')}`;
      return;
    }
    el.querySelectorAll('[data-tu=rl-setz]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.wert === e[b.dataset.feld]));
    el.querySelectorAll('#kategorien button').forEach(b => b.setAttribute('aria-pressed', e.kategorien.includes(b.dataset.id)));
    $('#menge', el).textContent = `${an.length} von ${kat.length}`;
    $('#alle', el).textContent = alle ? 'Alle abwählen' : 'Alle nehmen';
  }
  aktionen['rl-setz'] = b => sende('einstellen', { [b.dataset.feld]: +b.dataset.wert });
  aktionen['rl-alle'] = () => sende('einstellen', { kategorien: sp().einstellungen.kategorien.length === sp().kategorien.length ? [] : sp().kategorien.map(k => k.id) });
  aktionen['rl-kat'] = b => {
    const k = new Set(sp().einstellungen.kategorien);
    k.has(b.dataset.id) ? k.delete(b.dataset.id) : k.add(b.dataset.id);
    sende('einstellen', { kategorien: [...k] });
  };

  // ---------- Bausteine ----------
  const rahmen = (oben, unten, klasse = '') => `${kopf(`<span class="runde">Runde ${sp().runde} von ${sp().runden}</span>`)}<main class="teilung ${klasse}"><section class="oben"><span class="uhr" hidden></span>${oben}</section><section class="unten">${unten}</section></main>`;
  const ding = i => esc(sp().dinge[i]);

  // ---------- Sortieren ----------
  function sortieren() {
    const s = sp(), ich = binPerson();
    return {
      name: 'rl-sortieren-' + schritt, grund: ich ? 'schreiben' : 'waehlen',
      html: rahmen(`<p class="kategorie">${esc(s.thema)}</p><h1 class="frage">${ich ? 'Es geht um dich! Was magst du am liebsten?' : `Was mag ${name(s.person)} am liebsten?`}</h1>`,
        `<p class="ansage">${ich ? 'Tipp der Reihe nach an. Sei ehrlich!' : `Tipp der Reihe nach an, so wie ${name(s.person)} es tun würde.`}</p>
        <p class="rl-pole"><span>1 = ${ich ? 'liebe ich' : 'große Liebe'}</span><span>5 = ${ich ? 'hasse ich' : 'purer Hass'}</span></p>
        <div class="rl-dinge">${s.dinge.map((_, i) => `<button class="f${i}" data-tu="rl-ding" data-i="${i}"><i></i><span>${ding(i)}</span></button>`).join('')}</div>
        <p class="stand" id="fertigstand"></p><div class="fuss klebt"><button class="knopf breit" data-tu="rl-fertig" id="fertig"></button></div>`),
      fertig: malen,
      neu(el) { $('#fertigstand', el).textContent = sp().fertig.length ? `${sp().fertig.length} von ${sp().dabeiIds.length} sind fertig.` : ''; },
    };
  }
  function malen() {
    document.querySelectorAll('.rl-dinge button').forEach(b => {
      const platz = folge.indexOf(+b.dataset.i) + 1;
      b.setAttribute('aria-pressed', platz > 0);
      $('i', b).textContent = platz || '';
    });
    const fehlt = sp().dinge.length - folge.length;
    $('#fertig').disabled = fehlt > 0;
    $('#fertig').textContent = fehlt ? `Noch ${fehlt} offen` : 'So stimmt es';
  }
  // Noch mal antippen nimmt ein Ding wieder raus, die dahinter rücken auf.
  aktionen['rl-ding'] = b => {
    const i = +b.dataset.i;
    folge = folge.includes(i) ? folge.filter(x => x !== i) : [...folge, i];
    malen();
  };
  const abschicken = () => sende('sortiert', { folge, runde: sp().runde });
  aktionen['rl-fertig'] = abschicken;

  function warten() {
    const s = sp();
    return {
      name: 'rl-warten-' + schritt, grund: 'warten',
      html: rahmen('<div class="warttext"><h1>Wer sortiert noch?</h1></div><ul class="leute gross" id="leute"></ul>',
        `<p class="klein">${binPerson() ? 'Deine Reihenfolge' : `Dein Tipp für ${name(s.person)}`}: ${esc(s.thema)}</p>
        <ol class="rl-echt">${s.meine.map((d, i) => `<li class="f${d}"><i>${i + 1}</i>${ding(d)}</li>`).join('')}</ol>
        <button class="knopf zweit breit" data-tu="rl-aendern">Ändern</button>`),
      neu(el) {
        const s = sp();
        $('#leute', el).innerHTML = Kiste.stand.spieler.filter(p => s.dabeiIds.includes(p.id) && !p.weg).map(p => {
          const fertig = s.fertig.includes(p.id);
          return `<li class="${!p.online ? 'weg' : fertig ? 'fertig' : 'denkt'}">${Figuren.bild(p.figur)}<span>${esc(p.name)}</span><small>${!p.online ? 'ist kurz weg' : fertig ? 'fertig' : 'sortiert'}</small></li>`;
        }).join('');
      },
    };
  }
  aktionen['rl-aendern'] = () => sende('aendern');

  // ---------- Auflösung ----------
  function aufloesung() {
    const s = sp();
    const tipps = !s.echt ? [] : s.tipps.map(t => ({ ...t, treffer: t.folge.filter((d, i) => d === s.echt[i]).length })).sort((a, b) => b.treffer - a.treffer);
    const inhalt = !s.echt ? '' : `<ol class="rl-echt">${s.echt.map((d, i) => `<li class="f${d}"><i>${i + 1}</i>${ding(d)}</li>`).join('')}</ol>
      ${tipps.length ? `<ul class="rl-tipps">${tipps.map(t => `<li><div class="zeile"><div>${Figuren.bild(spieler(t.von).figur)}<span>${name(t.von)}</span></div><small>${t.treffer === s.echt.length ? 'Alles richtig!' : `${t.treffer} richtig`}</small></div>
        <ol>${t.folge.map((d, i) => `<li class="${d === s.echt[i] ? 'passt' : ''}">${i + 1}. ${ding(d)}</li>`).join('')}</ol></li>`).join('')}</ul>` : '<p class="wartet">Keiner hat getippt.</p>'}`;
    return {
      name: `rl-aufloesung-${schritt}-${Kiste.binHost()}`, grund: 'aufloesung',
      html: rahmen(`<p class="kategorie">${esc(s.thema)}</p><h1 class="frage">${!s.echt ? `${name(s.person)} hat nicht sortiert. Die Runde fällt aus.` : binPerson() ? 'So tickst du' : `So tickt ${name(s.person)}`}</h1>`,
        `${inhalt}<ol class="tabelle" id="punkte"></ol><div class="fuss klebt" id="weiter"></div>`, 'breiter'),
      neu(el) {
        const s = sp();
        $('#punkte', el).innerHTML = Kiste.stand.spieler.filter(p => !p.weg).sort((a, b) => b.punkte - a.punkte)
          .map((p, i, alle) => `<li class="${p.id === ichId() ? 'ich' : ''}"><i>${alle.findIndex(x => x.punkte === p.punkte) + 1}.</i>${Figuren.bild(p.figur)}<span>${esc(p.name)}</span>${s.gewinn[p.id] ? `<em>+${s.gewinn[p.id]}</em>` : ''}<b>${p.punkte}</b></li>`).join('');
        $('#weiter', el).innerHTML = Kiste.binHost() ? `<button class="knopf breit" data-tu="rl-weiter">${s.letzte ? 'Zur Siegerehrung' : 'Nächste Runde'}</button>`
          : `<p class="wartet">${name(Kiste.stand.host)} macht weiter.</p>`;
      },
    };
  }
  aktionen['rl-weiter'] = () => sende('weiter', { runde: sp().runde });

  function schirm() {
    const s = sp(), nr = `${Kiste.stand.code}-${s.partie}-${s.runde}`;
    if (schritt !== nr) { schritt = nr; folge = s.meine || []; }
    if (s.phase === 'aufloesung') return aufloesung();
    return s.fertig.includes(ichId()) ? warten() : sortieren();
  }
  function zeitUm() {
    if (Kiste.stand?.laeuft && sp().phase === 'sortieren' && !sp().fertig.includes(ichId()) && folge.length === sp().dinge.length) abschicken();
  }

  Kiste.spiele['rangliste'] = {
    name: 'Rangliste',
    satz: 'Von Liebe bis Hass: Wie gut kennt ihr euch?',
    schritte: ['Einer sortiert fünf Dinge von „liebe ich“ bis „hasse ich“.', 'Gleichzeitig tippen die anderen seine Reihenfolge.', 'Für jeden richtigen Platz gibt es Punkte. Dann ist der Nächste dran.'],
    punkte: '50 pro richtigem Platz, 100 extra für alle fünf. Wer sortiert, bekommt so viel wie der beste Tipp.',
    lobby, lobbyNeu, schirm, zeitUm,
  };
})();
