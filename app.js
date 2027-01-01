/*!
 * JenBiz Tracker — local-first PWA
 *
 * No backend. No uploads. Data is stored in the device's IndexedDB
 * (see db.js) and never leaves the phone/computer.
 */
var state = {
  currentScreen: 'home',
  currentMonth: new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0'),
  currentYear: String(new Date().getFullYear()),
  incomeAmounts: { Cash: 0, Venmo: 0, Zelle: 0, Check: 0 },
  expenseAmounts: { 'Fixed Expenses': 0, 'Materials': 0, 'Gas & Fuel': 0, 'Meals': 0, 'Supplies': 0, 'Other': 0 },
  editingField: null,
  editingType: null,
  homeData: null,
  homeWeekIdx: 0,
  homeMonthIdx: 0,
  dayEditDate: null,
  dayEditAmounts: { Cash: 0, Venmo: 0, Zelle: 0, Check: 0 }
};

/* Release info is provided by version.js (loaded before this file). */
var VERSION_INFO = {
  version: (window.APP_VERSION || 'dev'),
  updatedAt: (window.APP_UPDATED_AT || '').trim() || null
};

function getAppInfo() { return VERSION_INFO; }

/* Version-diff popup state (per device, never the network). */
var VERSION_STORAGE_KEY = 'jenbiz.lastSeenVersion';

/* US Eastern time (America/New_York) for the release moment. */
function formatUpdateMeta(isoString) {
  if (!isoString) return '업데이트: 미정';
  var d = new Date(isoString);
  if (isNaN(d.getTime())) return '업데이트: 미정';
  try {
    var dateStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric', month: 'numeric', day: 'numeric'
    }).format(d);
    var timeStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false, timeZoneName: 'short'
    }).format(d);
    return '업데이트: ' + dateStr + ' ' + timeStr + ' (필라델피아기준)';
  } catch (e) {
    return '업데이트: ' + isoString;
  }
}

function renderVersionInfo() {
  var info = getAppInfo();
  var meta = formatUpdateMeta(info.updatedAt);
  var versionEl = document.getElementById('appVersion');
  if (versionEl) versionEl.textContent = 'v' + info.version;
  var timeEl = document.getElementById('appUpdateTime');
  if (timeEl) timeEl.textContent = meta;
}

