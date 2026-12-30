/* global TrackerDB */
(function () {
  'use strict';

  const PAYMENT_METHODS = [
    { key: 'cash', label: '현금', inputId: 'incomeCash' },
    { key: 'venmo', label: 'Venmo', inputId: 'incomeVenmo' },
    { key: 'zelle', label: 'Zelle', inputId: 'incomeZelle' },
    { key: 'check', label: 'Check', inputId: 'incomeCheck' }
  ];

  const EXPENSE_CATEGORIES = [
    { value: 'Fixed Expenses', label: '고정지출' },
    { value: 'Materials', label: '재료비' },
    { value: 'Gas & Fuel', label: '가스 · 유류비' },
    { value: 'Meals', label: '식비' },
    { value: 'Supplies', label: '소모품' },
    { value: 'Other', label: '기타' }
  ];

  const state = {
    income: [],
    expenses: [],
    fixedTemplates: [],
    fixedApplications: [],
    meta: [],
    dashboardDate: '',
    incomeListDate: '',
    expenseListDate: '',
    editingExpenseId: null,
    editingTemplateId: null,
    storagePersistent: false
  };

  let toastTimer = null;
  let deferredInstallPrompt = null;
  let firebaseAuthGeneration = 0;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(value) {
    const number = Number(value);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(Number.isFinite(number) ? number : 0);
  }

  function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString + 'T00:00:00');
    if (Number.isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString('ko-KR', {
      year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
    });
  }

  function toISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function addDays(dateString, days) {
    const parts = dateString.split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function currentMonth() {
    return todayISO().slice(0, 7);
  }

  function currentYear() {
    return String(new Date().getFullYear());
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function makeId(prefix) {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}-${window.crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function categoryLabel(value) {
    const category = EXPENSE_CATEGORIES.find((item) => item.value === value);
    return category ? category.label : value || '기타';
  }

  function asAmount(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  }

  function incomeTotal(record) {
    if (!record) return 0;
    return PAYMENT_METHODS.reduce((sum, method) => sum + asAmount(record[method.key]), 0);
  }

  function sumExpenses(records) {
    return records.reduce((sum, record) => sum + asAmount(record.amount), 0);
  }

  function showToast(message, isError) {
    const toast = $('#toast');
    if (!toast) return;
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle('error', Boolean(isError));
    toast.hidden = false;
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function handleError(error) {
    if (error && error.code === 'permission-denied') {
      showToast('이 계정은 조회 전용입니다. 소유자만 기록을 변경할 수 있습니다.', true);
      return;
    }
    console.error(error);
    showToast(error && error.message ? error.message : '작업 중 오류가 발생했습니다.', true);
  }

  function guard(callback) {
    return (event) => {
      Promise.resolve(callback(event)).catch(handleError);
    };
  }

  function showTab(tabName) {
    $$('[data-tab]').forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === tabName);
    });
    $$('[data-panel]').forEach((panel) => {
      const active = panel.dataset.panel === tabName;
      panel.hidden = !active;
      panel.classList.toggle('active', active);
    });
  }

  function setDefaultDates() {
    const today = todayISO();
    const month = currentMonth();
    const year = currentYear();
    state.dashboardDate = today;
    state.incomeListDate = today;
    state.expenseListDate = today;

    $('#dashboardDate').value = today;
    $('#incomeDate').value = today;
    $('#incomeListDate').value = today;
    $('#expenseDate').value = today;
    $('#expenseListDate').value = today;
    $('#fixedMonth').value = month;
    $('#statsMonth').value = month;
    $('#statsYear').value = year;
  }

  async function ensureDemoData() {
    const initialized = await TrackerDB.get('meta', 'initialized');
    if (initialized) return;

    const today = todayISO();
    const yesterday = addDays(today, -1);
    const fiveDaysAgo = addDays(today, -5);
    const previousMonthDate = addDays(today, -35);
    const previousMonth = previousMonthDate.slice(0, 7);
    const timestamp = nowISO();

    const incomeRows = [
      {
        date: today, year: today.slice(0, 4), month: today.slice(0, 7),
        cash: 1200, venmo: 800, zelle: 0, check: 0, total: 2000,
        createdAt: timestamp, updatedAt: timestamp, isDemo: true
      },
      {
        date: yesterday, year: yesterday.slice(0, 4), month: yesterday.slice(0, 7),
        cash: 0, venmo: 500, zelle: 300, check: 0, total: 800,
        createdAt: timestamp, updatedAt: timestamp, isDemo: true
      },
      {
        date: fiveDaysAgo, year: fiveDaysAgo.slice(0, 4), month: fiveDaysAgo.slice(0, 7),
        cash: 0, venmo: 0, zelle: 0, check: 1500, total: 1500,
        createdAt: timestamp, updatedAt: timestamp, isDemo: true
      }
    ];

    const expenseRows = [
      {
        id: 'demo-expense-materials', date: today, year: today.slice(0, 4), month: today.slice(0, 7),
        category: 'Materials', amount: 45.5, note: '예시 재료비', createdAt: timestamp,
        updatedAt: timestamp, isDemo: true
      },
      {
        id: 'demo-expense-meals', date: yesterday, year: yesterday.slice(0, 4), month: yesterday.slice(0, 7),
        category: 'Meals', amount: 32, note: '예시 식비', createdAt: timestamp,
        updatedAt: timestamp, isDemo: true
      },
      {
        id: 'demo-expense-gas', date: fiveDaysAgo, year: fiveDaysAgo.slice(0, 4), month: fiveDaysAgo.slice(0, 7),
        category: 'Gas & Fuel', amount: 60, note: '예시 유류비', createdAt: timestamp,
        updatedAt: timestamp, isDemo: true
      },
      {
        id: 'demo-expense-fixed', date: `${previousMonth}-01`, year: previousMonth.slice(0, 4), month: previousMonth,
        category: 'Fixed Expenses', amount: 1000, note: '예시 지난달 고정지출', createdAt: timestamp,
        updatedAt: timestamp, isDemo: true
      }
    ];

    const templateRows = [
      {
        id: 'demo-template-a', item: '예시 고정비 A', amount: 1000, active: true,
        createdAt: timestamp, updatedAt: timestamp, isDemo: true
      },
      {
        id: 'demo-template-b', item: '예시 고정비 B', amount: 200, active: true,
        createdAt: timestamp, updatedAt: timestamp, isDemo: true
      }
    ];

    await Promise.all([
      ...incomeRows.map((row) => TrackerDB.put('income', row)),
      ...expenseRows.map((row) => TrackerDB.put('expenses', row)),
      ...templateRows.map((row) => TrackerDB.put('fixedTemplates', row)),
      TrackerDB.put('meta', { key: 'initialized', value: true }),
      TrackerDB.put('meta', { key: 'demoMode', value: true })
    ]);
  }

  async function loadData() {
    const authGeneration = firebaseAuthGeneration;
    const [income, expenses, fixedTemplates, fixedApplications, meta] = await Promise.all([
      TrackerDB.getAll('income'),
      TrackerDB.getAll('expenses'),
      TrackerDB.getAll('fixedTemplates'),
      TrackerDB.getAll('fixedApplications'),
      TrackerDB.getAll('meta')
    ]);
    if (TrackerDB.isRemoteMode() && authGeneration !== firebaseAuthGeneration) return;
    state.income = income || [];
    state.expenses = expenses || [];
    state.fixedTemplates = fixedTemplates || [];
    state.fixedApplications = fixedApplications || [];
    state.meta = meta || [];
    renderAll();
  }

  function summaryCard(label, value, className) {
    return `<div class="summary-card ${className}"><span class="label">${escapeHTML(label)}</span><strong class="value">${escapeHTML(value)}</strong></div>`;
  }

  function renderDashboard() {
    const date = state.dashboardDate || todayISO();
    const income = state.income.find((record) => record.date === date);
    const dayExpenses = state.expenses.filter((record) => record.date === date);
    const incomeValue = incomeTotal(income);
    const expenseValue = sumExpenses(dayExpenses);
    const netValue = incomeValue - expenseValue;

    $('#dashboardSummary').innerHTML = [
      summaryCard('수입', formatMoney(incomeValue), 'income'),
      summaryCard('지출', formatMoney(expenseValue), 'expense'),
      summaryCard('순이익', formatMoney(netValue), 'net')
    ].join('');

    const activities = [
      ...state.income.map((record) => ({
        date: record.date,
        updatedAt: record.updatedAt || record.createdAt || '',
        title: '수입 저장',
        meta: PAYMENT_METHODS.filter((method) => asAmount(record[method.key]) > 0)
          .map((method) => `${method.label} ${formatMoney(record[method.key])}`).join(' · ') || '금액 없음',
        amount: incomeTotal(record),
        kind: 'income'
      })),
      ...state.expenses.map((record) => ({
        date: record.date,
        updatedAt: record.updatedAt || record.createdAt || '',
        title: categoryLabel(record.category),
        meta: record.note || '메모 없음',
        amount: asAmount(record.amount),
        kind: 'expense'
      }))
    ].sort((a, b) => {
      const dateComparison = String(b.date).localeCompare(String(a.date));
      return dateComparison || String(b.updatedAt).localeCompare(String(a.updatedAt));
    }).slice(0, 8);

    $('#recentActivity').innerHTML = activities.length ? activities.map((activity) => `
      <div class="list-item">
        <div class="list-item-main">
          <p class="list-item-title">${escapeHTML(activity.title)}</p>
          <p class="list-item-meta">${escapeHTML(formatDate(activity.date))} · ${escapeHTML(activity.meta)}</p>
        </div>
        <span class="list-item-amount ${activity.kind}">${activity.kind === 'income' ? '+' : '-'}${escapeHTML(formatMoney(activity.amount))}</span>
      </div>
    `).join('') : '<div class="empty-state">아직 기록이 없습니다.</div>';
  }

  function renderIncomeList() {
    const selectedDate = state.incomeListDate;
    const rows = state.income
      .filter((record) => !selectedDate || record.date === selectedDate)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    $('#incomeList').innerHTML = rows.length ? rows.map((record) => {
      const details = PAYMENT_METHODS
        .filter((method) => asAmount(record[method.key]) > 0)
        .map((method) => `${method.label}: ${formatMoney(record[method.key])}`)
        .join(' · ') || '금액 없음';
      return `
        <div class="list-item">
          <div class="list-item-main">
            <p class="list-item-title">${escapeHTML(formatDate(record.date))}</p>
            <p class="list-item-meta">${escapeHTML(details)}</p>
          </div>
          <span class="list-item-amount income">${escapeHTML(formatMoney(incomeTotal(record)))}</span>
          <div class="item-actions">
            <button class="icon-button" type="button" data-action="edit-income" data-date="${escapeHTML(record.date)}">수정</button>
            <button class="icon-button delete" type="button" data-action="delete-income" data-date="${escapeHTML(record.date)}">삭제</button>
          </div>
        </div>`;
    }).join('') : '<div class="empty-state">선택한 날짜의 수입 기록이 없습니다.</div>';
  }

  function updateIncomePreview() {
    const total = PAYMENT_METHODS.reduce((sum, method) => {
      const input = document.getElementById(method.inputId);
      return sum + asAmount(input ? input.value : 0);
    }, 0);
    $('#incomeTotalPreview').textContent = formatMoney(total);
  }

  function fillIncomeForm(date) {
    const record = state.income.find((row) => row.date === date);
    $('#incomeDate').value = date;
    PAYMENT_METHODS.forEach((method) => {
      const input = document.getElementById(method.inputId);
      if (input) input.value = record ? asAmount(record[method.key]) : 0;
    });
    updateIncomePreview();
  }

  async function saveIncome(event) {
    event.preventDefault();
    const date = $('#incomeDate').value;
    if (!date) throw new Error('날짜를 선택해 주세요.');

    const amounts = {};
    for (const method of PAYMENT_METHODS) {
      const input = document.getElementById(method.inputId);
      const value = Number(input.value || 0);
      if (!Number.isFinite(value) || value < 0) throw new Error('수입 금액은 0 이상의 숫자여야 합니다.');
      amounts[method.key] = value;
    }

    const existing = state.income.find((record) => record.date === date);
    const timestamp = nowISO();
    const total = PAYMENT_METHODS.reduce((sum, method) => sum + amounts[method.key], 0);
    await TrackerDB.put('income', {
      date,
      year: date.slice(0, 4),
      month: date.slice(0, 7),
      ...amounts,
      total,
      createdAt: existing && existing.createdAt ? existing.createdAt : timestamp,
      updatedAt: timestamp,
      // Saving or editing makes this a user-owned record, not a demo row.
      isDemo: false
    });
    state.incomeListDate = date;
    $('#incomeListDate').value = date;
    await loadData();
    showToast('수입을 저장했습니다.');
  }

  function editIncome(date) {
    const record = state.income.find((row) => row.date === date);
    if (!record) {
      showToast('수입 기록을 찾을 수 없습니다.', true);
      return;
    }
    showTab('income');
    fillIncomeForm(date);
    $('#incomeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteIncome(date) {
    if (!window.confirm(`${formatDate(date)} 수입 기록을 삭제할까요?`)) return;
    await TrackerDB.remove('income', date);
    await loadData();
    showToast('수입 기록을 삭제했습니다.');
  }

  function renderExpenseList() {
    const selectedDate = state.expenseListDate;
    const rows = state.expenses
      .filter((record) => !selectedDate || record.date === selectedDate)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));

    $('#expenseList').innerHTML = rows.length ? rows.map((record) => {
      const isFixedApplication = Boolean(record.fixedApplicationId);
      const actions = isFixedApplication
        ? '<button class="icon-button" type="button" data-go="fixed">고정지출 관리</button>'
        : `<button class="icon-button" type="button" data-action="edit-expense" data-id="${escapeHTML(record.id)}">수정</button>
           <button class="icon-button delete" type="button" data-action="delete-expense" data-id="${escapeHTML(record.id)}">삭제</button>`;
      return `
        <div class="list-item">
          <div class="list-item-main">
            <p class="list-item-title">${escapeHTML(categoryLabel(record.category))}</p>
            <p class="list-item-meta">${escapeHTML(formatDate(record.date))}${record.note ? ' · ' + escapeHTML(record.note) : ''}</p>
          </div>
          <span class="list-item-amount expense">-${escapeHTML(formatMoney(record.amount))}</span>
          <div class="item-actions">${actions}</div>
        </div>`;
    }).join('') : '<div class="empty-state">선택한 날짜의 지출 기록이 없습니다.</div>';
  }

  function resetExpenseForm() {
    state.editingExpenseId = null;
    $('#expenseAmount').value = '';
    $('#expenseNote').value = '';
    $('#cancelExpenseEdit').hidden = true;
  }

  async function saveExpense(event) {
    event.preventDefault();
    const date = $('#expenseDate').value;
    const category = $('#expenseCategory').value;
    const amount = Number($('#expenseAmount').value);
    const note = $('#expenseNote').value.trim();
    if (!date) throw new Error('날짜를 선택해 주세요.');
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('지출 금액은 0보다 큰 숫자여야 합니다.');

    const existing = state.editingExpenseId
      ? state.expenses.find((record) => record.id === state.editingExpenseId)
      : null;
    if (existing && existing.fixedApplicationId) {
      throw new Error('자동 적용된 고정지출은 고정지출 탭에서 관리해 주세요.');
    }

    const timestamp = nowISO();
    const id = existing ? existing.id : makeId('expense');
    await TrackerDB.put('expenses', {
      id,
      date,
      year: date.slice(0, 4),
      month: date.slice(0, 7),
      category,
      amount,
      note,
      fixedApplicationId: existing && existing.fixedApplicationId ? existing.fixedApplicationId : null,
      createdAt: existing && existing.createdAt ? existing.createdAt : timestamp,
      updatedAt: timestamp,
      isDemo: false
    });
    resetExpenseForm();
    state.expenseListDate = date;
    $('#expenseListDate').value = date;
    await loadData();
    showToast('지출을 저장했습니다.');
  }

  function editExpense(id) {
    const record = state.expenses.find((row) => row.id === id);
    if (!record) {
      showToast('지출 기록을 찾을 수 없습니다.', true);
      return;
    }
    if (record.fixedApplicationId) {
      showToast('자동 적용된 고정지출은 고정지출 탭에서 관리해 주세요.', true);
      return;
    }
    state.editingExpenseId = id;
    $('#expenseDate').value = record.date;
    $('#expenseCategory').value = record.category;
    $('#expenseAmount').value = record.amount;
    $('#expenseNote').value = record.note || '';
    $('#cancelExpenseEdit').hidden = false;
    showTab('expense');
    $('#expenseForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteExpense(id) {
    const record = state.expenses.find((row) => row.id === id);
    if (!record) return;
    if (record.fixedApplicationId) {
      showToast('고정지출 탭에서 적용 기록을 삭제해 주세요.', true);
      return;
    }
    if (!window.confirm('이 지출 기록을 삭제할까요?')) return;
    await TrackerDB.remove('expenses', id);
    if (state.editingExpenseId === id) resetExpenseForm();
    await loadData();
    showToast('지출 기록을 삭제했습니다.');
  }

  function renderFixedTemplates() {
    const rows = state.fixedTemplates.slice().sort((a, b) => String(a.item).localeCompare(String(b.item), 'ko'));
    $('#fixedTemplateList').innerHTML = rows.length ? rows.map((record) => `
      <div class="list-item">
        <div class="list-item-main">
          <p class="list-item-title">${escapeHTML(record.item)}</p>
          <p class="list-item-meta">매달 반복 항목${record.isDemo ? ' · 예시' : ''}</p>
        </div>
        <span class="list-item-amount expense">${escapeHTML(formatMoney(record.amount))}</span>
        <div class="item-actions">
          <button class="icon-button" type="button" data-action="edit-template" data-id="${escapeHTML(record.id)}">수정</button>
          <button class="icon-button delete" type="button" data-action="delete-template" data-id="${escapeHTML(record.id)}">삭제</button>
        </div>
      </div>
    `).join('') : '<div class="empty-state">반복할 고정지출 템플릿이 없습니다.</div>';
  }

  function resetFixedTemplateForm() {
    state.editingTemplateId = null;
    $('#fixedTemplateId').value = '';
    $('#fixedTemplateItem').value = '';
    $('#fixedTemplateAmount').value = '';
    $('#cancelFixedTemplateEdit').hidden = true;
  }

  async function saveFixedTemplate(event) {
    event.preventDefault();
    const item = $('#fixedTemplateItem').value.trim();
    const amount = Number($('#fixedTemplateAmount').value);
    if (!item) throw new Error('항목명을 입력해 주세요.');
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('금액은 0보다 큰 숫자여야 합니다.');

    const existing = state.editingTemplateId
      ? state.fixedTemplates.find((record) => record.id === state.editingTemplateId)
      : null;
    const timestamp = nowISO();
    const id = existing ? existing.id : makeId('template');
    await TrackerDB.put('fixedTemplates', {
      id,
      item,
      amount,
      active: true,
      createdAt: existing && existing.createdAt ? existing.createdAt : timestamp,
      updatedAt: timestamp,
      isDemo: false
    });
    resetFixedTemplateForm();
    await loadData();
    showToast('고정지출 템플릿을 저장했습니다.');
  }

  function editFixedTemplate(id) {
    const record = state.fixedTemplates.find((row) => row.id === id);
    if (!record) return;
    state.editingTemplateId = id;
    $('#fixedTemplateId').value = id;
    $('#fixedTemplateItem').value = record.item;
    $('#fixedTemplateAmount').value = record.amount;
    $('#cancelFixedTemplateEdit').hidden = false;
    $('#fixedTemplateForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteFixedTemplate(id) {
    const record = state.fixedTemplates.find((row) => row.id === id);
    if (!record) return;
    if (!window.confirm('이 템플릿을 삭제할까요? 이미 적용된 월별 기록은 유지됩니다.')) return;
    await TrackerDB.remove('fixedTemplates', id);
    if (state.editingTemplateId === id) resetFixedTemplateForm();
    await loadData();
    showToast('템플릿을 삭제했습니다.');
  }

  function renderFixedApplications() {
    const month = $('#fixedMonth').value;
    const rows = state.fixedApplications
      .filter((record) => !month || record.month === month)
      .sort((a, b) => String(a.item).localeCompare(String(b.item), 'ko'));
    $('#fixedApplicationList').innerHTML = rows.length ? rows.map((record) => `
      <div class="list-item">
        <div class="list-item-main">
          <p class="list-item-title">${escapeHTML(record.item)}</p>
          <p class="list-item-meta">${escapeHTML(record.month)} 적용${record.isDemo ? ' · 예시' : ''}</p>
        </div>
        <span class="list-item-amount expense">${escapeHTML(formatMoney(record.amount))}</span>
        <div class="item-actions">
          <button class="icon-button delete" type="button" data-action="delete-application" data-id="${escapeHTML(record.id)}">적용 삭제</button>
        </div>
      </div>
    `).join('') : '<div class="empty-state">선택한 월에 적용된 고정지출이 없습니다.</div>';
  }

  async function applyFixedExpenses() {
    const month = $('#fixedMonth').value;
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('적용할 월을 선택해 주세요.');
    const templates = state.fixedTemplates.filter((record) => record.active !== false);
    if (!templates.length) throw new Error('먼저 고정지출 템플릿을 추가해 주세요.');

    const timestamp = nowISO();
    for (const template of templates) {
      const applicationId = `fixed:${month}:${template.id}`;
      const expenseId = `fixed-expense:${applicationId}`;
      const existingApplication = state.fixedApplications.find((record) => record.id === applicationId);
      const existingExpense = state.expenses.find((record) => record.id === expenseId);
      const isDemo = existingApplication ? existingApplication.isDemo === true : template.isDemo === true;

      await TrackerDB.put('fixedApplications', {
        id: applicationId,
        month,
        year: month.slice(0, 4),
        templateId: template.id,
        item: template.item,
        amount: asAmount(template.amount),
        createdAt: existingApplication && existingApplication.createdAt ? existingApplication.createdAt : timestamp,
        updatedAt: timestamp,
        isDemo
      });
      await TrackerDB.put('expenses', {
        id: expenseId,
        date: `${month}-01`,
        year: month.slice(0, 4),
        month,
        category: 'Fixed Expenses',
        amount: asAmount(template.amount),
        note: `자동 적용: ${template.item}`,
        fixedApplicationId: applicationId,
        createdAt: existingExpense && existingExpense.createdAt ? existingExpense.createdAt : timestamp,
        updatedAt: timestamp,
        isDemo
      });
    }
    await loadData();
    showToast(`${month} 고정지출을 적용했습니다.`);
  }

  async function deleteFixedApplication(id) {
    const application = state.fixedApplications.find((record) => record.id === id);
    if (!application) return;
    if (!window.confirm(`${application.month}의 ${application.item} 적용 기록을 삭제할까요? 연결된 지출 행도 함께 삭제됩니다.`)) return;
    await TrackerDB.remove('fixedApplications', id);
    const linkedExpenses = state.expenses.filter((record) => record.fixedApplicationId === id);
    await Promise.all(linkedExpenses.map((record) => TrackerDB.remove('expenses', record.id)));
    await loadData();
    showToast('고정지출 적용 기록을 삭제했습니다.');
  }

  function renderBreakdown(title, rows) {
    return `
      <div class="card">
        <div class="card-heading"><h3>${escapeHTML(title)}</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>항목</th><th>금액</th></tr></thead>
            <tbody>${rows.map((row) => `<tr><td>${escapeHTML(row.label)}</td><td>${escapeHTML(formatMoney(row.value))}</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderStats() {
    const month = $('#statsMonth').value || currentMonth();
    const year = $('#statsYear').value || currentYear();
    const monthIncome = state.income.filter((record) => record.month === month || String(record.date).startsWith(month));
    const monthExpenses = state.expenses.filter((record) => record.month === month || String(record.date).startsWith(month));
    const incomeValue = monthIncome.reduce((sum, record) => sum + incomeTotal(record), 0);
    const expenseValue = sumExpenses(monthExpenses);

    const methodRows = PAYMENT_METHODS.map((method) => ({
      label: method.label,
      value: monthIncome.reduce((sum, record) => sum + asAmount(record[method.key]), 0)
    }));
    const categoryRows = EXPENSE_CATEGORIES.map((category) => ({
      label: category.label,
      value: monthExpenses.filter((record) => record.category === category.value)
        .reduce((sum, record) => sum + asAmount(record.amount), 0)
    }));

    $('#monthlySummary').innerHTML = `
      <div class="summary-grid">
        ${summaryCard(`${month} 수입`, formatMoney(incomeValue), 'income')}
        ${summaryCard(`${month} 지출`, formatMoney(expenseValue), 'expense')}
        ${summaryCard('월간 순이익', formatMoney(incomeValue - expenseValue), 'net')}
      </div>
      <div class="breakdown-grid">
        ${renderBreakdown('결제 수단별 수입', methodRows)}
        ${renderBreakdown('항목별 지출', categoryRows)}
      </div>`;

    const annualRows = Array.from({ length: 12 }, (_, index) => {
      const monthNumber = String(index + 1).padStart(2, '0');
      const monthKey = `${year}-${monthNumber}`;
      const incomeRows = state.income.filter((record) => record.month === monthKey || String(record.date).startsWith(monthKey));
      const expenseRows = state.expenses.filter((record) => record.month === monthKey || String(record.date).startsWith(monthKey));
      const monthIncomeValue = incomeRows.reduce((sum, record) => sum + incomeTotal(record), 0);
      const monthExpenseValue = sumExpenses(expenseRows);
      return { month: `${index + 1}월`, income: monthIncomeValue, expense: monthExpenseValue, net: monthIncomeValue - monthExpenseValue };
    });
    const annualIncome = annualRows.reduce((sum, row) => sum + row.income, 0);
    const annualExpense = annualRows.reduce((sum, row) => sum + row.expense, 0);

    $('#annualSummary').innerHTML = `
      <table>
        <thead><tr><th>월</th><th>수입</th><th>지출</th><th>순이익</th></tr></thead>
        <tbody>${annualRows.map((row) => `
          <tr>
            <td>${escapeHTML(row.month)}</td>
            <td class="trend-positive">${escapeHTML(formatMoney(row.income))}</td>
            <td class="trend-negative">${escapeHTML(formatMoney(row.expense))}</td>
            <td>${escapeHTML(formatMoney(row.net))}</td>
          </tr>`).join('')}</tbody>
        <tfoot><tr><td>${escapeHTML(year)}년 합계</td><td>${escapeHTML(formatMoney(annualIncome))}</td><td>${escapeHTML(formatMoney(annualExpense))}</td><td>${escapeHTML(formatMoney(annualIncome - annualExpense))}</td></tr></tfoot>
      </table>`;
  }

  function updateDemoBanner() {
    const hasDemoRecords = [state.income, state.expenses, state.fixedTemplates, state.fixedApplications]
      .some((rows) => rows.some((record) => record.isDemo === true));
    const demoMode = state.meta.some((record) => record.key === 'demoMode' && record.value === true);
    $('#demoBanner').hidden = !(hasDemoRecords || demoMode);
  }

  function renderDataStatus() {
    if (TrackerDB.isRemoteMode()) {
      $('#storageStatus').textContent = 'Firebase에 승인된 사용자와 기록을 공유하고 있습니다. 백업 파일은 안전하게 보관하세요.';
    } else {
      $('#storageStatus').textContent = state.storagePersistent
        ? 'IndexedDB에 이 브라우저에서 기록을 저장하고 있습니다.'
        : '제한된 환경이라 임시 메모리 저장소를 사용합니다. 새로고침하면 데이터가 사라질 수 있으므로 일반 브라우저에서 열어 주세요.';
    }
    updateDemoBanner();
  }

  function renderAll() {
    renderDashboard();
    renderIncomeList();
    renderExpenseList();
    renderFixedTemplates();
    renderFixedApplications();
    renderStats();
    renderDataStatus();
  }

  async function exportBackup() {
    const backup = await TrackerDB.exportAll();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `jenbiz-tracker-backup-${todayISO()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('백업 파일을 내보냈습니다.');
  }

  function validateBackup(payload) {
    if (!payload || payload.format !== 'jenbiz-tracker-backup' || !payload.data) {
      throw new Error('이 앱의 백업 파일 형식이 아닙니다.');
    }
    for (const storeName of TrackerDB.STORE_NAMES) {
      if (!Array.isArray(payload.data[storeName])) {
        throw new Error(`백업 파일에 ${storeName} 데이터가 없습니다.`);
      }
    }
    for (const row of payload.data.income) {
      if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw new Error('수입 백업 데이터 중 날짜가 올바르지 않습니다.');
    }
    for (const row of payload.data.expenses) {
      if (!row || !row.id || !/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw new Error('지출 백업 데이터 중 필수 값이 올바르지 않습니다.');
    }
    for (const storeName of ['fixedTemplates', 'fixedApplications']) {
      for (const row of payload.data[storeName]) {
        if (!row || !row.id) throw new Error('고정지출 백업 데이터 중 ID가 없습니다.');
      }
    }
    for (const row of payload.data.meta) {
      if (!row || !row.key) throw new Error('백업 메타데이터 중 키가 없습니다.');
    }
    return payload.data;
  }

  async function importBackup(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const data = validateBackup(payload);
      if (!window.confirm('기존 저장소의 데이터를 모두 대체하고 이 백업을 복원할까요? 원본 Google 시트는 영향을 받지 않습니다.')) return;
      await TrackerDB.replaceAll(data);
      const initialized = await TrackerDB.get('meta', 'initialized');
      if (!initialized) await TrackerDB.put('meta', { key: 'initialized', value: true });
      await loadData();
      showToast('백업을 복원했습니다.');
    } catch (error) {
      handleError(error instanceof SyntaxError ? new Error('JSON 파일을 읽을 수 없습니다.') : error);
    } finally {
      input.value = '';
    }
  }

  async function clearDemoData() {
    const hasDemo = [state.income, state.expenses, state.fixedTemplates, state.fixedApplications]
      .some((rows) => rows.some((record) => record.isDemo === true));
    if (!hasDemo) {
      showToast('삭제할 데모 데이터가 없습니다.');
      return;
    }
    if (!window.confirm('예시로 표시된 데모 기록만 삭제할까요? 직접 입력하거나 수정한 기록은 유지됩니다.')) return;

    for (const storeName of ['income', 'expenses', 'fixedTemplates', 'fixedApplications']) {
      const rows = await TrackerDB.getAll(storeName);
      const keyPath = TrackerDB.KEY_PATHS[storeName];
      await Promise.all(rows.filter((record) => record.isDemo === true).map((record) => TrackerDB.remove(storeName, record[keyPath])));
    }
    await TrackerDB.put('meta', { key: 'initialized', value: true });
    await TrackerDB.put('meta', { key: 'demoMode', value: false });
    await loadData();
    showToast('데모 데이터만 삭제했습니다.');
  }

  function setAppPanelsVisible(visible) {
    $$('.tab-nav, .app-main, .app-footer').forEach((element) => {
      element.hidden = !visible;
    });
    if (!visible) $('#demoBanner').hidden = true;
  }

  function clearVisibleState() {
    state.income = [];
    state.expenses = [];
    state.fixedTemplates = [];
    state.fixedApplications = [];
    state.meta = [];
  }

  function setAuthError(message) {
    const error = $('#authError');
    error.textContent = message || '';
    error.hidden = !message;
  }

  function showAuthMessage(message, showSignOut) {
    setAppPanelsVisible(false);
    $('#authPanel').hidden = false;
    $('#signOutButton').hidden = !showSignOut;
    $('#authSignOutButton').hidden = !showSignOut;
    setAuthError(message);
    $('#connectionStatus').textContent = showSignOut ? '승인 확인 필요' : '로그인 필요';
    $('#connectionStatus').classList.toggle('offline', !navigator.onLine);
  }

  function showFirebaseLoading() {
    setAppPanelsVisible(false);
    $('#authPanel').hidden = false;
    $('#signOutButton').hidden = true;
    $('#authSignOutButton').hidden = true;
    setAuthError('');
    $('#connectionStatus').textContent = 'Firebase 확인 중';
  }

  function showFirebaseApp() {
    $('#authPanel').hidden = true;
    $('#signOutButton').hidden = false;
    $('#authSignOutButton').hidden = true;
    setAuthError('');
    setAppPanelsVisible(true);
    $('#connectionStatus').textContent = navigator.onLine ? 'Firebase 연결' : '오프라인';
    $('#connectionStatus').classList.toggle('offline', !navigator.onLine);
  }

  function authErrorMessage(error) {
    const messages = {
      'auth/invalid-credential': '이메일 또는 비밀번호를 확인해 주세요.',
      'auth/wrong-password': '이메일 또는 비밀번호를 확인해 주세요.',
      'auth/user-not-found': '이메일 또는 비밀번호를 확인해 주세요.',
      'auth/invalid-email': '이메일 형식을 확인해 주세요.',
      'auth/too-many-requests': '시도 횟수가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
      'auth/network-request-failed': '네트워크 연결을 확인해 주세요.'
    };
    return messages[error && error.code] || '로그인에 실패했습니다. Firebase 설정과 승인 상태를 확인해 주세요.';
  }

  async function handleFirebaseAuth(user) {
    const generation = ++firebaseAuthGeneration;
    if (!user) {
      TrackerDB.setRemoteActive(false);
      clearVisibleState();
      renderAll();
      showAuthMessage('', false);
      return;
    }

    TrackerDB.setRemoteActive(true);
    clearVisibleState();
    renderAll();
    showFirebaseLoading();
    try {
      state.storagePersistent = true;
      await loadData();
      if (generation !== firebaseAuthGeneration) return;
      showFirebaseApp();
    } catch (error) {
      if (generation !== firebaseAuthGeneration) return;
      const denied = error && error.code === 'permission-denied';
      TrackerDB.setRemoteActive(false);
      clearVisibleState();
      renderAll();
      showAuthMessage(
        denied
          ? '이 계정은 승인 목록에 없습니다. 관리자에게 승인 상태를 확인해 주세요.'
          : 'Firebase에 연결할 수 없습니다. 네트워크와 프로젝트 설정을 확인한 후 다시 로그인해 주세요.',
        true
      );
      if (!denied) console.error('Firebase data load failed');
    }
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (!window.TrackerFirebase) return;
    const button = $('#authForm button[type="submit"]');
    setAuthError('');
    button.disabled = true;
    try {
      await TrackerFirebase.signIn($('#authEmail').value.trim(), $('#authPassword').value);
      $('#authPassword').value = '';
    } catch (error) {
      setAuthError(authErrorMessage(error));
    } finally {
      button.disabled = false;
    }
  }

  async function handleForgotPassword() {
    if (!window.TrackerFirebase) return;
    const email = $('#authEmail').value.trim();
    if (!email) {
      setAuthError('비밀번호 재설정 메일을 받을 이메일을 먼저 입력하세요.');
      return;
    }
    const button = $('#forgotPasswordButton');
    button.disabled = true;
    try {
      await TrackerFirebase.resetPassword(email);
      setAuthError('');
      showToast('비밀번호 재설정 메일을 보냈습니다.');
    } catch (error) {
      setAuthError(authErrorMessage(error));
    } finally {
      button.disabled = false;
    }
  }

  function updateConnectionStatus() {
    const status = $('#connectionStatus');
    const online = navigator.onLine;
    if (TrackerDB.isRemoteMode()) {
      const user = window.TrackerFirebase && TrackerFirebase.getCurrentUser();
      status.textContent = !online ? '오프라인' : user ? 'Firebase 연결' : '로그인 필요';
    } else {
      status.textContent = online ? '온라인' : '오프라인';
    }
    status.classList.toggle('offline', !online);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || window.location.protocol === 'file:') return;
    navigator.serviceWorker.register('./service-worker.js').catch((error) => {
      // The app still works without offline caching in restricted previews.
      console.warn('Service worker registration skipped:', error);
    });
  }

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const tabButton = event.target.closest('[data-tab]');
      if (tabButton) {
        showTab(tabButton.dataset.tab);
        return;
      }
      const goButton = event.target.closest('[data-go]');
      if (goButton) {
        showTab(goButton.dataset.go);
        return;
      }
      const actionButton = event.target.closest('[data-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.action;
      const id = actionButton.dataset.id;
      const date = actionButton.dataset.date;
      const actions = {
        'edit-income': () => editIncome(date),
        'delete-income': () => deleteIncome(date),
        'edit-expense': () => editExpense(id),
        'delete-expense': () => deleteExpense(id),
        'edit-template': () => editFixedTemplate(id),
        'delete-template': () => deleteFixedTemplate(id),
        'delete-application': () => deleteFixedApplication(id)
      };
      if (actions[action]) Promise.resolve(actions[action]()).catch(handleError);
    });

    $('#incomeForm').addEventListener('submit', guard(saveIncome));
    $('#expenseForm').addEventListener('submit', guard(saveExpense));
    $('#fixedTemplateForm').addEventListener('submit', guard(saveFixedTemplate));
    $('#cancelExpenseEdit').addEventListener('click', resetExpenseForm);
    $('#cancelFixedTemplateEdit').addEventListener('click', resetFixedTemplateForm);
    $('#applyFixedButton').addEventListener('click', guard(applyFixedExpenses));
    $('#exportBackupButton').addEventListener('click', guard(exportBackup));
    $('#importBackupInput').addEventListener('change', guard(importBackup));
    $('#clearDemoButton').addEventListener('click', guard(clearDemoData));
    $('#authForm').addEventListener('submit', guard(handleAuthSubmit));
    $('#forgotPasswordButton').addEventListener('click', guard(handleForgotPassword));
    $('#signOutButton').addEventListener('click', guard(async () => {
      if (window.TrackerFirebase) await TrackerFirebase.signOut();
    }));
    $('#authSignOutButton').addEventListener('click', guard(async () => {
      if (window.TrackerFirebase) await TrackerFirebase.signOut();
    }));

    PAYMENT_METHODS.forEach((method) => {
      document.getElementById(method.inputId).addEventListener('input', updateIncomePreview);
    });
    $('#incomeDate').addEventListener('change', (event) => fillIncomeForm(event.target.value));
    $('#dashboardDate').addEventListener('change', (event) => {
      state.dashboardDate = event.target.value;
      renderDashboard();
    });
    $('#incomeListDate').addEventListener('change', (event) => {
      state.incomeListDate = event.target.value;
      renderIncomeList();
    });
    $('#expenseListDate').addEventListener('change', (event) => {
      state.expenseListDate = event.target.value;
      renderExpenseList();
    });
    $('#fixedMonth').addEventListener('change', renderFixedApplications);
    $('#statsMonth').addEventListener('change', renderStats);
    $('#statsYear').addEventListener('input', renderStats);

    window.addEventListener('online', updateConnectionStatus);
    window.addEventListener('offline', updateConnectionStatus);
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      $('#installButton').hidden = false;
    });
    $('#installButton').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      await deferredInstallPrompt.prompt();
      deferredInstallPrompt = null;
      $('#installButton').hidden = true;
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      $('#installButton').hidden = true;
      showToast('앱을 설치했습니다.');
    });
  }

  async function init() {
    bindEvents();
    setDefaultDates();
    updateIncomePreview();
    updateConnectionStatus();
    registerServiceWorker();

    if (window.TrackerFirebase && TrackerFirebase.isConfigured()) {
      try {
        await TrackerFirebase.initialize();
        TrackerFirebase.onAuthStateChanged(handleFirebaseAuth);
      } catch (error) {
        showAuthMessage('Firebase 설정을 확인할 수 없습니다. 프로젝트 설정과 Hosting 연결을 확인해 주세요.', false);
      }
      return;
    }

    // No Firebase configuration: preserve the original local demo behavior.
    $('#authPanel').hidden = true;
    $('#signOutButton').hidden = true;
    $('#authSignOutButton').hidden = true;
    state.storagePersistent = await TrackerDB.isPersistent();
    await ensureDemoData();
    await loadData();
  }

  document.addEventListener('DOMContentLoaded', () => {
    init().catch(handleError);
  });
})();
