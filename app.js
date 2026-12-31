/*!
 * JenBiz Tracker — visual demo
 * All amounts are fake demo data. Nothing is saved or uploaded.
 */
/* Visual demo only. All amounts are fake and no data is uploaded. */
var state = {
  currentScreen: 'home',
  currentMonth: '2026-12',
  currentYear: '2026',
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
var VERSION_STORAGE_KEY = 'jenbiz.lastSeenVersion';

function getAppInfo() { return VERSION_INFO; }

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
  var bannerTime = document.getElementById('updateBannerTime');
  if (bannerTime) bannerTime.textContent = meta;
}

function maybeShowUpdateBanner() {
  var banner = document.getElementById('updateBanner');
  if (!banner) return;
  try {
    var lastSeen = window.localStorage.getItem(VERSION_STORAGE_KEY);
    if (lastSeen !== getAppInfo().version) {
      banner.removeAttribute('hidden');
      banner.classList.add('show');
    } else {
      banner.setAttribute('hidden', '');
      banner.classList.remove('show');
    }
  } catch (e) {
    banner.setAttribute('hidden', '');
    banner.classList.remove('show');
  }
}

function dismissUpdateBanner() {
  var banner = document.getElementById('updateBanner');
  if (banner) {
    banner.setAttribute('hidden', '');
    banner.classList.remove('show');
  }
  try { window.localStorage.setItem(VERSION_STORAGE_KEY, getAppInfo().version); } catch (e) {}
}

var PAYMENT_METHODS = ['Cash', 'Venmo', 'Zelle', 'Check'];
var EXPENSE_CATEGORIES = ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'];
var DEMO_DATE = '2026-12-31';
var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

var demoWeek = {
  label: 'This Week (12/27 - 01/02)',
  startDate: '12/27',
  endDate: '01/02',
  income: 300,
  expense: 0,
  profit: 300,
  daily: [
    { date: '2026-12-28', dayName: 'Mon', income: 100 },
    { date: '2026-12-29', dayName: 'Tue', income: 200 },
    { date: '2026-12-30', dayName: 'Wed', income: 0 },
    { date: '2026-12-31', dayName: 'Thu', income: 0 },
    { date: '2027-01-01', dayName: 'Fri', income: 0 },
    { date: '2027-01-02', dayName: 'Sat', income: 0 }
  ]
};

var demoMonth = {
  label: 'Dec 2026 (Current)',
  monthStr: '2026-12',
  income: 1000,
  expense: 150,
  profit: 850,
  byMethod: { Cash: 400, Venmo: 300, Zelle: 200, Check: 100 },
  byCategory: { 'Fixed Expenses': 0, 'Materials': 30, 'Gas & Fuel': 40, 'Meals': 50, 'Supplies': 20, 'Other': 10 }
};

var demoHomeData = {
  currentDate: DEMO_DATE,
  today: { income: 0, expense: 0, profit: 0 },
  weeksList: [demoWeek],
  monthsList: [demoMonth]
};

var demoMonthlyData = {
  month: '2026-12',
  monthIncome: 1000,
  monthExpense: 150,
  monthProfit: 850,
  dailyData: [
    { date: '2026-12-15', day: 'Tue', income: 100, expense: 10 },
    { date: '2026-12-16', day: 'Wed', income: 200, expense: 20 },
    { date: '2026-12-17', day: 'Thu', income: 300, expense: 30 },
    { date: '2026-12-18', day: 'Fri', income: 400, expense: 40 },
    { date: '2026-12-19', day: 'Sat', income: 500, expense: 50 },
    { date: '2026-12-20', day: 'Sun', income: 0, expense: 0 },
    { date: '2026-12-21', day: 'Mon', income: 600, expense: 60 },
    { date: '2026-12-22', day: 'Tue', income: 700, expense: 70 },
    { date: '2026-12-23', day: 'Wed', income: 800, expense: 80 },
    { date: '2026-12-24', day: 'Thu', income: 900, expense: 90 },
    { date: '2026-12-25', day: 'Fri', income: 1000, expense: 100 },
    { date: '2026-12-26', day: 'Sat', income: 1100, expense: 110 }
  ].map(function (day) {
    day.profit = day.income - day.expense;
    return day;
  }),
  dayOfWeekAvg: { Sunday: 0, Monday: 50, Tuesday: 75, Wednesday: 100, Thursday: 125, Friday: 60, Saturday: 80 }
};

