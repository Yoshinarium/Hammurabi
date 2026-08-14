(function () {
  'use strict';

  if (!window.HammurabiGame) {
    document.addEventListener('DOMContentLoaded', function () {
      window.showHammurabiLoadError?.(
        'Nie załadowano pliku js/game.js. Otwórz index.html z folderu hammurabi (plik js/game.js musi być obok).',
      );
    });
    return;
  }

  const {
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
    getMaxPlantableAcres,
    stewardFired,
    getEndingMessage,
    getStewardFiredMessage,
    evaluateEnding,
    TOTAL_YEARS,
  } = window.HammurabiGame;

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
  if (state.phase === 'final_report' || state.gameOver) {
    $('#stat-year').textContent = 'Koniec kadencji';
  } else {
    $('#stat-year').textContent = state.z > 0 ? `${state.z} / ${TOTAL_YEARS}` : '—';
  }
  $('#stat-population').textContent = formatNum(state.p);
  $('#stat-grain').textContent = formatNum(state.s);
  $('#stat-acres').textContent = formatNum(state.a);
}

function renderReport() {
  const record = state.history[state.history.length - 1];

  if (state.phase === 'final_report') {
    const lines = [
      '<strong>Koniec 10-letniej kadencji</strong>',
      'Minęło 10 lat twoich rządów nad Sumerią. Hammurabi składa ostatni raport:',
      `W ostatnim roku ${record.starved} ludzi zmarło z głodu, a ${record.immigrants} przybyło do miasta.`,
    ];
    if (state.plagueThisYear) {
      lines.push('<span class="event-bad">Straszliwa zaraza! Połowa ludności zginęła.</span>');
    }
    lines.push(
      `Populacja: <strong>${formatNum(state.p)}</strong>`,
      `Miasto posiada <strong>${formatNum(state.a)}</strong> akrów.`,
      `Ostatni plon: <strong>${record.yieldPerAcre}</strong> buszli/akr.`,
      `Szczury zjadły w ostatnim roku: <strong>${formatNum(record.ratsAte)}</strong> buszli.`,
      `W spichlerzach: <strong>${formatNum(state.s)}</strong> buszli ziarna.`,
      '<em>Za chwilę otrzymasz ocenę swojej kadencji.</em>',
    );
    $('#report-content').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
    return;
  }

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
    `Zeszłoroczny plon (wynik poprzedniego sezonu): <strong>${record.yieldPerAcre}</strong> buszli/akr.`,
    `Szczury zjadły w zeszłym roku: <strong>${formatNum(record.ratsAte)}</strong> buszli.`,
    `W spichlerzach: <strong>${formatNum(state.s)}</strong> buszli ziarna.`,
  );

  if (state.z === 1) {
    lines.push('<em>To kondycja miasta, którą przejąłeś — nie prognoza Twojego plonu.</em>');
  }
  lines.push('<em>Po siewu wylosujesz plon na ten rok: losowo od 1 do 5 busheli/akr.</em>');

  $('#report-content').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
}

const PHASE_LABELS = {
  buy: { step: 1, total: 3, label: 'Kupno ziemi' },
  sell: { step: 1, total: 3, label: 'Sprzedaż ziemi' },
  feed: { step: 2, total: 3, label: 'Wyżywienie ludności' },
  plant: { step: 3, total: 3, label: 'Siew' },
};

function showActionFeedback(message, isError = false) {
  const el = $('#action-feedback');
  el.textContent = message;
  el.hidden = false;
  el.classList.toggle('is-error', isError);
}

function clearActionFeedback() {
  const el = $('#action-feedback');
  el.hidden = true;
  el.classList.remove('is-error');
}

