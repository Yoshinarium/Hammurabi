import {
  createInitialState,
  beginYear,
  validateBuy,
  applyBuy,
  validateSell,
  applySell,
  validateFeed,
  applyFeed,
  validatePlant,
  endYear,
  stewardFired,
  getEndingMessage,
  getStewardFiredMessage,
  evaluateEnding,
} from './game.js';

let state = createInitialState();
let chart = null;

const INT = Math.floor;
const $ = (sel) => document.querySelector(sel);

function formatNum(n) {
  return INT(Math.round(n)).toLocaleString('pl-PL');
}

// DOM refs
const screens = {
  intro: $('#screen-intro'),
  game: $('#screen-game'),
  end: $('#screen-end'),
};

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
}

function renderStats() {
  $('#stat-year').textContent = state.z > 0 ? `${state.z} / 10` : '—';
  $('#stat-population').textContent = formatNum(state.p);
  $('#stat-grain').textContent = formatNum(state.s);
  $('#stat-acres').textContent = formatNum(state.a);
}

function renderReport() {
  const record = state.history[state.history.length - 1];
  const lines = [
    `<strong>Rok ${state.z}</strong> — Hammurabi zwraca się do ciebie z raportem:`,
    `W tym roku ${record.starved} ludzi zmarło z głodu, a ${record.immigrants} przybyło do miasta.`,
  ];

  if (state.plagueThisYear) {
    lines.push('<span class="event-bad">Straszliwa zaraza! Połowa ludności zginęła.</span>');
  }

  lines.push(
    `Populacja: <strong>${formatNum(state.p)}</strong>`,
    `Miasto posiada <strong>${formatNum(state.a)}</strong> akrów.`,
    `Plon: <strong>${record.yieldPerAcre}</strong> buszli na akr.`,
    `Szczury zjadły <strong>${formatNum(record.ratsAte)}</strong> buszli.`,
    `W spichlerzach: <strong>${formatNum(state.s)}</strong> buszli ziarna.`,
  );

  $('#report-content').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
}

function renderDecision() {
  const panel = $('#decision-panel');
  const title = $('#decision-title');
  const hint = $('#decision-hint');
  const input = $('#decision-input');
  const form = $('#decision-form');
  const buySellToggle = $('#buysell-toggle');
  const finalBtn = $('#btn-final-eval');

  input.value = '';
  $('#decision-error').hidden = true;
  form.hidden = false;
  if (finalBtn) finalBtn.hidden = true;

  form.onsubmit = (e) => {
    e.preventDefault();
    handleDecision(parseInt(input.value, 10) || 0);
  };

  switch (state.phase) {
    case 'buy':
      buySellToggle.hidden = false;
      title.textContent = 'Kupno ziemi';
      hint.textContent = `Cena ziemi: ${state.landPrice} buszli za akr. Ile akrów chcesz kupić? (0 = pominąć)`;
      input.min = '0';
      break;
    case 'sell':
      buySellToggle.hidden = true;
      title.textContent = 'Sprzedaż ziemi';
      hint.textContent = `Cena: ${state.landPrice} buszli/akr. Posiadasz ${formatNum(state.a)} akrów. Ile chcesz sprzedać? (0 = pominąć)`;
      input.min = '0';
      break;
    case 'feed':
      buySellToggle.hidden = true;
      title.textContent = 'Wyżywienie ludności';
      hint.textContent = `Każda osoba potrzebuje 20 buszli rocznie. Masz ${formatNum(state.s)} buszli i ${formatNum(state.p)} poddanych (potrzeba ${formatNum(state.p * 20)} buszli).`;
      input.min = '0';
      break;
    case 'plant':
      buySellToggle.hidden = true;
      title.textContent = 'Siew';
      hint.textContent = `1 bushel ziarna obsiewa 2 akrów. Każda osoba ogarnia 10 akrów. Masz ${formatNum(state.a)} akrów, ${formatNum(state.s)} buszli i ${formatNum(state.p)} robotników (max ${formatNum(state.p * 10)} akrów).`;
      input.min = '0';
      break;
    default:
      panel.hidden = true;
      return;
  }

  panel.hidden = false;
  input.focus();
}

