/* My Daily Tracker V3 - Local Rule-Based Smart Insights Engine */
(function (global) {
  'use strict';

  function getDateList(endDateStr, count) {
    const list = [];
    for (let i = count - 1; i >= 0; i--) {
      list.push(global.MDT_PLANNER.addDays(endDateStr, -i));
    }
    return list;
  }

  function avg(nums) {
    if (!nums.length) return null;
    return nums.reduce((s, n) => s + n, 0) / nums.length;
  }

  function generateInsights(data, settings, todayStr) {
    const insights = [];
    const targets = settings.targets || global.MDT_DB.DEFAULT_SETTINGS.targets;
    const thisWeek = getDateList(todayStr, 7);
    const prevWeek = getDateList(global.MDT_PLANNER.addDays(todayStr, -7), 7);
    const rangeLabel = `${thisWeek[0]} to ${thisWeek[6]}`;

    // 1. Calorie & Protein Consistency
    const foodByDate = {};
    (data.foodDiary || []).forEach((e) => {
      if (!thisWeek.includes(e.date)) return;
      const t = global.MDT_NUTRITION.sumNutrition(e.items);
      if (!foodByDate[e.date]) foodByDate[e.date] = { calories: 0, protein: 0 };
      foodByDate[e.date].calories += t.calories;
      foodByDate[e.date].protein += t.protein;
    });
    const foodDays = Object.keys(foodByDate);
    if (foodDays.length > 0) {
      const belowProt = foodDays.filter((d) => foodByDate[d].protein < targets.protein * 0.85).length;
      const avgCal = Math.round(avg(foodDays.map((d) => foodByDate[d].calories)));
      const avgProt = Math.round(avg(foodDays.map((d) => foodByDate[d].protein)) * 10) / 10;

      if (belowProt >= Math.ceil(foodDays.length / 2)) {
        insights.push({
          category: 'Nutrition',
          level: 'warn',
          title: 'Protein intake below target',
          message: `Protein intake was below your ${targets.protein}g target on ${belowProt} of ${foodDays.length} recorded days (avg ${avgProt}g/day).`,
          dateRange: rangeLabel,
          availability: `${foodDays.length}/7 days recorded`
        });
      } else {
        insights.push({
          category: 'Nutrition',
          level: 'good',
          title: 'Steady protein intake',
          message: `Average recorded protein was ${avgProt}g/day against your ${targets.protein}g target.`,
          dateRange: rangeLabel,
          availability: `${foodDays.length}/7 days recorded`
        });
      }

      const calDiffPct = Math.round(((avgCal - targets.calories) / targets.calories) * 100);
      insights.push({
        category: 'Nutrition',
        level: Math.abs(calDiffPct) <= 12 ? 'good' : 'info',
        title: 'Calorie consistency',
        message: `Average recorded intake was ~${avgCal} kcal/day (${calDiffPct >= 0 ? '+' : ''}${calDiffPct}% vs ${targets.calories} kcal target).`,
        dateRange: rangeLabel,
        availability: `${foodDays.length}/7 days recorded`
      });
    }

    // 2. Health: Steps, Water, Sleep, Weight & Waist
    const healthMap = {};
    (data.healthRecords || []).forEach((h) => { healthMap[h.date] = h; });

    const twSteps = thisWeek.map((d) => healthMap[d]?.steps).filter((v) => v != null && v > 0);
    const pwSteps = prevWeek.map((d) => healthMap[d]?.steps).filter((v) => v != null && v > 0);
    if (twSteps.length > 0) {
      const avgTw = Math.round(avg(twSteps));
      if (pwSteps.length > 0) {
        const avgPw = Math.round(avg(pwSteps));
        const diff = avgTw - avgPw;
        insights.push({
          category: 'Steps',
          level: diff >= 0 ? 'good' : 'info',
          title: diff >= 0 ? 'Average steps increased this week' : 'Average steps decreased this week',
          message: `Recorded steps averaged ${avgTw.toLocaleString()}/day compared with ${avgPw.toLocaleString()}/day in the previous 7-day period.`,
          dateRange: `${prevWeek[0]} to ${thisWeek[6]}`,
          availability: `This week: ${twSteps.length}/7 days • Prev: ${pwSteps.length}/7 days`
        });
      } else {
        insights.push({
          category: 'Steps',
          level: avgTw >= targets.steps ? 'good' : 'info',
          title: 'Weekly step average',
          message: `Recorded steps averaged ${avgTw.toLocaleString()}/day against your ${targets.steps.toLocaleString()} target.`,
          dateRange: rangeLabel,
          availability: `${twSteps.length}/7 days recorded`
        });
      }
    }

    const twWater = thisWeek.map((d) => healthMap[d]?.water).filter((v) => v != null && v > 0);
    if (twWater.length > 0) {
      const avgW = Math.round(avg(twWater) * 100) / 100;
      insights.push({
        category: 'Hydration',
        level: avgW >= targets.water * 0.9 ? 'good' : 'warn',
        title: avgW >= targets.water * 0.9 ? 'Water intake on track' : 'Water intake below target',
        message: `Average recorded water intake was ${avgW} L/day (target: ${targets.water} L/day).`,
        dateRange: rangeLabel,
        availability: `${twWater.length}/7 days recorded`
      });
    }

    const twSleep = thisWeek.map((d) => healthMap[d]?.sleepHours).filter((v) => v != null && v > 0);
    if (twSleep.length > 0) {
      const avgS = Math.round(avg(twSleep) * 10) / 10;
      insights.push({
        category: 'Sleep',
        level: avgS >= (targets.sleep || 7) ? 'good' : 'info',
        title: 'Sleep duration pattern',
        message: `Average recorded sleep was ${avgS} hrs/night across recorded days.`,
        dateRange: rangeLabel,
        availability: `${twSleep.length}/7 days recorded`
      });
    }

    // Weight trend (multi-day average only, never interpret daily noise as fat gain/loss)
    const last14 = getDateList(todayStr, 14);
    const weights14 = last14.map((d) => ({ d, w: healthMap[d]?.weight })).filter((x) => x.w != null && x.w > 0);
    if (weights14.length >= 4) {
      const mid = Math.floor(weights14.length / 2);
      const firstAvg = avg(weights14.slice(0, mid).map((x) => x.w));
      const secondAvg = avg(weights14.slice(mid).map((x) => x.w));
      const delta = Math.round((secondAvg - firstAvg) * 10) / 10;
      insights.push({
        category: 'Body Metrics',
        level: 'info',
        title: '14-day weight average trend',
        message: `Recent average weight (${secondAvg.toFixed(1)} kg) changed by ${delta >= 0 ? '+' : ''}${delta} kg compared with the earlier half of the 14-day window. Daily fluctuations are normal and do not alone indicate fat gain or loss.`,
        dateRange: `${last14[0]} to ${last14[13]}`,
        availability: `${weights14.length}/14 days recorded`
      });
    }

    // 3. Exercise Frequency
    const exThisWeek = (data.exerciseRecords || []).filter((e) => thisWeek.includes(e.date));
    const exDays = new Set(exThisWeek.map((e) => e.date)).size;
    if (exThisWeek.length > 0) {
      const totalMin = exThisWeek.reduce((s, e) => s + (Number(e.duration) || 0), 0);
      insights.push({
        category: 'Exercise',
        level: exDays >= 3 ? 'good' : 'info',
        title: 'Weekly exercise frequency',
        message: `You logged ${exThisWeek.length} session(s) across ${exDays} active day(s) totaling ${totalMin} minutes.`,
        dateRange: rangeLabel,
        availability: `${exDays}/7 days with exercise logged`
      });
    }

    // 4. Work Load
    const workThisWeek = (data.workShifts || []).filter((w) => thisWeek.includes(w.date));
    if (workThisWeek.length > 0) {
      const totalHrs = Math.round(workThisWeek.reduce((s, w) => s + (Number(w.netHours) || 0), 0) * 10) / 10;
      const nightCount = workThisWeek.filter((w) => w.isOvernight).length;
      insights.push({
        category: 'Work',
        level: totalHrs > 50 ? 'warn' : 'info',
        title: 'Weekly workload summary',
        message: `Logged ${totalHrs} net working hours across ${workThisWeek.length} shift(s)${nightCount ? ` (${nightCount} overnight)` : ''}.`,
        dateRange: rangeLabel,
        availability: `${workThisWeek.length} shift(s) recorded`
      });
    }

    // 5. Study Consistency (compare this week vs last week)
    const studyTw = (data.studySessions || []).filter((s) => thisWeek.includes(s.date));
    const studyPw = (data.studySessions || []).filter((s) => prevWeek.includes(s.date));
    const studyTwMin = studyTw.reduce((s, x) => s + (Number(x.duration) || 0), 0);
    const studyPwMin = studyPw.reduce((s, x) => s + (Number(x.duration) || 0), 0);
    if (studyTwMin > 0 || studyPwMin > 0) {
      const diff = studyTwMin - studyPwMin;
      insights.push({
        category: 'Study',
        level: diff >= 0 ? 'good' : 'warn',
        title: diff >= 0 ? 'Study time maintained or increased' : 'Study time decreased compared with last week',
        message: `Logged ${studyTwMin} min this week vs ${studyPwMin} min in the previous week.`,
        dateRange: `${prevWeek[0]} to ${thisWeek[6]}`,
        availability: `This week: ${studyTw.length} session(s) • Prev: ${studyPw.length} session(s)`
      });
    }

    // 6. Task Completion
    const tasksTw = (data.plannerTasks || []).filter((t) => thisWeek.includes(t.date));
    if (tasksTw.length > 0) {
      const done = tasksTw.filter((t) => t.status === 'completed').length;
      const pct = Math.round((done / tasksTw.length) * 100);
      insights.push({
        category: 'Planner',
        level: pct >= 70 ? 'good' : 'info',
        title: 'Weekly task completion',
        message: `Completed ${done} of ${tasksTw.length} scheduled tasks (${pct}%).`,
        dateRange: rangeLabel,
        availability: `${tasksTw.length} tasks recorded`
      });
    }

    // 7. Habit Consistency
    const habits = data.habits || [];
    if (habits.length > 0) {
      let totalDone = 0;
      let totalExpected = 0;
      habits.forEach((h) => {
        const comp = h.completions || {};
        thisWeek.forEach((d) => {
          const parts = d.split('-').map(Number);
          const dow = new Date(parts[0], parts[1] - 1, parts[2]).getDay();
          const scheduled = !Array.isArray(h.days) || h.days.includes(dow);
          if (scheduled) {
            totalExpected++;
            if (comp[d]) totalDone++;
          }
        });
      });
      if (totalExpected > 0) {
        const pct = Math.round((totalDone / totalExpected) * 100);
        insights.push({
          category: 'Habits',
          level: pct >= 70 ? 'good' : 'info',
          title: 'Habit completion rate',
          message: `Completed ${totalDone} of ${totalExpected} scheduled habit check-ins (${pct}%) this week.`,
          dateRange: rangeLabel,
          availability: `${habits.length} active habit(s)`
        });
      }
    }

    if (insights.length === 0) {
      insights.push({
        category: 'Getting Started',
        level: 'info',
        title: 'Start logging to unlock insights',
        message: 'Record meals, water, steps, shifts, study sessions, or tasks. Insights are generated strictly from your recorded local data.',
        dateRange: rangeLabel,
        availability: '0 records in the last 7 days'
      });
    }

    return insights;
  }

  global.MDT_INSIGHTS = {
    generateInsights
  };
})(window);
