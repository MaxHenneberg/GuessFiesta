import { readResultLink } from './result-link.js';
import { resultMarkup } from './result-markup.js';

const shared = document.getElementById('shared-result');
const invalid = document.getElementById('invalid-result');
const result = readResultLink(new URL(location.href));
shared.hidden = !result;
invalid.hidden = Boolean(result);
// The markup uses only the validated date, row count and booleans from the URL.
if (result) shared.innerHTML = resultMarkup(result, document.body.dataset.category);
