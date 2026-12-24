/* My Daily Tracker V3 - Main Application Controller */
(function (global) {
  'use strict';

  const state = {
    view: 'dashboard',
    selectedDate: null,
    settings: null,
    data: {},
    plannerTab: 'today',
    plannerSearch: '',
    foodSubTab: 'log',
    foodDate: null,
    foodMealCat: 'Breakfast',
    foodNaturalText: '',
    foodCatalogFilter: '',
    foodDraftItems: [],
    foodUnknownItems: [],
    healthChartMetric: 'weight',
    reportMode: 'weekly',
    reportStart: null,
    reportEnd: null,
    activeReminder: null,
    deferredInstallPrompt: null,
    pendingSwWorker: null
  };

  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    planner: 'Smart Planner',
    food: 'Food & Nutrition',
    health: 'Health Tracker',
    activity: 'Exercise & Activity',
    work: 'Work Shifts',
    study: 'Study & Skills',
    habits: 'Habits & Streaks',
    goals: 'Goals & Milestones',
    reports: 'Reports & Analytics',
    backup: 'Backup & Export',
    settings: 'Settings & Reminders'
  };

  const DEFAULT_SHIFTS = {
    Morning: { start: '08:00', end: '17:00', breakMin: 60 },
    General: { start: '10:00', end: '19:00', breakMin: 60 },
    Second: { start: '13:30', end: '21:30', breakMin: 45 },
    Night: { start: '21:30', end: '08:00', breakMin: 60 },
    Custom: { start: '09:00', end: '18:00', breakMin: 60 }
  };

  const EXERCISE_TYPES = [
    'Walking', 'Running', 'Cycling', 'Yoga',
    'Strength Training', 'Stretching', 'Home Workout', 'Custom'
  ];

  // ---------- Utility Helpers ----------
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayStr() {
    return global.MDT_PLANNER.getTodayStr();
  }

  function formatNiceDate(dateStr) {
    const parts = dateStr.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function calcShiftDuration(startTime, endTime, breakMinutes) {
    const [sh, sm] = String(startTime || '09:00').split(':').map(Number);
    const [eh, em] = String(endTime || '18:00').split(':').map(Number);
    const startTotal = sh * 60 + sm;
    let endTotal = eh * 60 + em;
    let isOvernight = false;
    if (endTotal <= startTotal) {
      endTotal += 24 * 60;
      isOvernight = true;
    }
    const grossMin = endTotal - startTotal;
    const brk = Math.max(0, Number(breakMinutes) || 0);
    const netMin = Math.max(0, grossMin - brk);
    return {
      isOvernight,
      grossMinutes: grossMin,
      netMinutes: netMin,
      netHours: Math.round((netMin / 60) * 100) / 100
    };
  }

  function showToast(message, undoCallback) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(message)}</span>`;
    if (typeof undoCallback === 'function') {
      const btn = document.createElement('button');
      btn.textContent = 'UNDO';
      btn.onclick = async () => {
        el.remove();
        await undoCallback();
        await refreshAndRender();
      };
      el.appendChild(btn);
    }
    container.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, undoCallback ? 5500 : 3200);
  }

  function openModal(title, bodyHtml, footerButtons) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    const footer = document.getElementById('modalFooter');
    footer.innerHTML = '';
    (footerButtons || []).forEach((cfg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (cfg.className || 'btn-secondary');
      btn.textContent = cfg.label;
      btn.onclick = () => {
        if (cfg.onClick) cfg.onClick();
      };
      footer.appendChild(btn);
    });
    document.getElementById('modalOverlay').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalOverlay').classList.add('hidden');
  }

  function confirmAction(title, message, onConfirm, confirmLabel) {
    openModal(title, `<p>${esc(message)}</p>`, [
      { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
      {
        label: confirmLabel || 'Confirm',
        className: 'btn-danger',
        onClick: async () => {
          closeModal();
          await onConfirm();
        }
      }
    ]);
  }

  async function loadAllData() {
    state.settings = await global.MDT_DB.getSettings();
    const stores = [
      'foodDiary', 'foodCustom', 'healthRecords', 'exerciseRecords',
      'workShifts', 'studySessions', 'plannerTasks', 'habits',
      'goals', 'reminders', 'savedMeals'
    ];
    const results = await Promise.all(stores.map((s) => global.MDT_DB.getAll(s)));
    stores.forEach((s, idx) => { state.data[s] = results[idx] || []; });
  }

  async function refreshAndRender() {
    await loadAllData();
    applyTheme(state.settings.theme);
    renderCurrentView();
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const btn = document.getElementById('btnThemeToggle');
    if (btn) btn.textContent = t === 'dark' ? '☀️' : '🌙';
  }

  function navigateTo(view) {
    state.view = view;
    document.getElementById('moreSheetOverlay').classList.add('hidden');
    document.getElementById('pageTitle').textContent = VIEW_TITLES[view] || 'My Daily Tracker';
    document.getElementById('pageSubtitle').textContent = `${formatNiceDate(todayStr())} • v${global.MDT_DB.APP_VERSION}`;

    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      const v = btn.getAttribute('data-view');
      const primaryViews = ['dashboard', 'planner', 'food', 'health'];
      const isMoreActive = v === 'more' && !primaryViews.includes(view);
      btn.classList.toggle('active', v === view || isMoreActive);
    });
    document.querySelectorAll('.more-tile').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });

    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ---------- Habit Streak Helper ----------
  function computeHabitStats(habit, today) {
    const comp = habit.completions || {};
    const daysAllowed = Array.isArray(habit.days) && habit.days.length ? habit.days : [0, 1, 2, 3, 4, 5, 6];
    let currentStreak = 0;
    let cursor = today;

    for (let i = 0; i < 365; i++) {
      const parts = cursor.split('-').map(Number);
      const dow = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
      if (daysAllowed.includes(dow)) {
        if (comp[cursor]) {
          currentStreak++;
        } else if (i === 0) {
          // Today not checked yet doesn't break yesterday's streak until day passes
        } else {
          break;
        }
      }
      cursor = global.MDT_PLANNER.addDays(cursor, -1);
    }

    const calcPct = (numDays) => {
      let exp = 0;
      let done = 0;
      for (let i = 0; i < numDays; i++) {
        const d = global.MDT_PLANNER.addDays(today, -i);
        const parts = d.split('-').map(Number);
        const dow = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
        if (daysAllowed.includes(dow)) {
          exp++;
          if (comp[d]) done++;
        }
      }
      return exp ? Math.round((done / exp) * 100) : 0;
    };

    return {
      currentStreak,
      weekPct: calcPct(7),
      monthPct: calcPct(30)
    };
  }

  // ---------- 1. DASHBOARD VIEW ----------
  function renderDashboard(el) {
    const today = todayStr();
    const targets = state.settings.targets;
    const widgets = state.settings.dashboardWidgets;

    // Today's food
    const todayFood = state.data.foodDiary.filter((e) => e.date === today);
    const foodTotals = todayFood.reduce((acc, e) => {
      const s = global.MDT_NUTRITION.sumNutrition(e.items);
      acc.calories += s.calories;
      acc.protein = Math.round((acc.protein + s.protein) * 10) / 10;
      return acc;
    }, { calories: 0, protein: 0 });

    // Today's health + latest weight/waist
    const todayHealth = state.data.healthRecords.find((h) => h.date === today) || {};
    const sortedHealth = [...state.data.healthRecords].sort((a, b) => b.date.localeCompare(a.date));
    const latestWeightRec = sortedHealth.find((h) => h.weight != null && h.weight > 0);
    const latestWaistRec = sortedHealth.find((h) => h.waist != null && h.waist > 0);

    // Today's exercise, work, study, tasks
    const exMin = state.data.exerciseRecords
      .filter((e) => e.date === today)
      .reduce((s, e) => s + (Number(e.duration) || 0), 0);
    const workHrs = Math.round(
      state.data.workShifts
        .filter((w) => w.date === today)
        .reduce((s, w) => s + (Number(w.netHours) || 0), 0) * 10
    ) / 10;
    const studyMin = state.data.studySessions
      .filter((s) => s.date === today)
      .reduce((s, x) => s + (Number(x.duration) || 0), 0);

    const { todayTasks, overdueTasks, todayCompletion } = global.MDT_PLANNER.partitionTasks(state.data.plannerTasks, today);
    const pendingCount = todayTasks.filter((t) => t.status === 'pending').length;

    // Overall completion score (average of key daily targets)
    const ratios = [
      Math.min(1, foodTotals.calories / Math.max(1, targets.calories)),
      Math.min(1, foodTotals.protein / Math.max(1, targets.protein)),
      Math.min(1, (todayHealth.steps || 0) / Math.max(1, targets.steps)),
      Math.min(1, (todayHealth.water || 0) / Math.max(0.1, targets.water)),
      todayTasks.length ? todayCompletion / 100 : (exMin > 0 || studyMin > 0 ? 1 : 0)
    ];
    const overallPct = Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);

    const upcoming = global.MDT_REMINDERS.getUpcomingReminders(state.data.reminders, 4);
    const insights = global.MDT_INSIGHTS.generateInsights(state.data, state.settings, today);
    const activeGoals = state.data.goals.filter((g) => g.status === 'active').slice(0, 4);

    // Backup reminder check
    let backupNoticeHtml = '';
    const lastBackup = state.settings.lastBackupDate;
    if (!lastBackup || global.MDT_PLANNER.addDays(lastBackup.slice(0, 10), state.settings.backupReminderDays || 7) <= today) {
      backupNoticeHtml = `
        <div class="notice notice-warn">
          <strong>Backup Reminder:</strong> ${lastBackup ? `Last backup was on ${esc(lastBackup.slice(0, 10))}.` : 'No JSON backup exported yet.'}
          Data stays only on this device—export a backup periodically.
          <div style="margin-top:6px;"><button class="btn btn-sm btn-primary" data-jump="backup">Open Backup</button></div>
        </div>
      `;
    }

    let html = `
      ${backupNoticeHtml}
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${esc(formatNiceDate(today))}</h2>
            <div class="muted">Overall Daily Completion: <strong>${overallPct}%</strong></div>
          </div>
          <button id="btnCustomizeWidgets" class="btn btn-sm btn-secondary" type="button">Customize</button>
        </div>
        <div class="progress-track">
          <div class="progress-fill accent" style="width:${overallPct}%"></div>
        </div>
      </div>
    `;

    if (widgets.quickAdd) {
      html += `
        <div class="card">
          <div class="card-header"><h3 class="card-title">Quick Add</h3></div>
          <div class="chip-row">
            <button class="chip" id="qaWater" type="button">+250ml Water</button>
            <button class="chip" data-jump="food" type="button">+ Log Food</button>
            <button class="chip" data-jump="planner" type="button">+ Add Task</button>
            <button class="chip" data-jump="activity" type="button">+ Exercise</button>
            <button class="chip" data-jump="work" type="button">+ Work Shift</button>
            <button class="chip" data-jump="study" type="button">+ Study</button>
          </div>
        </div>
      `;
    }

    if (widgets.progressBars) {
      const pct = (val, tgt) => Math.min(100, Math.round(((val || 0) / Math.max(0.01, tgt)) * 100));
      html += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Today's Targets</h3>
            <span class="muted small">Editable in Settings</span>
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>Calories (est.)</span><span><strong>${foodTotals.calories}</strong> / ${targets.calories} kcal</span></div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct(foodTotals.calories, targets.calories)}%"></div></div>
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>Protein (est.)</span><span><strong>${foodTotals.protein}g</strong> / ${targets.protein}g</span></div>
            <div class="progress-track"><div class="progress-fill accent" style="width:${pct(foodTotals.protein, targets.protein)}%"></div></div>
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>Steps</span><span><strong>${(todayHealth.steps || 0).toLocaleString()}</strong> / ${targets.steps.toLocaleString()}</span></div>
            <div class="progress-track"><div class="progress-fill blue" style="width:${pct(todayHealth.steps, targets.steps)}%"></div></div>
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>Water</span><span><strong>${todayHealth.water || 0} L</strong> / ${targets.water} L</span></div>
            <div class="progress-track"><div class="progress-fill blue" style="width:${pct(todayHealth.water, targets.water)}%"></div></div>
          </div>
        </div>
      `;
    }

    if (widgets.summaryCards) {
      html += `
        <div class="grid-2" style="margin-bottom:12px;">
          <div class="stat-box">
            <div class="stat-label">Exercise</div>
            <div class="stat-value">${exMin} min</div>
            <div class="stat-sub">Today</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Sleep</div>
            <div class="stat-value">${todayHealth.sleepHours ? todayHealth.sleepHours + ' hrs' : '—'}</div>
            <div class="stat-sub">${esc(todayHealth.sleepQuality || 'Not logged')}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Latest Weight</div>
            <div class="stat-value">${latestWeightRec ? latestWeightRec.weight + ' kg' : '—'}</div>
            <div class="stat-sub">${latestWeightRec ? latestWeightRec.date : 'No record'}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Latest Waist</div>
            <div class="stat-value">${latestWaistRec ? latestWaistRec.waist + ' cm' : '—'}</div>
            <div class="stat-sub">${latestWaistRec ? latestWaistRec.date : 'No record'}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Work / Study</div>
            <div class="stat-value">${workHrs}h / ${studyMin}m</div>
            <div class="stat-sub">Today's duration</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Pending Tasks</div>
            <div class="stat-value">${pendingCount}</div>
            <div class="stat-sub">${overdueTasks.length ? overdueTasks.length + ' overdue' : 'On schedule'}</div>
          </div>
        </div>
      `;
    }

    if (widgets.weeklyOverview) {
      html += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Weekly Overview (Calories)</h3>
            <button class="btn btn-sm btn-secondary" data-jump="reports" type="button">Full Reports</button>
          </div>
          <div class="chart-wrap"><canvas id="dashWeeklyChart"></canvas></div>
        </div>
      `;
    }

    if (widgets.smartInsights) {
      html += `
        <div class="card">
          <div class="card-header"><h3 class="card-title">Smart Insights</h3></div>
          ${insights.slice(0, 4).map((ins) => `
            <div class="notice ${ins.level === 'warn' ? 'notice-warn' : ''}">
              <div><strong>${esc(ins.category)}: ${esc(ins.title)}</strong></div>
              <div>${esc(ins.message)}</div>
              <div class="muted small" style="margin-top:3px;">${esc(ins.dateRange)} • ${esc(ins.availability)}</div>
            </div>
          `).join('')}
        </div>
      `;
    }

    if (widgets.goalProgress) {
      html += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Active Goals</h3>
            <button class="btn btn-sm btn-secondary" data-jump="goals" type="button">Manage</button>
          </div>
          ${activeGoals.length ? activeGoals.map((g) => {
            const pct = Math.min(100, Math.round(((Number(g.currentValue) || 0) / Math.max(0.01, Number(g.targetValue) || 1)) * 100));
            return `
              <div class="progress-row">
                <div class="progress-meta"><span>${esc(g.name)}</span><span>${g.currentValue}/${g.targetValue} ${esc(g.unit || '')} (${pct}%)</span></div>
                <div class="progress-track"><div class="progress-fill accent" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('') : '<div class="empty-state">No active goals yet. Create one in Goals.</div>'}
        </div>
      `;
    }

    if (widgets.upcomingReminders) {
      html += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Upcoming Reminders Today</h3>
            <button class="btn btn-sm btn-secondary" data-jump="settings" type="button">Configure</button>
          </div>
          ${upcoming.length ? upcoming.map((r) => `
            <div class="list-item">
              <div class="list-main">
                <div class="list-title">${esc(r.title)}</div>
                <div class="muted small">${esc(r.category)}</div>
              </div>
              <span class="badge">${esc(r.time)}</span>
            </div>
          `).join('') : '<div class="empty-state">No remaining reminders scheduled for today.</div>'}
        </div>
      `;
    }

    if (widgets.recentActivities) {
      const recent = [
        ...state.data.foodDiary.slice(-3).map((e) => ({ date: e.date, label: `Meal (${e.meal}): ${(e.items || []).map((i) => i.name).join(', ')}` })),
        ...state.data.exerciseRecords.slice(-3).map((e) => ({ date: e.date, label: `Exercise: ${e.type} (${e.duration} min)` })),
        ...state.data.studySessions.slice(-3).map((s) => ({ date: s.date, label: `Study: ${s.subject} (${s.duration} min)` })),
        ...state.data.workShifts.slice(-2).map((w) => ({ date: w.date, label: `Shift: ${w.shiftType} (${w.netHours} hrs)` }))
      ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

      html += `
        <div class="card">
          <div class="card-header"><h3 class="card-title">Recent Activities</h3></div>
          ${recent.length ? recent.map((r) => `
            <div class="list-item">
              <div class="list-main"><div class="list-title">${esc(r.label)}</div></div>
              <span class="muted small">${esc(r.date)}</span>
            </div>
          `).join('') : '<div class="empty-state">No activities logged yet. Use Quick Add above to start.</div>'}
        </div>
      `;
    }

    el.innerHTML = html;

    // Event wiring
    el.querySelectorAll('[data-jump]').forEach((b) => {
      b.onclick = () => navigateTo(b.getAttribute('data-jump'));
    });

    const qaWater = document.getElementById('qaWater');
    if (qaWater) {
      qaWater.onclick = async () => {
        const rec = (await global.MDT_DB.getByKey('healthRecords', today)) || { date: today };
        rec.water = Math.round(((Number(rec.water) || 0) + 0.25) * 100) / 100;
        await global.MDT_DB.put('healthRecords', rec);
        showToast(`Water updated to ${rec.water} L`);
        await refreshAndRender();
      };
    }

    const btnCust = document.getElementById('btnCustomizeWidgets');
    if (btnCust) {
      btnCust.onclick = () => openWidgetCustomizeModal();
    }

    if (widgets.weeklyOverview) {
      const start7 = global.MDT_PLANNER.addDays(today, -6);
      const summary = global.MDT_REPORTS.summarizeRange(state.data, start7, today);
      global.MDT_CHARTS.renderBarChart(document.getElementById('dashWeeklyChart'), {
        labels: summary.series.labels,
        values: summary.series.calories,
        target: targets.calories,
        emptyText: 'Log meals to see 7-day calorie trend'
      });
    }
  }

  function openWidgetCustomizeModal() {
    const w = state.settings.dashboardWidgets;
    const labels = {
      summaryCards: 'Summary Metric Cards',
      progressBars: 'Daily Target Progress Bars',
      quickAdd: 'Quick Add Buttons',
      weeklyOverview: 'Weekly Overview Chart',
      goalProgress: 'Active Goals Progress',
      recentActivities: 'Recent Activities',
      smartInsights: 'Smart Insights',
      upcomingReminders: 'Upcoming Reminders'
    };
    const body = Object.entries(labels).map(([k, lbl]) => `
      <label class="list-item" style="cursor:pointer;">
        <span>${esc(lbl)}</span>
        <input type="checkbox" data-wkey="${k}" ${w[k] ? 'checked' : ''} style="width:20px;height:20px;">
      </label>
    `).join('');

    openModal('Customize Dashboard Widgets', body, [
      { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
      {
        label: 'Save Layout',
        className: 'btn-primary',
        onClick: async () => {
          const updated = {};
          document.querySelectorAll('#modalBody [data-wkey]').forEach((cb) => {
            updated[cb.getAttribute('data-wkey')] = cb.checked;
          });
          await global.MDT_DB.saveSettings({ dashboardWidgets: updated });
          closeModal();
          showToast('Dashboard layout updated');
          await refreshAndRender();
        }
      }
    ]);
  }

  // ---------- 2. SMART DAILY PLANNER VIEW ----------
  function renderPlanner(el) {
    const today = todayStr();
    const tomorrow = global.MDT_PLANNER.getTomorrowStr();
    const { todayTasks, tomorrowTasks, overdueTasks, todayCompletion } = global.MDT_PLANNER.partitionTasks(state.data.plannerTasks, today);
    const templates = state.settings.plannerTemplates || [];

    const activeList = (
      state.plannerTab === 'today' ? todayTasks :
      state.plannerTab === 'tomorrow' ? tomorrowTasks : overdueTasks
    ).filter((t) => {
      if (!state.plannerSearch) return true;
      const q = state.plannerSearch.toLowerCase();
      return (t.title || '').toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q);
    });

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Today's Completion: ${todayCompletion}%</h3>
            <div class="muted small">${todayTasks.filter((t) => t.status === 'completed').length} of ${todayTasks.length} tasks done</div>
          </div>
          <button id="btnAddTask" class="btn btn-sm btn-primary" type="button">+ New Task</button>
        </div>
        <div class="progress-track"><div class="progress-fill accent" style="width:${todayCompletion}%"></div></div>
      </div>

      <div class="card">
        <div class="chip-row" style="margin-bottom:10px;">
          <button class="chip ${state.plannerTab === 'today' ? 'active' : ''}" data-ptab="today" type="button">Today (${todayTasks.length})</button>
          <button class="chip ${state.plannerTab === 'tomorrow' ? 'active' : ''}" data-ptab="tomorrow" type="button">Tomorrow (${tomorrowTasks.length})</button>
          <button class="chip ${state.plannerTab === 'overdue' ? 'active' : ''}" data-ptab="overdue" type="button">Overdue (${overdueTasks.length})</button>
        </div>
        <div class="form-group">
          <input id="plannerSearchInput" class="input" type="search" placeholder="Search tasks..." value="${esc(state.plannerSearch)}">
        </div>
        ${overdueTasks.length && state.plannerTab === 'overdue' ? `
          <div style="margin-bottom:10px;">
            <button id="btnCarryForward" class="btn btn-sm btn-primary" type="button">Carry Forward All Overdue to Today</button>
          </div>
        ` : ''}

        ${activeList.length ? activeList.map((t) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title ${t.status === 'completed' ? 'done' : ''}">
                ${esc(t.title)}
              </div>
              <div class="muted small">
                <span class="badge ${t.priority === 'High' ? 'badge-danger' : t.priority === 'Medium' ? 'badge-warn' : 'badge-muted'}">${esc(t.priority)}</span>
                ${t.startTime ? ` • ${esc(t.startTime)}${t.endTime ? '–' + esc(t.endTime) : ''}` : ''}
                ${t.recurrence && t.recurrence !== 'none' ? ` • 🔁 ${esc(t.recurrence)}` : ''}
                ${t.status === 'skipped' ? ' • Skipped' : ''}
                ${state.plannerTab === 'overdue' ? ` • Due ${esc(t.date)}` : ''}
              </div>
              ${t.notes ? `<div class="muted small" style="margin-top:3px;">${esc(t.notes)}</div>` : ''}
            </div>
            <div class="list-actions">
              <button class="btn btn-sm ${t.status === 'completed' ? 'btn-secondary' : 'btn-primary'}" data-tdone="${t.id}" type="button" title="Complete">${t.status === 'completed' ? '↩' : '✓'}</button>
              <button class="btn btn-sm btn-secondary" data-tedit="${t.id}" type="button" title="Edit">✎</button>
              <button class="btn btn-sm btn-soft-danger" data-tdel="${t.id}" type="button" title="Delete">🗑</button>
            </div>
          </div>
        `).join('') : '<div class="empty-state">No tasks in this view. Tap "+ New Task" to plan your day.</div>'}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Reusable Daily Templates</h3>
          <button id="btnSaveTpl" class="btn btn-sm btn-secondary" type="button">Save Today as Template</button>
        </div>
        ${templates.length ? templates.map((tpl) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(tpl.name)}</div>
              <div class="muted small">${tpl.items.length} task(s)</div>
            </div>
            <div class="list-actions">
              <button class="btn btn-sm btn-primary" data-apply-tpl="${esc(tpl.id)}" data-target="${today}" type="button">Today</button>
              <button class="btn btn-sm btn-secondary" data-apply-tpl="${esc(tpl.id)}" data-target="${tomorrow}" type="button">Tomorrow</button>
              <button class="btn btn-sm btn-soft-danger" data-del-tpl="${esc(tpl.id)}" type="button">🗑</button>
            </div>
          </div>
        `).join('') : '<div class="muted small">Save your regular routine once and apply it to any day in one tap.</div>'}
      </div>
    `;

    el.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => { state.plannerTab = b.getAttribute('data-ptab'); renderPlanner(el); };
    });

    const searchInput = document.getElementById('plannerSearchInput');
    if (searchInput) {
      searchInput.oninput = (e) => { state.plannerSearch = e.target.value; renderPlanner(el); };
    }

    document.getElementById('btnAddTask').onclick = () => openTaskModal(null);

    const btnCarry = document.getElementById('btnCarryForward');
    if (btnCarry) {
      btnCarry.onclick = () => {
        confirmAction(
          'Carry Forward Tasks',
          `Move ${overdueTasks.length} unfinished overdue task(s) to today (${today})?`,
          async () => {
            const moved = await global.MDT_PLANNER.carryForwardTasks(overdueTasks.map((t) => t.id), today);
            showToast(`Carried forward ${moved} task(s) to today`);
            state.plannerTab = 'today';
            await refreshAndRender();
          },
          'Carry Forward'
        );
      };
    }

    el.querySelectorAll('[data-tdone]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.getAttribute('data-tdone'));
        const task = await global.MDT_DB.getByKey('plannerTasks', id);
        if (!task) return;
        task.status = task.status === 'completed' ? 'pending' : 'completed';
        await global.MDT_DB.put('plannerTasks', task);
        if (task.status === 'completed') {
          await global.MDT_PLANNER.spawnNextRecurrenceIfNeeded(task);
        }
        await refreshAndRender();
      };
    });

    el.querySelectorAll('[data-tedit]').forEach((b) => {
      b.onclick = async () => {
        const task = await global.MDT_DB.getByKey('plannerTasks', Number(b.getAttribute('data-tedit')));
        if (task) openTaskModal(task);
      };
    });

    el.querySelectorAll('[data-tdel]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.getAttribute('data-tdel'));
        const task = await global.MDT_DB.getByKey('plannerTasks', id);
        if (!task) return;
        await global.MDT_DB.remove('plannerTasks', id);
        showToast(`Deleted "${task.title}"`, async () => {
          const copy = { ...task };
          delete copy.id;
          await global.MDT_DB.add('plannerTasks', copy);
        });
        await refreshAndRender();
      };
    });

    document.getElementById('btnSaveTpl').onclick = () => {
      if (!todayTasks.length) {
        showToast('Add tasks to Today first before saving a template');
        return;
      }
      openModal('Save Daily Template', `
        <div class="form-group">
          <label class="form-label">Template Name</label>
          <input id="tplNameInput" class="input" placeholder="e.g., Weekday Morning Routine">
        </div>
      `, [
        { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
        {
          label: 'Save Template',
          className: 'btn-primary',
          onClick: async () => {
            const name = document.getElementById('tplNameInput').value.trim();
            if (!name) return showToast('Enter a template name');
            await global.MDT_PLANNER.saveTemplate(name, todayTasks);
            closeModal();
            showToast(`Saved template "${name}"`);
            await refreshAndRender();
          }
        }
      ]);
    };

    el.querySelectorAll('[data-apply-tpl]').forEach((b) => {
      b.onclick = async () => {
        const count = await global.MDT_PLANNER.applyTemplate(b.getAttribute('data-apply-tpl'), b.getAttribute('data-target'));
        showToast(`Added ${count} task(s) from template`);
        await refreshAndRender();
      };
    });

    el.querySelectorAll('[data-del-tpl]').forEach((b) => {
      b.onclick = () => {
        const tplId = b.getAttribute('data-del-tpl');
        confirmAction('Delete Template', 'Remove this saved daily template?', async () => {
          await global.MDT_PLANNER.deleteTemplate(tplId);
          await refreshAndRender();
        }, 'Delete');
      };
    });
  }

  function openTaskModal(task) {
    const isEdit = !!task;
    const defaultDate = state.plannerTab === 'tomorrow' ? global.MDT_PLANNER.getTomorrowStr() : todayStr();
    const t = task || {
      title: '', priority: 'Medium', date: defaultDate, startTime: '', endTime: '',
      notes: '', recurrence: 'none', reminder: false, status: 'pending'
    };
    openModal(isEdit ? 'Edit Task' : 'Add Task', `
      <div class="form-group">
        <label class="form-label">Task Title *</label>
        <input id="taskTitle" class="input" value="${esc(t.title)}" placeholder="What needs to be done?">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Date</label>
          <input id="taskDate" class="input" type="date" value="${esc(t.date)}">
        </div>
        <div class="form-group">
          <label class="form-label">Priority</label>
          <select id="taskPriority" class="select">
            ${['High', 'Medium', 'Low'].map((p) => `<option ${t.priority === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Start Time</label>
          <input id="taskStart" class="input" type="time" value="${esc(t.startTime || '')}">
        </div>
        <div class="form-group">
          <label class="form-label">End Time</label>
          <input id="taskEnd" class="input" type="time" value="${esc(t.endTime || '')}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Recurrence</label>
          <select id="taskRecurrence" class="select">
            ${[['none', 'One-time'], ['daily', 'Daily'], ['weekdays', 'Weekdays'], ['weekly', 'Weekly']]
              .map(([v, l]) => `<option value="${v}" ${t.recurrence === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Status</label>
          <select id="taskStatus" class="select">
            ${['pending', 'completed', 'skipped'].map((s) => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input id="taskReminder" type="checkbox" ${t.reminder ? 'checked' : ''} style="width:18px;height:18px;">
          <span>Trigger in-app/notification reminder at Start Time</span>
        </label>
      </div>
      <div class="form-group">
        <label class="form-label">Notes</label>
        <textarea id="taskNotes" class="textarea" placeholder="Optional details...">${esc(t.notes || '')}</textarea>
      </div>
    `, [
      { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
      {
        label: isEdit ? 'Update Task' : 'Save Task',
        className: 'btn-primary',
        onClick: async () => {
          const title = document.getElementById('taskTitle').value.trim();
          if (!title) return showToast('Task title is required');
          const payload = {
            ...(isEdit ? { id: task.id } : {}),
            title,
            date: document.getElementById('taskDate').value || todayStr(),
            priority: document.getElementById('taskPriority').value,
            startTime: document.getElementById('taskStart').value,
            endTime: document.getElementById('taskEnd').value,
            recurrence: document.getElementById('taskRecurrence').value,
            status: document.getElementById('taskStatus').value,
            reminder: document.getElementById('taskReminder').checked,
            notes: document.getElementById('taskNotes').value.trim(),
            createdAt: t.createdAt || new Date().toISOString()
          };
          if (isEdit) await global.MDT_DB.put('plannerTasks', payload);
          else await global.MDT_DB.add('plannerTasks', payload);
          closeModal();
          showToast(isEdit ? 'Task updated' : 'Task added');
          await refreshAndRender();
        }
      }
    ]);
  }

  // ---------- 3. FOOD DIARY & NUTRITION VIEW ----------
  function renderFood(el) {
    if (!global.MDT_NUTRITION || !global.MDT_FOOD_DB) {
      el.innerHTML = `
        <div class="card">
          <div class="notice notice-danger">
            <strong>Food module failed to load.</strong><br>
            This usually happens when an older Service Worker cache is active or <code>nutrition.js</code> / <code>food-database.js</code> is missing or outdated.
            Clear site data for this app (or tap Update Now if shown) and reload.
          </div>
          <button id="btnForceReloadFood" class="btn btn-primary btn-block" type="button">Reload App</button>
        </div>
      `;
      const btn = document.getElementById('btnForceReloadFood');
      if (btn) btn.onclick = () => window.location.reload();
      return;
    }
    const date = state.foodDate || todayStr();
    state.foodDate = date;
    const catalog = global.MDT_NUTRITION.getMergedCatalog(state.data.foodCustom);
    const dayEntries = state.data.foodDiary.filter((e) => e.date === date);
    const dayTotals = dayEntries.reduce((acc, e) => {
      const s = global.MDT_NUTRITION.sumNutrition(e.items);
      acc.calories += s.calories;
      acc.protein = Math.round((acc.protein + s.protein) * 10) / 10;
      return acc;
    }, { calories: 0, protein: 0 });
    const targets = state.settings.targets;

    let bodyHtml = `
      <div class="card">
        <div class="form-row" style="align-items:end;margin-bottom:8px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Diary Date</label>
            <input id="foodDateInput" class="input" type="date" value="${esc(date)}">
          </div>
          <div style="text-align:right;">
            <div class="stat-value" style="font-size:1.05rem;">~${dayTotals.calories} kcal • ${dayTotals.protein}g P</div>
            <div class="muted small">Targets: ${targets.calories} kcal • ${targets.protein}g P</div>
          </div>
        </div>
        <div class="chip-row">
          <button class="chip ${state.foodSubTab === 'log' ? 'active' : ''}" data-ftab="log" type="button">Log Meal</button>
          <button class="chip ${state.foodSubTab === 'insights' ? 'active' : ''}" data-ftab="insights" type="button">Food Insights</button>
          <button class="chip ${state.foodSubTab === 'catalog' ? 'active' : ''}" data-ftab="catalog" type="button">Foods & Recipes</button>
          <button class="chip" id="btnFoodCsv" type="button">Export CSV</button>
        </div>
      </div>
    `;

    if (state.foodSubTab === 'log') {
      const favIds = state.settings.favoriteFoodIds || [];
      const favFoods = catalog.filter((f) => favIds.includes(f.id)).slice(0, 8);
      const savedMeals = state.data.savedMeals || [];
      const draftSum = global.MDT_NUTRITION.sumNutrition(state.foodDraftItems);

      bodyHtml += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Natural-Language Entry</h3>
            <span class="muted small">Android keyboard voice-to-text ready</span>
          </div>
          <div class="form-group">
            <label class="form-label">Meal Category</label>
            <select id="foodMealCat" class="select">
              ${global.MDT_FOOD_DB.MEAL_CATEGORIES.map((m) => `<option value="${esc(m)}" ${state.foodMealCat === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Type or speak foods (e.g., "2 chapati, 1 banana, 1 bowl dal")</label>
            <textarea id="foodNaturalInput" class="textarea" placeholder="2 chapati, 1 banana, 1 bowl dal">${esc(state.foodNaturalText)}</textarea>
          </div>
          <div class="form-row" style="margin-bottom:10px;">
            <button id="btnParseFood" class="btn btn-primary" type="button">Analyze Foods</button>
            <input id="foodSearchBox" class="input" type="search" placeholder="Or search food DB...">
          </div>
          <div id="foodAutoResults" class="autocomplete-box hidden"></div>

          ${favFoods.length ? `
            <div style="margin-top:8px;">
              <div class="muted small" style="margin-bottom:4px;">Quick Add Favourites:</div>
              <div class="chip-row">
                ${favFoods.map((f) => `<button class="chip" data-qadd-food="${esc(f.id)}" type="button">+ ${esc(f.name)}</button>`).join('')}
              </div>
            </div>
          ` : ''}

          ${state.foodUnknownItems.length ? `
            <div class="notice notice-danger" style="margin-top:10px;">
              <strong>Unknown food(s) flagged — not guessed:</strong>
              ${state.foodUnknownItems.map((u, idx) => `
                <div class="list-item" style="padding:6px 0;">
                  <span>"${esc(u.raw)}"</span>
                  <button class="btn btn-sm btn-primary" data-add-unknown="${idx}" type="button">Add Custom Food</button>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${state.foodDraftItems.length ? `
            <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">
              <div class="card-header">
                <strong>Meal Draft (~${draftSum.calories} kcal • ${draftSum.protein}g protein)</strong>
                <button id="btnClearDraft" class="btn btn-sm btn-secondary" type="button">Clear</button>
              </div>
              ${state.foodDraftItems.map((it, idx) => `
                <div class="list-item">
                  <div class="list-main">
                    <div class="list-title">${esc(it.name)}</div>
                    <div class="muted small">${it.quantity} ${esc(it.unit)} • ~${it.calories} kcal • ${it.protein}g P</div>
                    ${it.unitWarning ? `<div class="small" style="color:var(--warn);margin-top:2px;">⚠ ${esc(it.unitWarning)}</div>` : ''}
                  </div>
                  <div class="list-actions">
                    <button class="btn btn-sm btn-secondary" data-draft-qty="${idx}" data-delta="-0.5" type="button">-</button>
                    <button class="btn btn-sm btn-secondary" data-draft-qty="${idx}" data-delta="0.5" type="button">+</button>
                    <button class="btn btn-sm btn-soft-danger" data-draft-rm="${idx}" type="button">✕</button>
                  </div>
                </div>
              `).join('')}
              <div class="form-row" style="margin-top:10px;">
                <button id="btnSaveMealEntry" class="btn btn-primary" type="button">Save to Diary</button>
                <button id="btnSaveCombo" class="btn btn-secondary" type="button">Save as Combo</button>
              </div>
            </div>
          ` : ''}
        </div>

        ${savedMeals.length ? `
          <div class="card">
            <div class="card-header"><h3 class="card-title">Saved Meal Combinations</h3></div>
            <div class="chip-row">
              ${savedMeals.map((sm) => `<button class="chip" data-load-combo="${sm.id}" type="button">🍽️ ${esc(sm.name)}</button>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Meals Logged on ${esc(date)}</h3>
            <button id="btnRepeatPrev" class="btn btn-sm btn-secondary" type="button">Repeat Yesterday</button>
          </div>
          <div class="muted small" style="margin-bottom:8px;">Nutrition values are approximate estimates and remain editable.</div>
          ${dayEntries.length ? dayEntries.map((entry) => {
            const sum = global.MDT_NUTRITION.sumNutrition(entry.items);
            return `
              <div class="list-item">
                <div class="list-main">
                  <div class="list-title">${esc(entry.meal)} <span class="badge">~${sum.calories} kcal • ${sum.protein}g P</span></div>
                  <div class="muted small" style="margin-top:3px;">
                    ${(entry.items || []).map((i) => `${i.quantity} ${esc(i.unit)} ${esc(i.name)} (${i.calories} kcal)`).join(' • ')}
                  </div>
                </div>
                <button class="btn btn-sm btn-soft-danger" data-del-food="${entry.id}" type="button">🗑</button>
              </div>
            `;
          }).join('') : '<div class="empty-state">No meals logged for this date yet.</div>'}
        </div>
      `;
    } else if (state.foodSubTab === 'insights') {
      const fi = global.MDT_NUTRITION.computeFoodInsights(state.data.foodDiary, targets, date);
      bodyHtml += `
        <div class="grid-2" style="margin-bottom:12px;">
          <div class="stat-box">
            <div class="stat-label">Weekly Avg</div>
            <div class="stat-value">~${fi.weeklyAvgCalories} kcal</div>
            <div class="stat-sub">${fi.weeklyAvgProtein}g protein/day</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Monthly Avg</div>
            <div class="stat-value">~${fi.monthlyAvgCalories} kcal</div>
            <div class="stat-sub">${fi.monthlyAvgProtein}g protein/day</div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">Protein Consistency & Suggestions</h3></div>
          <p class="small">Met ≥90% of protein target on <strong>${fi.proteinConsistency.hit} of ${fi.proteinConsistency.total}</strong> recent recorded day(s).</p>
          ${fi.suggestions.map((s) => `<div class="notice">${esc(s)}</div>`).join('')}
        </div>
        <div class="card">
          <div class="card-header"><h3 class="card-title">Frequently Consumed Foods</h3></div>
          ${fi.topFoods.length ? fi.topFoods.map((f) => `
            <div class="list-item"><span>${esc(f.name)}</span><span class="badge">${f.count}x</span></div>
          `).join('') : '<div class="empty-state">Log meals to see your most frequent foods.</div>'}
        </div>
      `;
    } else {
      bodyHtml += `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Indian Food Database (${catalog.length} items)</h3>
            <button id="btnNewCustomFood" class="btn btn-sm btn-primary" type="button">+ Custom Food / Recipe</button>
          </div>
          <div class="form-group">
            <input id="catalogFilter" class="input" type="search" placeholder="Filter by name, alias (roti, dahi...), or category..." value="${esc(state.foodCatalogFilter)}">
          </div>
          <div id="catalogList">
            ${catalog.map((f) => `
              <div class="list-item" data-cname="${esc((f.name + ' ' + f.category + ' ' + (f.aliases || []).join(' ')).toLowerCase())}">
                <div class="list-main">
                  <div class="list-title">${esc(f.name)} <span class="badge badge-muted">${esc(f.category)}</span></div>
                  <div class="muted small">${esc(f.servingDesc || f.defaultUnit)} • ~${f.calories} kcal • ${f.protein}g P</div>
                </div>
                <button class="btn btn-sm btn-secondary" data-edit-food="${esc(f.id)}" type="button">Edit</button>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    el.innerHTML = bodyHtml;

    // Bind Food Events
    document.getElementById('foodDateInput').onchange = (e) => {
      state.foodDate = e.target.value || todayStr();
      renderFood(el);
    };
    el.querySelectorAll('[data-ftab]').forEach((b) => {
      b.onclick = () => { state.foodSubTab = b.getAttribute('data-ftab'); renderFood(el); };
    });
    document.getElementById('btnFoodCsv').onclick = async () => {
      const count = await global.MDT_REPORTS.exportCSV('food');
      showToast(`Exported ${count} food row(s) to CSV`);
    };

    if (state.foodSubTab === 'log') {
      const mealCatEl = document.getElementById('foodMealCat');
      if (mealCatEl) {
        mealCatEl.onchange = () => { state.foodMealCat = mealCatEl.value; };
      }
      const natEl = document.getElementById('foodNaturalInput');
      if (natEl) {
        natEl.oninput = () => { state.foodNaturalText = natEl.value; };
      }
      document.getElementById('btnParseFood').onclick = () => {
        const txt = document.getElementById('foodNaturalInput').value.trim();
        if (!txt) return showToast('Enter food items like "2 chapati, 1 bowl dal"');
        const res = global.MDT_NUTRITION.parseNaturalInput(txt, state.data.foodCustom);
        state.foodDraftItems.push(...res.parsedItems);
        state.foodUnknownItems = res.unknownItems;
        if (!res.unknownItems.length) {
          state.foodNaturalText = '';
          showToast(`Added ${res.parsedItems.length} item(s) to draft`);
        } else {
          state.foodNaturalText = txt;
          showToast(`Parsed ${res.parsedItems.length}; ${res.unknownItems.length} unknown flagged`);
        }
        renderFood(el);
      };

      const searchBox = document.getElementById('foodSearchBox');
      const autoBox = document.getElementById('foodAutoResults');
      searchBox.oninput = () => {
        const q = searchBox.value.trim().toLowerCase();
        if (!q) { autoBox.classList.add('hidden'); return; }
        const matches = catalog.filter((f) =>
          f.name.toLowerCase().includes(q) || (f.aliases || []).some((a) => a.toLowerCase().includes(q))
        ).slice(0, 8);
        if (!matches.length) {
          autoBox.innerHTML = `<div class="autocomplete-item"><span>No match for "${esc(q)}"</span><button class="btn btn-sm btn-primary" id="btnQuickCustom">Add Custom</button></div>`;
          autoBox.classList.remove('hidden');
          const qc = document.getElementById('btnQuickCustom');
          if (qc) qc.onclick = () => openCustomFoodModal({ name: searchBox.value.trim() });
          return;
        }
        autoBox.innerHTML = matches.map((f) => `
          <div class="autocomplete-item" data-pick-food="${esc(f.id)}">
            <span><strong>${esc(f.name)}</strong> <span class="muted small">(${esc(f.servingDesc || f.defaultUnit)})</span></span>
            <span>~${f.calories} kcal</span>
          </div>
        `).join('');
        autoBox.classList.remove('hidden');
        autoBox.querySelectorAll('[data-pick-food]').forEach((row) => {
          row.onclick = () => {
            const food = catalog.find((x) => x.id === row.getAttribute('data-pick-food'));
            if (food) {
              state.foodDraftItems.push({
                foodId: food.id, name: food.name, quantity: 1, unit: food.defaultUnit || 'serving',
                calories: food.calories, protein: food.protein, carbs: food.carbs || 0, fat: food.fat || 0,
                unitCalories: food.calories, unitProtein: food.protein, unitCarbs: food.carbs || 0, unitFat: food.fat || 0,
                approximate: true
              });
              searchBox.value = '';
              autoBox.classList.add('hidden');
              renderFood(el);
            }
          };
        });
      };

      el.querySelectorAll('[data-qadd-food]').forEach((b) => {
        b.onclick = () => {
          const food = catalog.find((x) => x.id === b.getAttribute('data-qadd-food'));
          if (food) {
            state.foodDraftItems.push({
              foodId: food.id, name: food.name, quantity: 1, unit: food.defaultUnit || 'serving',
              calories: food.calories, protein: food.protein, carbs: food.carbs || 0, fat: food.fat || 0,
              unitCalories: food.calories, unitProtein: food.protein, unitCarbs: food.carbs || 0, unitFat: food.fat || 0,
              approximate: true
            });
            renderFood(el);
          }
        };
      });

      el.querySelectorAll('[data-add-unknown]').forEach((b) => {
        b.onclick = () => {
          const idx = Number(b.getAttribute('data-add-unknown'));
          const u = state.foodUnknownItems[idx];
          if (u) openCustomFoodModal({ name: u.queryName, defaultUnit: u.unit }, idx, u.quantity || 1);
        };
      });

      el.querySelectorAll('[data-draft-qty]').forEach((b) => {
        b.onclick = () => {
          const idx = Number(b.getAttribute('data-draft-qty'));
          const delta = Number(b.getAttribute('data-delta'));
          const it = state.foodDraftItems[idx];
          if (!it) return;
          const oldQty = it.quantity || 1;
          if (it.unitCalories === undefined) it.unitCalories = it.calories / Math.max(0.01, oldQty);
          if (it.unitProtein === undefined) it.unitProtein = it.protein / Math.max(0.01, oldQty);
          if (it.unitCarbs === undefined) it.unitCarbs = (it.carbs || 0) / Math.max(0.01, oldQty);
          if (it.unitFat === undefined) it.unitFat = (it.fat || 0) / Math.max(0.01, oldQty);
          const newQty = Math.max(0.5, Math.round((oldQty + delta) * 10) / 10);
          it.quantity = newQty;
          it.calories = Math.round(it.unitCalories * newQty);
          it.protein = Math.round(it.unitProtein * newQty * 10) / 10;
          it.carbs = Math.round(it.unitCarbs * newQty * 10) / 10;
          it.fat = Math.round(it.unitFat * newQty * 10) / 10;
          renderFood(el);
        };
      });

      el.querySelectorAll('[data-draft-rm]').forEach((b) => {
        b.onclick = () => {
          state.foodDraftItems.splice(Number(b.getAttribute('data-draft-rm')), 1);
          renderFood(el);
        };
      });

      const btnClear = document.getElementById('btnClearDraft');
      if (btnClear) btnClear.onclick = () => { state.foodDraftItems = []; state.foodUnknownItems = []; state.foodNaturalText = ''; renderFood(el); };

      const btnSaveMeal = document.getElementById('btnSaveMealEntry');
      if (btnSaveMeal) {
        btnSaveMeal.onclick = async () => {
          const meal = document.getElementById('foodMealCat').value;
          await global.MDT_DB.add('foodDiary', {
            date: state.foodDate,
            meal,
            items: state.foodDraftItems.map((x) => ({ ...x })),
            createdAt: new Date().toISOString()
          });
          state.foodDraftItems = [];
          state.foodUnknownItems = [];
          state.foodNaturalText = '';
          showToast(`Logged ${meal} to diary`);
          await refreshAndRender();
        };
      }

      const btnSaveCombo = document.getElementById('btnSaveCombo');
      if (btnSaveCombo) {
        btnSaveCombo.onclick = () => {
          openModal('Save Meal Combination', `
            <div class="form-group">
              <label class="form-label">Combo Name</label>
              <input id="comboName" class="input" placeholder="e.g., Usual Lunch Thali">
            </div>
          `, [
            { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
            {
              label: 'Save',
              className: 'btn-primary',
              onClick: async () => {
                const name = document.getElementById('comboName').value.trim();
                if (!name) return showToast('Enter a combo name');
                await global.MDT_DB.add('savedMeals', {
                  name,
                  items: state.foodDraftItems.map((x) => ({ ...x })),
                  createdAt: new Date().toISOString()
                });
                closeModal();
                showToast(`Saved combo "${name}"`);
                await refreshAndRender();
              }
            }
          ]);
        };
      }

      el.querySelectorAll('[data-load-combo]').forEach((b) => {
        b.onclick = () => {
          const combo = state.data.savedMeals.find((s) => s.id === Number(b.getAttribute('data-load-combo')));
          if (combo) {
            state.foodDraftItems.push(...combo.items.map((x) => ({ ...x })));
            showToast(`Loaded "${combo.name}" into draft`);
            renderFood(el);
          }
        };
      });

      const btnRepeat = document.getElementById('btnRepeatPrev');
      if (btnRepeat) {
        btnRepeat.onclick = async () => {
          const prevDate = global.MDT_PLANNER.addDays(state.foodDate, -1);
          const prevEntries = state.data.foodDiary.filter((e) => e.date === prevDate);
          if (!prevEntries.length) return showToast(`No meals recorded on ${prevDate}`);
          for (const pe of prevEntries) {
            await global.MDT_DB.add('foodDiary', {
              date: state.foodDate,
              meal: pe.meal,
              items: pe.items.map((x) => ({ ...x })),
              createdAt: new Date().toISOString()
            });
          }
          showToast(`Copied ${prevEntries.length} meal(s) from ${prevDate}`);
          await refreshAndRender();
        };
      }

      el.querySelectorAll('[data-del-food]').forEach((b) => {
        b.onclick = async () => {
          const id = Number(b.getAttribute('data-del-food'));
          const rec = await global.MDT_DB.getByKey('foodDiary', id);
          if (!rec) return;
          await global.MDT_DB.remove('foodDiary', id);
          showToast('Deleted meal entry', async () => {
            const copy = { ...rec }; delete copy.id;
            await global.MDT_DB.add('foodDiary', copy);
          });
          await refreshAndRender();
        };
      });
    } else if (state.foodSubTab === 'catalog') {
      document.getElementById('btnNewCustomFood').onclick = () => openCustomFoodModal(null);
      const cf = document.getElementById('catalogFilter');
      const applyCatalogFilter = () => {
        const q = cf.value.trim().toLowerCase();
        state.foodCatalogFilter = cf.value;
        el.querySelectorAll('#catalogList [data-cname]').forEach((row) => {
          row.classList.toggle('hidden', q && !row.getAttribute('data-cname').includes(q));
        });
      };
      cf.oninput = applyCatalogFilter;
      if (state.foodCatalogFilter) applyCatalogFilter();
      el.querySelectorAll('[data-edit-food]').forEach((b) => {
        b.onclick = () => {
          const food = catalog.find((x) => x.id === b.getAttribute('data-edit-food'));
          if (food) openCustomFoodModal(food);
        };
      });
    }
  }

  function openCustomFoodModal(existing, unknownIndex, unknownQty) {
    const f = existing || { name: '', category: 'Custom', defaultUnit: 'serving', servingDesc: '1 serving', calories: '', protein: '', carbs: 0, fat: 0, type: 'custom' };
    openModal(f.id ? 'Edit Food Nutrition' : 'Add Custom Food / Recipe', `
      <div class="form-group">
        <label class="form-label">Food / Recipe Name *</label>
        <input id="cfName" class="input" value="${esc(f.name)}" placeholder="e.g., Homemade Paneer Roll">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Type</label>
          <select id="cfType" class="select">
            <option value="custom" ${f.type !== 'recipe' ? 'selected' : ''}>Custom Food</option>
            <option value="recipe" ${f.type === 'recipe' ? 'selected' : ''}>Custom Recipe</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Category</label>
          <input id="cfCat" class="input" value="${esc(f.category || 'Custom')}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Default Unit</label>
          <input id="cfUnit" class="input" value="${esc(f.defaultUnit || 'serving')}" placeholder="piece / bowl / plate">
        </div>
        <div class="form-group">
          <label class="form-label">Serving Description</label>
          <input id="cfDesc" class="input" value="${esc(f.servingDesc || '1 serving')}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Approx. Calories (kcal) *</label>
          <input id="cfCal" class="input" type="number" step="1" min="0" value="${esc(f.calories)}">
        </div>
        <div class="form-group">
          <label class="form-label">Approx. Protein (g) *</label>
          <input id="cfProt" class="input" type="number" step="0.1" min="0" value="${esc(f.protein)}">
        </div>
      </div>
    `, [
      { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
      {
        label: 'Save Food',
        className: 'btn-primary',
        onClick: async () => {
          const name = document.getElementById('cfName').value.trim();
          const cal = Number(document.getElementById('cfCal').value);
          const prot = Number(document.getElementById('cfProt').value);
          if (!name || isNaN(cal) || isNaN(prot)) return showToast('Enter valid name, calories, and protein');
          const id = f.id || ('custom_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now());
          await global.MDT_DB.put('foodCustom', {
            id,
            name,
            aliases: f.aliases || [],
            type: document.getElementById('cfType').value,
            category: document.getElementById('cfCat').value.trim() || 'Custom',
            defaultUnit: document.getElementById('cfUnit').value.trim() || 'serving',
            servingDesc: document.getElementById('cfDesc').value.trim() || '1 serving',
            calories: cal,
            protein: prot,
            carbs: f.carbs || 0,
            fat: f.fat || 0
          });
          if (typeof unknownIndex === 'number' && unknownIndex >= 0 && state.foodUnknownItems[unknownIndex]) {
            const q = Number(unknownQty) > 0 ? Number(unknownQty) : 1;
            state.foodUnknownItems.splice(unknownIndex, 1);
            state.foodDraftItems.push({
              foodId: id,
              name,
              quantity: q,
              unit: document.getElementById('cfUnit').value.trim() || 'serving',
              calories: Math.round(cal * q),
              protein: Math.round(prot * q * 10) / 10,
              carbs: Math.round((f.carbs || 0) * q * 10) / 10,
              fat: Math.round((f.fat || 0) * q * 10) / 10,
              unitCalories: cal,
              unitProtein: prot,
              unitCarbs: f.carbs || 0,
              unitFat: f.fat || 0,
              approximate: true
            });
          }
          closeModal();
          showToast(`Saved "${name}" to offline food database`);
          await refreshAndRender();
        }
      }
    ]);
  }

  // ---------- 4. HEALTH TRACKER VIEW ----------
  function renderHealth(el) {
    const today = todayStr();
    const rec = state.data.healthRecords.find((h) => h.date === today) || { date: today };
    const sorted = [...state.data.healthRecords].sort((a, b) => b.date.localeCompare(a.date));
    const last7 = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -6), today);
    const last30 = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -29), today);

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3 class="card-title">Log Daily Health Metrics</h3></div>
        <div class="form-group">
          <label class="form-label">Date</label>
          <input id="hDate" class="input" type="date" value="${esc(rec.date)}">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Weight (kg)</label>
            <input id="hWeight" class="input" type="number" step="0.1" min="20" max="300" value="${rec.weight ?? ''}" placeholder="e.g., 72.5">
          </div>
          <div class="form-group">
            <label class="form-label">Waist (cm)</label>
            <input id="hWaist" class="input" type="number" step="0.1" min="40" max="200" value="${rec.waist ?? ''}" placeholder="e.g., 86.0">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Steps</label>
            <input id="hSteps" class="input" type="number" step="100" min="0" value="${rec.steps ?? ''}" placeholder="e.g., 8000">
          </div>
          <div class="form-group">
            <label class="form-label">Water (Litres)</label>
            <input id="hWater" class="input" type="number" step="0.1" min="0" value="${rec.water ?? ''}" placeholder="e.g., 2.5">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Sleep Duration (hrs)</label>
            <input id="hSleep" class="input" type="number" step="0.1" min="0" max="24" value="${rec.sleepHours ?? ''}" placeholder="e.g., 7.5">
          </div>
          <div class="form-group">
            <label class="form-label">Sleep Quality</label>
            <select id="hSleepQ" class="select">
              ${['', 'Excellent', 'Good', 'Fair', 'Poor'].map((q) => `<option value="${q}" ${rec.sleepQuality === q ? 'selected' : ''}>${q || 'Select...'}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <input id="hNotes" class="input" value="${esc(rec.notes || '')}" placeholder="Optional note...">
        </div>
        <button id="btnSaveHealth" class="btn btn-primary btn-block" type="button">Save Health Record</button>
      </div>

      <div class="notice">
        <strong>Note on Weight Trends:</strong> Normal daily weight fluctuations (hydration, salt, meal timing) do not indicate definite fat gain or loss. Focus on multi-week averages.
      </div>

      <div class="grid-2" style="margin-bottom:12px;">
        <div class="stat-box">
          <div class="stat-label">7-Day Averages</div>
          <div class="stat-value">${last7.avgWeight ? last7.avgWeight + ' kg' : '—'}</div>
          <div class="stat-sub">Steps: ${last7.avgSteps.toLocaleString()} • Water: ${last7.avgWater}L • Sleep: ${last7.avgSleep}h</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">30-Day Averages</div>
          <div class="stat-value">${last30.avgWeight ? last30.avgWeight + ' kg' : '—'}</div>
          <div class="stat-sub">Waist: ${last30.avgWaist ? last30.avgWaist + 'cm' : '—'} • Steps: ${last30.avgSteps.toLocaleString()}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">14-Day Health Charts</h3></div>
        <div class="chip-row" style="margin-bottom:10px;">
          ${[['weight', 'Weight'], ['waist', 'Waist'], ['steps', 'Steps'], ['water', 'Water'], ['sleepHours', 'Sleep']].map(([k, lbl]) => `
            <button class="chip ${state.healthChartMetric === k ? 'active' : ''}" data-hmetric="${k}" type="button">${lbl}</button>
          `).join('')}
        </div>
        <div class="chart-wrap"><canvas id="healthChart"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Health History</h3></div>
        ${sorted.length ? `
          <div class="table-wrap">
            <table class="simple-table">
              <thead><tr><th>Date</th><th>Wt</th><th>Waist</th><th>Steps</th><th>Water</th><th>Sleep</th></tr></thead>
              <tbody>
                ${sorted.slice(0, 14).map((h) => `
                  <tr>
                    <td>${esc(h.date)}</td>
                    <td>${h.weight ?? '—'}</td>
                    <td>${h.waist ?? '—'}</td>
                    <td>${h.steps ?? '—'}</td>
                    <td>${h.water ?? '—'}</td>
                    <td>${h.sleepHours ?? '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="empty-state">No health records yet.</div>'}
      </div>
    `;

    const hDateEl = document.getElementById('hDate');
    hDateEl.onchange = () => {
      const existing = state.data.healthRecords.find((x) => x.date === hDateEl.value) || {};
      document.getElementById('hWeight').value = existing.weight ?? '';
      document.getElementById('hWaist').value = existing.waist ?? '';
      document.getElementById('hSteps').value = existing.steps ?? '';
      document.getElementById('hWater').value = existing.water ?? '';
      document.getElementById('hSleep').value = existing.sleepHours ?? '';
      document.getElementById('hSleepQ').value = existing.sleepQuality || '';
      document.getElementById('hNotes').value = existing.notes || '';
    };

    document.getElementById('btnSaveHealth').onclick = async () => {
      const dateVal = hDateEl.value || today;
      const numOrNull = (id) => {
        const v = document.getElementById(id).value;
        return v === '' ? null : Number(v);
      };
      await global.MDT_DB.put('healthRecords', {
        date: dateVal,
        weight: numOrNull('hWeight'),
        waist: numOrNull('hWaist'),
        steps: numOrNull('hSteps'),
        water: numOrNull('hWater'),
        sleepHours: numOrNull('hSleep'),
        sleepQuality: document.getElementById('hSleepQ').value,
        notes: document.getElementById('hNotes').value.trim(),
        updatedAt: new Date().toISOString()
      });
      showToast(`Saved health metrics for ${dateVal}`);
      await refreshAndRender();
    };

    el.querySelectorAll('[data-hmetric]').forEach((b) => {
      b.onclick = () => { state.healthChartMetric = b.getAttribute('data-hmetric'); renderHealth(el); };
    });

    // Draw 14-day health chart
    const dates14 = global.MDT_REPORTS.enumerateDates(global.MDT_PLANNER.addDays(today, -13), today);
    const mapH = {};
    state.data.healthRecords.forEach((h) => { mapH[h.date] = h; });
    const vals = dates14.map((d) => (mapH[d] && mapH[d][state.healthChartMetric] != null ? mapH[d][state.healthChartMetric] : null));
    const labels = dates14.map((d) => d.slice(5));
    const canvas = document.getElementById('healthChart');
    if (state.healthChartMetric === 'weight' || state.healthChartMetric === 'waist') {
      global.MDT_CHARTS.renderLineChart(canvas, { labels, values: vals, emptyText: 'Log records to view trend' });
    } else {
      global.MDT_CHARTS.renderBarChart(canvas, {
        labels,
        values: vals.map((v) => v || 0),
        target: state.healthChartMetric === 'steps' ? state.settings.targets.steps : state.healthChartMetric === 'water' ? state.settings.targets.water : 0
      });
    }
  }

  // ---------- 5. EXERCISE & ACTIVITY VIEW ----------
  function renderActivity(el) {
    const today = todayStr();
    const sorted = [...state.data.exerciseRecords].sort((a, b) => b.date.localeCompare(a.date));
    const wSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -6), today);
    const mSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -29), today);

    el.innerHTML = `
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="stat-box">
          <div class="stat-label">Last 7 Days</div>
          <div class="stat-value">${wSum.exerciseMinutes} min</div>
          <div class="stat-sub">${wSum.exerciseSessions} session(s) • ~${wSum.exerciseBurned} kcal</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Last 30 Days</div>
          <div class="stat-value">${mSum.exerciseMinutes} min</div>
          <div class="stat-sub">${mSum.exerciseSessions} session(s) • ~${mSum.exerciseBurned} kcal</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Log Exercise / Activity</h3></div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Activity Type</label>
            <select id="exType" class="select">
              ${EXERCISE_TYPES.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Date</label>
            <input id="exDate" class="input" type="date" value="${today}">
          </div>
        </div>
        <div id="exCustomWrap" class="form-group hidden">
          <label class="form-label">Custom Activity Name</label>
          <input id="exCustomName" class="input" placeholder="e.g., Swimming, Badminton">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Duration (minutes) *</label>
            <input id="exDur" class="input" type="number" min="1" placeholder="e.g., 35">
          </div>
          <div class="form-group">
            <label class="form-label">Est. Calories Burned (approx.)</label>
            <input id="exCal" class="input" type="number" min="0" placeholder="Optional">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <input id="exNotes" class="input" placeholder="Distance, intensity, sets...">
        </div>
        <button id="btnAddEx" class="btn btn-primary btn-block" type="button">Save Exercise</button>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Exercise History</h3></div>
        ${sorted.length ? sorted.slice(0, 20).map((e) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(e.type)} <span class="badge">${e.duration} min</span></div>
              <div class="muted small">${esc(e.date)}${e.caloriesBurned ? ` • ~${e.caloriesBurned} kcal (approx.)` : ''}${e.notes ? ` • ${esc(e.notes)}` : ''}</div>
            </div>
            <button class="btn btn-sm btn-soft-danger" data-del-ex="${e.id}" type="button">🗑</button>
          </div>
        `).join('') : '<div class="empty-state">No exercise sessions recorded yet.</div>'}
      </div>
    `;

    const exType = document.getElementById('exType');
    exType.onchange = () => {
      document.getElementById('exCustomWrap').classList.toggle('hidden', exType.value !== 'Custom');
    };

    document.getElementById('btnAddEx').onclick = async () => {
      const dur = Number(document.getElementById('exDur').value);
      if (!dur || dur <= 0) return showToast('Enter a valid duration in minutes');
      let type = exType.value;
      if (type === 'Custom') {
        type = document.getElementById('exCustomName').value.trim() || 'Custom Activity';
      }
      const calVal = document.getElementById('exCal').value;
      await global.MDT_DB.add('exerciseRecords', {
        date: document.getElementById('exDate').value || today,
        type,
        duration: dur,
        caloriesBurned: calVal !== '' ? Number(calVal) : null,
        notes: document.getElementById('exNotes').value.trim(),
        createdAt: new Date().toISOString()
      });
      showToast('Exercise session saved');
      await refreshAndRender();
    };

    el.querySelectorAll('[data-del-ex]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.getAttribute('data-del-ex'));
        const rec = await global.MDT_DB.getByKey('exerciseRecords', id);
        if (!rec) return;
        await global.MDT_DB.remove('exerciseRecords', id);
        showToast('Deleted exercise record', async () => {
          const copy = { ...rec }; delete copy.id;
          await global.MDT_DB.add('exerciseRecords', copy);
        });
        await refreshAndRender();
      };
    });
  }

  // ---------- 6. WORK SHIFT TRACKER VIEW ----------
  function renderWork(el) {
    const today = todayStr();
    const sorted = [...state.data.workShifts].sort((a, b) => b.date.localeCompare(a.date));
    const wSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -6), today);
    const mSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -29), today);

    el.innerHTML = `
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="stat-box">
          <div class="stat-label">Last 7 Days</div>
          <div class="stat-value">${wSum.workHours} hrs</div>
          <div class="stat-sub">${wSum.workShiftCount} shift(s)</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Last 30 Days</div>
          <div class="stat-value">${mSum.workHours} hrs</div>
          <div class="stat-sub">${mSum.workShiftCount} shift(s)</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Log Work Shift</h3></div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Shift Type</label>
            <select id="wkType" class="select">
              <option value="Morning">Morning (08:00–17:00)</option>
              <option value="General">General (10:00–19:00)</option>
              <option value="Second">Second (13:30–21:30)</option>
              <option value="Night">Night (21:30–08:00 next day)</option>
              <option value="Custom">Custom Shift</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Shift Date</label>
            <input id="wkDate" class="input" type="date" value="${today}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Start Time</label>
            <input id="wkStart" class="input" type="time" value="08:00">
          </div>
          <div class="form-group">
            <label class="form-label">End Time</label>
            <input id="wkEnd" class="input" type="time" value="17:00">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Break Duration (min)</label>
            <input id="wkBreak" class="input" type="number" min="0" value="60">
          </div>
          <div class="form-group">
            <label class="form-label">Calculated Net Hours</label>
            <div id="wkPreview" class="input" style="display:flex;align-items:center;font-weight:700;">8 hrs</div>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Shift Notes</label>
          <input id="wkNotes" class="input" placeholder="Tasks handled, handover remarks...">
        </div>
        <button id="btnAddShift" class="btn btn-primary btn-block" type="button">Save Shift</button>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Shift History</h3></div>
        ${sorted.length ? sorted.slice(0, 20).map((w) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">
                ${esc(w.shiftType)} Shift
                <span class="badge">${w.netHours} hrs</span>
                ${w.isOvernight ? '<span class="badge badge-warn">Overnight (+1 day)</span>' : ''}
              </div>
              <div class="muted small">${esc(w.date)} • ${esc(w.startTime)}–${esc(w.endTime)} • Break: ${w.breakMinutes || 0}m${w.notes ? ' • ' + esc(w.notes) : ''}</div>
            </div>
            <button class="btn btn-sm btn-soft-danger" data-del-wk="${w.id}" type="button">🗑</button>
          </div>
        `).join('') : '<div class="empty-state">No work shifts logged yet.</div>'}
      </div>
    `;

    const updatePreview = () => {
      const calc = calcShiftDuration(
        document.getElementById('wkStart').value,
        document.getElementById('wkEnd').value,
        document.getElementById('wkBreak').value
      );
      document.getElementById('wkPreview').textContent = `${calc.netHours} hrs${calc.isOvernight ? ' (overnight)' : ''}`;
    };

    document.getElementById('wkType').onchange = (e) => {
      const preset = DEFAULT_SHIFTS[e.target.value];
      if (preset) {
        document.getElementById('wkStart').value = preset.start;
        document.getElementById('wkEnd').value = preset.end;
        document.getElementById('wkBreak').value = preset.breakMin;
        updatePreview();
      }
    };
    ['wkStart', 'wkEnd', 'wkBreak'].forEach((id) => {
      document.getElementById(id).oninput = updatePreview;
    });
    updatePreview();

    document.getElementById('btnAddShift').onclick = async () => {
      const startTime = document.getElementById('wkStart').value;
      const endTime = document.getElementById('wkEnd').value;
      const breakMinutes = Number(document.getElementById('wkBreak').value) || 0;
      const calc = calcShiftDuration(startTime, endTime, breakMinutes);
      await global.MDT_DB.add('workShifts', {
        date: document.getElementById('wkDate').value || today,
        shiftType: document.getElementById('wkType').value,
        startTime,
        endTime,
        breakMinutes,
        isOvernight: calc.isOvernight,
        netMinutes: calc.netMinutes,
        netHours: calc.netHours,
        notes: document.getElementById('wkNotes').value.trim(),
        createdAt: new Date().toISOString()
      });
      showToast(`Saved ${calc.netHours}h shift`);
      await refreshAndRender();
    };

    el.querySelectorAll('[data-del-wk]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.getAttribute('data-del-wk'));
        const rec = await global.MDT_DB.getByKey('workShifts', id);
        if (!rec) return;
        await global.MDT_DB.remove('workShifts', id);
        showToast('Deleted shift', async () => {
          const copy = { ...rec }; delete copy.id;
          await global.MDT_DB.add('workShifts', copy);
        });
        await refreshAndRender();
      };
    });
  }

  // ---------- 7. STUDY & SKILL TRACKER VIEW ----------
  function renderStudy(el) {
    const today = todayStr();
    const sorted = [...state.data.studySessions].sort((a, b) => b.date.localeCompare(a.date));
    const wSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -6), today);
    const mSum = global.MDT_REPORTS.summarizeRange(state.data, global.MDT_PLANNER.addDays(today, -29), today);

    const bySubject = {};
    state.data.studySessions.forEach((s) => {
      const key = s.subject || 'General';
      if (!bySubject[key]) bySubject[key] = { minutes: 0, completedTopics: 0, sessions: 0 };
      bySubject[key].minutes += Number(s.duration) || 0;
      bySubject[key].sessions++;
      if (s.status === 'Completed') bySubject[key].completedTopics++;
    });

    el.innerHTML = `
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="stat-box">
          <div class="stat-label">Last 7 Days</div>
          <div class="stat-value">${wSum.studyMinutes} min</div>
          <div class="stat-sub">${wSum.studySessionCount} session(s)</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Last 30 Days</div>
          <div class="stat-value">${mSum.studyMinutes} min</div>
          <div class="stat-sub">${mSum.studySessionCount} session(s)</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Log Study / Skill Session</h3></div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Subject / Skill *</label>
            <input id="stSubject" class="input" placeholder="e.g., Language, Coding, Music">
          </div>
          <div class="form-group">
            <label class="form-label">Topic</label>
            <input id="stTopic" class="input" placeholder="Specific chapter or skill">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Date</label>
            <input id="stDate" class="input" type="date" value="${today}">
          </div>
          <div class="form-group">
            <label class="form-label">Duration (minutes) *</label>
            <input id="stDur" class="input" type="number" min="1" placeholder="e.g., 45">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Progress Status</label>
            <select id="stStatus" class="select">
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Needs Review">Needs Review</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Notes</label>
            <input id="stNotes" class="input" placeholder="Key takeaways...">
          </div>
        </div>
        <button id="btnAddStudy" class="btn btn-primary btn-block" type="button">Save Study Session</button>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Subject-Wise Summary</h3></div>
        ${Object.keys(bySubject).length ? Object.entries(bySubject).map(([subj, info]) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(subj)}</div>
              <div class="muted small">${info.sessions} session(s) • ${info.completedTopics} completed topic(s)</div>
            </div>
            <span class="badge">${info.minutes} min</span>
          </div>
        `).join('') : '<div class="empty-state">Log a learning session to track time by subject or skill.</div>'}
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Recent Study Sessions</h3></div>
        ${sorted.length ? sorted.slice(0, 20).map((s) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(s.subject)}${s.topic ? ' — ' + esc(s.topic) : ''}</div>
              <div class="muted small">${esc(s.date)} • ${s.duration} min • ${esc(s.status)}${s.notes ? ' • ' + esc(s.notes) : ''}</div>
            </div>
            <button class="btn btn-sm btn-soft-danger" data-del-st="${s.id}" type="button">🗑</button>
          </div>
        `).join('') : '<div class="empty-state">No study sessions logged yet.</div>'}
      </div>
    `;

    document.getElementById('btnAddStudy').onclick = async () => {
      const subject = document.getElementById('stSubject').value.trim();
      const duration = Number(document.getElementById('stDur').value);
      if (!subject || !duration || duration <= 0) return showToast('Enter subject and valid duration');
      await global.MDT_DB.add('studySessions', {
        date: document.getElementById('stDate').value || today,
        subject,
        topic: document.getElementById('stTopic').value.trim(),
        duration,
        status: document.getElementById('stStatus').value,
        notes: document.getElementById('stNotes').value.trim(),
        createdAt: new Date().toISOString()
      });
      showToast('Study session saved');
      await refreshAndRender();
    };

    el.querySelectorAll('[data-del-st]').forEach((b) => {
      b.onclick = async () => {
        const id = Number(b.getAttribute('data-del-st'));
        const rec = await global.MDT_DB.getByKey('studySessions', id);
        if (!rec) return;
        await global.MDT_DB.remove('studySessions', id);
        showToast('Deleted study session', async () => {
          const copy = { ...rec }; delete copy.id;
          await global.MDT_DB.add('studySessions', copy);
        });
        await refreshAndRender();
      };
    });
  }

  // ---------- 8. HABITS & STREAKS VIEW ----------
  function renderHabits(el) {
    const today = todayStr();
    const habits = state.data.habits || [];
    const last14 = global.MDT_REPORTS.enumerateDates(global.MDT_PLANNER.addDays(today, -13), today);

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Habits & Streaks</h3>
          <button id="btnAddHabit" class="btn btn-sm btn-primary" type="button">+ New Habit</button>
        </div>
        <div class="muted small">Tracks completed and missed days objectively without guilt messaging.</div>
      </div>

      ${habits.length ? habits.map((h) => {
        const stats = computeHabitStats(h, today);
        const doneToday = !!(h.completions && h.completions[today]);
        const daysAllowed = Array.isArray(h.days) && h.days.length ? h.days : [0, 1, 2, 3, 4, 5, 6];
        return `
          <div class="card">
            <div class="card-header">
              <div>
                <div class="list-title">${esc(h.name)}</div>
                <div class="muted small">Streak: <strong>${stats.currentStreak}d</strong> • 7d: ${stats.weekPct}% • 30d: ${stats.monthPct}%</div>
              </div>
              <div class="list-actions">
                <button class="btn btn-sm ${doneToday ? 'btn-primary' : 'btn-secondary'}" data-htoggle="${h.id}" type="button">
                  ${doneToday ? '✓ Done Today' : 'Mark Done'}
                </button>
                <button class="btn btn-sm btn-soft-danger" data-hdel="${h.id}" type="button">🗑</button>
              </div>
            </div>
            <div class="habit-cal">
              ${last14.map((d) => {
                const parts = d.split('-').map(Number);
                const dow = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
                const scheduled = daysAllowed.includes(dow);
                const isDone = !!(h.completions && h.completions[d]);
                const cls = isDone ? 'done' : (scheduled && d < today ? 'missed' : '');
                return `<div class="habit-day ${cls}" title="${d}">${d.slice(8)}</div>`;
              }).join('')}
            </div>
          </div>
        `;
      }).join('') : '<div class="card"><div class="empty-state">No habits created yet. Tap "+ New Habit" to start tracking.</div></div>'}
    `;

    document.getElementById('btnAddHabit').onclick = () => {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      openModal('New Habit', `
        <div class="form-group">
          <label class="form-label">Habit Name *</label>
          <input id="hbName" class="input" placeholder="e.g., 10 min Morning Stretch">
        </div>
        <div class="form-group">
          <label class="form-label">Scheduled Days</label>
          <div class="chip-row">
            ${dayNames.map((d, i) => `
              <label class="chip active" style="cursor:pointer;">
                <input type="checkbox" data-hday="${i}" checked style="margin-right:4px;"> ${d}
              </label>
            `).join('')}
          </div>
        </div>
      `, [
        { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
        {
          label: 'Save Habit',
          className: 'btn-primary',
          onClick: async () => {
            const name = document.getElementById('hbName').value.trim();
            if (!name) return showToast('Enter a habit name');
            const days = [];
            document.querySelectorAll('#modalBody [data-hday]').forEach((cb) => {
              if (cb.checked) days.push(Number(cb.getAttribute('data-hday')));
            });
            await global.MDT_DB.add('habits', {
              name,
              days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
              completions: {},
              createdAt: new Date().toISOString()
            });
            closeModal();
            showToast(`Added habit "${name}"`);
            await refreshAndRender();
          }
        }
      ]);
    };

    el.querySelectorAll('[data-htoggle]').forEach((b) => {
      b.onclick = async () => {
        const h = await global.MDT_DB.getByKey('habits', Number(b.getAttribute('data-htoggle')));
        if (!h) return;
        h.completions = h.completions || {};
        if (h.completions[today]) delete h.completions[today];
        else h.completions[today] = true;
        await global.MDT_DB.put('habits', h);
        await refreshAndRender();
      };
    });

    el.querySelectorAll('[data-hdel]').forEach((b) => {
      b.onclick = () => {
        const id = Number(b.getAttribute('data-hdel'));
        confirmAction('Delete Habit', 'Delete this habit and its calendar history?', async () => {
          await global.MDT_DB.remove('habits', id);
          await refreshAndRender();
        }, 'Delete');
      };
    });
  }

  // ---------- 9. GOALS & MILESTONES VIEW ----------
  function renderGoals(el) {
    const goals = state.data.goals || [];
    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Goals & Milestones (${goals.length})</h3>
          <button id="btnAddGoal" class="btn btn-sm btn-primary" type="button">+ New Goal</button>
        </div>
      </div>

      ${goals.length ? goals.map((g) => {
        const pct = Math.min(100, Math.round(((Number(g.currentValue) || 0) / Math.max(0.01, Number(g.targetValue) || 1)) * 100));
        return `
          <div class="card">
            <div class="card-header">
              <div>
                <div class="list-title">${esc(g.name)}</div>
                <div class="muted small">
                  <span class="badge">${esc(g.category)}</span>
                  <span class="badge badge-muted">${esc(g.timeframe || 'Custom')}</span>
                  <span class="badge ${g.status === 'completed' ? '' : g.status === 'paused' ? 'badge-warn' : 'badge-muted'}">${esc(g.status)}</span>
                </div>
              </div>
              <div class="list-actions">
                <button class="btn btn-sm btn-primary" data-gprog="${g.id}" type="button">Update</button>
                <button class="btn btn-sm btn-secondary" data-gpause="${g.id}" type="button">${g.status === 'paused' ? 'Resume' : 'Pause'}</button>
                <button class="btn btn-sm btn-soft-danger" data-gdel="${g.id}" type="button">🗑</button>
              </div>
            </div>
            ${g.description ? `<p class="muted small" style="margin:0 0 8px;">${esc(g.description)}</p>` : ''}
            <div class="progress-row">
              <div class="progress-meta">
                <span>${g.currentValue} / ${g.targetValue} ${esc(g.unit || '')}</span>
                <strong>${pct}%</strong>
              </div>
              <div class="progress-track"><div class="progress-fill accent" style="width:${pct}%"></div></div>
            </div>
            <div class="muted small" style="margin-top:6px;">${esc(g.startDate || '')} → ${esc(g.targetDate || 'No deadline')}</div>
          </div>
        `;
      }).join('') : '<div class="card"><div class="empty-state">No goals yet. Set a Health, Fitness, Learning, Productivity, or Routine goal.</div></div>'}
    `;

    document.getElementById('btnAddGoal').onclick = () => openGoalModal(null);

    el.querySelectorAll('[data-gprog]').forEach((b) => {
      b.onclick = async () => {
        const g = await global.MDT_DB.getByKey('goals', Number(b.getAttribute('data-gprog')));
        if (!g) return;
        openModal(`Update Progress: ${g.name}`, `
          <div class="form-group">
            <label class="form-label">Current Value (${esc(g.unit || 'units')}) — Target: ${g.targetValue}</label>
            <input id="gpVal" class="input" type="number" step="0.1" value="${g.currentValue}">
          </div>
        `, [
          { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
          {
            label: 'Save Progress',
            className: 'btn-primary',
            onClick: async () => {
              const val = Number(document.getElementById('gpVal').value);
              if (isNaN(val)) return;
              const wasCompleted = g.status === 'completed';
              g.currentValue = val;
              if (g.currentValue >= g.targetValue) g.status = 'completed';
              else if (g.status === 'completed') g.status = 'active';
              await global.MDT_DB.put('goals', g);
              closeModal();
              if (!wasCompleted && g.status === 'completed') {
                showToast(`🎉 Milestone Achieved: "${g.name}" completed!`);
              } else {
                showToast('Goal progress updated');
              }
              await refreshAndRender();
            }
          }
        ]);
      };
    });

    el.querySelectorAll('[data-gpause]').forEach((b) => {
      b.onclick = async () => {
        const g = await global.MDT_DB.getByKey('goals', Number(b.getAttribute('data-gpause')));
        if (!g) return;
        g.status = g.status === 'paused' ? 'active' : 'paused';
        await global.MDT_DB.put('goals', g);
        await refreshAndRender();
      };
    });

    el.querySelectorAll('[data-gdel]').forEach((b) => {
      b.onclick = () => {
        const id = Number(b.getAttribute('data-gdel'));
        confirmAction('Delete Goal', 'Permanently delete this goal?', async () => {
          await global.MDT_DB.remove('goals', id);
          await refreshAndRender();
        }, 'Delete');
      };
    });
  }

  function openGoalModal(goal) {
    const today = todayStr();
    const g = goal || {
      name: '', category: 'Health', timeframe: 'Monthly', description: '',
      startDate: today, targetDate: global.MDT_PLANNER.addDays(today, 30),
      targetValue: 100, currentValue: 0, unit: '', status: 'active'
    };
    openModal('New Goal', `
      <div class="form-group">
        <label class="form-label">Goal Name *</label>
        <input id="gName" class="input" value="${esc(g.name)}" placeholder="e.g., Walk 200,000 steps this month">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Category</label>
          <select id="gCat" class="select">
            ${['Health', 'Fitness', 'Learning', 'Productivity', 'Personal Routines'].map((c) => `<option ${g.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Timeframe</label>
          <select id="gTime" class="select">
            ${['Weekly', 'Monthly', 'Custom'].map((c) => `<option ${g.timeframe === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Start Date</label>
          <input id="gStart" class="input" type="date" value="${esc(g.startDate)}">
        </div>
        <div class="form-group">
          <label class="form-label">Target Date</label>
          <input id="gEnd" class="input" type="date" value="${esc(g.targetDate)}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Target Value *</label>
          <input id="gTarget" class="input" type="number" step="0.1" value="${g.targetValue}">
        </div>
        <div class="form-group">
          <label class="form-label">Unit</label>
          <input id="gUnit" class="input" value="${esc(g.unit)}" placeholder="kg / steps / hrs / chapters">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Description</label>
        <textarea id="gDesc" class="textarea" placeholder="Why this goal matters...">${esc(g.description)}</textarea>
      </div>
    `, [
      { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
      {
        label: 'Save Goal',
        className: 'btn-primary',
        onClick: async () => {
          const name = document.getElementById('gName').value.trim();
          const targetValue = Number(document.getElementById('gTarget').value);
          if (!name || !targetValue || targetValue <= 0) return showToast('Enter valid goal name and target');
          await global.MDT_DB.add('goals', {
            name,
            category: document.getElementById('gCat').value,
            timeframe: document.getElementById('gTime').value,
            startDate: document.getElementById('gStart').value,
            targetDate: document.getElementById('gEnd').value,
            targetValue,
            currentValue: 0,
            unit: document.getElementById('gUnit').value.trim(),
            description: document.getElementById('gDesc').value.trim(),
            status: 'active',
            createdAt: new Date().toISOString()
          });
          closeModal();
          showToast('Goal created');
          await refreshAndRender();
        }
      }
    ]);
  }

  // ---------- 10. REPORTS & ANALYTICS VIEW ----------
  function renderReports(el) {
    const today = todayStr();
    let start = state.reportStart;
    let end = state.reportEnd || today;
    if (state.reportMode === 'daily') { start = today; end = today; }
    else if (state.reportMode === 'weekly') { start = global.MDT_PLANNER.addDays(today, -6); end = today; }
    else if (state.reportMode === 'monthly') { start = global.MDT_PLANNER.addDays(today, -29); end = today; }
    else { start = start || global.MDT_PLANNER.addDays(today, -13); end = end || today; }

    const { current, previous, hasPreviousData } = global.MDT_REPORTS.buildComparisonReport(state.data, start, end);
    const diffBadge = (cur, prev, unit) => {
      if (!hasPreviousData) return '';
      const d = Math.round((cur - prev) * 10) / 10;
      return `<div class="stat-sub">vs prev: ${d >= 0 ? '+' : ''}${d}${unit || ''}</div>`;
    };

    el.innerHTML = `
      <div class="card">
        <div class="chip-row" style="margin-bottom:10px;">
          ${[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['custom', 'Custom Range']].map(([k, lbl]) => `
            <button class="chip ${state.reportMode === k ? 'active' : ''}" data-rmode="${k}" type="button">${lbl}</button>
          `).join('')}
        </div>
        ${state.reportMode === 'custom' ? `
          <div class="form-row">
            <input id="repStart" class="input" type="date" value="${esc(start)}">
            <input id="repEnd" class="input" type="date" value="${esc(end)}">
          </div>
          <button id="btnApplyRange" class="btn btn-sm btn-primary" style="margin-top:8px;" type="button">Apply Range</button>
        ` : `<div class="muted small">Period: <strong>${esc(start)}</strong> to <strong>${esc(end)}</strong> (${current.dayCount} day(s))</div>`}
      </div>

      <div class="grid-2" style="margin-bottom:12px;">
        <div class="stat-box">
          <div class="stat-label">Avg Calories / Protein</div>
          <div class="stat-value">${current.avgCalories} kcal</div>
          <div class="stat-sub">${current.avgProtein}g protein (${current.foodDaysLogged}d logged)</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Avg Steps / Water</div>
          <div class="stat-value">${current.avgSteps.toLocaleString()}</div>
          <div class="stat-sub">Water: ${current.avgWater}L • Sleep: ${current.avgSleep}h</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Exercise</div>
          <div class="stat-value">${current.exerciseMinutes} min</div>
          ${diffBadge(current.exerciseMinutes, previous.exerciseMinutes, 'm')}
        </div>
        <div class="stat-box">
          <div class="stat-label">Work Hours</div>
          <div class="stat-value">${current.workHours} hrs</div>
          ${diffBadge(current.workHours, previous.workHours, 'h')}
        </div>
        <div class="stat-box">
          <div class="stat-label">Study Time</div>
          <div class="stat-value">${current.studyMinutes} min</div>
          ${diffBadge(current.studyMinutes, previous.studyMinutes, 'm')}
        </div>
        <div class="stat-box">
          <div class="stat-label">Tasks & Habits</div>
          <div class="stat-value">${current.taskCompletionPct}% / ${current.habitPct}%</div>
          <div class="stat-sub">${current.tasksCompleted}/${current.tasksTotal} tasks • ${current.habitDone}/${current.habitScheduled} habits</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Calories Trend</h3></div>
        <div class="chart-wrap"><canvas id="repCalChart"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">Steps Trend</h3></div>
        <div class="chart-wrap"><canvas id="repStepsChart"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">Study Minutes Trend</h3></div>
        <div class="chart-wrap"><canvas id="repStudyChart"></canvas></div>
      </div>
    `;

    el.querySelectorAll('[data-rmode]').forEach((b) => {
      b.onclick = () => { state.reportMode = b.getAttribute('data-rmode'); renderReports(el); };
    });
    const btnApply = document.getElementById('btnApplyRange');
    if (btnApply) {
      btnApply.onclick = () => {
        state.reportStart = document.getElementById('repStart').value;
        state.reportEnd = document.getElementById('repEnd').value;
        renderReports(el);
      };
    }

    global.MDT_CHARTS.renderBarChart(document.getElementById('repCalChart'), {
      labels: current.series.labels, values: current.series.calories, target: state.settings.targets.calories
    });
    global.MDT_CHARTS.renderBarChart(document.getElementById('repStepsChart'), {
      labels: current.series.labels, values: current.series.steps, target: state.settings.targets.steps, color: '#2563eb'
    });
    global.MDT_CHARTS.renderBarChart(document.getElementById('repStudyChart'), {
      labels: current.series.labels, values: current.series.studyMinutes, color: '#10b981'
    });
  }

  // ---------- 11. BACKUP & RECOVERY VIEW ----------
  function renderBackup(el) {
    const history = state.settings.backupHistory || [];
    const legacyKeys = global.MDT_DB.detectLegacyLocalStorage();

    el.innerHTML = `
      <div class="notice notice-warn">
        <strong>Privacy & Local Storage Notice:</strong> All personal data is stored strictly on this device in IndexedDB—there is no automatic cloud backup. Clearing browser site data or resetting your browser will erase local records unless you export a JSON backup.
      </div>

      ${legacyKeys.length ? `
        <div class="card">
          <div class="card-header"><h3 class="card-title">Legacy localStorage Data Detected</h3></div>
          <p class="small">Found ${legacyKeys.length} legacy localStorage key(s). Migrate safely to IndexedDB and verify before removing old data.</p>
          <button id="btnMigrateLegacy" class="btn btn-primary" type="button">Migrate & Verify</button>
        </div>
      ` : ''}

      <div class="card">
        <div class="card-header"><h3 class="card-title">Full JSON Backup</h3></div>
        <p class="muted small">Exports all tracking records, custom foods/recipes, targets, settings, and schema version (${global.MDT_DB.DB_VERSION}).</p>
        <button id="btnExportJson" class="btn btn-primary btn-block" type="button">Download Full JSON Backup</button>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Restore from JSON Backup</h3></div>
        <p class="muted small">Validates file format, checks schema compatibility, previews record counts, detects duplicates, and asks for confirmation before restoring.</p>
        <input id="importJsonFile" class="input" type="file" accept=".json,application/json">
        <div id="importPreviewBox" class="hidden" style="margin-top:10px;"></div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">CSV Exports</h3></div>
        <div class="chip-row">
          <button class="chip" data-csv="food" type="button">Food Diary CSV</button>
          <button class="chip" data-csv="health" type="button">Health CSV</button>
          <button class="chip" data-csv="exercise" type="button">Exercise CSV</button>
          <button class="chip" data-csv="work" type="button">Work Shifts CSV</button>
          <button class="chip" data-csv="study" type="button">Study CSV</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Recorded Backup History</h3></div>
        ${history.length ? history.slice(-6).reverse().map((h) => `
          <div class="list-item">
            <span>${esc(h.type)}</span>
            <span class="muted small">${esc(h.date.slice(0, 16).replace('T', ' '))}</span>
          </div>
        `).join('') : '<div class="empty-state">No backups recorded yet.</div>'}
      </div>
    `;

    const btnMig = document.getElementById('btnMigrateLegacy');
    if (btnMig) {
      btnMig.onclick = async () => {
        const res = await global.MDT_DB.migrateFromLocalStorage();
        if (res.verified) {
          confirmAction(
            'Migration Verified',
            `Successfully migrated and verified ${res.migratedCount} record(s) into IndexedDB. Remove old localStorage keys now?`,
            async () => {
              global.MDT_DB.clearLegacyLocalStorage(res.keys);
              showToast('Legacy localStorage cleaned up');
              await refreshAndRender();
            },
            'Remove Old Data'
          );
        } else {
          showToast(`Migration completed (${res.migratedCount} record(s)). Old keys kept untouched.`);
          await refreshAndRender();
        }
      };
    }

    document.getElementById('btnExportJson').onclick = async () => {
      const payload = await global.MDT_DB.exportAllData();
      const stamp = todayStr();
      global.MDT_REPORTS.downloadFile(
        `my-daily-tracker-v3-backup-${stamp}.json`,
        JSON.stringify(payload, null, 2),
        'application/json'
      );
      const hist = state.settings.backupHistory || [];
      hist.push({ type: 'Full JSON Export', date: new Date().toISOString() });
      await global.MDT_DB.saveSettings({ lastBackupDate: new Date().toISOString(), backupHistory: hist.slice(-20) });
      showToast('Full JSON backup downloaded');
      await refreshAndRender();
    };

    document.getElementById('importJsonFile').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const check = await global.MDT_REPORTS.validateBackupJson(reader.result);
        const box = document.getElementById('importPreviewBox');
        box.classList.remove('hidden');
        if (!check.valid) {
          box.innerHTML = `<div class="notice notice-danger">${esc(check.error)}</div>`;
          return;
        }
        box.innerHTML = `
          <div class="notice">
            <div><strong>Backup Validated</strong> (App v${esc(check.appVersion)}, Schema v${check.schemaVersion})</div>
            <div class="small">Exported: ${esc(check.exportedAt)} • Total Records: <strong>${check.totalRecords}</strong> • Potential Duplicates: <strong>${check.duplicateCount}</strong></div>
          </div>
          <div class="form-row">
            <button id="btnRestoreMerge" class="btn btn-primary" type="button">Merge (Skip Duplicates)</button>
            <button id="btnRestoreReplace" class="btn btn-danger" type="button">Replace All Data</button>
          </div>
        `;
        document.getElementById('btnRestoreMerge').onclick = () => {
          confirmAction('Confirm Merge Restore', `Merge ${check.totalRecords} record(s) while skipping existing duplicate IDs?`, async () => {
            const count = await global.MDT_REPORTS.restoreBackup(check.parsed, 'merge');
            showToast(`Merged ${count} record(s)`);
            await refreshAndRender();
          }, 'Merge');
        };
        document.getElementById('btnRestoreReplace').onclick = () => {
          confirmAction('Confirm Full Replace', 'This will OVERWRITE all current local data with the backup file. Continue?', async () => {
            const count = await global.MDT_REPORTS.restoreBackup(check.parsed, 'replace');
            showToast(`Restored ${count} record(s)`);
            await refreshAndRender();
          }, 'Overwrite & Restore');
        };
      };
      reader.readAsText(file);
    };

    el.querySelectorAll('[data-csv]').forEach((b) => {
      b.onclick = async () => {
        const count = await global.MDT_REPORTS.exportCSV(b.getAttribute('data-csv'));
        showToast(`Exported ${count} row(s) to CSV`);
      };
    });
  }

  // ---------- 12. SETTINGS & REMINDERS VIEW ----------
  async function renderSettings(el) {
    const t = state.settings.targets;
    const perm = global.MDT_REMINDERS.getNotificationPermission();
    const storage = await global.MDT_DB.getStorageEstimate();
    const reminders = state.data.reminders || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3 class="card-title">Daily Targets (Editable)</h3></div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Calories (kcal)</label>
            <input id="setCal" class="input" type="number" value="${t.calories}">
          </div>
          <div class="form-group">
            <label class="form-label">Protein (g)</label>
            <input id="setProt" class="input" type="number" value="${t.protein}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Steps</label>
            <input id="setSteps" class="input" type="number" value="${t.steps}">
          </div>
          <div class="form-group">
            <label class="form-label">Water (Litres)</label>
            <input id="setWater" class="input" type="number" step="0.1" value="${t.water}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Sleep Target (hrs)</label>
            <input id="setSleep" class="input" type="number" step="0.5" value="${t.sleep || 7.5}">
          </div>
          <div class="form-group">
            <label class="form-label">Theme</label>
            <select id="setTheme" class="select">
              <option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>Light Mode</option>
              <option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>Dark Mode</option>
            </select>
          </div>
        </div>
        <button id="btnSaveTargets" class="btn btn-primary btn-block" type="button">Save Settings</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Reminders & Notifications</h3>
          <button id="btnAddRem" class="btn btn-sm btn-primary" type="button">+ Add</button>
        </div>
        <div class="notice notice-warn">
          <strong>Android PWA Background Limit:</strong> Mobile browsers throttle timers when a PWA is completely closed. Reminders fire reliably while the app is open and always fall back to in-app alert banners.
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <span class="small">Browser Notification Permission: <strong>${esc(perm)}</strong></span>
          ${perm !== 'granted' && perm !== 'unsupported' ? '<button id="btnReqNotif" class="btn btn-sm btn-secondary" type="button">Enable Notifications</button>' : ''}
        </div>
        ${reminders.map((r) => `
          <div class="list-item">
            <div class="list-main">
              <div class="list-title">${esc(r.title)}</div>
              <div class="muted small">${esc(r.category)} • ${esc(r.time)}</div>
            </div>
            <div class="list-actions">
              <input type="checkbox" data-rem-toggle="${r.id}" ${r.enabled ? 'checked' : ''} style="width:20px;height:20px;">
              <button class="btn btn-sm btn-soft-danger" data-rem-del="${r.id}" type="button">🗑</button>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Device Storage & Danger Zone</h3></div>
        <p class="small">
          App Version: <strong>v${global.MDT_DB.APP_VERSION}</strong> • Schema v${global.MDT_DB.DB_VERSION}<br>
          ${storage.supported ? `Storage Used: ${(storage.usageBytes / (1024 * 1024)).toFixed(2)} MB (${storage.percent}% of browser quota)` : 'Storage quota info unavailable'}
        </p>
        ${storage.warning ? '<div class="notice notice-danger">Storage quota is above 80%. Export a backup and consider clearing old records.</div>' : ''}
        <button id="btnClearAll" class="btn btn-danger btn-block" type="button">Erase All Local Data</button>
      </div>
    `;

    document.getElementById('btnSaveTargets').onclick = async () => {
      await global.MDT_DB.saveSettings({
        theme: document.getElementById('setTheme').value,
        targets: {
          calories: Number(document.getElementById('setCal').value) || 1750,
          protein: Number(document.getElementById('setProt').value) || 100,
          steps: Number(document.getElementById('setSteps').value) || 8000,
          water: Number(document.getElementById('setWater').value) || 2.5,
          sleep: Number(document.getElementById('setSleep').value) || 7.5
        }
      });
      showToast('Settings saved');
      await refreshAndRender();
    };

    const btnReq = document.getElementById('btnReqNotif');
    if (btnReq) {
      btnReq.onclick = async () => {
        const res = await global.MDT_REMINDERS.requestPermission();
        showToast(`Notification permission: ${res}`);
        renderSettings(el);
      };
    }

    document.getElementById('btnAddRem').onclick = () => {
      openModal('Add Reminder', `
        <div class="form-group">
          <label class="form-label">Category</label>
          <select id="remCat" class="select">
            ${['Meals', 'Water', 'Exercise', 'Study', 'Work', 'Sleep', 'Daily Review', 'Backup'].map((c) => `<option>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Reminder Text *</label>
          <input id="remTitle" class="input" placeholder="e.g., Drink 1 glass of water">
        </div>
        <div class="form-group">
          <label class="form-label">Time *</label>
          <input id="remTime" class="input" type="time" value="15:00">
        </div>
      `, [
        { label: 'Cancel', className: 'btn-secondary', onClick: closeModal },
        {
          label: 'Save Reminder',
          className: 'btn-primary',
          onClick: async () => {
            const title = document.getElementById('remTitle').value.trim();
            const time = document.getElementById('remTime').value;
            if (!title || !time) return showToast('Enter title and time');
            await global.MDT_DB.add('reminders', {
              category: document.getElementById('remCat').value,
              title,
              time,
              enabled: true,
              days: [0, 1, 2, 3, 4, 5, 6],
              createdAt: new Date().toISOString()
            });
            closeModal();
            showToast('Reminder added');
            await refreshAndRender();
          }
        }
      ]);
    };

    el.querySelectorAll('[data-rem-toggle]').forEach((cb) => {
      cb.onchange = async () => {
        const r = await global.MDT_DB.getByKey('reminders', Number(cb.getAttribute('data-rem-toggle')));
        if (!r) return;
        r.enabled = cb.checked;
        await global.MDT_DB.put('reminders', r);
        await loadAllData();
      };
    });

    el.querySelectorAll('[data-rem-del]').forEach((b) => {
      b.onclick = async () => {
        await global.MDT_DB.remove('reminders', Number(b.getAttribute('data-rem-del')));
        showToast('Reminder removed');
        await refreshAndRender();
      };
    });

    document.getElementById('btnClearAll').onclick = () => {
      confirmAction(
        'Erase All Local Data',
        'This will permanently delete all tasks, meals, health logs, shifts, study sessions, habits, goals, and custom foods on this device. Export a JSON backup first!',
        async () => {
          await global.MDT_DB.clearAllData();
          await global.MDT_REMINDERS.ensureDefaultReminders();
          showToast('All local data erased');
          await refreshAndRender();
        },
        'Erase Everything'
      );
    };
  }

  // ---------- View Router ----------
  function renderCurrentView() {
    const el = document.getElementById('mainContent');
    if (!el) return;
    try {
      switch (state.view) {
        case 'dashboard': renderDashboard(el); break;
        case 'planner': renderPlanner(el); break;
        case 'food': renderFood(el); break;
        case 'health': renderHealth(el); break;
        case 'activity': renderActivity(el); break;
        case 'work': renderWork(el); break;
        case 'study': renderStudy(el); break;
        case 'habits': renderHabits(el); break;
        case 'goals': renderGoals(el); break;
        case 'reports': renderReports(el); break;
        case 'backup': renderBackup(el); break;
        case 'settings': renderSettings(el); break;
        default: renderDashboard(el);
      }
    } catch (err) {
      console.error('View render error:', state.view, err);
      el.innerHTML = `
        <div class="card">
          <div class="notice notice-danger">
            <strong>Could not load "${esc(VIEW_TITLES[state.view] || state.view)}".</strong><br>
            <span class="small">${esc(err && err.message ? err.message : String(err))}</span>
          </div>
          <button id="btnRecoverReload" class="btn btn-primary btn-block" type="button">Reload App</button>
        </div>
      `;
      const btn = document.getElementById('btnRecoverReload');
      if (btn) btn.onclick = () => window.location.reload();
    }
  }

  // ---------- PWA Service Worker & Install Handling ----------
  function initPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      const btn = document.getElementById('btnInstallPwa');
      if (btn) btn.classList.remove('hidden');
    });

    const installBtn = document.getElementById('btnInstallPwa');
    if (installBtn) {
      installBtn.onclick = async () => {
        if (!state.deferredInstallPrompt) return;
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        installBtn.classList.add('hidden');
      };
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
        if (reg.waiting) {
          state.pendingSwWorker = reg.waiting;
          document.getElementById('updateBanner').classList.remove('hidden');
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              state.pendingSwWorker = nw;
              document.getElementById('updateBanner').classList.remove('hidden');
            }
          });
        });
      }).catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    }

    document.getElementById('btnReloadApp').onclick = () => {
      if (state.pendingSwWorker) {
        state.pendingSwWorker.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    };
  }

  // ---------- Bootstrap ----------
  async function init() {
    try {
      await global.MDT_DB.openDB();
      await global.MDT_REMINDERS.ensureDefaultReminders();
      await loadAllData();
      applyTheme(state.settings.theme);
    } catch (err) {
      document.getElementById('mainContent').innerHTML = `
        <div class="card"><div class="notice notice-danger">Failed to initialize local database: ${esc(err.message)}</div></div>
      `;
      return;
    }

    // Navigation wiring
    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.onclick = () => {
        const v = btn.getAttribute('data-view');
        if (v === 'more') {
          document.getElementById('moreSheetOverlay').classList.remove('hidden');
        } else {
          navigateTo(v);
        }
      };
    });

    document.querySelectorAll('.more-tile').forEach((btn) => {
      btn.onclick = () => navigateTo(btn.getAttribute('data-view'));
    });

    document.getElementById('btnCloseMore').onclick = () => {
      document.getElementById('moreSheetOverlay').classList.add('hidden');
    };
    document.getElementById('moreSheetOverlay').onclick = (e) => {
      if (e.target.id === 'moreSheetOverlay') e.target.classList.add('hidden');
    };

    document.getElementById('btnCloseModal').onclick = closeModal;
    document.getElementById('modalOverlay').onclick = (e) => {
      if (e.target.id === 'modalOverlay') closeModal();
    };

    document.getElementById('btnThemeToggle').onclick = async () => {
      const next = state.settings.theme === 'dark' ? 'light' : 'dark';
      await global.MDT_DB.saveSettings({ theme: next });
      await refreshAndRender();
    };

    // In-app reminder banner wiring
    document.getElementById('btnSnoozeReminder').onclick = () => {
      if (state.activeReminder) {
        global.MDT_REMINDERS.snoozeReminder(state.activeReminder, 10);
        showToast('Reminder snoozed for 10 minutes');
      }
      document.getElementById('reminderBanner').classList.add('hidden');
      state.activeReminder = null;
    };
    document.getElementById('btnDismissReminder').onclick = () => {
      document.getElementById('reminderBanner').classList.add('hidden');
      state.activeReminder = null;
    };

    global.MDT_REMINDERS.startEngine((rem) => {
      state.activeReminder = rem;
      document.getElementById('reminderBannerText').textContent = `⏰ ${rem.category}: ${rem.title} (${rem.time})`;
      document.getElementById('reminderBanner').classList.remove('hidden');
    });

    initPWA();
    navigateTo('dashboard');
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
