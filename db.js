/*!
 * JenBiz Tracker — local-first data layer
 *
 * Data lives in IndexedDB on this device only. It is never uploaded,
 * committed to a repository, or sent anywhere.
 *
 * Records:
 *   incomeRecords:   { date, Venmo, Zelle, Check, Cash, total, timestamp }  // one row per date
 *   expenseRecords:  { date, category, amount, note, timestamp }            // one row per category
 *   fixedExpenseRecords: { month, item, amount, timestamp }                 // one row per fixed item
 *
 * The aggregation math mirrors the original Google Apps Script backend so
 * the numbers match what the Apps Script app showed.
 */
var DB_NAME = 'jenbiz-tracker';
var DB_VERSION = 1;
var DB_STORES = {
  incomeRecords: { keyPath: 'date' },
  expenseRecords: { keyPath: 'id' },
  fixedExpenseRecords: { keyPath: 'id' }
};

function openDB() {
  return new Promise(function (resolve, reject) {
    var request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = function (event) {
      var db = event.target.result;
      for (var name in DB_STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: DB_STORES[name].keyPath });
        }
      }
    };
    request.onsuccess = function () { resolve(request.result); };
    request.onerror = function () { reject(request.error); };
  });
}

function storeRequest(mode, storeName, txMode) {
  return openDB().then(function (db) {
    var tx = db.transaction([storeName], txMode);
    return { db: db, tx: tx, store: tx.objectStore(storeName) };
  });
}

function getAll(storeName) {
  return storeRequest('read', storeName, 'readonly').then(function (ctx) {
    return new Promise(function (resolve, reject) {
      var req = ctx.store.getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { reject(req.error); };
    });
  });
}

function putAll(storeName, records) {
  return openDB().then(function (db) {
    var tx = db.transaction([storeName], 'readwrite');
    var store = tx.objectStore(storeName);
    var count = 0;
    records.forEach(function (record) {
      store.put(record);
      count++;
    });
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(count); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error); };
    });
  });
}

function clearStore(storeName) {
  return openDB().then(function (db) {
    var tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).clear();
    return new Promise(function (resolve, reject) {
      tx.oncomplete = resolve;
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error); };
    });
  });
}

/* ========== Parsing / importing ========== */

function parseCSV(text) {
  // Minimal RFC-4180-ish parser (quotes, embedded commas/newlines)
  var rows = [];
  var row = [];
  var field = '';
  var inQuotes = false;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (ch === '\r') { /* skip */ }
      else field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
}

function formatDateInput(value) {
  // Accept Date objects, yyyy-mm-dd strings, or US dates (e.g. 12/31/2026)
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return '';
    return value.getFullYear() + '-' + String(value.getMonth() + 1).padStart(2, '0') + '-' + String(value.getDate()).padStart(2, '0');
  }
  if (!value) return '';
  var s = String(value).trim();
  if (!s) return '';
  // Already ISO
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  // US m/d/yyyy
  var us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return us[3] + '-' + String(us[1]).padStart(2, '0') + '-' + String(us[2]).padStart(2, '0');
  return '';
}

function importedAmount(value) {
  if (value === null || value === undefined) return 0;
  var s = String(value).replace(/[$,\s]/g, '');
  if (!s) return 0;
  var n = Number(s);
  return isNaN(n) ? 0 : n;
}