function pulseDecisionPanel() {
  const panel = $('#decision-panel');
  panel.classList.remove('is-updated');
  void panel.offsetWidth;
  panel.classList.add('is-updated');
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderPhaseProgress() {
  const info = PHASE_LABELS[state.phase];
  const el = $('#phase-progress');
  if (!info) {
    el.textContent = '';
    return;
  }
  el.textContent = `Krok ${info.step} z ${info.total} — ${info.label}`;
}

function describeDecisionResult(phase, value) {
  switch (phase) {
    case 'buy':
      if (value === 0) return 'Nie kupiono ziemi. Teraz możesz sprzedać akry albo przejść dalej (0 akrów).';
      return `Kupiono ${formatNum(value)} akrów za ${formatNum(state.landPrice * value)} buszli.`;
    case 'sell':
      if (value === 0) return 'Nie sprzedano ziemi.';
      return `Sprzedano ${formatNum(value)} akrów za ${formatNum(state.landPrice * value)} buszli.`;
    case 'feed':
      return `Przeznaczono ${formatNum(value)} buszli na wyżywienie (${formatNum(Math.floor(value / 20))} osób może jeść do syta).`;
    case 'plant':
      return `Obsiano ${formatNum(value)} akrów (koszt: ${formatNum(Math.floor(value / 2))} buszli).`;
    default:
      return '';
  }
}

function advanceAfterDecision(previousPhase, value) {
  const summary = describeDecisionResult(previousPhase, value);
  const next = PHASE_LABELS[state.phase];

  renderStats();
  renderPhaseProgress();
  renderDecision();
  renderHistory();
  safeUpdateChart();

  if (next) {
    showActionFeedback(`${summary} Następny krok: ${next.label.toLowerCase()}.`);
  } else {
    showActionFeedback(summary);
  }

  pulseDecisionPanel();
}

function renderDecision() {
  const panel = $('#decision-panel');
  const title = $('#decision-title');
  const hint = $('#decision-hint');
  const input = $('#decision-input');
  const form = $('#decision-form');
  const buySellToggle = $('#buysell-toggle');
  const finalBtn = $('#btn-final-eval');

  if (state.phase === 'final_report' || state.z > TOTAL_YEARS || state.gameOver) {
    panel.hidden = true;
    return;
  }

  input.value = '';
  $('#decision-error').hidden = true;
  form.hidden = false;
  if (finalBtn) finalBtn.hidden = true;
  input.removeAttribute('max');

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
      hint.textContent = `Każda osoba potrzebuje 20 buszli rocznie. Masz ${formatNum(state.s)} buszli i ${formatNum(state.p)} poddanych (potrzeba ${formatNum(state.p * 20)} buszli). Zostaw też ziarno na siew!`;
      input.min = '0';
      break;
    case 'plant': {
      buySellToggle.hidden = true;
      title.textContent = 'Siew';
      const maxPlant = getMaxPlantableAcres(state);
      hint.textContent = `1 bushel obsiewa 2 akrów. Masz ${formatNum(state.a)} akrów, ${formatNum(state.s)} buszli i ${formatNum(state.p)} robotników (max ${formatNum(maxPlant)} akrów). Plon wylosujesz: 1–5 busheli/akr (nie to, co w raporcie!). Koszt siewu = połowa akrów w bushelach.`;
      input.min = '0';
      break;
    }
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
  showActionFeedback(msg, true);
  pulseDecisionPanel();
}

function handleDecision(value) {
  if (state.phase === 'final_report' || state.z > TOTAL_YEARS || state.gameOver) return;

  if (isNaN(value)) value = 0;
  const previousPhase = state.phase;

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
      if (value === 0) {
        showError('Nie obsiano żadnych pól — nie będzie plonu! Wpisz liczbę akrów (np. ' + formatNum(getMaxPlantableAcres(state)) + ').');
        return;
      }
      const v = validatePlant(state, value);
      if (!v.valid) {
        if (v.error === 'negative') return stewardEnd();
        if (v.error === 'acres') return showError(`Hammurabi: Zastanów się jeszcze raz. Posiadasz tylko ${formatNum(state.a)} akrów.`);
        if (v.error === 'grain') return showError(`Hammurabi: Zastanów się jeszcze raz. Masz tylko ${formatNum(state.s)} buszli ziarna (siew ${value} akrów wymaga ${formatNum(Math.floor(value / 2))} buszli).`);
        if (v.error === 'workers') return showError(`Masz tylko ${formatNum(state.p)} ludzi — max ${formatNum(getMaxPlantableAcres(state))} akrów do obsiania!`);
        return;
      }
      finishYear(value);
      return;
    }
  }

  $('#decision-error').hidden = true;
  advanceAfterDecision(previousPhase, value);
}

