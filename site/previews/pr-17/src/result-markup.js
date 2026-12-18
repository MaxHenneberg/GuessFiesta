import { resultCategories, resultCube, resultLabel } from './result-link.js';

export const formatDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'Europe/Berlin' });

export function resultMarkup(result, category = 'monster') {
  const prettyDate = formatDate.format(new Date(result.date + 'T12:00:00Z'));
  return `<p class="result-score${result.solved === false ? ' failed' : ''}">${resultLabel(result)}</p>
    <time datetime="${result.date}">${prettyDate}</time>
    ${hintTable(result, category)}`;
}

export function hintTable(result, category) {
  const { rows } = result;
  const { columns } = resultCategories[category];
  const headers = category === 'skill' && !result.skillTarget
    ? columns.map((label, index) => index === 1 ? 'Buchstaben' : label)
    : columns;
  const markup = rows.map((hints, index) => {
    const cells = hints.map(match => '<td class="result-cell"><span aria-hidden="true" class="' + (match ? 'correct' : '') + '">' +
      resultCube(match) + '</span><span class="sr-only">' + (match ? 'Stimmt' : 'Abweichend') +
      '</span></td>').join('');
    return '<tr><th scope="row">' + (index + 1) + '</th>' + cells + '</tr>';
  }).join('');

  return `<table class="result-table" data-category="${category}" aria-label="Hinweismuster">
      <thead><tr><th scope="col">Tipp</th>${headers.map(label => '<th scope="col">' + label + '</th>').join('')}</tr></thead>
      <tbody>${markup}</tbody>
    </table>`;
}
