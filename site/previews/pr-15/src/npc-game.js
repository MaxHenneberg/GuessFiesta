import { columns, rows, distance } from './npc.js';

// Only these marker-free backgrounds are safe to show while guessing.
const backgrounds = { Roumen: 'rou', Elderine: 'eld', Uruga: 'urg', Adelia: 'adl', Bera: 'bera' };
const valtaraSolution = 'https://static.wikia.nocookie.net/monsterag/images/0/09/Valtara_Map.png/revision/latest?cb=20261021190523&path-prefix=de';

const byId = id => document.getElementById(id);
const steps = n => n + (n === 1 ? ' Schritt' : ' Schritte');

function createGrid(npc, guess, select) {
  const grid = byId('npc-grid');
  const map = document.createElement('div');
  map.className = 'npc-map';
  grid.replaceChildren(map);
  const valtara = npc.city === 'Valtara';
  byId('npc-sketch').hidden = !valtara || Boolean(guess);
  if (valtara) map.classList.add('valtara');
  if (Object.hasOwn(backgrounds, npc.city) || (valtara && guess)) {
    const image = new Image();
    image.alt = 'Stadtplan von ' + npc.city;
    image.referrerPolicy = 'origin';
    image.onerror = () => image.remove();
    map.append(image);
    image.src = valtara ? valtaraSolution :
      'https://corefiesta.to/Database/img/a7af8c4c16e9/map/' + backgrounds[npc.city] + '.webp';
  }

  function label(value) {
    const span = document.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    span.textContent = value;
    grid.append(span);
  }

  const cells = new Map();
  let active;
  function activate(button) {
    active.tabIndex = -1;
    active = button;
    active.tabIndex = 0;
  }
  label('');
  for (const column of columns) label(column);
  for (const row of rows) {
    label(row);
    for (const column of columns) {
      const cell = row + column;
      const button = document.createElement('button');
      cells.set(cell, button);
      button.type = 'button';
      button.dataset.cell = cell;
      button.setAttribute('aria-label', cell);
      button.setAttribute('aria-pressed', String(cell === guess));
      button.disabled = Boolean(guess);
      button.tabIndex = active ? -1 : 0;
      active ??= button;
      if (guess && npc.targets.includes(cell)) {
        button.className = 'npc-target';
        button.textContent = '✓';
      } else if (cell === guess) {
        button.textContent = '●';
      }
      button.onclick = () => {
        activate(button);
        grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        select(cell);
      };
      button.onkeydown = event => {
        const offsets = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
        if (!Object.hasOwn(offsets, event.key)) return;
        event.preventDefault();
        const [dy, dx] = offsets[event.key];
        const next = cells.get(rows[rows.indexOf(row) + dy] + columns[Number(column) + dx]);
        if (next) {
          activate(next);
          next.focus();
        }
      };
      grid.append(button);
    }
  }
}

export function playNpcs(rounds, placements, { portrait, save, complete }) {
  const submit = byId('npc-submit');
  const next = byId('npc-next');
  const feedback = byId('npc-feedback');
  const name = byId('npc-name');
  const results = byId('npc-results');
  byId('npc-loading').hidden = true;
  byId('npc-play').hidden = false;

  function render() {
    const finished = placements.length === rounds.length;
    const reveal = finished || (placements.length && !placements.at(-1).advanced);
    const index = reveal ? placements.length - 1 : placements.length;
    const npc = rounds[index];
    const guess = placements[index]?.cell;
    let selected;

    byId('npc-round').textContent = 'Runde ' + (index + 1) + ' von ' + rounds.length;
    name.textContent = npc.name;
    byId('npc-city').textContent = npc.city;
    byId('npc-portrait').replaceChildren(npc.iconOnly
      ? portrait(npc, 'Symbol von ', 'npc-icon')
      : portrait(npc, 'Bild von '));
    createGrid(npc, guess, cell => {
      selected = cell;
      submit.disabled = false;
      feedback.textContent = 'Dein Tipp: ' + cell;
    });
    submit.hidden = Boolean(reveal);
    submit.disabled = true;
    next.hidden = !reveal || finished;
    feedback.textContent = reveal
      ? 'Tipp ' + guess + ' · Ziel ' + npc.targets.join(' / ') + ' · ' + steps(distance(guess, npc.targets))
      : 'Wähle ein Feld auf der Karte.';

    byId('npc-summary').hidden = !placements.length;
    results.replaceChildren();
    let total = 0;
    for (const [i, placement] of placements.entries()) {
      const { name, targets } = rounds[i];
      const score = distance(placement.cell, targets);
      total += score;
      const item = document.createElement('li');
      const detail = document.createElement('span');
      detail.textContent = placement.cell + ' → ' + targets.join(' / ') + ' · ' + steps(score);
      item.append(name, detail);
      results.append(item);
    }
    byId('npc-total').textContent = (finished ? 'Ergebnis: ' : 'Zwischenstand: ') + steps(total)
      + (finished && total === 0 ? ' · Perfekt!' : '');
    if (finished) complete();

    submit.onclick = () => {
      if (!selected || reveal) return;
      placements.push({ name: npc.name, city: npc.city, cell: selected });
      save(placements);
      render();
      feedback.focus();
    };
    next.onclick = () => {
      if (!reveal || finished) return;
      placements[index].advanced = true;
      save(placements);
      render();
      name.focus();
    };
  }
  render();
}