function importCSV(text, type) {
  // type: 'income' | 'expense' | 'fixedExpenses'
  var rows = parseCSV(text);
  if (!rows.length) return { count: 0, rows: [] };
  var header = rows.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  function colIndex(names) {
    for (var i = 0; i < header.length; i++) {
      for (var j = 0; j < names.length; j++) {
        if (header[i] === names[j]) return i;
      }
    }
    return -1;
  }
  if (type === 'income') {
    var iDate = colIndex(['date', '날짜', '일자']);
    var iVenmo = colIndex(['venmo', 'venmo금액']);
    var iZelle = colIndex(['zelle', 'zelle금액']);
    var iCheck = colIndex(['check', 'check금액']);
    var iCash = colIndex(['cash', 'cash금액', '현금']);
    var iTotal = colIndex(['total', '합계', 'total금액']);
    if (iDate < 0) throw new Error('CSV에 Date 열이 없습니다.');
    var records = [];
    rows.forEach(function (r) {
      var date = formatDateInput(r[iDate]);
      if (!date) return;
      var venmo = iVenmo >= 0 ? importedAmount(r[iVenmo]) : 0;
      var zelle = iZelle >= 0 ? importedAmount(r[iZelle]) : 0;
      var check = iCheck >= 0 ? importedAmount(r[iCheck]) : 0;
      var cash = iCash >= 0 ? importedAmount(r[iCash]) : 0;
      var total = iTotal >= 0 ? importedAmount(r[iTotal]) : (venmo + zelle + check + cash);
      records.push({ date: date, Venmo: venmo, Zelle: zelle, Check: check, Cash: cash, total: total, timestamp: new Date().toISOString() });
    });
    return { count: records.length, rows: records };
  }
  if (type === 'expense') {
    var iDate2 = colIndex(['date', '날짜', '일자']);
    var iCat = colIndex(['category', '카테고리', 'category이름', '항목']);
    var iAmt = colIndex(['amount', '금액', '액수', 'value']);
    var iNote = colIndex(['note', '메모', '메모내용', 'notes']);
    if (iDate2 < 0 || iAmt < 0) throw new Error('CSV에 Date 열 또는 Amount 열이 없습니다.');
    var records2 = [];
    rows.forEach(function (r) {
      var date = formatDateInput(r[iDate2]);
      var amount = importedAmount(r[iAmt]);
      if (!date || amount <= 0) return;
      var cat = (iCat >= 0 && r[iCat] ? String(r[iCat]).trim() : 'Other');
      // Normalize common Korean category names
      var s = cat;
      var catNorm = normalizeCategory(s);
      records2.push({
        id: date + '|' + catNorm,
        date: date,
        category: catNorm,
        amount: amount,
        note: iNote >= 0 && r[iNote] ? String(r[iNote]).trim() : '',
        timestamp: new Date().toISOString()
      });
    });
    // Merge same date+category rows
    var merged = {};
    records2.forEach(function (rec) {
      var k = rec.date + '|' + rec.category;
      if (!merged[k]) merged[k] = { id: k, date: rec.date, category: rec.category, amount: 0, note: '', timestamp: rec.timestamp };
      merged[k].amount += rec.amount;
      if (rec.note && merged[k].note.indexOf(rec.note) < 0) merged[k].note = (merged[k].note + ' ' + rec.note).trim();
    });
    return { count: Object.keys(merged).length, rows: Object.values(merged) };
  }
  if (type === 'fixedExpenses') {
    var iMonth = colIndex(['month', '대상월']);
    var iItem = colIndex(['item', '항목', 'item이름']);
    var iAmount = colIndex(['amount', '금액']);
    var iId = colIndex(['id', 'itemid']);
    if (iMonth < 0 || iItem < 0 || iAmount < 0) throw new Error('CSV에 Month 열 / Item 열 / Amount 열이 필요합니다.');
    var records3 = [];
    rows.forEach(function (r) {
      var month = String(r[iMonth] || '').trim();
      if (!/^\d{4}-\d{2}$/.test(month)) {
        var d = formatDateInput(r[iMonth]);
        month = d ? d.substring(0, 7) : '';
      }
      var item = String(r[iItem] || '').trim();
      var amount = importedAmount(r[iAmount]);
      if (!month || !item || amount <= 0) return;
      var id = (iId >= 0 && r[iId] ? String(r[iId]).trim() : '') || ('FIX-' + month + '-' + item.replace(/\s/g, ''));
      records3.push({ id: id, month: month, item: item, amount: amount, timestamp: new Date().toISOString() });
    });
    return { count: records3.length, rows: records3 };
  }
  throw new Error('Unknown type: ' + type);
}

