(() => {
  'use strict';

  const STORAGE_KEY = 'forexTrades';
  const CHECKLIST_KEY = 'apexChecklist';
  const STRATEGIES_KEY = 'bigdanfxStrategies';
  const THEME_KEY = 'bigdanfxTheme';
  const ECONOMIC_WIDGET_URL = 'https://s3.tradingview.com/external-embedding/embed-widget-events.js';
  const DEFAULT_CHECKLIST = [
    ['Higher-timeframe trend', 'Direction and market structure are clear.'],
    ['Key level marked', 'Price is at a planned area, not a random entry.'],
    ['Confluence confirmed', 'The setup has more than one valid reason.'],
    ['Risk calculated', 'Position size respects my maximum risk limit.'],
    ['News checked', 'No unplanned high-impact event is imminent.'],
    ['Emotionally neutral', 'No fear, greed, or revenge is driving this trade.'],
    ['Exit plan written', 'Stop, target, and invalidation are defined.'],
    ['Journal ready', 'I can document the setup and reasoning.'],
    ['Loss accepted', 'I accept the full planned risk without hesitation.']
  ];
  const INSTRUMENT_GROUPS = {
    'Forex majors': ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD'],
    'Forex minors & exotics': ['EURGBP', 'EURJPY', 'EURCHF', 'EURAUD', 'EURCAD', 'EURNZD', 'GBPJPY', 'GBPCHF', 'GBPAUD', 'GBPCAD', 'GBPNZD', 'AUDJPY', 'AUDCAD', 'AUDCHF', 'AUDNZD', 'CADJPY', 'CADCHF', 'CHFJPY', 'NZDJPY', 'NZDCAD', 'NZDCHF', 'USDSGD', 'USDZAR', 'USDMXN', 'USDTRY', 'USDNOK', 'USDSEK'],
    'Metals & crypto': ['XAUUSD', 'XAGUSD', 'XPTUSD', 'XPDUSD', 'BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD'],
    'Volatility indices': ['Volatility 10 Index', 'Volatility 25 Index', 'Volatility 50 Index', 'Volatility 75 Index', 'Volatility 100 Index', 'Volatility 150 Index', 'Volatility 200 Index', 'Volatility 250 Index', 'Volatility 10 (1s) Index', 'Volatility 15 (1s) Index', 'Volatility 25 (1s) Index', 'Volatility 30 (1s) Index', 'Volatility 50 (1s) Index', 'Volatility 75 (1s) Index', 'Volatility 90 (1s) Index', 'Volatility 100 (1s) Index', 'Volatility 150 (1s) Index', 'Volatility 200 (1s) Index', 'Volatility 250 (1s) Index'],
    'Boom & Crash indices': ['Boom 300 Index', 'Boom 500 Index', 'Boom 600 Index', 'Boom 900 Index', 'Boom 1000 Index', 'Crash 300 Index', 'Crash 500 Index', 'Crash 600 Index', 'Crash 900 Index', 'Crash 1000 Index'],
    'Jump indices': ['Jump 10 Index', 'Jump 25 Index', 'Jump 50 Index', 'Jump 75 Index', 'Jump 100 Index'],
    'Step & Range Break': ['Step 100 Index', 'Step 200 Index', 'Step 300 Index', 'Step 400 Index', 'Step 500 Index', 'Range Break 100 Index', 'Range Break 200 Index'],
    'DEX & directional indices': ['DEX 600 UP Index', 'DEX 600 DOWN Index', 'DEX 900 UP Index', 'DEX 900 DOWN Index', 'DEX 1500 UP Index', 'DEX 1500 DOWN Index', 'Drift Switch 10 Index', 'Drift Switch 20 Index', 'Drift Switch 30 Index', 'Bull Market Index', 'Bear Market Index']
  };
  const $ = (id) => document.getElementById(id);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  let trades = loadTrades();
  let checklistRules = loadChecklistRules();
  let strategies = loadStrategies();
  let charts = {};
  let calendarDate = new Date();
  let editingScreenshot = null;
  let confirmCallback = null;
  let toastTimer;
  let economicRequest = 0;

  function normalizeTrade(raw) {
    return {
      id: raw.id ?? Date.now() + Math.random(),
      date: String(raw.date || ''),
      pair: String(raw.pair || ''),
      session: String(raw.session || ''),
      direction: raw.direction === 'Short' ? 'Short' : 'Long',
      lots: Number(raw.lots) || 0,
      entry: Number(raw.entry) || 0,
      exit: Number(raw.exit) || 0,
      sl: raw.sl === null || raw.sl === '' || raw.sl === undefined ? null : Number(raw.sl),
      tp: raw.tp === null || raw.tp === '' || raw.tp === undefined ? null : Number(raw.tp),
      pnl: Number(raw.pnl) || 0,
      strategy: String(raw.strategy || ''),
      timeframe: String(raw.timeframe || ''),
      entryModel: ['Confirmation', 'Aggressive'].includes(raw.entryModel) ? raw.entryModel : '',
      mistake: String(raw.mistake || ''),
      mood: String(raw.mood || ''),
      confidence: Number(raw.confidence) || 5,
      setup: String(raw.setup || ''),
      lessons: String(raw.lessons || ''),
      screenshot: typeof raw.screenshot === 'string' ? raw.screenshot : null
    };
  }

  function loadTrades() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.map(normalizeTrade).filter(t => t.date && t.pair) : [];
    } catch (error) {
      console.warn('Journal data could not be read.', error);
      return [];
    }
  }

  function saveTrades() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
      updateDataStats();
      return true;
    } catch (error) {
      showToast('Storage is full. Export a backup or remove large screenshots.', true);
      return false;
    }
  }

  function loadChecklistRules() {
    const defaults = DEFAULT_CHECKLIST.map(([title, description], index) => ({ id: `default-${index}`, title, description, checked: false }));
    try {
      const stored = localStorage.getItem(CHECKLIST_KEY);
      if (stored === null) return defaults;
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return defaults;
      if (parsed.every(item => typeof item === 'boolean')) return defaults.map((rule, index) => ({ ...rule, checked: Boolean(parsed[index]) }));
      return parsed.filter(item => item && String(item.title || '').trim()).map((item, index) => ({
        id: String(item.id || `rule-${Date.now()}-${index}`),
        title: String(item.title).trim().slice(0, 100),
        description: String(item.description || '').slice(0, 240),
        checked: Boolean(item.checked)
      }));
    } catch (_) { return defaults; }
  }

  function loadStrategies() {
    let saved = [];
    let firstMigration = localStorage.getItem(STRATEGIES_KEY) === null;
    try {
      const parsed = JSON.parse(localStorage.getItem(STRATEGIES_KEY) || '[]');
      if (Array.isArray(parsed)) saved = parsed;
    } catch (_) {}
    const normalized = saved.filter(item => item && String(item.title || '').trim()).map((item, index) => ({
      id: String(item.id || `strategy-${Date.now()}-${index}`),
      title: String(item.title).trim().slice(0, 100),
      description: String(item.description || '').slice(0, 2000)
    }));
    const titles = new Set(normalized.map(item => item.title.toLowerCase()));
    if (firstMigration) trades.map(trade => trade.strategy).filter(Boolean).forEach((title, index) => {
      if (titles.has(title.toLowerCase())) return;
      normalized.push({ id: `legacy-${Date.now()}-${index}`, title, description: 'Added from your existing trade history.' });
      titles.add(title.toLowerCase());
    });
    return normalized;
  }

  function savePreferences() {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklistRules));
      localStorage.setItem(STRATEGIES_KEY, JSON.stringify(strategies));
      return true;
    } catch (_) {
      showToast('Your preferences could not be saved because browser storage is full.', true);
      return false;
    }
  }

  function populateInstruments() {
    const select = $('trade-pair');
    select.innerHTML = '<option value="">Select instrument</option>';
    Object.entries(INSTRUMENT_GROUPS).forEach(([group, instruments]) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group;
      instruments.forEach(instrument => {
        const option = document.createElement('option');
        option.value = instrument;
        option.textContent = instrument;
        optgroup.appendChild(option);
      });
      select.appendChild(optgroup);
    });
    const custom = document.createElement('option');
    custom.value = '__custom';
    custom.textContent = 'Custom broker instrument…';
    select.appendChild(custom);
  }

  function populateCalculatorInstruments() {
    const select = $('calc-pair');
    Object.entries(INSTRUMENT_GROUPS).forEach(([group, instruments]) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group;
      instruments.forEach(instrument => {
        const option = document.createElement('option');
        option.value = instrument;
        option.textContent = instrument;
        optgroup.appendChild(option);
      });
      select.appendChild(optgroup);
    });
    select.value = 'EURUSD';
  }

  function updateCalculatorPipValue() {
    const pipValues = { EURUSD: 10, GBPUSD: 10, AUDUSD: 10, NZDUSD: 10, USDCHF: 10, USDJPY: 9.1, USDCAD: 7.5, XAUUSD: 1 };
    $('calc-pip-value').value = pipValues[$('calc-pair').value] ?? '';
    calculatePositionSize();
  }

  function syncCustomInstrument() {
    const custom = $('trade-pair').value === '__custom';
    $('custom-instrument-field').hidden = !custom;
    $('trade-custom-pair').required = custom;
    if (!custom) $('trade-custom-pair').value = '';
  }

  function populateStrategySelect(selected = '') {
    const select = $('trade-strategy');
    select.innerHTML = `<option value="">${strategies.length ? 'Select one of your strategies' : 'No strategy added yet'}</option>`;
    strategies.forEach(strategy => {
      const option = document.createElement('option');
      option.value = strategy.title;
      option.textContent = strategy.title;
      select.appendChild(option);
    });
    select.value = selected;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  }

  function refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
  }

  function parseDate(value) {
    return new Date(`${value}T12:00:00`);
  }

  function formatDate(value, long = false) {
    if (!value) return '—';
    return parseDate(value).toLocaleDateString('en-US', long
      ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function money(value, sign = false) {
    const number = Number(value) || 0;
    const formatted = Math.abs(number).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    return `${number < 0 ? '−' : sign && number > 0 ? '+' : ''}${formatted}`;
  }

  function setValueClass(element, value) {
    element.classList.remove('positive', 'negative');
    if (value > 0) element.classList.add('positive');
    if (value < 0) element.classList.add('negative');
  }

  function sortedTrades() {
    return [...trades].sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  }

  function rMultiple(trade) {
    if (trade.sl === null || !trade.entry || !trade.sl) return null;
    const risk = Math.abs(trade.entry - trade.sl);
    if (!risk) return null;
    const movement = trade.direction === 'Long' ? trade.exit - trade.entry : trade.entry - trade.exit;
    return movement / risk;
  }

  function rLabel(trade) {
    const value = rMultiple(trade);
    return value === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(2)}R`;
  }

  function getMetrics() {
    const wins = trades.filter(t => t.pnl > 0);
    const losses = trades.filter(t => t.pnl < 0);
    const decided = wins.length + losses.length;
    const net = trades.reduce((sum, t) => sum + t.pnl, 0);
    const grossProfit = wins.reduce((sum, t) => sum + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0));
    let equity = 0, peak = 0, maxDrawdown = 0;
    [...trades].sort((a, b) => a.date.localeCompare(b.date)).forEach(t => {
      equity += t.pnl;
      peak = Math.max(peak, equity);
      maxDrawdown = Math.max(maxDrawdown, peak - equity);
    });
    return {
      wins, losses, decided, net, grossProfit, grossLoss,
      winRate: decided ? wins.length / decided * 100 : null,
      profitFactor: grossLoss ? grossProfit / grossLoss : grossProfit ? Infinity : null,
      expectancy: trades.length ? net / trades.length : null,
      avgWin: wins.length ? grossProfit / wins.length : null,
      avgLoss: losses.length ? grossLoss / losses.length : null,
      maxDrawdown
    };
  }

  function updateDashboard() {
    const m = getMetrics();
    $('stat-net-pnl').textContent = money(m.net, true);
    setValueClass($('stat-net-pnl'), m.net);
    $('stat-pnl-context').textContent = trades.length ? `${m.wins.length} wins · ${m.losses.length} losses` : 'No closed trades yet';
    $('stat-win-rate').textContent = m.winRate === null ? '—' : `${m.winRate.toFixed(1)}%`;
    $('stat-win-context').textContent = m.decided ? `${m.wins.length} of ${m.decided} decided trades` : 'Wins ÷ decided trades';
    $('stat-profit-factor').textContent = m.profitFactor === null ? '—' : m.profitFactor === Infinity ? '∞' : m.profitFactor.toFixed(2);
    $('stat-expectancy').textContent = m.expectancy === null ? '—' : money(m.expectancy, true);
    setValueClass($('stat-expectancy'), m.expectancy || 0);
    $('stat-total-trades').textContent = trades.length;
    $('stat-avg-win').textContent = m.avgWin === null ? '—' : money(m.avgWin, true);
    $('stat-avg-loss').textContent = m.avgLoss === null ? '—' : `−${money(m.avgLoss)}`;
    $('stat-drawdown').textContent = trades.length ? `−${money(m.maxDrawdown)}` : '—';
    $('nav-trade-count').textContent = trades.length;
    renderRecentTrades();
    renderEquityChart();
    updateProcessScore();
    updateDataStats();
  }

  function tradeRow(trade, journal = false) {
    const pnlClass = trade.pnl > 0 ? 'positive' : trade.pnl < 0 ? 'negative' : '';
    return `<tr>
      <td>${escapeHTML(formatDate(trade.date))}</td>
      <td class="market-cell"><strong>${escapeHTML(trade.pair)}</strong><small>${escapeHTML(trade.timeframe || trade.session)}</small></td>
      <td><span class="side-badge ${trade.direction.toLowerCase()}">${escapeHTML(trade.direction)}</span></td>
      ${journal ? `<td>${escapeHTML(trade.session)}</td>` : ''}
      <td>${trade.strategy ? `<span class="strategy-badge">${escapeHTML(trade.strategy)}</span>` : '<span class="muted">—</span>'}</td>
      ${journal ? '' : `<td class="number">${trade.lots}</td>`}
      <td class="number">${rLabel(trade)}</td>
      <td class="number ${pnlClass}"><strong>${money(trade.pnl, true)}</strong></td>
      <td><div class="row-actions"><button data-action="view-trade" data-id="${escapeHTML(trade.id)}" aria-label="View ${escapeHTML(trade.pair)} trade" title="View trade"><i data-lucide="eye"></i></button><button data-action="edit-trade" data-id="${escapeHTML(trade.id)}" aria-label="Edit ${escapeHTML(trade.pair)} trade" title="Edit trade"><i data-lucide="pencil"></i></button></div></td>
    </tr>`;
  }

  function renderRecentTrades() {
    const recent = sortedTrades().slice(0, 6);
    $('recent-trades-table').innerHTML = recent.map(t => tradeRow(t)).join('');
    $('recent-empty').hidden = trades.length > 0;
    $('recent-empty').previousElementSibling.hidden = trades.length === 0;
    refreshIcons();
  }

  function chartBase() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 200 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: css('--raised'),
          titleColor: css('--text'),
          bodyColor: css('--text'),
          borderColor: css('--line'),
          borderWidth: 1,
          padding: 12,
          displayColors: false
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: css('--muted'), maxRotation: 0, autoSkip: true, maxTicksLimit: 7 }, border: { color: css('--line') } },
        y: { grid: { color: 'rgba(155,155,150,0.10)' }, ticks: { color: css('--muted'), callback: value => `$${value}` }, border: { display: false } }
      }
    };
  }

  function destroyChart(name) {
    if (charts[name]) charts[name].destroy();
    charts[name] = null;
  }

  function renderEquityChart() {
    destroyChart('equity');
    const range = $('equity-range').value;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    if (range !== 'all') cutoff.setDate(cutoff.getDate() - Number(range));
    const filtered = [...trades].filter(t => range === 'all' || parseDate(t.date) >= cutoff).sort((a, b) => a.date.localeCompare(b.date));
    $('equity-empty').hidden = filtered.length > 0;
    if (!filtered.length || !window.Chart) return;
    let cumulative = 0;
    const values = filtered.map(t => ({ date: t.date, value: cumulative += t.pnl }));
    const ctx = $('equity-chart').getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, 'rgba(0,217,163,0.22)');
    gradient.addColorStop(1, 'rgba(0,217,163,0)');
    charts.equity = new Chart(ctx, {
      type: 'line',
      data: { labels: values.map(v => formatDate(v.date)), datasets: [{ data: values.map(v => v.value), borderColor: '#00d9a3', backgroundColor: gradient, fill: true, tension: 0.32, pointRadius: values.length > 30 ? 0 : 3, pointHoverRadius: 5, pointBackgroundColor: css('--surface'), pointBorderColor: css('--accent'), borderWidth: 2 }] },
      options: chartBase()
    });
  }

  function updateProcessScore() {
    const total = trades.length;
    const percent = count => total ? Math.round(count / total * 100) : 0;
    const setup = percent(trades.filter(t => t.setup.trim()).length);
    const strategy = percent(trades.filter(t => t.strategy).length);
    const risk = percent(trades.filter(t => t.sl !== null && t.tp !== null).length);
    const losses = trades.filter(t => t.pnl < 0);
    const lessons = total ? (losses.length ? Math.round(losses.filter(t => t.lessons.trim()).length / losses.length * 100) : 100) : 0;
    const score = Math.round(setup * 0.25 + strategy * 0.2 + risk * 0.25 + lessons * 0.3);
    $('quality-setup').textContent = `${setup}%`;
    $('quality-strategy').textContent = `${strategy}%`;
    $('quality-risk').textContent = `${risk}%`;
    $('quality-lessons').textContent = losses.length ? `${lessons}%` : total ? 'No losses' : '0%';
    $('process-score').textContent = score;
    $('score-ring').style.setProperty('--score', `${score * 3.6}deg`);
    $('process-message').textContent = !total ? 'Complete trades with context to strengthen your review process.' : score >= 85 ? 'Excellent documentation. Your reviews have the context needed to find patterns.' : score >= 60 ? 'Good foundation. Add missing risk levels and lessons to deepen your reviews.' : 'Your outcomes are recorded. Now capture the reasoning behind each decision.';
  }

  function populateFilters() {
    ['pair', 'strategy'].forEach(type => {
      const select = $(`filter-${type}`);
      const current = select.value;
      const values = [...new Set(trades.map(t => t[type]).filter(Boolean))].sort();
      const first = select.querySelector('option');
      select.innerHTML = '';
      select.appendChild(first);
      values.forEach(value => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
      });
      select.value = values.includes(current) ? current : '';
    });
  }

  function filteredTrades() {
    const pair = $('filter-pair').value;
    const result = $('filter-result').value;
    const strategy = $('filter-strategy').value;
    const from = $('filter-from').value;
    const to = $('filter-to').value;
    const query = $('global-search').value.trim().toLowerCase();
    return sortedTrades().filter(t => {
      if (pair && t.pair !== pair) return false;
      if (strategy && t.strategy !== strategy) return false;
      if (result === 'win' && t.pnl <= 0) return false;
      if (result === 'loss' && t.pnl >= 0) return false;
      if (result === 'breakeven' && t.pnl !== 0) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      if (query && ![t.pair, t.strategy, t.entryModel, t.mistake, t.session, t.mood, t.setup, t.lessons, t.direction].join(' ').toLowerCase().includes(query)) return false;
      return true;
    });
  }

  function renderJournal() {
    populateFilters();
    const filtered = filteredTrades();
    $('journal-trades-table').innerHTML = filtered.map(t => tradeRow(t, true)).join('');
    $('journal-empty').hidden = filtered.length > 0;
    $('journal-empty').previousElementSibling.hidden = filtered.length === 0;
    const net = filtered.reduce((sum, t) => sum + t.pnl, 0);
    $('journal-summary').textContent = trades.length ? `${filtered.length} of ${trades.length} trades · ${money(net, true)} shown` : 'Every trade tells you something.';
    refreshIcons();
  }

  function resetFilters() {
    ['filter-pair', 'filter-result', 'filter-strategy', 'filter-from', 'filter-to'].forEach(id => $(id).value = '');
    $('global-search').value = '';
    renderJournal();
  }

  function groupedPerformance(key, includeUntagged = false) {
    const groups = {};
    trades.forEach(t => {
      const name = t[key] || (includeUntagged ? 'Untagged' : '');
      if (!name) return;
      if (!groups[name]) groups[name] = { pnl: 0, count: 0, wins: 0 };
      groups[name].pnl += t.pnl;
      groups[name].count++;
      if (t.pnl > 0) groups[name].wins++;
    });
    return groups;
  }

  function renderBarChart(name, elementId, emptyId, data, horizontal = false) {
    destroyChart(name);
    const labels = Object.keys(data);
    $(emptyId).hidden = labels.length > 0;
    if (!labels.length || !window.Chart) return;
    const values = labels.map(label => data[label].pnl);
    const options = chartBase();
    options.indexAxis = horizontal ? 'y' : 'x';
    if (horizontal) {
      options.scales.x.grid = { color: 'rgba(155,155,150,0.10)' };
      options.scales.x.ticks.callback = value => `$${value}`;
      options.scales.y.grid = { display: false };
      delete options.scales.y.ticks.callback;
    }
    options.plugins.tooltip.callbacks = { label: context => `${money(context.raw, true)} · ${data[labels[context.dataIndex]].count} trades` };
    charts[name] = new Chart($(elementId).getContext('2d'), {
      type: 'bar',
      data: { labels, datasets: [{ data: values, backgroundColor: values.map(v => v >= 0 ? 'rgba(0,217,163,0.72)' : 'rgba(255,133,98,0.72)'), hoverBackgroundColor: values.map(v => v >= 0 ? '#00d9a3' : '#ff8562'), borderRadius: 4, maxBarThickness: 34 }] },
      options
    });
  }

  function renderAnalytics() {
    const pairs = groupedPerformance('pair');
    const sessions = groupedPerformance('session');
    const strategies = groupedPerformance('strategy', true);
    const entryModels = groupedPerformance('entryModel');
    const mistakes = groupedPerformance('mistake');
    renderBarChart('pair', 'pair-chart', 'pair-empty', pairs);
    renderBarChart('session', 'session-chart', 'session-empty', sessions);
    renderBarChart('strategy', 'strategy-chart', 'strategy-empty', strategies, true);
    renderBarChart('entryModel', 'entry-model-chart', 'entry-model-empty', entryModels);
    renderBarChart('mistake', 'mistake-chart', 'mistake-empty', mistakes, true);
    updatePsychology(pairs, sessions);
    updateReviewInsight(pairs, sessions, strategies);
  }

  function updatePsychology(pairs, sessions) {
    const moods = groupedPerformance('mood');
    const bestMood = Object.entries(moods).sort((a, b) => b[1].pnl - a[1].pnl)[0];
    $('best-mood').textContent = bestMood ? `${bestMood[0]} · ${money(bestMood[1].pnl, true)}` : '—';
    const winConfidence = trades.filter(t => t.pnl > 0);
    const lossConfidence = trades.filter(t => t.pnl < 0);
    $('avg-confidence-win').textContent = winConfidence.length ? `${(winConfidence.reduce((s, t) => s + t.confidence, 0) / winConfidence.length).toFixed(1)} / 10` : '—';
    $('avg-confidence-loss').textContent = lossConfidence.length ? `${(lossConfidence.reduce((s, t) => s + t.confidence, 0) / lossConfidence.length).toFixed(1)} / 10` : '—';
    const days = {};
    trades.forEach(t => {
      const day = parseDate(t.date).toLocaleDateString('en-US', { weekday: 'long' });
      days[day] = (days[day] || 0) + t.pnl;
    });
    const bestDay = Object.entries(days).sort((a, b) => b[1] - a[1])[0];
    $('best-day').textContent = bestDay ? `${bestDay[0]} · ${money(bestDay[1], true)}` : '—';
    const bestSession = Object.entries(sessions).filter(([, d]) => d.count >= 2).sort((a, b) => b[1].pnl / b[1].count - a[1].pnl / a[1].count)[0];
    $('best-session').textContent = bestSession ? `${bestSession[0]} · ${money(bestSession[1].pnl / bestSession[1].count, true)}/trade` : '—';
  }

  function updateReviewInsight(pairs, sessions, strategies) {
    let message = 'Log at least five trades to unlock meaningful patterns.';
    if (trades.length >= 5) {
      const eligiblePairs = Object.entries(pairs).filter(([, d]) => d.count >= 2);
      const worst = eligiblePairs.sort((a, b) => a[1].pnl - b[1].pnl)[0];
      const bestStrategy = Object.entries(strategies).filter(([, d]) => d.count >= 2 && d.pnl > 0).sort((a, b) => b[1].pnl / b[1].count - a[1].pnl / a[1].count)[0];
      const revenge = trades.filter(t => t.mood === 'Revenge');
      const revengeLoss = revenge.reduce((sum, t) => sum + t.pnl, 0);
      if (revenge.length >= 2 && revengeLoss < 0) message = `Revenge trades cost ${money(revengeLoss)} across ${revenge.length} entries. Add a mandatory cooldown to your checklist.`;
      else if (worst && worst[1].pnl < 0) message = `${worst[0]} is your weakest market at ${money(worst[1].pnl, true)} across ${worst[1].count} trades. Review those setups before your next session.`;
      else if (bestStrategy) message = `${bestStrategy[0]} leads your strategies at ${money(bestStrategy[1].pnl / bestStrategy[1].count, true)} per trade. Study what these winners share.`;
      else message = 'Your sample is growing. Keep tagging strategy, session, and mindset to reveal a reliable edge.';
    }
    $('review-insight').textContent = message;
  }

  function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    $('calendar-month-year').textContent = calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const firstDay = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();
    const today = new Date().toISOString().slice(0, 10);
    let html = '';
    for (let i = 0; i < firstDay; i++) html += '<button class="calendar-day outside" tabindex="-1" aria-hidden="true"></button>';
    let monthNet = 0, monthCount = 0;
    for (let day = 1; day <= days; day++) {
      const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayTrades = trades.filter(t => t.date === date);
      const pnl = dayTrades.reduce((sum, t) => sum + t.pnl, 0);
      monthNet += pnl;
      monthCount += dayTrades.length;
      const state = dayTrades.length ? (pnl >= 0 ? 'profit' : 'loss') : '';
      html += `<button class="calendar-day ${state} ${date === today ? 'today' : ''}" data-date="${date}" ${dayTrades.length ? '' : 'disabled'} aria-label="${formatDate(date, true)}${dayTrades.length ? `, ${dayTrades.length} trades, ${money(pnl, true)}` : ', no trades'}"><span class="day-number">${day}</span>${dayTrades.length ? `<strong class="${pnl >= 0 ? 'positive' : 'negative'}">${money(pnl, true)}</strong><small>${dayTrades.length} trade${dayTrades.length === 1 ? '' : 's'}</small>` : ''}</button>`;
    }
    $('calendar-grid').innerHTML = html;
    $('month-summary').textContent = `${monthCount} trades · ${money(monthNet, true)} this month`;
  }

  function loadEconomicCalendar() {
    const container = $('economic-widget');
    const request = ++economicRequest;
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const currency = $('economic-currency').value;
    $('economic-status').textContent = 'Loading scheduled releases and actuals…';
    container.innerHTML = '<div class="economic-loading"><i data-lucide="loader-circle"></i><span>Connecting to the live economic feed…</span></div>';
    refreshIcons();
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container';
    const target = document.createElement('div');
    target.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;
    script.src = ECONOMIC_WIDGET_URL;
    const config = {
      colorTheme: theme,
      isTransparent: true,
      width: '100%',
      height: 550,
      locale: 'en',
      importanceFilter: $('economic-impact').value
    };
    if (currency) config.currencyFilter = currency;
    script.textContent = JSON.stringify(config);
    script.onload = () => {
      if (request !== economicRequest) return;
      $('economic-status').textContent = `Live TradingView feed · ${currency || 'All currencies'} · Device timezone`;
    };
    script.onerror = () => {
      if (request !== economicRequest) return;
      $('economic-status').textContent = 'The live feed could not be loaded';
      container.innerHTML = '<div class="economic-loading"><span>Check your connection or use “Open full calendar” above.</span></div>';
    };
    widget.append(target, script);
    container.replaceChildren(widget);
  }

  function updateThemeToggle() {
    const light = document.documentElement.dataset.theme === 'light';
    const button = $('theme-toggle');
    button.setAttribute('aria-pressed', String(light));
    button.setAttribute('aria-label', `Switch to ${light ? 'dark' : 'light'} mode`);
    button.title = `Switch to ${light ? 'dark' : 'light'} mode`;
    button.innerHTML = `<i data-lucide="${light ? 'moon' : 'sun'}"></i>`;
    document.querySelector('meta[name="theme-color"]').content = light ? '#f5f4f1' : '#141414';
    refreshIcons();
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    updateThemeToggle();
    if (!$('overview').hidden) renderEquityChart();
    if (!$('analytics').hidden) renderAnalytics();
    loadEconomicCalendar();
  }

  function viewDayTrades(date) {
    const dayTrades = sortedTrades().filter(t => t.date === date);
    if (!dayTrades.length) return;
    const net = dayTrades.reduce((sum, t) => sum + t.pnl, 0);
    $('details-content').innerHTML = `<div class="dialog-header"><div><span class="dialog-kicker">DAILY REVIEW</span><h2>${formatDate(date, true)}</h2></div><button class="icon-button" data-close="details-dialog" aria-label="Close daily review"><i data-lucide="x"></i></button></div><div class="details-grid"><div><span>Trades</span><strong>${dayTrades.length}</strong></div><div><span>Net P&amp;L</span><strong class="${net >= 0 ? 'positive' : 'negative'}">${money(net, true)}</strong></div><div><span>Wins</span><strong>${dayTrades.filter(t => t.pnl > 0).length}</strong></div><div><span>Losses</span><strong>${dayTrades.filter(t => t.pnl < 0).length}</strong></div></div><div class="details-notes">${dayTrades.map(t => `<section><button class="data-action" data-action="view-trade" data-id="${escapeHTML(t.id)}"><span><strong>${escapeHTML(t.pair)} · ${escapeHTML(t.direction)}</strong><small>${escapeHTML(t.strategy || t.session)}</small></span><strong class="${t.pnl >= 0 ? 'positive' : 'negative'}">${money(t.pnl, true)}</strong><i data-lucide="chevron-right"></i></button></section>`).join('')}</div>`;
    $('details-dialog').showModal();
    refreshIcons();
  }

  function openTradeDialog(id = null) {
    const form = $('trade-form');
    form.reset();
    populateStrategySelect();
    $('custom-instrument-field').hidden = true;
    $('trade-custom-pair').required = false;
    $('trade-custom-pair').value = '';
    $('trade-form-error').hidden = true;
    $('trade-id').value = '';
    $('trade-date').value = new Date().toISOString().slice(0, 10);
    $('confidence-value').textContent = '5 / 10';
    $('screenshot-preview').hidden = true;
    $('screenshot-preview').innerHTML = '';
    editingScreenshot = null;
    if (id !== null) {
      const trade = trades.find(t => String(t.id) === String(id));
      if (!trade) return;
      $('trade-dialog-kicker').textContent = 'EDIT ENTRY';
      $('trade-dialog-title').textContent = `Edit ${trade.pair}`;
      $('save-trade-button').lastChild.textContent = 'Update trade';
      Object.keys(trade).forEach(key => {
        const field = $(`trade-${key}`);
        if (field && key !== 'screenshot') field.value = trade[key] ?? '';
      });
      const knownInstruments = Object.values(INSTRUMENT_GROUPS).flat();
      if (!knownInstruments.includes(trade.pair)) {
        $('trade-pair').value = '__custom';
        $('trade-custom-pair').value = trade.pair;
        $('custom-instrument-field').hidden = false;
        $('trade-custom-pair').required = true;
      }
      populateStrategySelect(trade.strategy);
      $('trade-entry-model').value = trade.entryModel;
      $('trade-mistake').value = trade.mistake;
      $('trade-id').value = trade.id;
      $('confidence-value').textContent = `${trade.confidence} / 10`;
      editingScreenshot = trade.screenshot;
      if (editingScreenshot) showScreenshotPreview(editingScreenshot);
    } else {
      $('trade-dialog-kicker').textContent = 'NEW ENTRY';
      $('trade-dialog-title').textContent = 'Log a trade';
      $('save-trade-button').lastChild.textContent = 'Save trade';
    }
    $('trade-dialog').showModal();
    refreshIcons();
  }

  function showScreenshotPreview(source) {
    $('screenshot-preview').innerHTML = `<img src="${source}" alt="Trade chart preview"><button type="button" id="remove-screenshot">Remove screenshot</button>`;
    $('screenshot-preview').hidden = false;
    $('remove-screenshot').addEventListener('click', () => {
      editingScreenshot = null;
      $('trade-screenshot').value = '';
      $('screenshot-preview').hidden = true;
    });
  }

  function processImage(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('Please choose an image smaller than 12 MB.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('The image could not be opened.'));
        image.onload = () => {
          const maxWidth = 1400;
          const scale = Math.min(1, maxWidth / image.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleTradeSubmit(event) {
    event.preventDefault();
    const form = $('trade-form');
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const button = $('save-trade-button');
    button.disabled = true;
    $('trade-form-error').hidden = true;
    try {
      const file = $('trade-screenshot').files[0];
      if (file) editingScreenshot = await processImage(file);
      const editingId = $('trade-id').value;
      const existingTrade = trades.find(t => String(t.id) === editingId);
      const id = existingTrade ? existingTrade.id : Date.now();
      const trade = normalizeTrade({
        id,
        date: $('trade-date').value,
        pair: $('trade-pair').value === '__custom' ? $('trade-custom-pair').value.trim() : $('trade-pair').value,
        session: $('trade-session').value,
        direction: $('trade-direction').value,
        lots: $('trade-lots').value,
        entry: $('trade-entry').value,
        exit: $('trade-exit').value,
        sl: $('trade-sl').value,
        tp: $('trade-tp').value,
        pnl: $('trade-pnl').value,
        strategy: $('trade-strategy').value,
        timeframe: $('trade-timeframe').value,
        entryModel: $('trade-entry-model').value,
        mistake: $('trade-mistake').value,
        mood: $('trade-mood').value,
        confidence: $('trade-confidence').value,
        setup: $('trade-setup').value.trim(),
        lessons: $('trade-lessons').value.trim(),
        screenshot: editingScreenshot
      });
      const previous = trades;
      const exists = trades.some(t => String(t.id) === String(id));
      trades = exists ? trades.map(t => String(t.id) === String(id) ? trade : t) : [...trades, trade];
      if (!saveTrades()) {
        trades = previous;
        throw new Error('This trade could not be saved because browser storage is full. Try a smaller screenshot or export a backup first.');
      }
      $('trade-dialog').close();
      refreshAll();
      showToast(exists ? 'Trade updated successfully.' : 'Trade saved to your journal.');
    } catch (error) {
      $('trade-form-error').textContent = error.message;
      $('trade-form-error').hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  function viewTrade(id) {
    const trade = trades.find(t => String(t.id) === String(id));
    if (!trade) return;
    $('details-content').innerHTML = `<div class="details-hero"><div><span class="side-badge ${trade.direction.toLowerCase()}">${escapeHTML(trade.direction)}</span><h2>${escapeHTML(trade.pair)}</h2><p>${escapeHTML(formatDate(trade.date, true))} · ${escapeHTML(trade.session)} session</p></div><div class="details-pnl"><strong class="${trade.pnl >= 0 ? 'positive' : 'negative'}">${money(trade.pnl, true)}</strong><span>${rLabel(trade)}</span></div></div><div class="details-grid"><div><span>Entry</span><strong>${trade.entry}</strong></div><div><span>Exit</span><strong>${trade.exit}</strong></div><div><span>Position</span><strong>${trade.lots} lots</strong></div><div><span>Timeframe</span><strong>${escapeHTML(trade.timeframe || '—')}</strong></div><div><span>Stop loss</span><strong>${trade.sl ?? '—'}</strong></div><div><span>Take profit</span><strong>${trade.tp ?? '—'}</strong></div><div><span>Strategy</span><strong>${escapeHTML(trade.strategy || '—')}</strong></div><div><span>Entry model</span><strong>${escapeHTML(trade.entryModel || '—')}</strong></div><div><span>Execution mistake</span><strong>${escapeHTML(trade.mistake || 'Not reviewed')}</strong></div><div><span>Mindset</span><strong>${escapeHTML(trade.mood || '—')} · ${trade.confidence}/10</strong></div></div><div class="details-notes">${trade.setup ? `<section><h3>Setup &amp; reasoning</h3><p>${escapeHTML(trade.setup)}</p></section>` : ''}${trade.lessons ? `<section><h3>Lessons &amp; improvements</h3><p>${escapeHTML(trade.lessons)}</p></section>` : ''}${trade.screenshot ? `<section class="details-screenshot"><h3>Chart</h3><img src="${trade.screenshot}" alt="Chart for ${escapeHTML(trade.pair)} trade"></section>` : ''}</div><div class="details-footer"><button class="danger-button" data-action="delete-trade" data-id="${escapeHTML(trade.id)}"><i data-lucide="trash-2"></i>Delete</button><button class="secondary-button" data-close="details-dialog">Close</button><button class="primary-button" data-action="edit-trade" data-id="${escapeHTML(trade.id)}"><i data-lucide="pencil"></i>Edit trade</button></div>`;
    if (!$('details-dialog').open) $('details-dialog').showModal();
    refreshIcons();
  }

  function askConfirm(title, message, actionLabel, callback, danger = true) {
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    $('confirm-action').textContent = actionLabel;
    $('confirm-action').className = danger ? 'danger-button' : 'primary-button';
    confirmCallback = callback;
    $('confirm-dialog').showModal();
  }

  function deleteTrade(id) {
    const trade = trades.find(t => String(t.id) === String(id));
    if (!trade) return;
    askConfirm('Delete this trade?', `${trade.pair} from ${formatDate(trade.date)} will be permanently removed from this browser.`, 'Delete trade', () => {
      trades = trades.filter(t => String(t.id) !== String(id));
      saveTrades();
      if ($('details-dialog').open) $('details-dialog').close();
      refreshAll();
      showToast('Trade deleted.');
    });
  }

  function switchTab(name) {
    if (!$(name) || !$(name).classList.contains('page')) return;
    $$('.page').forEach(page => { page.hidden = page.id !== name; page.classList.toggle('active', page.id === name); });
    $$('[data-tab]').forEach(button => button.classList.toggle('active', button.dataset.tab === name));
    if (name === 'overview') updateDashboard();
    if (name === 'journal') renderJournal();
    if (name === 'analytics') renderAnalytics();
    if (name === 'calendar') renderCalendar();
    history.replaceState(null, '', `#${name}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function refreshAll() {
    updateDashboard();
    if (!$('journal').hidden) renderJournal();
    if (!$('analytics').hidden) renderAnalytics();
    renderCalendar();
  }

  function calculatePositionSize() {
    const balance = Number($('calc-balance').value) || 0;
    const risk = Number($('calc-risk').value) || 0;
    const pips = Number($('calc-sl').value) || 0;
    const pair = $('calc-pair').value;
    const pipValue = Number($('calc-pip-value').value) || 0;
    const riskAmount = balance * risk / 100;
    const lots = pips > 0 && pipValue > 0 ? riskAmount / (pips * pipValue) : 0;
    const forexInstruments = [...INSTRUMENT_GROUPS['Forex majors'], ...INSTRUMENT_GROUPS['Forex minors & exotics']];
    $('calc-risk-amount').textContent = money(riskAmount);
    $('calc-position-size').textContent = pipValue > 0 ? `${lots.toFixed(2)} lots` : 'Enter broker value';
    $('calc-units').textContent = forexInstruments.includes(pair) ? Math.round(lots * 100000).toLocaleString() : '—';
  }

  function calculateRR() {
    const entry = Number($('rr-entry').value);
    const sl = Number($('rr-sl').value);
    const tp = Number($('rr-tp').value);
    if (!$('rr-entry').value || !$('rr-sl').value || !$('rr-tp').value || entry === sl || entry === tp) {
      ['rr-risk', 'rr-reward', 'rr-ratio', 'rr-breakeven'].forEach(id => $(id).textContent = '—');
      return;
    }
    const risk = Math.abs(entry - sl);
    const reward = Math.abs(tp - entry);
    const ratio = reward / risk;
    $('rr-risk').textContent = risk.toFixed(5);
    $('rr-reward').textContent = reward.toFixed(5);
    $('rr-ratio').textContent = `${ratio.toFixed(2)} : 1`;
    $('rr-breakeven').textContent = `${(100 / (1 + ratio)).toFixed(1)}%`;
  }

  function updateChecklistProgress() {
    const checked = checklistRules.filter(rule => rule.checked).length;
    const percent = checklistRules.length ? Math.round(checked / checklistRules.length * 100) : 0;
    $('checklist-progress').textContent = `${percent}%`;
    $('checklist-bar').style.width = `${percent}%`;
    $('checklist-count').textContent = checklistRules.length ? `${checked} of ${checklistRules.length} rules checked · Saved on this device` : 'Add your first rule below';
  }

  function renderChecklist() {
    $('checklist').innerHTML = checklistRules.length ? checklistRules.map((rule, index) => `<div class="checklist-item"><label><input type="checkbox" data-checklist-id="${escapeHTML(rule.id)}" ${rule.checked ? 'checked' : ''}><span class="rule-order">${String(index + 1).padStart(2, '0')}</span><span><strong>${escapeHTML(rule.title)}</strong>${rule.description ? `<small>${escapeHTML(rule.description)}</small>` : ''}</span></label><div class="rule-actions"><button class="remove-rule neutral" data-action="move-checklist" data-direction="up" data-id="${escapeHTML(rule.id)}" aria-label="Move ${escapeHTML(rule.title)} up" title="Move up" ${index === 0 ? 'disabled' : ''}><i data-lucide="arrow-up"></i></button><button class="remove-rule neutral" data-action="move-checklist" data-direction="down" data-id="${escapeHTML(rule.id)}" aria-label="Move ${escapeHTML(rule.title)} down" title="Move down" ${index === checklistRules.length - 1 ? 'disabled' : ''}><i data-lucide="arrow-down"></i></button><button class="remove-rule neutral" data-action="edit-checklist" data-id="${escapeHTML(rule.id)}" aria-label="Edit ${escapeHTML(rule.title)}" title="Edit rule"><i data-lucide="pencil"></i></button><button class="remove-rule" data-action="remove-checklist" data-id="${escapeHTML(rule.id)}" aria-label="Remove ${escapeHTML(rule.title)}" title="Remove rule"><i data-lucide="trash-2"></i></button></div></div>`).join('') : '<p class="list-empty">No checklist rules yet. Add only the checks that matter to your trading plan.</p>';
    updateChecklistProgress();
    refreshIcons();
  }

  function addChecklistRule(event) {
    event.preventDefault();
    const title = $('checklist-title').value.trim();
    const description = $('checklist-description').value.trim();
    if (!title) return;
    if (checklistRules.some(rule => rule.title.toLowerCase() === title.toLowerCase())) return showToast('That checklist rule already exists.', true);
    checklistRules.push({ id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, description, checked: false });
    savePreferences();
    event.target.reset();
    renderChecklist();
    $('checklist-title').focus();
    showToast('Checklist rule added.');
  }

  function removeChecklistRule(id) {
    checklistRules = checklistRules.filter(rule => rule.id !== id);
    savePreferences();
    renderChecklist();
    showToast('Checklist rule removed.');
  }

  function moveChecklistRule(id, direction) {
    const index = checklistRules.findIndex(rule => rule.id === id);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= checklistRules.length) return;
    [checklistRules[index], checklistRules[target]] = [checklistRules[target], checklistRules[index]];
    savePreferences();
    renderChecklist();
    showToast(`Rule moved ${direction}.`);
  }

  function openChecklistEditor(id) {
    const rule = checklistRules.find(item => item.id === id);
    if (!rule) return;
    $('edit-rule-id').value = rule.id;
    $('edit-rule-title').value = rule.title;
    $('edit-rule-description').value = rule.description;
    $('rule-dialog').showModal();
    $('edit-rule-title').focus();
  }

  function saveChecklistEdit(event) {
    event.preventDefault();
    const id = $('edit-rule-id').value;
    const title = $('edit-rule-title').value.trim();
    const description = $('edit-rule-description').value.trim();
    if (!title) return;
    if (checklistRules.some(rule => rule.id !== id && rule.title.toLowerCase() === title.toLowerCase())) return showToast('Another rule already uses that title.', true);
    const rule = checklistRules.find(item => item.id === id);
    if (!rule) return;
    rule.title = title;
    rule.description = description;
    savePreferences();
    $('rule-dialog').close();
    renderChecklist();
    showToast('Checklist rule updated.');
  }

  function renderStrategies() {
    $('strategy-count').textContent = `${strategies.length} ${strategies.length === 1 ? 'strategy' : 'strategies'}`;
    $('strategy-list').innerHTML = strategies.length ? strategies.map(strategy => `<article class="strategy-card"><h3>${escapeHTML(strategy.title)}</h3><p>${escapeHTML(strategy.description || 'No implementation notes added yet.')}</p><button class="remove-rule" data-action="remove-strategy" data-id="${escapeHTML(strategy.id)}" aria-label="Remove ${escapeHTML(strategy.title)}" title="Remove strategy"><i data-lucide="trash-2"></i></button></article>`).join('') : '<p class="list-empty">Your playbook is empty. Add a titled strategy above; it will then appear in the trade form.</p>';
    const selected = $('trade-strategy').value;
    populateStrategySelect(selected);
    refreshIcons();
  }

  function addStrategy(event) {
    event.preventDefault();
    const title = $('strategy-title').value.trim();
    const description = $('strategy-description').value.trim();
    if (!title) return;
    if (strategies.some(strategy => strategy.title.toLowerCase() === title.toLowerCase())) return showToast('A strategy with that title already exists.', true);
    strategies.push({ id: `strategy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, description });
    savePreferences();
    event.target.reset();
    renderStrategies();
    $('strategy-title').focus();
    showToast('Strategy added to your playbook.');
  }

  function removeStrategy(id) {
    const strategy = strategies.find(item => item.id === id);
    if (!strategy) return;
    askConfirm('Remove this strategy?', `${strategy.title} will be removed from your playbook. Existing trades tagged with it will not be changed.`, 'Remove strategy', () => {
      strategies = strategies.filter(item => item.id !== id);
      savePreferences();
      renderStrategies();
      showToast('Strategy removed. Historical trades were kept.');
    });
  }

  function feedbackMessage() {
    const message = $('feedback-message').value.trim();
    if (message.length < 5) return '';
    const type = $('feedback-type').value;
    const name = $('feedback-name').value.trim() || 'Anonymous trader';
    return `BigDanFX Journal Feedback\nType: ${type}\nFrom: ${name}\n\n${message}`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand('copy');
      area.remove();
      return copied;
    }
  }

  function openTelegramFeedback(event) {
    event.preventDefault();
    const message = feedbackMessage();
    if (!message) {
      $('feedback-status').textContent = 'Please write at least 5 characters first.';
      $('feedback-message').focus();
      return;
    }
    const url = `https://t.me/bigdanignite?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    $('feedback-status').textContent = 'Telegram should open with your draft. Press Send there to deliver it; if no tab appears, use Copy feedback instead.';
  }

  async function copyFeedback() {
    const message = feedbackMessage();
    if (!message) {
      $('feedback-status').textContent = 'Please write at least 5 characters first.';
      $('feedback-message').focus();
      return;
    }
    const copied = await copyText(message);
    $('feedback-status').textContent = copied ? 'Feedback copied. Paste it into your Telegram chat with @bigdanignite.' : 'Could not copy automatically. Select your message and copy it manually.';
  }

  function downloadFile(content, type, filename) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const payload = { app: 'BigDanFX Trading Journal', version: 2, exportedAt: new Date().toISOString(), trades };
    downloadFile(JSON.stringify(payload, null, 2), 'application/json', `bigdanfx-journal-backup-${new Date().toISOString().slice(0, 10)}.json`);
    showToast('Full backup downloaded.');
  }

  function exportCSV() {
    if (!trades.length) return showToast('There are no trades to export.', true);
    const fields = ['date', 'pair', 'session', 'direction', 'lots', 'entry', 'exit', 'sl', 'tp', 'pnl', 'rMultiple', 'strategy', 'timeframe', 'entryModel', 'mistake', 'mood', 'confidence', 'setup', 'lessons'];
    const rows = sortedTrades().map(t => fields.map(field => {
      const value = field === 'rMultiple' ? rLabel(t) : t[field] ?? '';
      return `"${String(value).replace(/"/g, '""')}"`;
    }).join(','));
    downloadFile('\ufeff' + fields.join(',') + '\n' + rows.join('\n'), 'text/csv;charset=utf-8', `bigdanfx-trades-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast('Spreadsheet downloaded.');
  }

  async function importJSON(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const imported = Array.isArray(parsed) ? parsed : parsed.trades;
      if (!Array.isArray(imported)) throw new Error('This file is not a valid BigDanFX backup.');
      const valid = imported.map(normalizeTrade).filter(t => t.date && t.pair && Number.isFinite(t.pnl));
      if (!valid.length) throw new Error('No valid trades were found in this backup.');
      askConfirm('Import this backup?', `${valid.length} trades will be added. Existing entries with the same ID will be replaced.`, 'Import backup', () => {
        const map = new Map(trades.map(t => [String(t.id), t]));
        valid.forEach(t => map.set(String(t.id), t));
        trades = [...map.values()];
        if (saveTrades()) {
          $('data-dialog').close();
          refreshAll();
          showToast(`${valid.length} trades imported successfully.`);
        }
      }, false);
    } catch (error) {
      showToast(error.message, true);
    }
  }

  function updateDataStats() {
    if (!$('data-trade-count')) return;
    $('data-trade-count').textContent = trades.length;
    const bytes = new Blob([localStorage.getItem(STORAGE_KEY) || '']).size;
    $('data-storage-size').textContent = bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;
  }

  function showToast(message, error = false) {
    clearTimeout(toastTimer);
    $('toast-text').textContent = message;
    $('toast').classList.toggle('error', error);
    $('toast').querySelector('svg').style.color = error ? css('--danger') : css('--accent');
    $('toast').classList.add('show');
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3600);
  }

  function bindEvents() {
    document.addEventListener('click', event => {
      const tab = event.target.closest('[data-tab]');
      if (tab) switchTab(tab.dataset.tab);
      const action = event.target.closest('[data-action]');
      if (action) {
        const id = action.dataset.id;
        if (action.dataset.action === 'new-trade') openTradeDialog();
        if (action.dataset.action === 'open-data') { updateDataStats(); $('data-dialog').showModal(); }
        if (action.dataset.action === 'view-trade') viewTrade(id);
        if (action.dataset.action === 'edit-trade') { if ($('details-dialog').open) $('details-dialog').close(); openTradeDialog(id); }
        if (action.dataset.action === 'delete-trade') deleteTrade(id);
        if (action.dataset.action === 'remove-checklist') removeChecklistRule(id);
        if (action.dataset.action === 'move-checklist') moveChecklistRule(id, action.dataset.direction);
        if (action.dataset.action === 'edit-checklist') openChecklistEditor(id);
        if (action.dataset.action === 'remove-strategy') removeStrategy(id);
      }
      const close = event.target.closest('[data-close]');
      if (close) $(close.dataset.close).close();
      const day = event.target.closest('.calendar-day[data-date]');
      if (day && !day.disabled) viewDayTrades(day.dataset.date);
    });
    document.addEventListener('change', event => {
      const box = event.target.closest('[data-checklist-id]');
      if (!box) return;
      const rule = checklistRules.find(item => item.id === box.dataset.checklistId);
      if (rule) rule.checked = box.checked;
      savePreferences();
      updateChecklistProgress();
    });
    $$('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); }));
    $('trade-form').addEventListener('submit', handleTradeSubmit);
    $('trade-confidence').addEventListener('input', event => $('confidence-value').textContent = `${event.target.value} / 10`);
    $('trade-screenshot').addEventListener('change', async event => {
      const file = event.target.files[0];
      if (!file) return;
      try { editingScreenshot = await processImage(file); showScreenshotPreview(editingScreenshot); }
      catch (error) { showToast(error.message, true); event.target.value = ''; }
    });
    $('equity-range').addEventListener('change', renderEquityChart);
    ['filter-pair', 'filter-result', 'filter-strategy', 'filter-from', 'filter-to'].forEach(id => $(id).addEventListener('change', renderJournal));
    $('global-search').addEventListener('input', () => { switchTab('journal'); renderJournal(); });
    $('reset-filters').addEventListener('click', resetFilters);
    $('empty-reset').addEventListener('click', resetFilters);
    $('previous-month').addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() - 1); renderCalendar(); });
    $('next-month').addEventListener('click', () => { calendarDate.setMonth(calendarDate.getMonth() + 1); renderCalendar(); });
    ['calc-balance', 'calc-risk', 'calc-sl', 'calc-pair', 'calc-pip-value'].forEach(id => $(id).addEventListener('input', calculatePositionSize));
    $('calc-pair').addEventListener('change', updateCalculatorPipValue);
    ['rr-entry', 'rr-sl', 'rr-tp'].forEach(id => $(id).addEventListener('input', calculateRR));
    $('reset-checklist').addEventListener('click', () => {
      checklistRules.forEach(rule => rule.checked = false);
      savePreferences();
      renderChecklist();
    });
    $('checklist-form').addEventListener('submit', addChecklistRule);
    $('rule-edit-form').addEventListener('submit', saveChecklistEdit);
    $('strategy-form').addEventListener('submit', addStrategy);
    $('feedback-form').addEventListener('submit', openTelegramFeedback);
    $('copy-feedback').addEventListener('click', copyFeedback);
    $('feedback-message').addEventListener('input', event => $('feedback-count').textContent = event.target.value.length);
    $('trade-pair').addEventListener('change', syncCustomInstrument);
    $('theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
    $('refresh-economic').addEventListener('click', loadEconomicCalendar);
    $('economic-currency').addEventListener('change', loadEconomicCalendar);
    $('economic-impact').addEventListener('change', loadEconomicCalendar);
    $('export-json').addEventListener('click', exportJSON);
    $('export-csv').addEventListener('click', exportCSV);
    $('import-json').addEventListener('change', importJSON);
    $('clear-data').addEventListener('click', () => {
      if (!trades.length) return showToast('Your journal is already empty.');
      askConfirm('Clear all journal data?', `All ${trades.length} trades will be permanently deleted from this browser. Export a backup first if you may need them later.`, 'Clear everything', () => {
        trades = [];
        saveTrades();
        $('data-dialog').close();
        refreshAll();
        showToast('All journal data cleared.');
      });
    });
    $('confirm-cancel').addEventListener('click', () => { confirmCallback = null; $('confirm-dialog').close(); });
    $('confirm-action').addEventListener('click', () => {
      const callback = confirmCallback;
      confirmCallback = null;
      $('confirm-dialog').close();
      if (callback) callback();
    });
    window.addEventListener('hashchange', () => {
      const tab = location.hash.slice(1);
      if (['overview', 'journal', 'analytics', 'calendar', 'tools', 'class', 'community'].includes(tab)) switchTab(tab);
    });
    document.addEventListener('keydown', event => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      const dialogOpen = Boolean(document.querySelector('dialog[open]'));
      if (event.key === '/' && !typing && !dialogOpen) { event.preventDefault(); $('global-search').focus(); }
      if (event.key.toLowerCase() === 'n' && !typing && !dialogOpen && !event.metaKey && !event.ctrlKey) { event.preventDefault(); openTradeDialog(); }
    });
  }

  function init() {
    $('today-label').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
    populateInstruments();
    populateCalculatorInstruments();
    savePreferences();
    bindEvents();
    renderChecklist();
    renderStrategies();
    updateThemeToggle();
    updateDashboard();
    renderCalendar();
    loadEconomicCalendar();
    calculatePositionSize();
    calculateRR();
    const initial = location.hash.slice(1);
    if (['overview', 'journal', 'analytics', 'calendar', 'tools', 'class', 'community'].includes(initial)) switchTab(initial);
    refreshIcons();
  }

  init();
})();