var PAYMENT_METHODS = ['Cash', 'Venmo', 'Zelle', 'Check'];
var EXPENSE_CATEGORIES = ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'];
var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function todayStr() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function formatCurrency(amount) {
  return '$' + Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMonthLabel(monthStr) {
  var parts = monthStr.split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  return MONTH_NAMES[m - 1] + ' ' + y;
}

function initDates() {
  var today = todayStr();
  var date = new Date(today + 'T00:00:00');
  document.getElementById('headerDate').textContent = date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' });
  document.getElementById('incomeDate').value = today;
  document.getElementById('expenseDate').value = today;
  document.getElementById('fixedExpenseMonth').value = state.currentMonth;
  document.getElementById('monthLabel').textContent = formatMonthLabel(state.currentMonth);
  document.getElementById('yearLabel').textContent = state.currentYear;
}

function switchScreen(screenName) {
  if (!document.getElementById('screen-' + screenName)) screenName = 'home';
  state.currentScreen = screenName;
  document.querySelectorAll('.screen').forEach(function (element) { element.classList.remove('active'); });
  document.getElementById('screen-' + screenName).classList.add('active');
  if (screenName === 'settings') { renderVersionInfo(); renderDataStats(); prepareExportCache(); }
  document.querySelectorAll('.nav-item').forEach(function (element) { element.classList.remove('active'); });
  var activeNav = document.querySelector('.nav-item[data-screen="' + screenName + '"]');
  if (activeNav) activeNav.classList.add('active');
  window.scrollTo(0, 0);
  if (window.location.hash !== '#' + screenName) history.replaceState(null, '', '#' + screenName);
}

function initIncomeMethods() {
  var container = document.getElementById('incomeMethods');
  container.innerHTML = '';
  PAYMENT_METHODS.forEach(function (method) {
    var card = document.createElement('div');
    card.className = 'method-card';
    card.innerHTML = '<div class="method-name">' + method + '</div><div class="method-amount" id="income-' + method + '">$0.00</div>';
    card.onclick = function () { openAmountModal(method, 'income'); };
    container.appendChild(card);
  });
}

function initExpenseCategories() {
  var container = document.getElementById('expenseCategories');
  container.innerHTML = '';
  EXPENSE_CATEGORIES.forEach(function (category) {
    var item = document.createElement('div');
    item.className = 'category-item';
    item.innerHTML = '<div class="cat-info"><div class="cat-name">' + category + '</div><div class="cat-amount" id="expense-' + category + '">$0.00</div></div>';
    item.onclick = function () { openAmountModal(category, 'expense'); };
    container.appendChild(item);
  });
}

function openAmountModal(field, type) {
  state.editingField = field;
  state.editingType = type;
  var currentAmount = type === 'income' ? state.incomeAmounts[field] : state.expenseAmounts[field];
  document.getElementById('amountModalTitle').textContent = type === 'income' ? field + ' Income' : field;
  document.getElementById('amountInput').value = currentAmount > 0 ? currentAmount : '';
  document.getElementById('amountModal').classList.add('show');
  setTimeout(function () { document.getElementById('amountInput').focus(); }, 100);
}

function closeAmountModal() {
  document.getElementById('amountModal').classList.remove('show');
}

function confirmAmount() {
  var amount = parseFloat(document.getElementById('amountInput').value) || 0;
  if (state.editingType === 'income') {
    state.incomeAmounts[state.editingField] = amount;
    document.getElementById('income-' + state.editingField).textContent = formatCurrency(amount);
  } else if (state.editingType === 'expense') {
    state.expenseAmounts[state.editingField] = amount;
    document.getElementById('expense-' + state.editingField).textContent = formatCurrency(amount);
  }
  updateIncomeTotal();
  updateExpenseTotal();
  closeAmountModal();
}

function clearAmount() {
  document.getElementById('amountInput').value = '';
  confirmAmount();
}

function updateIncomeTotal() {
  var total = PAYMENT_METHODS.reduce(function (sum, method) { return sum + Number(state.incomeAmounts[method] || 0); }, 0);
  document.getElementById('incomeTotal').textContent = formatCurrency(total);
}

function updateExpenseTotal() {
  var total = EXPENSE_CATEGORIES.reduce(function (sum, category) { return sum + Number(state.expenseAmounts[category] || 0); }, 0);
  document.getElementById('expenseTotal').textContent = formatCurrency(total);
}

function saveIncome() {
  var date = document.getElementById('incomeDate').value || todayStr();
  saveIncomeRecord(date, state.incomeAmounts).then(function (result) {
    showToast('Income saved: ' + formatCurrency(result.total) + ' (' + result.date + ')', 'success');
    refreshAfterSave();
  }).catch(function (err) {
    showToast('Save failed: ' + (err && err.message ? err.message : 'unknown error'), 'error');
  });
}

function saveExpense() {
  var date = document.getElementById('expenseDate').value || todayStr();
  var note = document.getElementById('expenseNote').value;
  saveExpenseRecord(date, state.expenseAmounts, note).then(function (result) {
    showToast('Expense saved: ' + formatCurrency(result.total) + ' (' + result.date + ')', 'success');
    refreshAfterSave();
  }).catch(function (err) {
    showToast('Save failed: ' + (err && err.message ? err.message : 'unknown error'), 'error');
  });
}

function refreshAfterSave() {
  prepareExportCache();
  var date = document.getElementById('incomeDate').value || todayStr();
  loadDayData(date);
  loadHomeData();
  loadMonthlyData();
  loadYearlyData();
  renderDataStats();
}

function horizontalStat(label, value, type) {
  var valueClass = type === 'profit' ? (value >= 0 ? 'income' : 'negative') : type;
  return '<div class="stat-card ' + type + '"><div class="stat-label">' + label + '</div><div class="stat-value ' + valueClass + '">' + formatCurrency(value) + '</div></div>';
}

function barRow(label, amount, total, type) {
  var percent = total > 0 ? amount / total * 100 : 0;
  return '<div class="bar-container"><div class="bar-label">' + label + '</div><div class="bar-track"><div class="bar-fill ' + type + '" style="width:' + Math.max(percent, amount > 0 ? 4 : 0) + '%"></div></div><div class="bar-value">' + formatCurrency(amount) + '</div></div>';
}

async function loadDayData(dateStr) {
  var data = await getDayData(dateStr);
  PAYMENT_METHODS.forEach(function (method) {
    state.incomeAmounts[method] = (data.income && data.income[method]) || 0;
    var element = document.getElementById('income-' + method);
    if (element) element.textContent = formatCurrency(state.incomeAmounts[method]);
  });
  EXPENSE_CATEGORIES.forEach(function (category) {
    state.expenseAmounts[category] = (data.expense && data.expense[category]) || 0;
    var element = document.getElementById('expense-' + category);
    if (element) element.textContent = formatCurrency(state.expenseAmounts[category]);
  });
  var noteEl = document.getElementById('expenseNote');
  if (noteEl) noteEl.value = data.note || '';
  updateIncomeTotal();
  updateExpenseTotal();
}

async function loadHomeData() {
  try {
    var data = await getHomeData();
    renderHome(data);
  } catch (err) {
    showToast('Could not load home data: ' + (err && err.message ? err.message : ''), 'error');
  }
}

function renderHome(data) {
  state.homeData = data;
  state.homeWeekIdx = 7; // latest = most recent
  state.homeMonthIdx = 11; // latest = current
  document.getElementById('homeLoading').style.display = 'none';
  var today = data.today;
  var hasIncomeExpense = data.weeksList.some(function (w) { return w.income > 0 || w.expense > 0; });
  var html = '<div class="card"><div class="card-title-bar"><span class="card-title">Today\'s Activity (' + data.currentDate + ')</span></div>';
  html += '<div class="stat-row horizontal mt-8">' + horizontalStat('INCOME', today.income, 'income') + horizontalStat('EXPENSE', today.expense, 'expense') + horizontalStat('NET PROFIT', today.profit, 'profit') + '</div></div>';
  html += '<div class="card" id="homeDailyContainer"><div class="card-title-bar"><span class="card-title" id="hwDailyTitle"></span></div><table class="data-table mt-8"><thead><tr><th style="text-align:left">Date</th><th style="text-align:center">Day</th><th style="text-align:right">Income</th></tr></thead><tbody id="hwDailyBody"></tbody></table></div>';
  html += '<div class="card highlight-card" id="homeWeekContainer"><div class="card-title-bar"><span class="card-title">Weekly Summary</span><div class="nav-arrows"><button class="nav-arrow" onclick="moveHomeWeek(-1)">&lt;</button><span class="period-badge" id="hwLabel"></span><button class="nav-arrow" onclick="moveHomeWeek(1)">&gt;</button></div></div><div class="stat-row horizontal" id="hwStatRow"></div></div>';
  html += '<div class="card highlight-card mt-12" id="homeMonthContainer"><div class="card-title-bar"><span class="card-title">Monthly Performance</span><div class="nav-arrows"><button class="nav-arrow" onclick="moveHomeMonth(-1)">&lt;</button><span class="period-badge" id="hmLabel"></span><button class="nav-arrow" onclick="moveHomeMonth(1)">&gt;</button></div></div><div class="stat-row horizontal" id="hmStatRow"></div></div>';
  html += '<div class="card"><div class="card-title-bar"><span class="card-title" id="hmMethodTitle"></span></div><div id="hmMethodContainer" class="mt-8"></div></div>';
  html += '<div class="card"><div class="card-title-bar"><span class="card-title" id="hmCatTitle"></span></div><div id="hmCatContainer" class="mt-8"></div></div>';
  if (!hasIncomeExpense) {
    html = '<div class="empty-state"><div class="empty-state-icon">📭</div><div class="empty-state-title">아직 데이터가 없습니다</div><div class="empty-state-hint">Settings 탭에서 CSV 가져오기를 시작해 보세요.</div></div>' + html;
  }
  document.getElementById('homeContent').innerHTML = html;
  document.getElementById('homeContent').style.display = 'block';
  updateHomeWeekView();
  updateHomeMonthView();
}

function updateHomeWeekView() {
  var week = state.homeData.weeksList[state.homeWeekIdx];
  if (!week) return;
  document.getElementById('hwLabel').textContent = week.label;
  document.getElementById('hwStatRow').innerHTML = horizontalStat('WEEKLY INCOME', week.income, 'income') + horizontalStat('WEEKLY EXPENSE', week.expense, 'expense') + horizontalStat('NET PROFIT', week.profit, 'profit');
  document.getElementById('hwDailyTitle').innerHTML = 'Daily Income<br><span style="font-size:13px;font-weight:600;color:#475569">(' + week.startDate + ' to ' + week.endDate + ')</span>';
  var rows = '';
  week.daily.forEach(function (day) {
    if (day.dayName === 'Sun') return;
    var shortDate = day.date.split('-').slice(1).join('/');
    var style = day.date === state.homeData.currentDate ? 'background-color:var(--primary-light);font-weight:800' : '';
    rows += '<tr style="' + style + '"><td style="text-align:left">' + shortDate + '</td><td style="text-align:center;color:var(--text-sub)">' + day.dayName + '</td><td style="text-align:right" class="' + (day.income > 0 ? 'text-success' : '') + '">' + formatCurrency(day.income) + '</td></tr>';
  });
  document.getElementById('hwDailyBody').innerHTML = rows;
}

function updateHomeMonthView() {
  var month = state.homeData.monthsList[state.homeMonthIdx];
  if (!month) return;
  document.getElementById('hmLabel').textContent = month.label;
  document.getElementById('hmStatRow').innerHTML = horizontalStat('MONTHLY INCOME', month.income, 'income') + horizontalStat('MONTHLY EXPENSE', month.expense, 'expense') + horizontalStat('NET PROFIT', month.profit, 'profit');
  document.getElementById('hmMethodTitle').textContent = 'Income by Payment Method (' + month.monthStr + ')';
  document.getElementById('hmMethodContainer').innerHTML = PAYMENT_METHODS.map(function (method) { return barRow(method, month.byMethod[method] || 0, month.income, 'income'); }).join('');
  document.getElementById('hmCatTitle').textContent = 'Expenses by Category (' + month.monthStr + ')';
  document.getElementById('hmCatContainer').innerHTML = EXPENSE_CATEGORIES.map(function (category) { return barRow(category, month.byCategory[category] || 0, month.expense, 'expense'); }).join('');
}

function moveHomeWeek(delta) {
  var next = state.homeWeekIdx + delta;
  if (next < 0 || next >= state.homeData.weeksList.length) { showToast('No more weeks.', ''); return; }
  state.homeWeekIdx = next;
  updateHomeWeekView();
}

function moveHomeMonth(delta) {
  var next = state.homeMonthIdx + delta;
  if (next < 0 || next >= state.homeData.monthsList.length) { showToast('No more months.', ''); return; }
  state.homeMonthIdx = next;
  updateHomeMonthView();
}

async function loadMonthlyData() {
  var data = await getMonthlyData(state.currentMonth);
  renderMonthly(data);
}

function renderMonthly(data) {
  document.getElementById('monthlyLoading').style.display = 'none';
  var html = '<div class="stat-row"><div class="stat-card income"><div class="stat-label">Total Monthly Income <span style="font-size:11px">(show)</span></div><div class="stat-value income">' + formatCurrency(data.monthIncome) + '</div></div><div class="stat-card expense"><div class="stat-label">Total Monthly Expense</div><div class="stat-value expense">' + formatCurrency(data.monthExpense) + '</div></div></div>';
  html += '<div class="stat-row mt-8"><div class="stat-card profit" style="width:100%"><div class="stat-label">Monthly Net Profit</div><div class="stat-value income" style="font-size:28px">' + formatCurrency(data.monthProfit) + '</div></div></div>';
  var topDays = data.dailyData.filter(function (day) { return day.income > 0 || day.expense > 0; }).slice(-12).reverse();
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Recent Transactions (Up to 12 Days)</span></div><table class="data-table mt-8"><thead><tr><th>Date</th><th>Income</th><th>Expense</th><th>Net Profit</th></tr></thead><tbody>';
  topDays.forEach(function (day) {
    html += '<tr><td>' + day.date.split('-').slice(1).join('/') + ' (' + day.day + ')</td><td class="text-success">' + formatCurrency(day.income) + '</td><td class="text-danger">' + formatCurrency(day.expense) + '</td><td class="' + (day.profit >= 0 ? 'text-primary' : 'text-danger') + '">' + formatCurrency(day.profit) + '</td></tr>';
  });
  html += '</tbody></table></div>';
  var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var maxAverage = Math.max.apply(null, days.map(function (day) { return Math.abs((data.dayOfWeekAvg && data.dayOfWeekAvg[day]) || 0); }));
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Average Daily Profit Analysis</span></div><div class="mt-8">';
  days.forEach(function (day) {
    var average = (data.dayOfWeekAvg && data.dayOfWeekAvg[day]) || 0;
    var percent = maxAverage > 0 ? Math.abs(average) / maxAverage * 100 : 0;
    html += '<div class="bar-container"><div class="bar-label">' + day + '</div><div class="bar-track"><div class="bar-fill ' + (average >= 0 ? 'income' : 'expense') + '" style="width:' + Math.max(percent, average !== 0 ? 4 : 0) + '%"></div></div><div class="bar-value ' + (average >= 0 ? 'text-success' : 'text-danger') + '">' + formatCurrency(average) + '</div></div>';
  });
  html += '</div></div>';
  document.getElementById('monthlyContent').innerHTML = html;
  document.getElementById('monthlyContent').style.display = 'block';
}

function changeMonth(delta) {
  var parts = state.currentMonth.split('-');
  var year = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10) + delta;
  if (month < 1) { month = 12; year -= 1; }
  if (month > 12) { month = 1; year += 1; }
  state.currentMonth = year + '-' + String(month).padStart(2, '0');
  document.getElementById('monthLabel').textContent = formatMonthLabel(state.currentMonth);
  document.getElementById('fixedExpenseMonth').value = state.currentMonth;
  loadMonthlyData();
}