function showError(msg) {
  const el = $('#decision-error');
  el.textContent = msg;
  el.hidden = false;
}

function handleDecision(value) {
  if (isNaN(value)) value = 0;

  switch (state.phase) {
    case 'buy': {
      const v = validateBuy(state, value);
      if (!v.valid) {
        if (v.error === 'negative') return stewardEnd();
        if (v.error === 'grain') return showError(`Hammurabi: Zastanów się jeszcze raz. Masz tylko ${formatNum(state.s)} buszli ziarna.`);
        return;
      }
      applyBuy(state, value);
      break;
    }
    case 'sell': {
      const v = validateSell(state, value);
      if (!v.valid) {
        if (v.error === 'negative') return stewardEnd();
        if (v.error === 'acres') return showError(`Hammurabi: Zastanów się jeszcze raz. Posiadasz tylko ${formatNum(state.a)} akrów.`);
        return;
      }
      applySell(state, value);
      break;
    }
    case 'feed': {
      const v = validateFeed(state, value);
      if (!v.valid) {
        if (v.error === 'negative') return stewardEnd();
        if (v.error === 'grain') return showError(`Hammurabi: Zastanów się jeszcze raz. Masz tylko ${formatNum(state.s)} buszli ziarna.`);
        return;
      }
      applyFeed(state, value);
      break;
    }
    case 'plant': {
      const v = validatePlant(state, value);
      if (!v.valid) {
        if (v.error === 'negative') return stewardEnd();
        if (v.error === 'acres') return showError(`Hammurabi: Zastanów się jeszcze raz. Posiadasz tylko ${formatNum(state.a)} akrów.`);
        if (v.error === 'grain') return showError(`Hammurabi: Zastanów się jeszcze raz. Masz tylko ${formatNum(state.s)} buszli ziarna.`);
        if (v.error === 'workers') return showError(`Masz tylko ${formatNum(state.p)} ludzi do pracy w polu!`);
        return;
      }
      finishYear(value);
      return;
    }
  }

  renderStats();
  renderDecision();
  renderHistory();
  updateChart();
}

function finishYear(planted) {
  const result = endYear(state, planted);

  // Update history with end-of-year data
  const record = state.history[state.history.length - 1];
  record.yieldPerAcre = state.y;
  record.ratsAte = state.e;
  record.grain = state.s;
  record.population = state.p;

  renderStats();
  renderHistory();
  updateChart();

  if (state.gameOver) {
    showEnding();
    return;
  }

  // Brief year-end summary
  const summary = [];
  if (result.starved > 0) summary.push(`${result.starved} osób zmarło z głodu.`);
  summary.push(`Plon: ${state.y} buszli/akr. Szczury: ${formatNum(state.e)} buszli.`);
  summary.push(`Przybędzie ${state.i} imigrantów w przyszłym roku.`);

  $('#report-content').innerHTML = `<p><strong>Koniec roku ${state.z}</strong></p>` +
    summary.map((s) => `<p>${s}</p>`).join('');

  $('#decision-panel').hidden = true;

  setTimeout(() => {
    beginYear(state);
    if (state.phase === 'final_report') {
      renderStats();
      renderReport();
      $('#decision-panel').hidden = true;
      showFinalReportButton();
    } else if (state.gameOver) {
      showEnding();
    } else {
      renderStats();
      renderReport();
      renderDecision();
      renderHistory();
      updateChart();
    }
  }, 1200);
}