function normalizeCategory(cat) {
  if (!cat) return 'Other';
  var s = String(cat).trim();
  if (s === '고정지출' || s.toLowerCase().includes('fixed')) return 'Fixed Expenses';
  if (s === '재료비' || s.toLowerCase().includes('material')) return 'Materials';
  if (s === '가스비' || s.toLowerCase().includes('gas')) return 'Gas & Fuel';
  if (s === '식비' || s.toLowerCase().includes('meal') || s.toLowerCase().includes('food')) return 'Meals';
  if (s === '소모품' || s.toLowerCase().includes('suppl')) return 'Supplies';
  if (s === '기타' || s.toLowerCase().includes('other')) return 'Other';
  return 'Other';
}

function exportStore(storeName) {
  return getAll(storeName).then(function (rows) {
    var csv;
    if (storeName === 'incomeRecords') {
      csv = ['Date,Venmo,Zelle,Check,Cash,Total,Timestamp']
        .concat(rows.map(function (r) {
          return [r.date, r.Venmo || 0, r.Zelle || 0, r.Check || 0, r.Cash || 0, r.total || 0, (r.timestamp || '').substring(0, 10)].join(',');
        })).join('\n');
    } else if (storeName === 'expenseRecords') {
      csv = ['Date,Category,Amount,Note,Timestamp']
        .concat(rows.map(function (r) {
          var note = (r.note || '').replace(/"/g, '""');
          return [r.date, '"' + r.category + '"', (r.amount || 0).toFixed(2), '"' + note + '"', (r.timestamp || '').substring(0, 10)].join(',');
        })).join('\n');
    } else if (storeName === 'fixedExpenseRecords') {
      csv = ['ID,Month,Item,Amount,Timestamp']
        .concat(rows.map(function (r) {
          return [r.id, r.month, '"' + r.item.replace(/"/g, '""') + '"', (r.amount || 0).toFixed(2), (r.timestamp || '').substring(0, 10)].join(',');
        })).join('\n');
    }
    return csv;
  });
}

function downloadFile(filename, text) {
  var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 500);
}

/* ========== Aggregation (mirrors the Apps Script backend) ========== */

function formatDateLocal(date) {
  if (date instanceof Date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  return String(date).substring(0, 10);
}

function getWeekStart(date) {
  var d = new Date(date);
  var day = d.getDay();
  d.setDate(d.getDate() - day);
  return formatDateLocal(d);
}

function getDayData(dateStr) {
  return Promise.all([getAll('incomeRecords'), getAll('expenseRecords')]).then(function (results) {
    var incomeData = results[0];
    var expenseData = results[1];
    var inc = { Cash: 0, Venmo: 0, Zelle: 0, Check: 0 };
    var exp = { 'Fixed Expenses': 0, 'Materials': 0, 'Gas & Fuel': 0, 'Meals': 0, 'Supplies': 0, 'Other': 0 };
    var note = '';
    for (var i = 0; i < incomeData.length; i++) {
      if (incomeData[i].date === dateStr) {
        inc['Venmo'] = Number(incomeData[i].Venmo) || 0;
        inc['Zelle'] = Number(incomeData[i].Zelle) || 0;
        inc['Check'] = Number(incomeData[i].Check) || 0;
        inc['Cash'] = Number(incomeData[i].Cash) || 0;
        break;
      }
    }
    for (var j = 0; j < expenseData.length; j++) {
      if (expenseData[j].date === dateStr) {
        var cat = normalizeCategory(expenseData[j].category);
        exp[cat] = (exp[cat] || 0) + (Number(expenseData[j].amount) || 0);
        if (expenseData[j].note && note.indexOf(expenseData[j].note) < 0) note += expenseData[j].note + ' ';
      }
    }
    return { income: inc, expense: exp, note: note.trim() };
  });
}

function getHomeData() {
  return Promise.all([getAll('incomeRecords'), getAll('expenseRecords')]).then(function (results) {
    var incomeData = results[0];
    var expenseData = results[1];
    var today = formatDateLocal(new Date());
    var now = new Date();

    var todayIncome = 0, todayExpense = 0;
    for (var i = 0; i < incomeData.length; i++) {
      if (incomeData[i].date === today) todayIncome += Number(incomeData[i].total) || 0;
    }
    for (var j = 0; j < expenseData.length; j++) {
      if (expenseData[j].date === today) todayExpense += Number(expenseData[j].amount) || 0;
    }

    var currentWeekStartStr = getWeekStart(now);
    var baseSunday = new Date(currentWeekStartStr + 'T00:00:00');
    var dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var monthNamesEng = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var weeksList = [];

    for (var w = -7; w <= 0; w++) {
      var startD = new Date(baseSunday.getTime() + w * 7 * 24 * 60 * 60 * 1000);
      var endD = new Date(startD.getTime() + 6 * 24 * 60 * 60 * 1000);
      var startStr = formatDateLocal(startD);
      var endStr = formatDateLocal(endD);
      var wInc = 0, wExp = 0;
      var dailyList = [];

      for (var d = 0; d < 7; d++) {
        var tempD = new Date(startD.getTime() + d * 24 * 60 * 60 * 1000);
        var dStr = formatDateLocal(tempD);
        var dayInc = 0;
        for (var ii = 0; ii < incomeData.length; ii++) {
          if (incomeData[ii].date === dStr) dayInc += Number(incomeData[ii].total) || 0;
        }
        dailyList.push({ date: dStr, dayName: dayNames[tempD.getDay()], income: dayInc });
      }

      for (var i2 = 0; i2 < incomeData.length; i2++) {
        var rDate = incomeData[i2].date;
        if (rDate >= startStr && rDate <= endStr) wInc += Number(incomeData[i2].total) || 0;
      }
      for (var j2 = 0; j2 < expenseData.length; j2++) {
        var rDate2 = expenseData[j2].date;
        if (rDate2 >= startStr && rDate2 <= endStr) wExp += Number(expenseData[j2].amount) || 0;
      }

      var shortStart = startStr.split('-').slice(1).join('/');
      var shortEnd = endStr.split('-').slice(1).join('/');
      var label = w === 0 ? 'This Week (' + shortStart + ' - ' + shortEnd + ')'
        : (w === -1 ? 'Last Week (' + shortStart + ' - ' + shortEnd + ')'
          : Math.abs(w) + ' Wks Ago (' + shortStart + ' - ' + shortEnd + ')');

      weeksList.push({ offset: w, label: label, startDate: startStr, endDate: endStr, income: wInc, expense: wExp, profit: wInc - wExp, daily: dailyList });
    }

    var nowY = now.getFullYear();
    var nowM = now.getMonth() + 1;
    var monthsList = [];
    for (var mo = -11; mo <= 0; mo++) {
      var targetM = nowM + mo;
      var targetY = nowY;
      while (targetM < 1) { targetM += 12; targetY -= 1; }
      var mStr = targetY + '-' + String(targetM).padStart(2, '0');
      var mInc = 0, mExp = 0;
      var byMethod = {}; ['Cash', 'Venmo', 'Zelle', 'Check'].forEach(function (m) { byMethod[m] = 0; });
      var byCat = {}; ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'].forEach(function (c) { byCat[c] = 0; });

      for (var i3 = 0; i3 < incomeData.length; i3++) {
        var rDate3 = incomeData[i3].date;
        if (rDate3 && rDate3.startsWith(mStr)) {
          mInc += Number(incomeData[i3].total) || 0;
          byMethod['Cash'] += Number(incomeData[i3].Cash) || 0;
          byMethod['Venmo'] += Number(incomeData[i3].Venmo) || 0;
          byMethod['Zelle'] += Number(incomeData[i3].Zelle) || 0;
          byMethod['Check'] += Number(incomeData[i3].Check) || 0;
        }
      }
      for (var j3 = 0; j3 < expenseData.length; j3++) {
        var rDate4 = expenseData[j3].date;
        if (rDate4 && rDate4.startsWith(mStr)) {
          var amt = Number(expenseData[j3].amount) || 0;
          mExp += amt;
          var normCat = normalizeCategory(expenseData[j3].category);
          if (byCat.hasOwnProperty(normCat)) byCat[normCat] += amt;
          else byCat['Other'] += amt;
        }
      }
      var mName = monthNamesEng[targetM - 1];
      var label2 = mo === 0 ? mName + ' ' + targetY + ' (Current)'
        : (mo === -1 ? mName + ' ' + targetY + ' (Last Month)' : mName + ' ' + targetY);
      monthsList.push({ offset: mo, monthStr: mStr, label: label2, income: mInc, expense: mExp, profit: mInc - mExp, byMethod: byMethod, byCategory: byCat });
    }

    return {
      currentDate: today,
      today: { income: todayIncome, expense: todayExpense, profit: todayIncome - todayExpense },
      weeksList: weeksList,
      monthsList: monthsList
    };
  });
}

function getMonthlyData(monthStr) {
  return Promise.all([getAll('incomeRecords'), getAll('expenseRecords')]).then(function (results) {
    var incomeData = results[0];
    var expenseData = results[1];
    var parts = monthStr.split('-');
    var year = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10);
    var daysInMonth = new Date(year, month, 0).getDate();
    var dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var dailyData = [];

    for (var d = 1; d <= daysInMonth; d++) {
      var dateStr = monthStr + '-' + String(d).padStart(2, '0');
      var dayIncome = 0, dayExpense = 0;
      var dayByMethod = {}; ['Cash', 'Venmo', 'Zelle', 'Check'].forEach(function (m) { dayByMethod[m] = 0; });
      for (var i = 0; i < incomeData.length; i++) {
        if (incomeData[i].date === dateStr) {
          dayByMethod['Cash'] = Number(incomeData[i].Cash) || 0;
          dayByMethod['Venmo'] = Number(incomeData[i].Venmo) || 0;
          dayByMethod['Zelle'] = Number(incomeData[i].Zelle) || 0;
          dayByMethod['Check'] = Number(incomeData[i].Check) || 0;
          dayIncome += Number(incomeData[i].total) || (dayByMethod['Cash'] + dayByMethod['Venmo'] + dayByMethod['Zelle'] + dayByMethod['Check']);
        }
      }
      for (var j = 0; j < expenseData.length; j++) {
        if (expenseData[j].date === dateStr) dayExpense += Number(expenseData[j].amount) || 0;
      }
      var dow = new Date(year, month - 1, d).getDay();
      dailyData.push({ date: dateStr, day: dayNames[dow], income: dayIncome, expense: dayExpense, profit: dayIncome - dayExpense, byMethod: dayByMethod });
    }

    var monthIncome = dailyData.reduce(function (s, d2) { return s + d2.income; }, 0);
    var monthExpense = dailyData.reduce(function (s, d2) { return s + d2.expense; }, 0);

    var fullDayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var dayOfWeekAvg = {}; var dayOfWeekCount = {};
    fullDayNames.forEach(function (n) { dayOfWeekAvg[n] = 0; dayOfWeekCount[n] = 0; });
    for (var k = 0; k < dailyData.length; k++) {
      var day = dailyData[k];
      if (day.income > 0 || day.expense > 0) {
        var dow2 = new Date(day.date + 'T00:00:00').getDay();
        var name = fullDayNames[dow2];
        dayOfWeekAvg[name] += day.profit; dayOfWeekCount[name]++;
      }
    }
    for (var n = 0; n < fullDayNames.length; n++) {
      var nm = fullDayNames[n];
      if (dayOfWeekCount[nm] > 0) dayOfWeekAvg[nm] = dayOfWeekAvg[nm] / dayOfWeekCount[nm];
    }

    return { month: monthStr, dailyData: dailyData, monthIncome: monthIncome, monthExpense: monthExpense, monthProfit: monthIncome - monthExpense, dayOfWeekAvg: dayOfWeekAvg };
  });
}

function getYearlyData(year) {
  return Promise.all([getAll('incomeRecords'), getAll('expenseRecords')]).then(function (results) {
    var incomeData = results[0];
    var expenseData = results[1];
    var monthlyData = [];
    var monthNamesEng = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (var m = 0; m < 12; m++) {
      var monthStr = year + '-' + String(m + 1).padStart(2, '0');
      var monthIncome = 0, monthExpense = 0;
      var monthByMethod = {}; ['Cash', 'Venmo', 'Zelle', 'Check'].forEach(function (x) { monthByMethod[x] = 0; });
      var monthByCategory = {}; ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'].forEach(function (x) { monthByCategory[x] = 0; });

      for (var i = 0; i < incomeData.length; i++) {
        if (incomeData[i].date && incomeData[i].date.startsWith(monthStr)) {
          monthByMethod['Cash'] += Number(incomeData[i].Cash) || 0;
          monthByMethod['Venmo'] += Number(incomeData[i].Venmo) || 0;
          monthByMethod['Zelle'] += Number(incomeData[i].Zelle) || 0;
          monthByMethod['Check'] += Number(incomeData[i].Check) || 0;
          monthIncome += Number(incomeData[i].total) || 0;
        }
      }
      for (var j = 0; j < expenseData.length; j++) {
        if (expenseData[j].date && expenseData[j].date.startsWith(monthStr)) {
          var normCat = normalizeCategory(expenseData[j].category);
          var amount = Number(expenseData[j].amount) || 0;
          if (monthByCategory.hasOwnProperty(normCat)) monthByCategory[normCat] += amount;
          else monthByCategory['Other'] += amount;
          monthExpense += amount;
        }
      }

      monthlyData.push({
        month: shortMonths[m], fullMonthName: monthNamesEng[m],
        income: monthIncome, expense: monthExpense, profit: monthIncome - monthExpense,
        byMethod: monthByMethod, byCategory: monthByCategory
      });
    }

    var yearIncome = monthlyData.reduce(function (s, x) { return s + x.income; }, 0);
    var yearExpense = monthlyData.reduce(function (s, x) { return s + x.expense; }, 0);
    var bestMonth = monthlyData[0];
    for (var k = 0; k < monthlyData.length; k++) if (monthlyData[k].profit > bestMonth.profit) bestMonth = monthlyData[k];

    var yearlyByMethod = {}; ['Cash', 'Venmo', 'Zelle', 'Check'].forEach(function (x) { yearlyByMethod[x] = 0; });
    for (var mi = 0; mi < monthlyData.length; mi++) {
      for (var meth = 0; meth < 4; meth++) {
        var mName = ['Cash', 'Venmo', 'Zelle', 'Check'][meth];
        yearlyByMethod[mName] += monthlyData[mi].byMethod[mName];
      }
    }

    var yearlyByCategory = {}; ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'].forEach(function (c) { yearlyByCategory[c] = 0; });
    for (var mi2 = 0; mi2 < monthlyData.length; mi2++) {
      for (var cat = 0; cat < 6; cat++) {
        var cName = ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'][cat];
        yearlyByCategory[cName] += monthlyData[mi2].byCategory[cName];
      }
    }

    return {
      year: year, monthlyData: monthlyData, yearIncome: yearIncome, yearExpense: yearExpense,
      yearProfit: yearIncome - yearExpense,
      bestMonth: bestMonth, yearlyByMethod: yearlyByMethod, yearlyByCategory: yearlyByCategory
    };
  });
}

function getDataStats() {
  return Promise.all([getAll('incomeRecords'), getAll('expenseRecords'), getAll('fixedExpenseRecords')]).then(function (results) {
    var inc = results[0];
    var exp = results[1];
    var fixed = results[2];
    var byMethod = {}; ['Cash', 'Venmo', 'Zelle', 'Check'].forEach(function (m) { byMethod[m] = 0; });
    var total = 0;
    for (var i = 0; i < inc.length; i++) {
      byMethod['Cash'] += Number(inc[i].Cash) || 0;
      byMethod['Venmo'] += Number(inc[i].Venmo) || 0;
      byMethod['Zelle'] += Number(inc[i].Zelle) || 0;
      byMethod['Check'] += Number(inc[i].Check) || 0;
      total += Number(inc[i].total) || 0;
    }
    var expenseTotal = exp.reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
    var monthSet = {};
    inc.forEach(function (r) { if (r.date) monthSet[r.date.substring(0, 7)] = true; });
    exp.forEach(function (r) { if (r.date) monthSet[r.date.substring(0, 7)] = true; });
    var monthList = Object.keys(monthSet).sort();
    var dateRange = monthList.length ? monthList[0] + ' ~ ' + monthList[monthList.length - 1] : '—';
    return {
      incomes: inc.length,
      expenses: exp.length,
      fixedExpenses: fixed.length,
      totalIncome: total,
      totalExpense: expenseTotal,
      totalProfit: total - expenseTotal,
      monthsCovered: monthList.length,
      dateRange: dateRange,
      byMethod: byMethod
    };
  });
}

function saveIncomeRecord(date, amounts) {
  // amounts: { Cash, Venmo, Zelle, Check }
  var total = (Number(amounts.Cash) || 0) + (Number(amounts.Venmo) || 0) + (Number(amounts.Zelle) || 0) + (Number(amounts.Check) || 0);
  var record = {
    date: date,
    Cash: Number(amounts.Cash) || 0,
    Venmo: Number(amounts.Venmo) || 0,
    Zelle: Number(amounts.Zelle) || 0,
    Check: Number(amounts.Check) || 0,
    total: total,
    timestamp: new Date().toISOString()
  };
  return openDB().then(function (db) {
    var tx = db.transaction(['incomeRecords'], 'readwrite');
    tx.objectStore('incomeRecords').put(record);
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve({ success: true, date: date, total: total }); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error); };
    });
  });
}