async function loadYearlyData() {
  var data = await getYearlyData(state.currentYear);
  renderYearly(data);
}

function renderYearly(data) {
  document.getElementById('yearlyLoading').style.display = 'none';
  var html = '<div class="stat-row"><div class="stat-card income"><div class="stat-label">Annual Total Income</div><div class="stat-value income">' + formatCurrency(data.yearIncome) + '</div></div><div class="stat-card expense"><div class="stat-label">Annual Total Expense</div><div class="stat-value expense">' + formatCurrency(data.yearExpense) + '</div></div></div>';
  html += '<div class="stat-row mt-8"><div class="stat-card profit" style="width:100%"><div class="stat-label">Annual Net Profit</div><div class="stat-value income" style="font-size:28px">' + formatCurrency(data.yearProfit) + '</div></div></div>';
  var maxValue = Math.max.apply(null, data.monthlyData.map(function (month) { return Math.max(month.income, month.expense); }));
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Monthly Performance Comparison</span></div><div class="mt-8">';
  data.monthlyData.forEach(function (month) {
    var incomePercent = maxValue > 0 ? month.income / maxValue * 100 : 0;
    var expensePercent = maxValue > 0 ? month.expense / maxValue * 100 : 0;
    html += '<div class="bar-container"><div class="bar-label">' + month.fullMonthName + '</div><div class="bar-track" style="position:relative"><div class="bar-fill income" style="width:' + incomePercent + '%"></div><div class="bar-fill expense" style="width:' + expensePercent + '%;position:absolute;top:0;opacity:.8"></div></div><div class="bar-value">' + formatCurrency(month.profit) + '</div></div>';
  });
  html += '</div></div>';
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Best Performing Month</span></div><div style="text-align:center;padding:20px"><div style="font-size:24px;font-weight:800;color:#059669">' + data.bestMonth.fullMonthName + '</div><div style="font-size:16px;font-weight:700;color:var(--text-sub);margin-top:4px">Net Profit: ' + formatCurrency(data.bestMonth.profit) + '</div></div></div>';
  var maxMethod = Math.max.apply(null, PAYMENT_METHODS.map(function (method) { return data.yearlyByMethod[method]; }));
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Annual Income by Payment Method</span></div><div class="mt-8">';
  PAYMENT_METHODS.forEach(function (method) {
    html += barRow(method, data.yearlyByMethod[method], maxMethod, 'income');
  });
  html += '</div></div>';
  var maxCategory = Math.max.apply(null, EXPENSE_CATEGORIES.map(function (category) { return data.yearlyByCategory[category]; }));
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Annual Expenses by Category</span></div><div class="mt-8">';
  EXPENSE_CATEGORIES.forEach(function (category) {
    html += barRow(category, data.yearlyByCategory[category], maxCategory, 'expense');
  });
  html += '</div></div>';
  document.getElementById('yearlyContent').innerHTML = html;
  document.getElementById('yearlyContent').style.display = 'block';
}

