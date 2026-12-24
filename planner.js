/* My Daily Tracker V3 - Smart Daily Planner Module */
(function (global) {
  'use strict';

  function formatDate(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(dateStr, days) {
    const parts = dateStr.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    dt.setDate(dt.getDate() + days);
    return formatDate(dt);
  }

  function getTodayStr() {
    return formatDate(new Date());
  }

  function getTomorrowStr() {
    return addDays(getTodayStr(), 1);
  }

  function computeCompletionPercent(tasks) {
    const list = tasks || [];
    if (!list.length) return 0;
    const completed = list.filter((t) => t.status === 'completed').length;
    return Math.round((completed / list.length) * 100);
  }

  function partitionTasks(allTasks, todayStr) {
    const today = todayStr || getTodayStr();
    const tomorrow = addDays(today, 1);

    const priorityRank = { High: 1, Medium: 2, Low: 3 };
    const sortFn = (a, b) => {
      if (a.status === 'completed' && b.status !== 'completed') return 1;
      if (a.status !== 'completed' && b.status === 'completed') return -1;
      const pa = priorityRank[a.priority] || 2;
      const pb = priorityRank[b.priority] || 2;
      if (pa !== pb) return pa - pb;
      return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
    };

    const todayTasks = allTasks.filter((t) => t.date === today).sort(sortFn);
    const tomorrowTasks = allTasks.filter((t) => t.date === tomorrow).sort(sortFn);
    const overdueTasks = allTasks
      .filter((t) => t.date < today && t.status === 'pending')
      .sort((a, b) => b.date.localeCompare(a.date));

    return {
      todayTasks,
      tomorrowTasks,
      overdueTasks,
      todayCompletion: computeCompletionPercent(todayTasks)
    };
  }

  async function spawnNextRecurrenceIfNeeded(task) {
    if (!task || !task.recurrence || task.recurrence === 'none') return null;
    const baseDate = task.date || getTodayStr();
    let nextDate = null;

    if (task.recurrence === 'daily') {
      nextDate = addDays(baseDate, 1);
    } else if (task.recurrence === 'weekdays') {
      let candidate = addDays(baseDate, 1);
      for (let i = 0; i < 7; i++) {
        const parts = candidate.split('-').map(Number);
        const dayOfWeek = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          nextDate = candidate;
          break;
        }
        candidate = addDays(candidate, 1);
      }
    } else if (task.recurrence === 'weekly') {
      nextDate = addDays(baseDate, 7);
    }

    if (!nextDate) return null;

    // Avoid duplicate recurrence on nextDate
    const existing = await global.MDT_DB.getByIndex('plannerTasks', 'date', nextDate);
    const dup = existing.find((t) => t.title === task.title && t.recurrence === task.recurrence);
    if (dup) return null;

    const clone = {
      title: task.title,
      priority: task.priority,
      date: nextDate,
      startTime: task.startTime || '',
      endTime: task.endTime || '',
      notes: task.notes || '',
      recurrence: task.recurrence,
      reminder: !!task.reminder,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    const id = await global.MDT_DB.add('plannerTasks', clone);
    return { ...clone, id };
  }

  async function carryForwardTasks(taskIds, targetDate) {
    let moved = 0;
    for (const id of taskIds) {
      const task = await global.MDT_DB.getByKey('plannerTasks', Number(id));
      if (task && task.status === 'pending') {
        task.date = targetDate;
        task.carriedForward = true;
        await global.MDT_DB.put('plannerTasks', task);
        moved++;
      }
    }
    return moved;
  }

  async function saveTemplate(name, tasks) {
    const settings = await global.MDT_DB.getSettings();
    const templates = settings.plannerTemplates || [];
    const items = (tasks || []).map((t) => ({
      title: t.title,
      priority: t.priority || 'Medium',
      startTime: t.startTime || '',
      endTime: t.endTime || '',
      notes: t.notes || '',
      recurrence: t.recurrence || 'none',
      reminder: !!t.reminder
    }));
    const newTpl = {
      id: 'tpl_' + Date.now(),
      name: name.trim(),
      items,
      createdAt: new Date().toISOString()
    };
    templates.push(newTpl);
    await global.MDT_DB.saveSettings({ plannerTemplates: templates });
    return newTpl;
  }

  async function applyTemplate(templateId, targetDate) {
    const settings = await global.MDT_DB.getSettings();
    const tpl = (settings.plannerTemplates || []).find((t) => t.id === templateId);
    if (!tpl) return 0;
    let added = 0;
    for (const item of tpl.items) {
      await global.MDT_DB.add('plannerTasks', {
        ...item,
        date: targetDate,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      added++;
    }
    return added;
  }

  async function deleteTemplate(templateId) {
    const settings = await global.MDT_DB.getSettings();
    const templates = (settings.plannerTemplates || []).filter((t) => t.id !== templateId);
    await global.MDT_DB.saveSettings({ plannerTemplates: templates });
  }

  global.MDT_PLANNER = {
    formatDate,
    addDays,
    getTodayStr,
    getTomorrowStr,
    computeCompletionPercent,
    partitionTasks,
    spawnNextRecurrenceIfNeeded,
    carryForwardTasks,
    saveTemplate,
    applyTemplate,
    deleteTemplate
  };
})(window);
