/* My Daily Tracker V3 - Reports, Analytics, Backup Validation & CSV Exports */
(function (global) {
  'use strict';

  function enumerateDates(startDate, endDate) {
    const dates = [];
    let cur = startDate;
    let guard = 0;
    while (cur <= endDate && guard < 400) {
      dates.push(cur);
      cur = global.MDT_PLANNER.addDays(cur, 1);
      guard++;
    }
    return dates;
  }

  function summarizeRange(allData, startDate, endDate) {
    const dates = enumerateDates(startDate, endDate);
    const dateSet = new Set(dates);

    const food = (allData.foodDiary || []).filter((e) => dateSet.has(e.date));
    const health = (allData.healthRecords || []).filter((h) => dateSet.has(h.date));
    const exercise = (allData.exerciseRecords || []).filter((e) => dateSet.has(e.date));
    const work = (allData.workShifts || []).filter((w) => dateSet.has(w.date));
    const study = (allData.studySessions || []).filter((s) => dateSet.has(s.date));
    const tasks = (allData.plannerTasks || []).filter((t) => dateSet.has(t.date));
    const habits = allData.habits || [];
    const goals = allData.goals || [];

    // Food by date
    const calByDate = {};
    const protByDate = {};
    food.forEach((e) => {
      const s = global.MDT_NUTRITION.sumNutrition(e.items);
      calByDate[e.date] = (calByDate[e.date] || 0) + s.calories;
      protByDate[e.date] = Math.round(((protByDate[e.date] || 0) + s.protein) * 10) / 10;
    });
    const foodDays = Object.keys(calByDate);
    const totalCalories = foodDays.reduce((s, d) => s + calByDate[d], 0);
    const totalProtein = foodDays.reduce((s, d) => s + protByDate[d], 0);

    // Health
    const stepsVals = health.map((h) => h.steps).filter((v) => v != null && v > 0);
    const waterVals = health.map((h) => h.water).filter((v) => v != null && v > 0);
    const sleepVals = health.map((h) => h.sleepHours).filter((v) => v != null && v > 0);
    const weightVals = health.map((h) => h.weight).filter((v) => v != null && v > 0);
    const waistVals = health.map((h) => h.waist).filter((v) => v != null && v > 0);

    const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

    // Exercise, Work, Study
    const exerciseMinutes = exercise.reduce((s, e) => s + (Number(e.duration) || 0), 0);
    const exerciseBurned = exercise.reduce((s, e) => s + (Number(e.caloriesBurned) || 0), 0);
    const workHours = Math.round(work.reduce((s, w) => s + (Number(w.netHours) || 0), 0) * 10) / 10;
    const studyMinutes = study.reduce((s, x) => s + (Number(x.duration) || 0), 0);

    // Tasks
    const tasksCompleted = tasks.filter((t) => t.status === 'completed').length;
    const taskCompletionPct = tasks.length ? Math.round((tasksCompleted / tasks.length) * 100) : 0;

    // Habits
    let habitDone = 0;
    let habitScheduled = 0;
    habits.forEach((h) => {
      const comp = h.completions || {};
      dates.forEach((d) => {
        const parts = d.split('-').map(Number);
        const dow = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
        if (!Array.isArray(h.days) || h.days.includes(dow)) {
          habitScheduled++;
          if (comp[d]) habitDone++;
        }
      });
    });

    // Series for charts
    const healthByDate = {};
    health.forEach((h) => { healthByDate[h.date] = h; });
    const studyByDate = {};
    study.forEach((s) => { studyByDate[s.date] = (studyByDate[s.date] || 0) + (Number(s.duration) || 0); });

    const series = {
      labels: dates.map((d) => d.slice(5)),
      calories: dates.map((d) => calByDate[d] || 0),
      protein: dates.map((d) => protByDate[d] || 0),
      steps: dates.map((d) => (healthByDate[d] && healthByDate[d].steps) || 0),
      water: dates.map((d) => (healthByDate[d] && healthByDate[d].water) || 0),
      weight: dates.map((d) => (healthByDate[d] && healthByDate[d].weight) || null),
      studyMinutes: dates.map((d) => studyByDate[d] || 0)
    };

    return {
      startDate,
      endDate,
      dayCount: dates.length,
      foodDaysLogged: foodDays.length,
      avgCalories: foodDays.length ? Math.round(totalCalories / foodDays.length) : 0,
      avgProtein: foodDays.length ? Math.round((totalProtein / foodDays.length) * 10) / 10 : 0,
      avgSteps: stepsVals.length ? Math.round(avg(stepsVals)) : 0,
      avgWater: waterVals.length ? Math.round(avg(waterVals) * 100) / 100 : 0,
      avgSleep: sleepVals.length ? Math.round(avg(sleepVals) * 10) / 10 : 0,
      avgWeight: weightVals.length ? Math.round(avg(weightVals) * 10) / 10 : null,
      avgWaist: waistVals.length ? Math.round(avg(waistVals) * 10) / 10 : null,
      exerciseSessions: exercise.length,
      exerciseMinutes,
      exerciseBurned,
      workShiftCount: work.length,
      workHours,
      studySessionCount: study.length,
      studyMinutes,
      tasksTotal: tasks.length,
      tasksCompleted,
      taskCompletionPct,
      habitDone,
      habitScheduled,
      habitPct: habitScheduled ? Math.round((habitDone / habitScheduled) * 100) : 0,
      activeGoals: goals.filter((g) => g.status === 'active').length,
      completedGoals: goals.filter((g) => g.status === 'completed').length,
      series
    };
  }

  function buildComparisonReport(allData, startDate, endDate) {
    const current = summarizeRange(allData, startDate, endDate);
    const prevEnd = global.MDT_PLANNER.addDays(startDate, -1);
    const prevStart = global.MDT_PLANNER.addDays(prevEnd, -(current.dayCount - 1));
    const previous = summarizeRange(allData, prevStart, prevEnd);
    const hasPreviousData =
      previous.foodDaysLogged > 0 ||
      previous.avgSteps > 0 ||
      previous.exerciseSessions > 0 ||
      previous.workShiftCount > 0 ||
      previous.studySessionCount > 0 ||
      previous.tasksTotal > 0;
    return { current, previous, hasPreviousData };
  }

  function escapeCsv(val) {
    const s = val == null ? '' : String(val);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  async function exportCSV(type) {
    const today = global.MDT_PLANNER.getTodayStr();
    let headers = [];
    let rows = [];

    if (type === 'food') {
      const list = await global.MDT_DB.getAll('foodDiary');
      headers = ['Date', 'Meal', 'Food', 'Quantity', 'Unit', 'Est Calories (kcal)', 'Est Protein (g)', 'Notes'];
      list.sort((a, b) => a.date.localeCompare(b.date)).forEach((e) => {
        (e.items || []).forEach((it) => {
          rows.push([e.date, e.meal, it.name, it.quantity, it.unit, it.calories, it.protein, e.notes || '']);
        });
      });
    } else if (type === 'health') {
      const list = await global.MDT_DB.getAll('healthRecords');
      headers = ['Date', 'Weight (kg)', 'Waist (cm)', 'Steps', 'Water (L)', 'Sleep (hrs)', 'Sleep Quality', 'Notes'];
      list.sort((a, b) => a.date.localeCompare(b.date)).forEach((h) => {
        rows.push([h.date, h.weight ?? '', h.waist ?? '', h.steps ?? '', h.water ?? '', h.sleepHours ?? '', h.sleepQuality || '', h.notes || '']);
      });
    } else if (type === 'exercise') {
      const list = await global.MDT_DB.getAll('exerciseRecords');
      headers = ['Date', 'Type', 'Duration (min)', 'Est Calories Burned', 'Notes'];
      list.sort((a, b) => a.date.localeCompare(b.date)).forEach((e) => {
        rows.push([e.date, e.type, e.duration, e.caloriesBurned ?? '', e.notes || '']);
      });
    } else if (type === 'work') {
      const list = await global.MDT_DB.getAll('workShifts');
      headers = ['Date', 'Shift Type', 'Start Time', 'End Time', 'Overnight', 'Break (min)', 'Net Hours', 'Notes'];
      list.sort((a, b) => a.date.localeCompare(b.date)).forEach((w) => {
        rows.push([w.date, w.shiftType, w.startTime, w.endTime, w.isOvernight ? 'Yes' : 'No', w.breakMinutes || 0, w.netHours, w.notes || '']);
      });
    } else if (type === 'study') {
      const list = await global.MDT_DB.getAll('studySessions');
      headers = ['Date', 'Subject/Skill', 'Topic', 'Duration (min)', 'Status', 'Notes'];
      list.sort((a, b) => a.date.localeCompare(b.date)).forEach((s) => {
        rows.push([s.date, s.subject, s.topic || '', s.duration, s.status || '', s.notes || '']);
      });
    }

    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    downloadFile(`my-daily-tracker-${type}-${today}.csv`, csv, 'text/csv;charset=utf-8');
    return rows.length;
  }

  async function validateBackupJson(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      return { valid: false, error: 'Invalid JSON file format.' };
    }

    if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
      return { valid: false, error: 'Missing required "stores" object. This does not look like a My Daily Tracker backup.' };
    }

    const schemaVersion = Number(parsed.schemaVersion || 1);
    if (schemaVersion > global.MDT_DB.DB_VERSION) {
      return {
        valid: false,
        error: `Backup schema version (${schemaVersion}) is newer than this app (${global.MDT_DB.DB_VERSION}). Please update the app first.`
      };
    }

    const preview = {};
    let totalRecords = 0;
    let duplicateCount = 0;

    for (const storeName of global.MDT_DB.STORES) {
      const incoming = Array.isArray(parsed.stores[storeName]) ? parsed.stores[storeName] : [];
      const existing = await global.MDT_DB.getAll(storeName);
      preview[storeName] = { incoming: incoming.length, existing: existing.length };
      totalRecords += incoming.length;

      // Duplicate detection by primary key
      const keyName = storeName === 'settings' ? 'key' : storeName === 'healthRecords' ? 'date' : 'id';
      const existingKeys = new Set(existing.map((x) => x[keyName]).filter((k) => k !== undefined));
      incoming.forEach((item) => {
        if (item && item[keyName] !== undefined && existingKeys.has(item[keyName])) {
          duplicateCount++;
        }
      });
    }

    return {
      valid: true,
      appVersion: parsed.appVersion || 'Unknown',
      schemaVersion,
      exportedAt: parsed.exportedAt || 'Unknown',
      totalRecords,
      duplicateCount,
      preview,
      parsed
    };
  }

  async function restoreBackup(parsed, mode) {
    // mode: 'replace' | 'merge'
    if (mode === 'replace') {
      await global.MDT_DB.clearAllData();
    }
    let restored = 0;
    for (const storeName of global.MDT_DB.STORES) {
      const incoming = Array.isArray(parsed.stores[storeName]) ? parsed.stores[storeName] : [];
      for (const item of incoming) {
        if (!item || typeof item !== 'object') continue;
        if (mode === 'merge' && storeName !== 'settings' && storeName !== 'healthRecords' && storeName !== 'foodCustom') {
          const existing = item.id !== undefined ? await global.MDT_DB.getByKey(storeName, item.id) : null;
          if (existing) continue; // skip duplicate on merge
        }
        await global.MDT_DB.put(storeName, item);
        restored++;
      }
    }
    return restored;
  }

  global.MDT_REPORTS = {
    enumerateDates,
    summarizeRange,
    buildComparisonReport,
    downloadFile,
    exportCSV,
    validateBackupJson,
    restoreBackup
  };
})(window);
