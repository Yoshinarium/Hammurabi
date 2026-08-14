/**
 * Hammurabi — faithful port of David Ahl's BASIC version
 * (BASIC Computer Games, 1978)
 *
 * Uses integer math (Math.floor) to match INT() in original BASIC.
 */

const INT = Math.floor;
const RND = () => Math.random();

/** Number of playable decision years (original BASIC: Z=1..10, then evaluation at Z=11) */
const TOTAL_YEARS = 10;

/** @typedef {'intro'|'report'|'buy'|'sell'|'feed'|'plant'|'final_report'|'ended'} GamePhase */

/**
 * @typedef {Object} GameState
 * @property {number} z   - year (1-11 ends game)
 * @property {number} p   - population
 * @property {number} s   - grain in store
 * @property {number} h   - harvest bushels
 * @property {number} e   - grain eaten by rats
 * @property {number} y   - yield per acre (report) or land price (planning)
 * @property {number} a   - acres owned
 * @property {number} i   - immigrants (next year)
 * @property {number} d   - deaths from starvation (reported next year)
 * @property {number} d1  - total deaths
 * @property {number} p1  - average starvation percent per year
 * @property {number} q   - plague flag / temp
 * @property {number} landPrice - current land price (17-26)
 * @property {GamePhase} phase
 * @property {boolean} plagueThisYear
 * @property {boolean} gameOver
 * @property {string|null} ending - ending key
 * @property {YearRecord[]} history
 */

/**
 * @typedef {Object} YearRecord
 * @property {number} year
 * @property {number} population
 * @property {number} grain
 * @property {number} acres
 * @property {number} yieldPerAcre
 * @property {number} ratsAte
 * @property {number} starved
 * @property {number} immigrants
 * @property {boolean} plague
 * @property {number} landPrice
 * @property {number} fed
 * @property {number} planted
 */

/** Random integer 1-5 (GOSUB 800) */
function random1to5() {
  return INT(RND() * 5) + 1;
}

/** Create initial game state matching lines 95-110 of original BASIC */
function createInitialState() {
  const h = 3000;
  const s = 2800;
  return {
    z: 0,
    p: 95,
    s,
    h,
    e: h - s,
    y: 3,
    a: INT(h / 3),
    i: 5,
    d: 0,
    d1: 0,
    p1: 0,
    q: 1,
    landPrice: 0,
    phase: 'intro',
    plagueThisYear: false,
    gameOver: false,
    ending: null,
    history: [],
  };
}

/** Start year — advance to report phase */
function beginYear(state) {
  state.z += 1;
  state.phase = 'report';
  state.plagueThisYear = false;

  // Line 218: add immigrants from previous year
  state.p += state.i;

  // Lines 227-229: plague check (Q from end of previous year)
  if (state.q <= 0) {
    state.p = INT(state.p / 2);
    state.plagueThisYear = true;
  }

  // Record history snapshot at start of year report
  state.history.push({
    year: state.z,
    population: state.p,
    grain: state.s,
    acres: state.a,
    yieldPerAcre: state.y,
    ratsAte: state.e,
    starved: state.d,
    immigrants: state.i,
    plague: state.plagueThisYear,
    landPrice: 0,
    fed: 0,
    planted: 0,
  });

  // Line 270: IF Z=11 THEN 860 — no more decisions after 10 years
  if (state.z > TOTAL_YEARS) {
    state.phase = 'final_report';
    return;
  }

  // Line 310: land price 17-26
  const c = INT(10 * RND());
  state.landPrice = c + 17;
  state.y = state.landPrice; // Y reused for price during planning
  state.history[state.history.length - 1].landPrice = state.landPrice;

  state.phase = 'buy';
  // D (starved) is NOT reset here — GOTO 215 skips line 210 in original BASIC
}

/** Validate buy acres input */
function validateBuy(state, q) {
  if (q < 0) return { valid: false, error: 'negative' };
  if (state.landPrice * q > state.s) return { valid: false, error: 'grain' };
  return { valid: true };
}

/** Apply land purchase */
function applyBuy(state, q) {
  if (q === 0) {
    state.phase = 'sell';
    return;
  }
  state.a += q;
  state.s -= state.landPrice * q;
  state.phase = 'feed';
}

/** Validate sell acres input */
function validateSell(state, q) {
  if (q < 0) return { valid: false, error: 'negative' };
  if (q >= state.a) return { valid: false, error: 'acres' };
  return { valid: true };
}

/** Apply land sale */
function applySell(state, q) {
  state.a -= q;
  state.s += state.landPrice * q;
  state.phase = 'feed';
}

/** Validate feed grain input */
function validateFeed(state, q) {
  if (q < 0) return { valid: false, error: 'negative' };
  if (q > state.s) return { valid: false, error: 'grain' };
  return { valid: true };
}

/** Apply feeding — stores Q for end-of-year calc */
function applyFeed(state, q) {
  state.s -= q;
  state._fedThisYear = q;
  state.history[state.history.length - 1].fed = q;
  state.phase = 'plant';
}

/** Max acres plantable: 10 per person (original BASIC: D must be <= 10*P) */
function getMaxPlantableAcres(state) {
  return Math.min(state.a, 10 * state.p);
}