function changeYear(delta) {
  var year = parseInt(state.currentYear, 10) + delta;
  state.currentYear = String(year);
  document.getElementById('yearLabel').textContent = state.currentYear;
  loadYearlyData();
}

/* ===== Fixed expenses ===== */
function showFixedExpenseModal() { document.getElementById('fixedExpenseModal').classList.add('show'); }
function closeFixedExpenseModal() { document.getElementById('fixedExpenseModal').classList.remove('show'); }

async function initFixedExpenseList() {
  var fixed = await getAll('fixedExpenseRecords');
  var targetMonth = document.getElementById('fixedExpenseMonth').value;
  var items = fixed.filter(function (r) { return r.month === targetMonth; }).map(function (r) { return r; });
  var html = items.map(function (item) { return '<tr><td>' + item.item + '</td><td>' + formatCurrency(item.amount) + '</td></tr>'; }).join('');
  var list = document.getElementById('fixedExpenseList');
  if (list) list.innerHTML = html || '<tr><td colspan="2" style="color:var(--text-muted)">해당 월의 고정비가 없습니다</td></tr>';
  var total = items.reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
  document.getElementById('fixedExpenseTotal').textContent = formatCurrency(total);
}

function applyFixedExpenses() {
  var month = document.getElementById('fixedExpenseMonth').value || state.currentMonth;
  applyFixedExpensesRecord(month).then(function (result) {
    closeFixedExpenseModal();
    showToast(result.message || (result.success ? 'Fixed expenses applied.' : 'Already applied.'), result.success ? 'success' : 'error');
    initFixedExpenseList();
    loadHomeData();
    loadMonthlyData();
    loadYearlyData();
  }).catch(function (err) {
    showToast('Failed: ' + (err && err.message ? err.message : 'unknown'), 'error');
  });
}

