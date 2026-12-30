import { storedGuesses } from './round.js';
import { cardLabels, readAmount, restoreBets, taler } from './taler.js';

const byId = id => document.getElementById(id);

export function playTaler({ answer, asOf }, key, { save, complete }) {
  const stage = byId('taler-stage');
  const cards = byId('taler-cards').children;
  const form = byId('taler-form');
  const input = byId('taler-input');
  const next = byId('taler-next');
  const error = byId('taler-error');
  const readBets = () => restoreBets(storedGuesses(key), answer);
  let bets = readBets();
  let pending = false;
  byId('taler-category').textContent = answer.category === 'Permanente Reittier' ? 'Permanente Reittiere' : answer.category;
  byId('taler-date').textContent = 'Regulärer Shoppreis vom ' + asOf.split('-').reverse().join('.');
  byId('taler-table').hidden = false;

  function revealImage() {
    const frame = byId('taler-picture');
    if (!frame.closest('li').classList.contains('covered')) return;
    frame.closest('li').classList.remove('covered');
    const image = new Image();
    image.alt = 'Shopartikel';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => frame.replaceChildren(image);
    image.onerror = () => { frame.textContent = 'Bild nicht verfügbar'; };
    frame.textContent = 'Bild lädt …';
    image.src = answer.image;
  }

  function render() {
    const last = bets.at(-1);
    const locked = last?.allIn;
    for (const [i, bet] of bets.entries()) {
      cards[i].querySelector('small').textContent = (bet.allIn ? 'All-In · ' : '') + taler(bet.amount);
    }
    if (bets.length) revealImage();
    if (bets.length >= 2 || locked) {
      cards[2].classList.remove('covered');
      byId('taler-name').textContent = answer.name;
    }
    if (!locked) {
      stage.textContent = 'Runde ' + (bets.length + 1) + ' von 3 · ' + cardLabels[bets.length];
      next.hidden = bets.length === 2;
      if (!next.hidden) next.textContent = cardLabels[bets.length + 1] + ' aufdecken';
      input.value = last?.amount ?? '';
      return;
    }
    stage.textContent = 'All-In in Runde ' + bets.length + ' von 3';
    form.hidden = true;
    const distance = last.amount - answer.price;
    const summary = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = distance ? taler(Math.abs(distance)) + (distance > 0 ? ' zu hoch' : ' zu niedrig') : 'Volltreffer!';
    const price = document.createElement('p');
    price.className = 'answer';
    price.textContent = 'Shoppreis · ' + taler(answer.price);
    const guess = document.createElement('p');
    guess.className = 'win-detail';
    guess.textContent = 'Dein Tipp · ' + taler(last.amount);
    summary.append(title, price, guess);
    byId('win-summary').replaceChildren(summary);
    byId('win').hidden = false;
    complete(bets);
  }

  input.addEventListener('input', () => {
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending || bets.at(-1)?.allIn) return;
    const amount = readAmount(input.value);
    if (!amount) {
      error.textContent = 'Gib eine ganze Zahl von 1 bis 999.999 ein.';
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    pending = true;
    for (const control of form.elements) control.disabled = true;
    const allIn = event.submitter === byId('taler-all-in') || bets.length === 2;
    function submit() {
      // A second tab may have locked or advanced this hand before its storage event arrives.
      const saved = readBets();
      if (saved.at(-1)?.allIn || saved.length > bets.length) {
        bets = saved;
      } else {
        bets.push({ id: answer.id, amount, allIn });
        save(bets);
      }
      render();
      for (const control of form.elements) control.disabled = false;
      if (bets.at(-1).allIn) {
        byId('win').tabIndex = -1;
        byId('win').focus({ preventScroll: true });
        byId('win-summary').scrollIntoView({ block: 'nearest' });
      } else {
        input.focus();
        input.select();
      }
      pending = false;
    }
    if (navigator.locks) navigator.locks.request(key, submit).catch(() => {
      // Some private browsing modes deny Web Locks and localStorage together.
      if (pending) submit();
    });
    else submit();
  });
  render();
}