var demoYearlyData = {
  yearIncome: 12000,
  yearExpense: 1800,
  yearProfit: 10200,
  monthlyData: [
    { fullMonthName: 'January', income: 0, expense: 0, profit: 0 },
    { fullMonthName: 'February', income: 0, expense: 0, profit: 0 },
    { fullMonthName: 'March', income: 0, expense: 0, profit: 0 },
    { fullMonthName: 'April', income: 0, expense: 0, profit: 0 },
    { fullMonthName: 'May', income: 0, expense: 0, profit: 0 },
    { fullMonthName: 'June', income: 500, expense: 50, profit: 450 },
    { fullMonthName: 'July', income: 700, expense: 70, profit: 630 },
    { fullMonthName: 'August', income: 800, expense: 80, profit: 720 },
    { fullMonthName: 'September', income: 900, expense: 90, profit: 810 },
    { fullMonthName: 'October', income: 1000, expense: 100, profit: 900 },
    { fullMonthName: 'November', income: 1100, expense: 110, profit: 990 },
    { fullMonthName: 'December', income: 1000, expense: 150, profit: 850 }
  ],
  bestMonth: { fullMonthName: 'December', profit: 850 },
  yearlyByMethod: { Cash: 5000, Venmo: 3000, Zelle: 2000, Check: 2000 },
  yearlyByCategory: { 'Fixed Expenses': 0, 'Materials': 300, 'Gas & Fuel': 400, 'Meals': 500, 'Supplies': 300, 'Other': 300 }
};

