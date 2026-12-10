const locations = { Bengaluru: [12.9716,77.5946], Mysuru: [12.2958,76.6394], Mangaluru: [12.9141,74.8560] };
const get = id => document.getElementById(id);
const nav = [...document.querySelectorAll('[data-view]')];
const days = get('days');
const cache = new Map();
let city = 'Bengaluru';
let page = 'live';
let selected = 0;
let forecast = [];
let model;
let activeRequest;
function loadUnit() {
  try {
    return localStorage.getItem('monsoon-unit') === 'F';
  } catch {
    return false;
  }
}
let fahrenheit = loadUnit();

const date = value => new Date(value + 'T12:00:00+05:30');
const dateLabel = (value, options) => date(value).toLocaleDateString('en-IN', { timeZone:'Asia/Kolkata', ...options });
const mm = value => value.toFixed(2) + ' mm';
const temperature = value => (fahrenheit ? value * 9 / 5 + 32 : value).toFixed(1) + (fahrenheit ? ' °F' : ' °C');
const classify = raw => raw === 0 ? 'Dry' : raw <= 20 ? 'Light' : raw <= 50 ? 'Heavy' : 'Extreme';

function predict(raw, location) {
  const regime = classify(raw);
  const encoded = { forecast_mm: Math.fround(raw), ['regime_' + regime]: 1, ['location_' + location]: 1 };
  const input = model.features.map(feature => encoded[feature] ?? 0);
  const total = model.trees.reduce((sum, tree) => {
    let node = tree[0];
    while (node.length > 1) {
      const [feature, threshold, left, right] = node;
      node = tree[input[feature] <= threshold ? left : right];
    }
    return sum + node[0];
  }, 0);
  const error = total / model.trees.length;
  return { raw, regime, error, corrected: raw === 0 ? 0 : Math.max(0, raw + error) };
}

function metrics(id, values) {
  get(id).innerHTML = values.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
}

function plot(id, series) {
  const max = Math.max(1, ...series.flatMap(item => item.values));
  const colors = ['#9bd6d5','#f5ba8d'];
  const paths = series.map(({values}, index) => {
    const points = values.map((value, i) => (values.length === 1 ? 300 : i * 600 / (values.length - 1)) + ',' + (101 - value * 92 / max));
    return values.length === 1
      ? '<circle cx="300" cy="' + (101 - values[0] * 92 / max) + '" r="4" fill="' + colors[index] + '"/>'
      : '<polyline points="' + points.join(' ') + '" stroke="' + colors[index] + '" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/>';
  });
  get(id).innerHTML = '<svg class="data-chart" viewBox="-5 0 610 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9H600M0 55H600M0 101H600" stroke="#ffffff28" stroke-width="1" fill="none"/>' + paths.join('') +
    '</svg><div class="chart-key">' + series.map((item, i) => '<span style="--series:' + colors[i] + '">' + item.label + '</span>').join('') + '<span>Scale 0–' + mm(max) + '</span></div>';
}

