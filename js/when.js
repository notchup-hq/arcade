// When a high score was made, in words, for the line under the hall of fame (js/fame.js loads this
// on the first tap on a row, since a phone has no room for the Date column).

import { formatDate } from './scores.js';

/** How long ago `ms` was: "today", "yesterday", "3 days ago", "2 weeks ago". Calendar days, local time. */
export function ago(ms, now = Date.now()) {
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const days = Math.max(0, Math.round((day(now) - day(ms)) / 86400000));
  if (days < 2) return days ? 'yesterday' : 'today';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

/** The line for place `k` (0 is first): "#2 ABC: 3 days ago, 21Nov26." */
export function whenText({ initials, date }, k) {
  return `#${k + 1} ${initials}: ${ago(date)}, ${formatDate(date)}.`;
}
