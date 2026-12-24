/* My Daily Tracker V3 - Configurable Reminders & In-App Notification Fallback */
(function (global) {
  'use strict';

  const DEFAULT_REMINDERS = [
    { category: 'Meals', title: 'Log Breakfast & Protein', time: '09:00', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Water', title: 'Drink Water Check-in', time: '11:30', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Meals', title: 'Log Lunch', time: '14:00', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Exercise', title: 'Daily Movement / Workout', time: '18:00', enabled: true, days: [1, 2, 3, 4, 5, 6] },
    { category: 'Study', title: 'Study / Skill Session', time: '20:00', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Work', title: 'Log Work Shift', time: '21:00', enabled: false, days: [1, 2, 3, 4, 5] },
    { category: 'Daily Review', title: 'Daily Review & Plan Tomorrow', time: '21:30', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Sleep', title: 'Wind Down for Sleep', time: '22:30', enabled: true, days: [0, 1, 2, 3, 4, 5, 6] },
    { category: 'Backup', title: 'Weekly JSON Data Backup', time: '10:00', enabled: true, days: [0] }
  ];

  let intervalId = null;
  const triggeredKeys = new Set();
  const snoozedQueue = [];
  let onInAppAlert = null;

  async function ensureDefaultReminders() {
    const existing = await global.MDT_DB.getAll('reminders');
    if (existing.length === 0) {
      for (const r of DEFAULT_REMINDERS) {
        await global.MDT_DB.add('reminders', { ...r, createdAt: new Date().toISOString() });
      }
    }
  }

  function getNotificationPermission() {
    if (!('Notification' in global)) return 'unsupported';
    return Notification.permission;
  }

  async function requestPermission() {
    if (!('Notification' in global)) return 'unsupported';
    try {
      return await Notification.requestPermission();
    } catch (e) {
      return 'denied';
    }
  }

  function fireNotification(reminder) {
    if (typeof onInAppAlert === 'function') {
      onInAppAlert(reminder);
    }
    if ('Notification' in global && Notification.permission === 'granted') {
      try {
        new Notification(`My Daily Tracker • ${reminder.category}`, {
          body: reminder.title,
          icon: './icon.svg',
          tag: `mdt-rem-${reminder.id || reminder.category}-${reminder.time}`
        });
      } catch (e) {
        // Fallback already shown in-app
      }
    }
    if (navigator.vibrate) {
      try { navigator.vibrate([120, 80, 120]); } catch (e) { /* ignore */ }
    }
  }

  function snoozeReminder(reminder, minutes) {
    const fireAt = Date.now() + (Number(minutes) || 10) * 60 * 1000;
    snoozedQueue.push({ reminder, fireAt });
  }

  async function checkDueReminders() {
    const now = new Date();
    const day = now.getDay();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentHM = `${hh}:${mm}`;
    const todayStr = global.MDT_PLANNER.formatDate(now);

    // Check snoozed items first
    const nowMs = Date.now();
    for (let i = snoozedQueue.length - 1; i >= 0; i--) {
      if (nowMs >= snoozedQueue[i].fireAt) {
        const item = snoozedQueue.splice(i, 1)[0];
        fireNotification({ ...item.reminder, snoozed: true });
      }
    }

    // Check configured reminders
    const all = await global.MDT_DB.getAll('reminders');
    for (const r of all) {
      if (!r.enabled) continue;
      if (Array.isArray(r.days) && !r.days.includes(day)) continue;
      if (r.time === currentHM) {
        const dedupKey = `rem_${r.id}_${todayStr}_${currentHM}`;
        if (!triggeredKeys.has(dedupKey)) {
          triggeredKeys.add(dedupKey);
          fireNotification(r);
        }
      }
    }

    // Also check today's planner tasks with reminder enabled
    const tasks = await global.MDT_DB.getByIndex('plannerTasks', 'date', todayStr);
    for (const t of tasks) {
      if (t.status === 'pending' && t.reminder && t.startTime === currentHM) {
        const dedupKey = `task_${t.id}_${todayStr}_${currentHM}`;
        if (!triggeredKeys.has(dedupKey)) {
          triggeredKeys.add(dedupKey);
          fireNotification({
            id: 'task_' + t.id,
            category: 'Planner Task',
            title: t.title,
            time: t.startTime
          });
        }
      }
    }
  }

  function getUpcomingReminders(allReminders, limit) {
    const now = new Date();
    const day = now.getDay();
    const currentHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return (allReminders || [])
      .filter((r) => r.enabled && (!Array.isArray(r.days) || r.days.includes(day)) && r.time >= currentHM)
      .sort((a, b) => a.time.localeCompare(b.time))
      .slice(0, limit || 4);
  }

  function startEngine(callback) {
    onInAppAlert = callback;
    if (intervalId) clearInterval(intervalId);
    checkDueReminders();
    intervalId = setInterval(checkDueReminders, 30000);
  }

  global.MDT_REMINDERS = {
    DEFAULT_REMINDERS,
    ensureDefaultReminders,
    getNotificationPermission,
    requestPermission,
    snoozeReminder,
    getUpcomingReminders,
    startEngine
  };
})(window);