/* ===== Day edit modal (stub preserved) ===== */
function openDayEditModal() { showToast('Demo only.', ''); }
function closeDayEditModal() { document.getElementById('dayEditModal').classList.remove('show'); }
function saveDayEdit() { closeDayEditModal(); showToast('Day edit is not wired in this build.', ''); }

/* ===== Data import / export ===== */
function readFileAsText(file) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () { resolve(reader.result); };
    reader.onerror = function () { reject(new Error('Could not read file.')); };
    reader.readAsText(file);
  });
}

async function onImportFile(input, type) {
  var file = input.files && input.files[0];
  if (!file) return;
  try {
    var text = await readFileAsText(file);
    var result = importCSV(text, type);
    if (!result.count) {
      showToast('인식된 행이 없습니다.', 'error');
      input.value = '';
      return;
    }
    await putAll(type === 'income' ? 'incomeRecords' : (type === 'expense' ? 'expenseRecords' : 'fixedExpenseRecords'), result.rows);
    showToast(type === 'income' ? 'Income import 완료: ' + result.count + ' 건' : (type === 'expense' ? 'Expense import 완료: ' + result.count + ' 건' : 'Fixed expenses import 완료: ' + result.count + ' 건'), 'success');
    refreshAfterSave();
  } catch (err) {
    showToast('가져오기 실패: ' + (err && err.message ? err.message : 'unknown error'), 'error');
  }
  input.value = '';
}