/** Validate plant acres input */
function validatePlant(state, d) {
  if (d < 0) return { valid: false, error: 'negative' };
  if (d > state.a) return { valid: false, error: 'acres' };
  if (INT(d / 2) > state.s) return { valid: false, error: 'grain' };
  if (d > 10 * state.p) return { valid: false, error: 'workers' };
  return { valid: true };
}

/** End-of-year simulation after planting decision (lines 510-555) */
function endYear(state, d) {
  const fed = state._fedThisYear ?? 0;
  state.history[state.history.length - 1].planted = d;

  const seedUsed = d > 0 ? INT(d / 2) : 0;

  // Line 510: deduct seed (1 bushel seeds 2 acres)
  if (d > 0) {
    state.s -= seedUsed;
  }

  const grainAfterSeed = state.s;

  // Lines 511-515: harvest
  let c = random1to5();
  state.y = c;
  state.h = d * c;
  state.e = 0;

  // Lines 521-525: rats (60% chance — when C is odd)
  c = random1to5();
  if (INT(c / 2) !== c / 2) {
    // C is odd — rats!
    state.e = INT(state.s / c);
  }

  // Line 530: update store
  state.s = state.s - state.e + state.h;

  // Lines 531-533: immigrants for next year
  c = random1to5();
  state.i = INT((c * (20 * state.a + state.s)) / state.p / 100 + 1);

  // Lines 539-542: starvation & plague setup
  const fedPeople = INT(fed / 20);
  state.q = INT(10 * (2 * RND() - 0.3));

  const result = {
    planted: d,
    seedUsed,
    grainAfterSeed,
    harvest: state.h,
    yieldPerAcre: state.y,
    rats: state.e,
    grainEnd: state.s,
    immigrants: state.i,
    fed,
    starved: 0,
    impeached: false,
  };

  // Line 550: everyone fed?
  if (state.p < fedPeople) {
    state.d = 0;
    state.phase = 'report';
    return result;
  }

  // Lines 551-555: starvation deaths
  const deaths = state.p - fedPeople;
  state.d = deaths;
  result.starved = deaths;

  if (deaths > 0.45 * state.p) {
    state.phase = 'ended';
    state.ending = 'impeached';
    state.gameOver = true;
    state.p1 = 34;
    result.impeached = true;
    return result;
  }

  state.p1 = ((state.z - 1) * state.p1 + (deaths * 100) / state.p) / state.z;
  state.p = fedPeople;
  state.d1 += deaths;

  return result;
}

/** Evaluate 10-year performance (lines 860-975) */
function evaluateEnding(state) {
  const l = state.a / state.p;

  if (state.p1 > 33 || l < 7) return 'fink';
  if (state.p1 > 10 || l < 9) return 'hated';
  if (state.p1 > 3 || l < 10) return 'mediocre';
  return 'fantastic';
}

/** Polish ending messages */
function getEndingMessage(ending, state) {
  const l = (state.a / state.p).toFixed(1);
  const assassins = INT(state.p * 0.8 * RND());

  const header = `W ciągu twojej 10-letniej kadencji średnio ${state.p1.toFixed(1)}% ludności rocznie umierało z głodu, łącznie ${state.d1} osób.\nZaczynałeś z 10 akrów na osobę, a kończysz z ${l} akrów na osobę.`;

  switch (ending) {
    case 'impeached':
      return {
        title: 'Impeachment!',
        body: `${state.d} ludzi zginęło z głodu w jednym roku!\nZ powodu skrajnie złego zarządzania zostałeś odwołany ze stanowiska i ogłoszony narodowym fnukiem!`,
        tone: 'bad',
      };
    case 'fink':
      return {
        title: 'Narodowy fnuk',
        body: `${header}\n\nZ powodu skrajnie złego zarządzania zostałeś odwołany ze stanowiska i ogłoszony narodowym fnukiem!`,
        tone: 'bad',
      };
    case 'hated':
      return {
        title: 'Nielubiany władca',
        body: `${header}\n\nTwoje despotyczne rządy przypominają Nerona i Iwana Groźnego. Ocalała ludność uważa cię za niemiłego władcę i szczerze cię nienawidzi!`,
        tone: 'bad',
      };
    case 'mediocre':
      return {
        title: 'Przeciętna kadencja',
        body: `${header}\n\nTwoje rządy mogłyby być nieco lepsze, ale naprawdę nie były takie złe. ${assassins} osób chętnie widziałoby twój zgon, lecz każdy ma swoje drobne problemy.`,
        tone: 'neutral',
      };
    case 'fantastic':
      return {
        title: 'Fantastyczne rządy!',
        body: `${header}\n\nFantastyczne wyniki! Karol Wielki, Disraeli i Jefferson razem nie zrobiliby tego lepiej!`,
        tone: 'good',
      };
    default:
      return { title: 'Koniec gry', body: header, tone: 'neutral' };
  }
}

/** Negative input — steward fired (line 850) */
function stewardFired(state) {
  state.phase = 'ended';
  state.ending = 'steward';
  state.gameOver = true;
}

function getStewardFiredMessage() {
  return {
    title: 'Nowy zarządca',
    body: 'Hammurabi: Nie mogę spełnić twojego życzenia.\nZnajdź sobie innego zarządcę!',
    tone: 'bad',
  };
}

window.HammurabiGame = {
  TOTAL_YEARS,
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
};