function formatCurrency(amount) {
  return '$' + Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function initDates() {
  var date = new Date(DEMO_DATE + 'T00:00:00');
  document.getElementById('headerDate').textContent = date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' });
  document.getElementById('incomeDate').value = DEMO_DATE;
  document.getElementById('expenseDate').value = DEMO_DATE;
  document.getElementById('fixedExpenseMonth').value = state.currentMonth;
  document.getElementById('monthLabel').textContent = 'December 2026';
  document.getElementById('yearLabel').textContent = '2026';
  loadDayData(DEMO_DATE);
  loadHomeData();
  loadMonthlyData();
  loadYearlyData();
}

function loadDayData() {
  PAYMENT_METHODS.forEach(function (method) {
    state.incomeAmounts[method] = 0;
    var element = document.getElementById('income-' + method);
    if (element) element.textContent = formatCurrency(0);
  });
  EXPENSE_CATEGORIES.forEach(function (category) {
    state.expenseAmounts[category] = 0;
    var element = document.getElementById('expense-' + category);
    if (element) element.textContent = formatCurrency(0);
  });
  document.getElementById('expenseNote').value = '';
  updateIncomeTotal();
  updateExpenseTotal();
}

function switchScreen(screenName) {
  if (!document.getElementById('screen-' + screenName)) screenName = 'home';
  state.currentScreen = screenName;
  document.querySelectorAll('.screen').forEach(function (element) { element.classList.remove('active'); });
  document.getElementById('screen-' + screenName).classList.add('active');
  if (screenName === 'settings') renderVersionInfo();
  if (screenName === 'home') maybeShowUpdateBanner();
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
  showToast('Demo only — no data was uploaded.', '');
}

function saveExpense() {
  showToast('Demo only — no data was uploaded.', '');
}

function horizontalStat(label, value, type) {
  var valueClass = type === 'profit' ? (value >= 0 ? 'income' : 'negative') : type;
  return '<div class="stat-card ' + type + '"><div class="stat-label">' + label + '</div><div class="stat-value ' + valueClass + '">' + formatCurrency(value) + '</div></div>';
}

function barRow(label, amount, total, type) {
  var percent = total > 0 ? amount / total * 100 : 0;
  return '<div class="bar-container"><div class="bar-label">' + label + '</div><div class="bar-track"><div class="bar-fill ' + type + '" style="width:' + Math.max(percent, amount > 0 ? 4 : 0) + '%"></div></div><div class="bar-value">' + formatCurrency(amount) + '</div></div>';
}

function loadHomeData() {
  renderHome(demoHomeData);
}

function renderHome(data) {
  state.homeData = data;
  state.homeWeekIdx = data.weeksList.length - 1;
  state.homeMonthIdx = data.monthsList.length - 1;
  document.getElementById('homeLoading').style.display = 'none';
  var today = data.today;
  var html = '<div class="card"><div class="card-title-bar"><span class="card-title">Today\'s Activity (' + data.currentDate + ')</span></div>';
  html += '<div class="stat-row horizontal mt-8">' + horizontalStat('INCOME', today.income, 'income') + horizontalStat('EXPENSE', today.expense, 'expense') + horizontalStat('NET PROFIT', today.profit, 'profit') + '</div></div>';
  html += '<div class="card" id="homeDailyContainer"><div class="card-title-bar"><span class="card-title" id="hwDailyTitle"></span></div><table class="data-table mt-8"><thead><tr><th style="text-align:left">Date</th><th style="text-align:center">Day</th><th style="text-align:right">Income</th></tr></thead><tbody id="hwDailyBody"></tbody></table></div>';
  html += '<div class="card highlight-card" id="homeWeekContainer"><div class="card-title-bar"><span class="card-title">Weekly Summary</span><div class="nav-arrows"><button class="nav-arrow" onclick="moveHomeWeek(-1)">&lt;</button><span class="period-badge" id="hwLabel"></span><button class="nav-arrow" onclick="moveHomeWeek(1)">&gt;</button></div></div><div class="stat-row horizontal" id="hwStatRow"></div></div>';
  html += '<div class="card highlight-card mt-12" id="homeMonthContainer"><div class="card-title-bar"><span class="card-title">Monthly Performance</span><div class="nav-arrows"><button class="nav-arrow" onclick="moveHomeMonth(-1)">&lt;</button><span class="period-badge" id="hmLabel"></span><button class="nav-arrow" onclick="moveHomeMonth(1)">&gt;</button></div></div><div class="stat-row horizontal" id="hmStatRow"></div></div>';
  html += '<div class="card"><div class="card-title-bar"><span class="card-title" id="hmMethodTitle"></span></div><div id="hmMethodContainer" class="mt-8"></div></div>';
  html += '<div class="card"><div class="card-title-bar"><span class="card-title" id="hmCatTitle"></span></div><div id="hmCatContainer" class="mt-8"></div></div>';
  document.getElementById('homeContent').innerHTML = html;
  document.getElementById('homeContent').style.display = 'block';
  updateHomeWeekView();
  updateHomeMonthView();
}

function updateHomeWeekView() {
  var week = state.homeData.weeksList[state.homeWeekIdx];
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
  document.getElementById('hmLabel').textContent = month.label;
  document.getElementById('hmStatRow').innerHTML = horizontalStat('MONTHLY INCOME', month.income, 'income') + horizontalStat('MONTHLY EXPENSE', month.expense, 'expense') + horizontalStat('NET PROFIT', month.profit, 'profit');
  document.getElementById('hmMethodTitle').textContent = 'Income by Payment Method (' + month.monthStr + ')';
  document.getElementById('hmMethodContainer').innerHTML = PAYMENT_METHODS.map(function (method) { return barRow(method, month.byMethod[method] || 0, month.income, 'income'); }).join('');
  document.getElementById('hmCatTitle').textContent = 'Expenses by Category (' + month.monthStr + ')';
  document.getElementById('hmCatContainer').innerHTML = EXPENSE_CATEGORIES.map(function (category) { return barRow(category, month.byCategory[category] || 0, month.expense, 'expense'); }).join('');
}

function moveHomeWeek(delta) {
  var next = state.homeWeekIdx + delta;
  if (next < 0 || next >= state.homeData.weeksList.length) { showToast('Demo week only.', ''); return; }
  state.homeWeekIdx = next;
  updateHomeWeekView();
}

function moveHomeMonth(delta) {
  var next = state.homeMonthIdx + delta;
  if (next < 0 || next >= state.homeData.monthsList.length) { showToast('Demo month only.', ''); return; }
  state.homeMonthIdx = next;
  updateHomeMonthView();
}

function loadMonthlyData() {
  var data = demoMonthlyData;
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
  var maxAverage = Math.max.apply(null, days.map(function (day) { return Math.abs(data.dayOfWeekAvg[day]); }));
  html += '<div class="card mt-12"><div class="card-title-bar"><span class="card-title">Average Daily Profit Analysis</span></div><div class="mt-8">';
  days.forEach(function (day) {
    var average = data.dayOfWeekAvg[day];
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
  document.getElementById('monthLabel').textContent = MONTH_NAMES[month - 1] + ' ' + year;
  loadMonthlyData();
}

function loadYearlyData() {
  var data = demoYearlyData;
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
    var amount = data.yearlyByMethod[method];
    html += barRow(method, amount, maxMethod, 'income');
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
  state.currentYear = String(parseInt(state.currentYear, 10) + delta);
  document.getElementById('yearLabel').textContent = state.currentYear;
  loadYearlyData();
}

function initFixedExpenseList() {
  var items = [{ item: 'Demo Rent', amount: 100 }, { item: 'Demo Utilities', amount: 50 }];
  var total = items.reduce(function (sum, item) { return sum + item.amount; }, 0);
  document.getElementById('fixedExpenseList').innerHTML = items.map(function (item) { return '<tr><td>' + item.item + '</td><td>' + formatCurrency(item.amount) + '</td></tr>'; }).join('');
  document.getElementById('fixedExpenseTotal').textContent = formatCurrency(total);
}

function showFixedExpenseModal() { document.getElementById('fixedExpenseModal').classList.add('show'); }
function closeFixedExpenseModal() { document.getElementById('fixedExpenseModal').classList.remove('show'); }
function applyFixedExpenses() { closeFixedExpenseModal(); showToast('Demo only — no data was uploaded.', ''); }
function updateDayEditTotal() { document.getElementById('dayEditTotal').textContent = formatCurrency(0); }
function closeDayEditModal() { document.getElementById('dayEditModal').classList.remove('show'); }
function saveDayEdit() { closeDayEditModal(); showToast('Demo only — no data was uploaded.', ''); }

function showToast(message, type) {
  var toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast ' + (type || '');
  requestAnimationFrame(function () { toast.classList.add('show'); });
  setTimeout(function () { toast.classList.remove('show'); }, 3200);
}

document.addEventListener('DOMContentLoaded', function () {
  renderVersionInfo();
  maybeShowUpdateBanner();
  var bannerClose = document.getElementById('updateBannerClose');
  if (bannerClose) bannerClose.addEventListener('click', dismissUpdateBanner);
  initDates();
  initIncomeMethods();
  initExpenseCategories();
  initFixedExpenseList();
  var initialScreen = window.location.hash.replace('#', '') || 'home';
  switchScreen(initialScreen);
});

window.addEventListener('hashchange', function () {
  switchScreen(window.location.hash.replace('#', '') || 'home');
});

document.querySelectorAll('.modal-overlay').forEach(function (overlay) {
  overlay.addEventListener('click', function (event) {
    if (event.target === this) this.classList.remove('show');
  });
});

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./service-worker.js').catch(function () {
      // The visual demo still works without offline installation support.
    });
  });
}