function table(id, headers, rows, filename) {
  const container = get(id);
  container.innerHTML = '<div class="table-scroll" tabindex="0"><table><thead><tr>' +
    headers.map(header => '<th scope="col">' + header + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div><button class="pill">Download CSV</button>';
  container.querySelector('button').onclick = () => {
    const csv = [headers, ...rows].map(row => row.map(value => '"' + String(value).replaceAll('"','""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

function renderLive() {
  const day = forecast[selected];
  if (!day || page !== 'live') return;
  get('status').textContent = '';
  get('live-data').hidden = false;
  get('details').hidden = false;
  get('date').textContent = dateLabel(day.date, { weekday:'long', month:'long', day:'numeric' });
  get('amount').textContent = day.corrected.toFixed(1);
  get('condition').textContent = day.regime === 'Dry' ? 'Dry conditions' : day.regime + ' rainfall';
  metrics('forecast-metrics', [['Original forecast',mm(day.raw)],['Predicted error',mm(day.error)],['High',temperature(day.max)],['Low',temperature(day.min)]]);
  const scale = Math.max(1, ...forecast.map(item => item.corrected));
  const points = forecast.map((item, index) => ({ x: 50 + index * 100, y: 75 - item.corrected / scale * 61 }));
  const curves = points.slice(1).map((point, index) => {
    const prev = points[index];
    const mid = (prev.x + point.x) / 2;
    return 'C' + mid + ' ' + prev.y + ' ' + mid + ' ' + point.y + ' ' + point.x + ' ' + point.y;
  });
  get('line').setAttribute('d', 'M0 ' + points[0].y + ' H50 ' + curves.join(' ') + ' H700');
  days.replaceChildren(...forecast.map((item, i) => {
    const button = document.createElement('button');
    const label = i === 0 ? 'Today' : dateLabel(item.date, { weekday:'short' });
    button.className = 'day';
    button.setAttribute('aria-pressed', i === selected);
    button.setAttribute('aria-label', label + ', corrected rainfall ' + mm(item.corrected));
    button.innerHTML = '<span>' + label + '</span><span class="marker" aria-hidden="true" style="top:calc(30px + var(--chart-height) * ' + points[i].y / 88 + ')"></span><b>' + item.corrected.toFixed(1) + '<small> mm</small></b>';
    button.onclick = () => { selected = i; renderLive(); days.children[i].focus(); };
    return button;
  }));
  plot('comparison-chart', [
    { label:'Open-Meteo forecast', values:forecast.map(item => item.raw) },
    { label:'Model-corrected rainfall', values:forecast.map(item => item.corrected) }
  ]);
  const unit = fahrenheit ? '°F' : '°C';
  table('forecast-table', ['Date','Original (mm)','Error (mm)','Corrected (mm)','Regime','High (' + unit + ')','Low (' + unit + ')'],
    forecast.map(item => [item.date,item.raw.toFixed(2),item.error.toFixed(2),item.corrected.toFixed(2),item.regime,temperature(item.max).split(' ')[0],temperature(item.min).split(' ')[0]]),
    city + '_forecast.csv');
}

async function loadForecast(force = false) {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  const location = city;
  const saved = cache.get(location);
  get('retry').hidden = true;
  get('live-data').hidden = true;
  get('details').hidden = true;
  get('date').textContent = 'Karnataka, India';
  if (!force && saved && Date.now() - saved.time < 900000) {
    forecast = saved.forecast;
    renderLive();
    return;
  }
  get('status').textContent = 'Loading the seven-day forecast…';
  const timer = setTimeout(() => request.abort(), 15000);
  try {
    const [latitude,longitude] = locations[location];
    const params = new URLSearchParams({ latitude, longitude, daily:'precipitation_sum,temperature_2m_max,temperature_2m_min', timezone:'Asia/Kolkata', forecast_days:7 });
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal:request.signal });
    if (!response.ok) throw new Error('Weather service request failed');
    const { daily } = await response.json();
    const rows = daily.time.map((day, i) => {
      const raw = daily.precipitation_sum[i];
      const max = daily.temperature_2m_max[i];
      const min = daily.temperature_2m_min[i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || ![raw,max,min].every(Number.isFinite)) throw new Error('Missing forecast value');
      return { date:day, max, min, ...predict(raw, location) };
    });
    if (rows.length !== 7) throw new Error('Incomplete forecast');
    if (activeRequest !== request) return;
    cache.set(location,{ time:Date.now(), forecast:rows });
    forecast = rows;
    renderLive();
  } catch {
    if (activeRequest !== request || page !== 'live') return;
    get('status').textContent = 'Could not load the live forecast. Try refreshing in a moment.';
    get('retry').hidden = false;
  } finally {
    clearTimeout(timer);
  }
}

function renderHistory(resetDates = false) {
  const records = model.history.filter(row => row.location === city).sort((a,b) => a.date.localeCompare(b.date));
  const first = records[0].date;
  const last = records.at(-1).date;
  get('history-dates').textContent = 'Available records for ' + city + ' · ' + first + ' to ' + last;
  for (const id of ['from','to']) {
    get(id).min = first;
    get(id).max = last;
    if (resetDates) get(id).value = id === 'from' ? first : last;
  }
  const from = get('from').value;
  const to = get('to').value;
  const rows = records.filter(row => row.date >= from && row.date <= to);
  for (const id of ['history-metrics','history-chart','history-table']) get(id).hidden = !rows.length;
  get('history-status').textContent = rows.length ? '' : 'Choose a valid date range within the available records.';
  if (!rows.length) return;
  const rainfall = rows.map(row => row.reference_mm);
  const total = rainfall.reduce((sum, value) => sum + value, 0);
  metrics('history-metrics', [['Total rainfall',mm(total)],['Average rainfall',mm(total / rows.length)],['Maximum rainfall',mm(Math.max(...rainfall))],['Rainy days',rainfall.filter(value => value > 0).length]]);
  plot('history-chart', [{ label:'Historical reference rainfall', values:rainfall }]);
  table('history-table', ['Date','Historical forecast (mm)','Reference rainfall (mm)'],
    rows.map(row => [row.date,row.forecast_mm.toFixed(2),row.reference_mm.toFixed(2)]), city + '_historical_rainfall.csv');
}

function renderEvaluation() {
  const study = model.ablation;
  if (!study) {
    get('evaluation-context').textContent = 'No evaluation report is bundled.';
    get('error-metric').disabled = true;
    return;
  }
  const metric = get('error-metric').value;
  const unit = ' ' + metric.toUpperCase() + ' (mm)';
  const format = value => value === null ? '—' : value.toFixed(3);
  const overall = study.rows[0];
  get('evaluation-context').textContent = 'Previous-day forecasts across all three cities. Holdout: '
    + study.test_start + ' to ' + study.test_end + '. Groups use the raw forecast regime.';
  const change = overall.with_regime_mae - overall.without_regime_mae;
  const comparison = Math.abs(change) < 0.005 ? 'an overall MAE difference of less than 0.005 mm'
    : Math.abs(change).toFixed(2) + ' mm ' + (change < 0 ? 'lower' : 'higher') + ' MAE';
  get('evaluation-summary').textContent = overall.raw_mae === 0
    ? 'The raw forecast matches the reference across this holdout. These records cannot establish the benefit of correction.'
    : 'Adding the regime feature produced ' + comparison + ' on the full holdout. Compare the record counts before interpreting results by regime.';
  table('evaluation-table', ['Raw regime','Records','Raw' + unit,'RF without regime' + unit,'RF with regime' + unit],
    study.rows.map(row => [row.regime, row.records, format(row['raw_' + metric]),
      format(row['without_regime_' + metric]), format(row['with_regime_' + metric])]),
    'regime_ablation_' + metric + '.csv');
}

const workflowNodes = [...document.querySelectorAll('.workflow-node')];
const workflowScenes = {
  Dry: ['Dry weather illustration', 'Sun shines on a dry dirt road and golden grass'],
  Light: ['Light rain illustration', 'Fine rain falls on a curving dirt road under a gray sky'],
  Heavy: ['Heavy rain illustration', 'Heavy rain streaks across fields and forms puddles on the road'],
  Extreme: ['Extreme rain illustration', 'A dense downpour obscures distant hills while water flows across the road']
};

function renderSimulation() {
  const raw = Number(get('simulation').value);
  const { regime, error, corrected } = predict(raw, city);
  get('simulation-value').textContent = mm(raw);
  get('workflow-forecast').textContent = mm(raw);
  get('workflow-city').textContent = city;
  get('workflow-regime').textContent = regime;
  get('workflow-error').textContent = (error > 0 ? '+' : '') + mm(error);
  get('workflow-result').textContent = mm(corrected);
  const [caption, description] = workflowScenes[regime];
  get('workflow-scene').dataset.regime = regime;
  get('workflow-scene-image').setAttribute('aria-label', description);
  get('workflow-scene-caption').textContent = caption;

  const selected = workflowNodes.find(node => node.getAttribute('aria-pressed') === 'true');
  const descriptions = {
    forecast: 'The simulated daily rainfall total represents the raw weather forecast before correction.',
    city: 'The selected city is encoded as an input so the model can account for local forecast errors.',
    features: 'The model receives the raw amount, its regime, and the city. The regimes are Dry (0 mm), Light (above 0 to 20 mm), Heavy (above 20 to 50 mm), and Extreme (above 50 mm).',
    model: 'The Random Forest averages the error predictions from its ' + model.trees.length + ' trees. A positive error increases the forecast.',
    result: raw === 0 ? 'The dry rule keeps corrected rainfall at zero.' : 'The predicted error is added to the raw forecast, with a minimum of zero.'
  };
  get('workflow-detail-title').textContent = selected.querySelector('.workflow-label').textContent;
  get('workflow-detail-description').textContent = descriptions[selected.dataset.step];
}

function showView(next) {
  if (next !== 'live') {
    activeRequest?.abort();
    activeRequest = undefined;
  }
  page = next;
  nav.forEach(button => {
    const current = button.dataset.view === next;
    get(button.dataset.view).hidden = !current;
    if (current) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  get('unit').hidden = next !== 'live';
  get('details').hidden = true;
  get('date').textContent = 'Karnataka, India';
  if (next === 'live') loadForecast();
  if (next === 'history') renderHistory(true);
  if (next === 'evaluation') renderEvaluation();
  if (next === 'workflow') renderSimulation();
}

async function init() {
  for (const location of Object.keys(locations)) get('location').add(new Option(location));
  get('city').textContent = city;
  get('sidebar-city').textContent = city + ', Karnataka';
  get('status').textContent = 'Loading rainfall model…';
  try {
    const response = await fetch('rainfall.json');
    if (!response.ok) throw new Error('Rainfall model request failed');
    model = await response.json();
  } catch {
    get('status').textContent = 'Could not load the bundled rainfall model.';
    return;
  }
  get('model-details').textContent = 'Trained with ' + model.trainingRows + ' daily examples and ' + model.trees.length + ' decision trees.';
  get('unit').textContent = fahrenheit ? '°F / °C' : '°C / °F';
  get('unit').onclick = () => {
    fahrenheit = !fahrenheit;
    try {
      localStorage.setItem('monsoon-unit', fahrenheit ? 'F' : 'C');
    } catch {
      // Unit switching still works when the browser blocks persistent storage.
    }
    get('unit').textContent = fahrenheit ? '°F / °C' : '°C / °F';
    if (!get('live-data').hidden) renderLive();
  };
  get('location').onchange = event => {
    city = event.target.value;
    selected = 0;
    get('city').textContent = city;
    get('sidebar-city').textContent = city + ', Karnataka';
    showView(page);
  };
  nav.forEach(button => button.onclick = () => showView(button.dataset.view));
  get('refresh').onclick = get('retry').onclick = () => loadForecast(true);
  get('from').onchange = get('to').onchange = () => renderHistory();
  get('error-metric').onchange = renderEvaluation;
  get('simulation').oninput = renderSimulation;
  workflowNodes.forEach(node => node.onclick = () => {
    workflowNodes.forEach(step => step.setAttribute('aria-pressed', String(step === node)));
    renderSimulation();
  });
  showView('live');
}

init();
