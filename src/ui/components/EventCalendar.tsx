import { seasonAt, type TimedEvent } from '../../data/events';
import { game, useGame } from '../../game';
import { placeArt } from '../places/art';

/** "3 days", "1d 4h", "5h 20m", "12m": how long until a moment, at a glance. */
export function fmtUntil(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  if (days >= 2) return `${days} days`;
  if (days === 1) return hours % 24 ? `1d ${hours % 24}h` : '1 day';
  if (hours >= 1) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
}

/** In the player's own timezone, with the time: a holiday that starts at midnight UTC is Wednesday evening in the Americas. */
const dateText = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** When it starts, in how long and on what date, and how long it runs. */
function when(t: TimedEvent, now: number): string {
  if (t.start === null) return '';
  const length = t.end === null ? '' : ` · runs ${fmtUntil(t.end - t.start)}`;
  return `starts in ${fmtUntil(t.start - now)} (${dateText(t.start)})${length}`;
}

/** How many coming events the Hideout lists. */
const SHOWN = 4;

/** On now and coming up, for the Hideout. */
export function EventsCard() {
  useGame();
  const now = Date.now();
  const { live, upcoming } = game.eventCalendar(now);
  if (!live.length && !upcoming.length) return null;
  const tile = (t: TimedEvent, on: boolean) => {
    const day = new Date((on ? t.end : t.start) ?? now);
    const season = seasonAt([t], t.start ?? now);
    return (
      <li key={`${t.event.id}-${t.start}`} className={`event-page ${on ? 'on' : ''}`} style={season ? { backgroundImage: `url(${placeArt(`season_${season === 'valentines' ? 'valentine' : season}`)})` } : undefined}
        title={`${t.event.blurb}. ${on ? (t.end !== null ? `Ends ${dateText(t.end)}` : '') : when(t, now)}`}>
        <span className="event-day"><small>{day.toLocaleString(undefined, { month: 'short' })}</small><b>{day.getDate()}</b></span>
        <span className="event-words"><b>{t.event.name}</b><span>{on ? (t.end !== null ? `On now, ${fmtUntil(t.end - now)} left` : 'On now') : `In ${fmtUntil((t.start ?? now) - now)}`}</span></span>
      </li>
    );
  };
  return (
    <section className="event-calendar" aria-label="Events" title={live.length > 1 ? 'Events running together add up: two Double XP events give triple XP.' : undefined}>
      <h2>Events</h2>
      <ul>{live.map((t) => tile(t, true))}{upcoming.slice(0, SHOWN).map((t) => tile(t, false))}</ul>
    </section>
  );
}

/** The banner hints at an event this close to starting. */
export const SOON_MS = 3 * 24 * 60 * 60 * 1000;
