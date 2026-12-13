import { mkdir, writeFile } from 'node:fs/promises';
import { locations, previousYear, archiveURL, dailyWeather } from '../public/weather.mjs';

// Keep historical weather fast and available even when the archive API is busy.
// If a full year isn't ready, the browser can still request individual weeks.
const { year, first, last } = previousYear();
await mkdir('public/archive', { recursive: true });
for (const city of Object.keys(locations)) {
  try {
    const response = await fetch(archiveURL(city, first, last), { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const { daily } = await response.json();
    const rows = dailyWeather(daily, first, last);
    await writeFile('public/archive/' + city + '-' + year + '.json', JSON.stringify({ daily }));
    console.log('Cached', rows.length, 'days for', city, year);
  } catch (error) {
    console.warn('Using on-demand archive for', city, year, error.message);
  }
}