/* The 3 backup CSVs are built ahead of time (right after the app loads and
   after every save) so that tapping the export button can open the iPhone
   share sheet immediately, inside the tap itself. iOS requires the share
   call to happen directly in the tap handler — waiting for database reads
   first can make it fail. */
var exportCache = null;

async function prepareExportCache() {
  try {
    exportCache = {
      date: todayStr(),
      income: await exportStore('incomeRecords'),
      expense: await exportStore('expenseRecords'),
      fixed: await exportStore('fixedExpenseRecords')
    };
  } catch (err) {
    exportCache = null;
  }
}

function buildExportFiles(cache) {
  return [
    new File([cache.income], 'jenbiz-income-' + cache.date + '.csv', { type: 'text/csv' }),
    new File([cache.expense], 'jenbiz-expense-' + cache.date + '.csv', { type: 'text/csv' }),
    new File([cache.fixed], 'jenbiz-fixed-expenses-' + cache.date + '.csv', { type: 'text/csv' })
  ];
}

function downloadExportFiles(cache) {
  downloadFile('jenbiz-income-' + cache.date + '.csv', cache.income);
  downloadFile('jenbiz-expense-' + cache.date + '.csv', cache.expense);
  downloadFile('jenbiz-fixed-expenses-' + cache.date + '.csv', cache.fixed);
}

