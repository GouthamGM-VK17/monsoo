export const locations = {
  Bengaluru: [12.9716, 77.5946],
  Mysuru: [12.2958, 76.6394],
  Mangaluru: [12.9141, 74.8560]
};

export const timezone = 'Asia/Kolkata';
export const dailyFields = 'precipitation_sum,temperature_2m_max,temperature_2m_min';

export function previousYear(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
  const year = Number(today.slice(0, 4)) - 1;
  const sameDay = year + (today.endsWith('-02-29') ? '-02-28' : today.slice(4));
  return { year, sameDay, first: year + '-01-01', last: year + '-12-31' };
}

// Work with calendar dates independently of the visitor's local time zone.
export function shiftDate(iso, offset) {
  const date = new Date(iso + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function archiveWeek(start, bounds) {
  const latest = shiftDate(bounds.last, -6);
  const first = start < bounds.first ? bounds.first : start > latest ? latest : start;
  return { first, last: shiftDate(first, 6) };
}

export function archiveURL(city, first, last) {
  const [latitude, longitude] = locations[city];
  const params = new URLSearchParams({
    latitude, longitude, start_date: first, end_date: last, daily: dailyFields, timezone
  });
  return 'https://archive-api.open-meteo.com/v1/archive?' + params;
}

export function dailyWeather(daily, first, last) {
  const dates = daily.time;
  if (!dates.length || dates[0] !== first || dates.at(-1) !== last) {
    throw new Error('Incomplete date range');
  }
  return dates.map((day, i) => {
    const rain = daily.precipitation_sum[i];
    const max = daily.temperature_2m_max[i];
    const min = daily.temperature_2m_min[i];
    if (day !== shiftDate(first, i) || ![rain, max, min].every(Number.isFinite) || rain < 0 || min > max) {
      throw new Error('Invalid daily weather data');
    }
    return { date: day, rain, max, min };
  });
}
