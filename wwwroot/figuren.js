// Zeichnet aus einer Zahl eine Figur. Gleiche Zahl, gleiche Figur, auf jedem Gerät.
const Figuren = (() => {
  const farben = ['#f0543c', '#2f7de1', '#1f9d63', '#f7a81b', '#e0559a', '#12a5a8', '#8a5a3c', '#5b6472'];
  const tinte = '#23203a';
  const koerper = [
    'M14 100V48C14 24 30 12 50 12s36 12 36 36v52z',
    'M8 100C10 70 16 58 20 40 24 22 36 14 50 14s26 8 30 26c4 18 10 30 12 60z',
    'M16 100V26c0-6 4-10 10-10h48c6 0 10 4 10 10v74z',
    'M12 100V52L24 14l16 16h20l16-16 12 38v48z',
    'M10 100V60c0-12 6-18 12-20-4-14 10-26 28-26s32 12 28 26c6 2 12 8 12 20v40z',
  ];
  const augen = [
    `<circle cx="37" cy="48" r="10" fill="#fff"/><circle cx="64" cy="48" r="10" fill="#fff"/><circle cx="39" cy="50" r="4.500" fill="${tinte}"/><circle cx="66" cy="50" r="4.500" fill="${tinte}"/>`,
    `<circle cx="50" cy="46" r="15" fill="#fff"/><circle cx="53" cy="48" r="6.500" fill="${tinte}"/>`,
    `<circle cx="36" cy="49" r="5" fill="${tinte}"/><circle cx="64" cy="49" r="5" fill="${tinte}"/><path d="M27 37l14 4M73 37l-14 4" stroke="${tinte}" stroke-width="4" stroke-linecap="round"/>`,
  ];
  const muender = [
    `<path d="M36 68c8 8 20 8 28 0" stroke="${tinte}" stroke-width="4.500" fill="none" stroke-linecap="round"/>`,
    `<path d="M35 66h30c0 11-6 17-15 17s-15-6-15-17z" fill="${tinte}"/><path d="M42 66h8v6h-8z" fill="#fff"/>`,
    `<ellipse cx="50" cy="73" rx="6" ry="7" fill="${tinte}"/>`,
    `<path d="M36 73c5-6 9 5 14 0s9 5 14-1" stroke="${tinte}" stroke-width="4.500" fill="none" stroke-linecap="round"/>`,
  ];
  return {
    farbe: n => farben[n % 8],
    bild: n => `<svg class="figur" viewBox="0 0 100 100" aria-hidden="true"><path d="${koerper[n % 5]}" fill="${farben[n % 8]}"/>${augen[n % 3]}${muender[Math.floor(n / 3) % 4]}</svg>`,
  };
})();