function exportAllData() {
  var button = document.getElementById('exportBtn');
  function done() { if (button) { button.disabled = false; } }
  if (button) { button.disabled = true; }

  function attemptShare(cache) {
    var files = buildExportFiles(cache);
    var canShareFiles = false;
    try {
      canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: files });
    } catch (err) {
      canShareFiles = false;
    }
    if (canShareFiles && typeof navigator.share === 'function') {
      navigator.share({ files: files }).then(function () {
        showToast('공유 화면에서 선택한 곳에 저장했습니다.', 'success');
        done();
      }).catch(function (shareErr) {
        if (shareErr && shareErr.name === 'AbortError') { done(); return; }
        downloadExportFiles(cache);
        showToast('공유 화면을 못 열어서 다운로드로 저장했습니다.', 'error');
        done();
      });
      return true;
    }
    return false;
  }

  if (exportCache) {
    if (!attemptShare(exportCache)) {
      downloadExportFiles(exportCache);
      showToast('CSV 파일 3개를 다운로드했습니다.', 'success');
      done();
    }
    return;
  }

  showToast('CSV 준비 중...', '');
  prepareExportCache().then(function () {
    if (exportCache) {
      downloadExportFiles(exportCache);
      showToast('CSV 파일 3개를 다운로드했습니다.', 'success');
    } else {
      showToast('내보내기 실패: 데이터를 읽지 못했습니다.', 'error');
    }
    done();
  });
}

async function clearAllData() {
  if (!confirm('정말 모든 로컬 데이터를 삭제하시겠습니까?')) return;
  await clearStore('incomeRecords');
  await clearStore('expenseRecords');
  await clearStore('fixedExpenseRecords');
  showToast('모든 데이터가 삭제되었습니다.', 'success');
  refreshAfterSave();
}

/* ===== Settings / data stats ===== */
async function renderDataStats() {
  var el = document.getElementById('dataStats');
  if (!el) return;
  var stats = await getDataStats();
  var html = '<div class="settings-stat-grid">';
  html += '<div class="settings-stat"><div class="settings-stat-value">' + stats.incomes + '</div><div class="settings-stat-label">Income Records</div></div>';
  html += '<div class="settings-stat"><div class="settings-stat-value">' + stats.expenses + '</div><div class="settings-stat-label">Expense Records</div></div>';
  html += '<div class="settings-stat"><div class="settings-stat-value">' + formatCurrency(stats.totalIncome) + '</div><div class="settings-stat-label">Total Income</div></div>';
  html += '<div class="settings-stat"><div class="settings-stat-value">' + formatCurrency(stats.totalExpense) + '</div><div class="settings-stat-label">Total Expense</div></div>';
  html += '</div>';
  html += '<div class="settings-note">기간: ' + stats.dateRange + ' (' + stats.monthsCovered + '개월)</div>';
  el.innerHTML = html;
}

function initDateInputs() {
  document.getElementById('incomeDate').addEventListener('change', function () {
    loadDayData(this.value);
  });
  document.getElementById('expenseDate').addEventListener('change', function () {
    loadDayData(this.value);
  });
  document.getElementById('fixedExpenseMonth').addEventListener('change', function () {
    initFixedExpenseList();
  });
}

document.addEventListener('DOMContentLoaded', function () {
  renderVersionInfo();
  requestPersistentStorage();
  announceNewVersion();

  initDates();
  initDateInputs();
  initIncomeMethods();
  initExpenseCategories();
  switchScreen(window.location.hash.replace('#', '') || 'home');

  Promise.all([loadDayData(todayStr()), loadHomeData(), loadMonthlyData(), loadYearlyData(), initFixedExpenseList()]).then(function () {
    renderDataStats();
    prepareExportCache();
  }).catch(function (err) {
    showToast('Init failed: ' + (err && err.message ? err.message : ''), 'error');
  });
});

window.addEventListener('hashchange', function () {
  switchScreen(window.location.hash.replace('#', '') || 'home');
});

document.querySelectorAll('.modal-overlay').forEach(function (overlay) {
  overlay.addEventListener('click', function (event) {
    if (event.target === this) {
      if (this.id === 'updateModal') { dismissUpdateModal(); return; }
      this.classList.remove('show');
    }
  });
});

function showToast(message, type) {
  var toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast ' + (type || '');
  requestAnimationFrame(function () { toast.classList.add('show'); });
  setTimeout(function () { toast.classList.remove('show'); }, 3200);
}

/* ===== Persistent storage request ===== */
function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().then(function (granted) {
        if (granted) showToast('안정적인 저장 모드가 활성화되었습니다', 'success');
      }).catch(function () {});
    }
  } catch (e) {}
}

/* ===== Update popup (app open + settings) ===== */
var swRegistration = null;
var hadControllerAtLoad = false;

function getRegistration() {
  return swRegistration;
}