function formatYearEndSummary(result) {
  const lines = [];
  if (result.planted === 0) {
    lines.push('<span class="event-bad">Nie obsiano żadnych pól — brak plonu!</span>');
  } else {
    lines.push(`Obsiano <strong>${formatNum(result.planted)}</strong> akrów (koszt siewu: <strong>${formatNum(result.seedUsed)}</strong> buszli).`);
    lines.push(`Przed żniwami w spichlerzu: <strong>${formatNum(result.grainAfterSeed)}</strong> buszli.`);
    lines.push(`Wylosowano plon: <strong>${result.yieldPerAcre}</strong> busheli/akr (losowo 1–5).`);
    lines.push(`Zebrano: ${result.yieldPerAcre} × ${formatNum(result.planted)} = <strong>${formatNum(result.harvest)}</strong> busheli.`);
    if (result.rats > 0) {
      lines.push(`Szczury zjadły <strong>${formatNum(result.rats)}</strong> buszli ze spichlerza (przed dodaniem plonu).`);
    }
    lines.push(`Rachunek: ${formatNum(result.grainAfterSeed)} − ${formatNum(result.rats)} + ${formatNum(result.harvest)} = <strong>${formatNum(result.grainEnd)}</strong> busheli.`);
  }
  if (result.rats > 0 && result.planted === 0) {
    lines.push(`Szczury zjadły <strong>${formatNum(result.rats)}</strong> buszli ze spichlerza.`);
  }
  if (result.starved > 0) {
    lines.push(`<span class="event-bad">${result.starved} osób zmarło z głodu.</span>`);
  }
  lines.push(`<strong>W spichlerzu na koniec roku: ${formatNum(result.grainEnd)} buszli.</strong>`);
  if (state.z >= TOTAL_YEARS) {
    lines.push('<strong>To był ostatni rok twojej kadencji.</strong> Za chwilę otrzymasz ocenę swoich rządów.');
  } else {
    lines.push(`Przybędzie <strong>${formatNum(result.immigrants)}</strong> imigrantów. W następnym roku ${formatNum(state.p + result.immigrants)} ludzi będzie potrzebowało ok. <strong>${formatNum((state.p + result.immigrants) * 20)}</strong> buszli na jedzenie.`);
  }
  return lines.map((l) => `<p>${l}</p>`).join('');
}

function finishYear(planted) {
  const result = endYear(state, planted);

  // Update history with end-of-year data
  const record = state.history[state.history.length - 1];
  record.yieldPerAcre = result.yieldPerAcre;
  record.ratsAte = result.rats;
  record.grain = result.grainEnd;
  record.population = state.p;
  record.acres = state.a;

  renderStats();
  renderHistory();
  safeUpdateChart();

  if (state.gameOver) {
    showEnding();
    return;
  }

  $('#report-content').innerHTML = `<p><strong>Koniec roku ${state.z} — podsumowanie żniw</strong></p>` +
    formatYearEndSummary(result);

  $('#decision-panel').hidden = true;
  showActionFeedback(`Koniec roku ${state.z}: zebrano ${formatNum(result.harvest)} buszli. W spichlerzu zostało ${formatNum(result.grainEnd)} buszli.`);

  setTimeout(() => {
    beginYear(state);
    if (state.phase === 'final_report' || state.z > TOTAL_YEARS) {
      if (state.phase !== 'final_report') state.phase = 'final_report';
      showCadenceEndingFlow();
    } else if (state.gameOver) {
      showEnding();
    } else {
      renderStats();
      renderReport();
      renderDecision();
      renderHistory();
      safeUpdateChart();
      const foodNeed = state.p * 20;
      showActionFeedback(`Rok ${state.z}: masz ${formatNum(state.s)} buszli. ${formatNum(state.p)} ludzi potrzebuje ${formatNum(foodNeed)} buszli na jedzenie — zostaw też ziarno na siew!`);
    }
  }, 2500);
}

function showCadenceEndingFlow() {
  renderStats();
  renderReport();
  renderHistory();
  safeUpdateChart();
  $('#decision-panel').hidden = true;
  $('#phase-progress').textContent = '';
  showActionFeedback('Minęło 10 lat twoich rządów. Przygotowuję ocenę kadencji...');

  setTimeout(() => {
    state.ending = evaluateEnding(state);
    state.gameOver = true;
    state.phase = 'ended';
    showEnding();
  }, 3000);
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

function safeUpdateChart() {
  try {
    updateChart();
  } catch (err) {
    console.warn('Wykres historii niedostępny:', err);
  }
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
  clearActionFeedback();
  beginYear(state);
  renderStats();
  renderReport();
  if (state.phase === 'final_report' || state.z > TOTAL_YEARS) {
    showCadenceEndingFlow();
  } else {
    renderDecision();
    showActionFeedback('Rok się rozpoczął. Najpierw zdecyduj o kupnie lub sprzedaży ziemi.');
  }
  renderHistory();
  safeUpdateChart();
}

  function attachListeners() {
    const btnStart = document.getElementById('btn-start');
    if (!btnStart) {
      window.showHammurabiLoadError?.('Nie znaleziono przycisku startu gry.');
      return;
    }

    btnStart.addEventListener('click', startGame);
    window.__hammurabiStart = startGame;

    document.getElementById('btn-restart')?.addEventListener('click', () => {
      showScreen('intro');
    });

    document.getElementById('btn-skip-buy')?.addEventListener('click', () => {
      if (state.phase === 'buy' && state.z <= TOTAL_YEARS) handleDecision(0);
    });

    document.getElementById('btn-go-sell')?.addEventListener('click', () => {
      if (state.phase === 'buy' && state.z <= TOTAL_YEARS) {
        state.phase = 'sell';
        renderDecision();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachListeners);
  } else {
    attachListeners();
  }
})();