function showFinalReportButton() {
  const panel = $('#decision-panel');
  panel.hidden = false;
  $('#decision-title').textContent = 'Koniec kadencji';
  $('#decision-hint').textContent = 'Minęło 10 lat twoich rządów. Czas na ocenę władcy.';
  $('#decision-form').hidden = true;
  $('#buysell-toggle').hidden = true;
  $('#decision-error').hidden = true;

  let btn = $('#btn-final-eval');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'btn-final-eval';
    btn.className = 'btn btn-primary';
    btn.textContent = 'Zobacz ocenę kadencji';
    btn.addEventListener('click', () => {
      state.ending = evaluateEnding(state);
      state.gameOver = true;
      showEnding();
    });
    panel.appendChild(btn);
  }
  btn.hidden = false;
}

function stewardEnd() {
  stewardFired(state);
  showEnding(getStewardFiredMessage());
}

function showEnding(override) {
  const msg = override ?? getEndingMessage(state.ending, state);
  $('#end-title').textContent = msg.title;
  $('#end-body').textContent = msg.body.replace(/\n/g, ' ');
  $('#end-card').className = `end-card tone-${msg.tone}`;
  showScreen('end');
}

function renderHistory() {
  const tbody = $('#history-body');
  tbody.innerHTML = state.history
    .map(
      (r) => `
    <tr>
      <td>${r.year}</td>
      <td>${formatNum(r.population)}</td>
      <td>${formatNum(r.grain)}</td>
      <td>${formatNum(r.acres)}</td>
      <td>${r.yieldPerAcre}</td>
      <td>${formatNum(r.ratsAte)}</td>
      <td>${r.starved}</td>
      <td>${r.immigrants}</td>
      <td>${r.plague ? '☠️' : '—'}</td>
    </tr>`,
    )
    .join('');
}

function updateChart() {
  const ctx = $('#history-chart');
  const labels = state.history.map((r) => `Rok ${r.year}`);
  const pop = state.history.map((r) => r.population);
  const grain = state.history.map((r) => r.grain);
  const acres = state.history.map((r) => r.acres);

  if (chart) chart.destroy();

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Populacja',
          data: pop,
          borderColor: '#c9a227',
          backgroundColor: 'rgba(201, 162, 39, 0.1)',
          tension: 0.3,
          yAxisID: 'y',
        },
        {
          label: 'Ziarno (bushele)',
          data: grain,
          borderColor: '#8b6914',
          backgroundColor: 'rgba(139, 105, 20, 0.1)',
          tension: 0.3,
          yAxisID: 'y1',
        },
        {
          label: 'Akry',
          data: acres,
          borderColor: '#5a7a4a',
          backgroundColor: 'rgba(90, 122, 74, 0.1)',
          tension: 0.3,
          yAxisID: 'y1',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: '#e8dcc8', font: { family: 'Source Serif 4' } } },
      },
      scales: {
        x: { ticks: { color: '#a89880' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        y: {
          type: 'linear',
          position: 'left',
          title: { display: true, text: 'Populacja', color: '#a89880' },
          ticks: { color: '#a89880' },
          grid: { color: 'rgba(255,255,255,0.06)' },
        },
        y1: {
          type: 'linear',
          position: 'right',
          title: { display: true, text: 'Ziarno / Akry', color: '#a89880' },
          ticks: { color: '#a89880' },
          grid: { drawOnChartArea: false },
        },
      },
    },
  });
}

function startGame() {
  state = createInitialState();
  showScreen('game');
  beginYear(state);
  renderStats();
  renderReport();
  if (state.phase === 'final_report') {
    showFinalReportButton();
  } else {
    renderDecision();
  }
  renderHistory();
  updateChart();
}

// Event listeners
$('#btn-start').addEventListener('click', startGame);
$('#btn-restart').addEventListener('click', () => {
  showScreen('intro');
});

$('#btn-skip-buy').addEventListener('click', () => {
  if (state.phase === 'buy') handleDecision(0);
});

$('#btn-go-sell').addEventListener('click', () => {
  if (state.phase === 'buy') {
    state.phase = 'sell';
    renderDecision();
  }
});