function announceNewVersion() {
  var info = getAppInfo();
  var lastSeen = null;
  try { lastSeen = window.localStorage.getItem(VERSION_STORAGE_KEY); } catch (e) {}
  if (lastSeen === null) {
    // First-ever open on this device — not an update.
    try { window.localStorage.setItem(VERSION_STORAGE_KEY, info.version); } catch (e) {}
    return;
  }
  if (lastSeen !== info.version) {
    showUpdatePopup('announce');
  }
}

function showUpdatePopup(mode) {
  var modal = document.getElementById('updateModal');
  if (!modal) return;
  var info = getAppInfo();
  var isPending = mode === 'pending';
  var titleEl = document.getElementById('updateModalTitle');
  if (titleEl) titleEl.textContent = isPending ? '새 버전 업데이트가 준비되었습니다' : '앱이 업데이트되었습니다';
  var timeEl = document.getElementById('updateModalTime');
  if (timeEl) timeEl.textContent = 'v' + info.version + ' · ' + formatUpdateMeta(info.updatedAt);
  var hintEl = document.getElementById('updateModalHint');
  if (hintEl) {
    hintEl.textContent = isPending
      ? '지금 업데이트를 누르면 앱이 자동으로 새로고침됩니다. 저장된 데이터는 그대로 유지됩니다.'
      : '새 버전(v' + info.version + ')이 적용되었습니다. 저장된 데이터는 그대로 유지됩니다.';
  }
  var primary = document.getElementById('updateModalPrimary');
  if (primary) {
    primary.textContent = isPending ? '지금 업데이트' : '확인';
    primary.setAttribute('onclick', isPending ? 'applyUpdate()' : 'dismissUpdateModal()');
  }
  var secondary = document.getElementById('updateModalSecondary');
  if (secondary) {
    if (isPending) {
      secondary.style.display = '';
      secondary.textContent = '나중에';
      secondary.setAttribute('onclick', 'dismissUpdateModal()');
    } else {
      secondary.style.display = 'none';
    }
  }
  modal.removeAttribute('hidden');
  modal.classList.add('show');
  modal.dataset.mode = mode;
}

function dismissUpdateModal() {
  var modal = document.getElementById('updateModal');
  if (!modal) return;
  modal.setAttribute('hidden', '');
  modal.classList.remove('show');
  try { window.localStorage.setItem(VERSION_STORAGE_KEY, getAppInfo().version); } catch (e) {}
}

function waitForWaitingWorker(registration, timeoutMs) {
  return new Promise(function (resolve) {
    if (registration && registration.waiting) return resolve(registration.waiting);
    var start = Date.now();
    var iv = setInterval(function () {
      if (registration && registration.waiting) {
        clearInterval(iv);
        resolve(registration.waiting);
      } else if (Date.now() - start >= (timeoutMs || 3000)) {
        clearInterval(iv);
        resolve(null);
      }
    }, 250);
  });
}

function applyUpdate() {
  var registration = getRegistration();
  if (registration && registration.waiting) {
    showToast('업데이트 적용 중...', '');
    registration.waiting.postMessage('SKIP_WAITING');
    return;
  }
  // Nothing pending — the current page is already the latest version.
  dismissUpdateModal();
}

async function checkForUpdate() {
  var registration = getRegistration();
  if (!registration) {
    showToast('업데이트 확인을 지원하지 않는 환경입니다.', 'error');
    return;
  }
  if (registration.waiting) {
    showToast('업데이트 적용 중...', '');
    registration.waiting.postMessage('SKIP_WAITING');
    return;
  }
  showToast('업데이트 확인 중...', '');
  try { await registration.update(); } catch (e) {}
  var waiting = await waitForWaitingWorker(registration, 4000);
  if (waiting) {
    showUpdatePopup('pending');
  } else {
    showToast('이미 최신 버전입니다 (v' + getAppInfo().version + ')', 'success');
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || window.location.protocol === 'file:') return;
  hadControllerAtLoad = !!navigator.serviceWorker.controller;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./service-worker.js').then(function (registration) {
      swRegistration = registration;
      if (registration.waiting) showUpdatePopup('pending');
      registration.onupdatefound = function () {
        var newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdatePopup('pending');
          }
        });
      };
      setTimeout(function () {
        if (registration.waiting) showUpdatePopup('pending');
      }, 1500);
    }).catch(function () {
      // The app still works without offline installation support.
    });
  });
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadControllerAtLoad) window.location.reload();
  });
}

registerServiceWorker();
