/* My Daily Tracker V3 - Natural Language Indian Food Parser & Nutrition Calculator */
(function (global) {
  'use strict';

  const WORD_NUMBERS = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25
  };

  const UNIT_WORDS = new Set([
    'bowl', 'bowls', 'katori', 'katoris', 'cup', 'cups', 'plate', 'plates',
    'glass', 'glasses', 'piece', 'pieces', 'pc', 'pcs', 'slice', 'slices',
    'serving', 'servings', 'handful', 'handfuls', 'tsp', 'tbsp', 'spoon', 'spoons',
    'g', 'gm', 'gms', 'gram', 'grams', 'ml', 'l', 'litre', 'liter', 'medium', 'small', 'large'
  ]);

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s./-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getMergedCatalog(customList) {
    const base = (global.MDT_FOOD_DB && global.MDT_FOOD_DB.BASE_FOODS) || [];
    const map = new Map();
    base.forEach((f) => map.set(f.id, { ...f, source: 'base', approximate: true }));
    (customList || []).forEach((c) => {
      map.set(c.id, { ...c, source: c.type === 'recipe' ? 'recipe' : 'custom', approximate: true });
    });
    return Array.from(map.values());
  }

  function findBestFoodMatch(queryText, catalog) {
    const q = normalizeText(queryText);
    if (!q) return null;

    // 1. Exact match on name or alias
    for (const food of catalog) {
      if (normalizeText(food.name) === q) return food;
      const aliases = (food.aliases || []).map(normalizeText);
      if (aliases.includes(q)) return food;
    }

    // 2. Singular/plural normalization
    const qSing = q.endsWith('es') ? q.slice(0, -2) : (q.endsWith('s') ? q.slice(0, -1) : q);
    for (const food of catalog) {
      const n = normalizeText(food.name);
      const nSing = n.endsWith('s') ? n.slice(0, -1) : n;
      if (n === qSing || nSing === qSing) return food;
      const aliases = (food.aliases || []).map(normalizeText);
      if (aliases.some((a) => a === qSing || (a.endsWith('s') && a.slice(0, -1) === qSing))) {
        return food;
      }
    }

    // 3. Contains / token overlap (only if strong match >= 70% tokens match)
    const qTokens = q.split(' ').filter(Boolean);
    let best = null;
    let bestScore = 0;

    for (const food of catalog) {
      const candidates = [normalizeText(food.name), ...(food.aliases || []).map(normalizeText)];
      for (const cand of candidates) {
        if (!cand) continue;
        const cTokens = cand.split(' ').filter(Boolean);
        let matches = 0;
        for (const qt of qTokens) {
          if (cTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt)))) {
            matches++;
          }
        }
        const score = matches / Math.max(qTokens.length, cTokens.length);
        if (score > bestScore && score >= 0.7) {
          bestScore = score;
          best = food;
        }
      }
    }
    return best;
  }

  function parseQuantityToken(token) {
    if (!token) return null;
    const t = token.toLowerCase();
    if (WORD_NUMBERS[t] !== undefined) return WORD_NUMBERS[t];
    if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
    if (/^\d+\/\d+$/.test(t)) {
      const [num, den] = t.split('/').map(Number);
      if (den > 0) return num / den;
    }
    // Handle compact "200g" or "250ml"
    const compact = t.match(/^(\d+(?:\.\d+)?)(g|gm|gms|ml)$/);
    if (compact) {
      return { value: parseFloat(compact[1]), unit: compact[2] };
    }
    return null;
  }

  function computeScaleForUnit(qty, unit, food) {
    if (!unit) return { scale: qty, warning: null };
    const u = unit.toLowerCase();
    if (u === 'g' || u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams') {
      const m = (food.servingDesc || '').match(/(\d+(?:\.\d+)?)\s*g/i);
      if (m && Number(m[1]) > 0) {
        return { scale: qty / Number(m[1]), warning: null };
      }
      return {
        scale: 1,
        warning: `No gram weight for standard serving (${food.servingDesc || food.defaultUnit}); showing 1 serving instead of ${qty}g. Adjust manually or edit food.`
      };
    }
    if (u === 'ml') {
      const m = (food.servingDesc || '').match(/(\d+(?:\.\d+)?)\s*ml/i);
      if (m && Number(m[1]) > 0) {
        return { scale: qty / Number(m[1]), warning: null };
      }
      return {
        scale: 1,
        warning: `No ml volume for standard serving (${food.servingDesc || food.defaultUnit}); showing 1 serving instead of ${qty}ml. Adjust manually or edit food.`
      };
    }
    if (u === 'small') return { scale: qty * 0.75, warning: null };
    if (u === 'large') return { scale: qty * 1.3, warning: null };
    return { scale: qty, warning: null };
  }

  function parseNaturalInput(text, customList) {
    const catalog = getMergedCatalog(customList);
    const segments = String(text || '')
      .split(/,|\n|\+|\band\b/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedItems = [];
    const unknownItems = [];

    for (const raw of segments) {
      const tokens = raw.trim().split(/\s+/);
      let qty = 1;
      let unit = '';
      let idx = 0;

      const firstQty = parseQuantityToken(tokens[0]);
      if (firstQty !== null) {
        if (typeof firstQty === 'object') {
          qty = firstQty.value;
          unit = firstQty.unit;
        } else {
          qty = firstQty;
        }
        idx = 1;
      }

      if (idx < tokens.length && UNIT_WORDS.has(tokens[idx].toLowerCase())) {
        if (!unit) unit = tokens[idx].toLowerCase();
        idx++;
      }

      // Skip "of" after unit (e.g. "1 bowl of dal")
      if (idx < tokens.length && tokens[idx].toLowerCase() === 'of') {
        idx++;
      }

      const namePart = tokens.slice(idx).join(' ').trim();
      if (!namePart) continue;

      const match = findBestFoodMatch(namePart, catalog);
      if (!match) {
        // NEVER silently guess nutrition values
        unknownItems.push({
          raw,
          queryName: namePart,
          quantity: qty,
          unit: unit || 'serving',
          unknown: true
        });
      } else {
        const { scale, warning } = computeScaleForUnit(qty, unit, match);
        const effQty = warning ? 1 : qty;
        const effUnit = warning ? (match.defaultUnit || 'serving') : (unit || match.defaultUnit || 'serving');
        const cals = Math.round(match.calories * scale);
        const prot = Math.round(match.protein * scale * 10) / 10;
        const crb = Math.round((match.carbs || 0) * scale * 10) / 10;
        const ft = Math.round((match.fat || 0) * scale * 10) / 10;
        parsedItems.push({
          foodId: match.id,
          name: match.name,
          quantity: effQty,
          unit: effUnit,
          servingDesc: match.servingDesc || '',
          calories: cals,
          protein: prot,
          carbs: crb,
          fat: ft,
          unitCalories: cals / Math.max(0.01, effQty),
          unitProtein: prot / Math.max(0.01, effQty),
          unitCarbs: crb / Math.max(0.01, effQty),
          unitFat: ft / Math.max(0.01, effQty),
          unitWarning: warning,
          approximate: true,
          unknown: false
        });
      }
    }

    return { parsedItems, unknownItems };
  }

  function sumNutrition(items) {
    return (items || []).reduce(
      (acc, it) => {
        acc.calories += Number(it.calories) || 0;
        acc.protein = Math.round((acc.protein + (Number(it.protein) || 0)) * 10) / 10;
        acc.carbs = Math.round((acc.carbs + (Number(it.carbs) || 0)) * 10) / 10;
        acc.fat = Math.round((acc.fat + (Number(it.fat) || 0)) * 10) / 10;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }

  function computeFoodInsights(allEntries, targets, todayStr) {
    const byDate = {};
    const foodFreq = {};

    (allEntries || []).forEach((entry) => {
      if (!byDate[entry.date]) {
        byDate[entry.date] = { calories: 0, protein: 0, meals: {} };
      }
      const totals = sumNutrition(entry.items);
      byDate[entry.date].calories += totals.calories;
      byDate[entry.date].protein = Math.round((byDate[entry.date].protein + totals.protein) * 10) / 10;
      if (!byDate[entry.date].meals[entry.meal]) {
        byDate[entry.date].meals[entry.meal] = { calories: 0, protein: 0 };
      }
      byDate[entry.date].meals[entry.meal].calories += totals.calories;
      byDate[entry.date].meals[entry.meal].protein = Math.round(
        (byDate[entry.date].meals[entry.meal].protein + totals.protein) * 10
      ) / 10;

      (entry.items || []).forEach((it) => {
        const key = it.name || 'Item';
        foodFreq[key] = (foodFreq[key] || 0) + 1;
      });
    });

    const dates = Object.keys(byDate).sort();
    const last7 = dates.slice(-7);
    const last30 = dates.slice(-30);

    const avg = (list, field) => {
      if (!list.length) return 0;
      const sum = list.reduce((s, d) => s + byDate[d][field], 0);
      return Math.round((sum / list.length) * 10) / 10;
    };

    const proteinTarget = (targets && targets.protein) || 100;
    const proteinHitDays = last7.filter((d) => byDate[d].protein >= proteinTarget * 0.9).length;

    const topFoods = Object.entries(foodFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    const suggestions = [];
    if (last7.length >= 2) {
      const avgProt = avg(last7, 'protein');
      const avgCal = avg(last7, 'calories');
      if (avgProt < proteinTarget * 0.85) {
        suggestions.push(
          `Average recorded protein (${avgProt}g/day over ${last7.length} recorded days) is below your ${proteinTarget}g target. Consider adding protein-rich foods you log often (e.g., paneer, curd, soy chunks, sprouts, eggs, dal).`
        );
      } else {
        suggestions.push(
          `Protein intake averaged ${avgProt}g/day across your last ${last7.length} recorded days, staying close to your ${proteinTarget}g target.`
        );
      }
      const calTarget = (targets && targets.calories) || 1750;
      if (avgCal > calTarget * 1.15) {
        suggestions.push(
          `Average recorded calories (${Math.round(avgCal)} kcal/day) exceeded your ${calTarget} kcal target over the last ${last7.length} recorded days.`
        );
      }
    } else {
      suggestions.push('Log at least 2 days of meals to generate nutrition trend suggestions.');
    }

    return {
      today: byDate[todayStr] || { calories: 0, protein: 0, meals: {} },
      weeklyAvgCalories: Math.round(avg(last7, 'calories')),
      weeklyAvgProtein: avg(last7, 'protein'),
      monthlyAvgCalories: Math.round(avg(last30, 'calories')),
      monthlyAvgProtein: avg(last30, 'protein'),
      proteinConsistency: { hit: proteinHitDays, total: last7.length },
      topFoods,
      suggestions
    };
  }

  global.MDT_NUTRITION = {
    getMergedCatalog,
    findBestFoodMatch,
    parseNaturalInput,
    sumNutrition,
    computeFoodInsights
  };
})(window);