function saveExpenseRecord(date, amounts, note) {
  // amounts: { 'Fixed Expenses', 'Materials', ... }
  var expStore = 'expenseRecords';
  return getAll(expStore).then(function (existing) {
    var toDelete = existing.filter(function (r) { return r.date === date; });
    return openDB().then(function (db) {
      var tx = db.transaction([expStore], 'readwrite');
      var store = tx.objectStore(expStore);
      toDelete.forEach(function (r) { store.delete(r.id); });
      ['Fixed Expenses', 'Materials', 'Gas & Fuel', 'Meals', 'Supplies', 'Other'].forEach(function (category) {
        var amount = Number(amounts[category]) || 0;
        if (amount > 0) {
          store.put({
            id: date + '|' + category,
            date: date,
            category: category,
            amount: amount,
            note: note || '',
            timestamp: new Date().toISOString()
          });
        }
      });
      return new Promise(function (resolve, reject) {
        tx.oncomplete = function () { resolve({ success: true, date: date, total: Object.keys(amounts).reduce(function (s, k) { return s + (Number(amounts[k]) || 0); }, 0) }); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  });
}

function applyFixedExpensesRecord(month) {
  return getAll('fixedExpenseRecords').then(function (existing) {
    var monthFixed = existing.filter(function (r) { return r.month === month; });
    if (monthFixed.length) return { success: false, message: 'Fixed expenses for ' + month + ' have already been applied.' };
    var defaultItems = [
      { item: 'House Rent', amount: 987 },
      { item: 'Health Insurance', amount: 350 },
      { item: 'Electricity', amount: 200 },
      { item: 'Phone Bill', amount: 114 },
      { item: 'Car Insurance', amount: 85 },
      { item: 'Shop Rent', amount: 1734 },
      { item: 'Liability Insurance', amount: 12.50 },
      { item: 'Amazon Membership', amount: 15.89 }
    ];
    return putAll('fixedExpenseRecords', defaultItems.map(function (item) {
      return {
        id: 'FIX-' + month + '-' + item.item.replace(/\s/g, ''),
        month: month,
        item: item.item,
        amount: item.amount,
        timestamp: new Date().toISOString()
      };
    })).then(function () {
      // also seed one "Fixed Expenses" expense row for the first day of the month
      var firstDay = month + '-01';
      // merge into one row for the date
      var merged = {
        id: firstDay + '|Fixed Expenses',
        date: firstDay,
        category: 'Fixed Expenses',
        amount: defaultItems.reduce(function (s, x) { return s + x.amount; }, 0),
        note: 'Auto-applied: ' + defaultItems.map(function (x) { return x.item; }).join(', '),
        timestamp: new Date().toISOString()
      };
      return putAll('expenseRecords', [merged]).then(function () {
        return { success: true, message: 'Successfully applied ' + defaultItems.length + ' fixed expenses for ' + month + '.' };
      });
    });
  });
}
