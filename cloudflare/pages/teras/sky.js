// Local hour, sky, sun, three hills, terraces, sun height, daylight, moonlight.
const frames=[
[0,'10273d','ff8553','436a80','27556b','183f53','6396a1',221,0,1],
[4.8,'10273d','ff8553','436a80','27556b','183f53','6396a1',221,0,1],
[5.7,'254249','ffac57','71998d','377363','195350','89bfa5',145,1,.15],
[7,'073f3c','d8f578','77b79a','258573','10594f','82c8a2',106,1,0],
[12,'07504d','ffe584','8acbb0','319982','116258','90d9b2',48,1,0],
[15,'094641','ffdb72','81b696','308671','11594e','83cda8',68,1,0],
[17.5,'253e40','ff9149','da9367','987256','36574e','e8b583',114,1,0],
[18.25,'293649','ff713c','bf775d','805960','324557','da9980',160,1,.26],
[19,'132e44','ff7836','50778b','31596f','1a4658','77a6ae',212,0,.95],
[24,'10273d','ff8553','436a80','27556b','183f53','6396a1',221,0,1]];

function landscape(index) {
  return `<svg class="teras-sky" aria-hidden=true viewBox="0 -35 520 285">
<defs>
<mask id="moon-cut-${index}">
<rect x="-60" y="-60" width="120" height="120" fill="white"/>
<circle cx="17" cy="-13" r="39"/>
</mask>
</defs>
<g class="sky-stars">
<path fill="#fff6d5" transform="translate(160 58) scale(1.2)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(215 8) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(246 88) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(301 38) scale(1.2)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(395 -12) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(455 40) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(495 5) scale(1.2)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(121 91) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(473 87) scale(0.65)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
<path fill="#fff6d5" transform="translate(194 102) scale(1.2)" d="M0-10 2-2 8 0 2 2 0 10-2 2-8 0-2-2Z"/>
</g>
<g class="sky-sun">
<circle r="86" fill="#ffda86" opacity=".09"/>
<circle class="sky-disc" r="71"/>
<g class="sky-rays" stroke="#ffe790" stroke-width="4" stroke-linecap="round">
<path d="M-96 0h-14M96 0h14M-82-48l-10-6M82-48l10-6M-48-82l-6-10M48-82l6-10"/>
</g>
</g>
<g class="sky-moon">
<circle r="54" fill="#bfe4ff" opacity=".08"/>
<circle r="40" fill="#fff3c7" mask="url(#moon-cut-${index})"/>
</g>
<g class="sky-birds" stroke="#fff9dd" fill="none" stroke-width="3.6" stroke-linecap="round">
<path d="M-22-6Q-7-8 0 4Q4-9 20-13"/>
<path d="M20-38Q31-40 37-31Q42-42 53-43"/>
</g>
<g class="sky-hills">
<path fill="#77b79a" d="M50 250Q160 90 290 116T550 65V250Z"/>
<path fill="#258573" d="M0 250Q132 101 286 151T550 122V250Z"/>
<path fill="#10594f" d="M0 250Q230 204 315 156T540 94V250Z"/>
<g fill="none" stroke="#82c8a2" stroke-width="1.4">
<path transform="translate(0 0)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 10)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 20)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 30)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 40)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 50)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 60)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 70)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 80)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 90)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 100)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 110)" d="M0 256Q230 210 315 162T540 100"/>
<path transform="translate(0 120)" d="M0 256Q230 210 315 162T540 100"/>
</g>
<path fill="#073f3c" d="M0 250V140Q108 149 174 197T430 250Z"/>
</g>
<g class="sky-lights" fill="#ffdc87">
<circle cx="220" cy="168" r="3.8"/>
<circle cx="285" cy="125" r="3.8"/>
<circle cx="453" cy="166" r="3.8"/>
<circle cx="410" cy="194" r="3.8"/>
<circle cx="337" cy="158" r="3.8"/>
<circle cx="497" cy="111" r="3.8"/>
</g>
</svg>`;
}

// Read device time again on every update, including after sleep or a zone change.
function paint(card, date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const i = frames.findIndex(frame => frame[0] > hour);
  const a = frames[i - 1], b = frames[i];
  const fraction = (hour - a[0]) / (b[0] - a[0]);
  const mix = (x, y) => x + (y - x) * fraction;
  const value = j => mix(a[j], b[j]);
  function color(j) {
    const channel = (hex, n) => parseInt(hex.slice(n, n + 2), 16);
    return 'rgb(' + [0, 2, 4].map(n =>
      Math.round(mix(channel(a[j], n), channel(b[j], n)))).join(',') + ')';
  }
  const part = name => card.querySelector('.sky-' + name);
  const night = value(9);
  card.style.setProperty('--sky', color(1));
  part('disc').style.fill = color(2);
  [...part('hills').children].forEach((layer, j) => {
    layer.style[j === 3 ? 'stroke' : 'fill'] = j === 4 ? color(1) : color(j + 3);
  });
  const x = 361 + 26 * Math.sin((hour - 12) * .24);
  part('sun').setAttribute('transform', 'translate(' + x + ' ' + value(7) + ')');
  part('sun').style.opacity = value(8);
  part('moon').setAttribute('transform', 'translate(370 ' + (174 - night * 126) + ')');
  for (const name of ['moon', 'stars', 'lights']) part(name).style.opacity = night;
  part('birds').style.opacity = 1 - night;
  card.classList.toggle('has-daylight', night < 1);
  card.classList.toggle('has-moonlight', night > 0);
}

const visible = new Set();
let timer;
function refresh() {
  clearTimeout(timer);
  const now = new Date();
  for (const card of visible) {
    card.classList.toggle('sky-running', !document.hidden);
    if (!document.hidden) paint(card, now);
  }
  if (visible.size && !document.hidden) {
    timer = setTimeout(refresh, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const card = entry.target;
      if (entry.isIntersecting) visible.add(card);
      else {
        visible.delete(card);
        card.classList.remove('sky-running');
      }
    }
    refresh();
  });
  document.querySelectorAll('#ad-wallet-overview .ad-balance, #ad-summary .ad-balance, #ad-business .ad-balance, #family-dashboard .balance').forEach((card, index) => {
    card.insertAdjacentHTML('beforeend', landscape(index));
    paint(card, new Date());
    card.classList.add('sky-ready');
    observer.observe(card);
  });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
}
