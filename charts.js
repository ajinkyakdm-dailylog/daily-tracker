/* My Daily Tracker V3 - Locally Bundled Lightweight Responsive Canvas Chart Library */
(function (global) {
  'use strict';

  function getThemeColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: isDark ? '#cbd5e1' : '#334155',
      muted: isDark ? '#94a3b8' : '#64748b',
      grid: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.09)',
      bg: isDark ? '#1e293b' : '#ffffff',
      primary: '#0f766e',
      accent: '#10b981',
      secondary: '#3b82f6',
      warn: '#f59e0b',
      danger: '#ef4444'
    };
  }

  function setupCanvas(canvas, heightPx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parentWidth = (canvas.parentElement && canvas.parentElement.clientWidth) || 320;
    const width = Math.max(260, parentWidth - 4);
    const height = heightPx || 190;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { ctx, width, height };
  }

  function drawEmpty(ctx, width, height, message, colors) {
    ctx.fillStyle = colors.muted;
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(message || 'No data recorded for this period', width / 2, height / 2);
  }

  function renderBarChart(canvas, config) {
    if (!canvas) return;
    const colors = getThemeColors();
    const { ctx, width, height } = setupCanvas(canvas, config.height || 185);
    ctx.clearRect(0, 0, width, height);

    const labels = config.labels || [];
    const values = (config.values || []).map((v) => (v == null || isNaN(v) ? 0 : Number(v)));
    if (!labels.length || values.every((v) => v === 0)) {
      drawEmpty(ctx, width, height, config.emptyText, colors);
      return;
    }

    const pad = { top: 18, right: 14, bottom: 32, left: 42 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const maxVal = Math.max(...values, config.target || 0, 1) * 1.12;

    // Grid lines
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = colors.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';

    for (let i = 0; i <= 4; i++) {
      const y = pad.top + plotH - (plotH * i) / 4;
      const val = Math.round((maxVal * i) / 4);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillText(String(val), pad.left - 6, y + 4);
    }

    // Optional target line
    if (config.target && config.target > 0) {
      const ty = pad.top + plotH - (config.target / maxVal) * plotH;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = colors.warn;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pad.left, ty);
      ctx.lineTo(width - pad.right, ty);
      ctx.stroke();
      ctx.restore();
    }

    // Bars
    const slotW = plotW / labels.length;
    const barW = Math.max(8, Math.min(32, slotW * 0.62));
    const barColor = config.color || colors.primary;

    labels.forEach((lbl, i) => {
      const val = values[i];
      const barH = (val / maxVal) * plotH;
      const x = pad.left + i * slotW + (slotW - barW) / 2;
      const y = pad.top + plotH - barH;

      ctx.fillStyle = barColor;
      ctx.beginPath();
      const r = Math.min(4, barW / 2, barH);
      ctx.moveTo(x, y + r);
      ctx.arcTo(x, y, x + barW, y, r);
      ctx.arcTo(x + barW, y, x + barW, y + barH, r);
      ctx.lineTo(x + barW, pad.top + plotH);
      ctx.lineTo(x, pad.top + plotH);
      ctx.closePath();
      ctx.fill();

      // Label (skip some if crowded)
      const step = labels.length > 10 ? Math.ceil(labels.length / 7) : 1;
      if (i % step === 0 || i === labels.length - 1) {
        ctx.fillStyle = colors.muted;
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(lbl), x + barW / 2, height - 10);
      }
    });
  }

  function renderLineChart(canvas, config) {
    if (!canvas) return;
    const colors = getThemeColors();
    const { ctx, width, height } = setupCanvas(canvas, config.height || 185);
    ctx.clearRect(0, 0, width, height);

    const labels = config.labels || [];
    const values = (config.values || []).map((v) => (v == null || v === '' || isNaN(v) ? null : Number(v)));
    const valid = values.filter((v) => v !== null);
    if (!labels.length || !valid.length) {
      drawEmpty(ctx, width, height, config.emptyText, colors);
      return;
    }

    const pad = { top: 18, right: 16, bottom: 32, left: 44 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    let minVal = Math.min(...valid);
    let maxVal = Math.max(...valid);
    if (minVal === maxVal) {
      minVal = Math.max(0, minVal - 2);
      maxVal = maxVal + 2;
    } else {
      const margin = (maxVal - minVal) * 0.15;
      minVal = Math.max(0, minVal - margin);
      maxVal = maxVal + margin;
    }

    // Grid
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = colors.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + plotH - (plotH * i) / 4;
      const val = minVal + ((maxVal - minVal) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(1), pad.left - 6, y + 4);
    }

    const lineColor = config.color || colors.secondary;
    const points = [];
    labels.forEach((lbl, i) => {
      const v = values[i];
      const x = labels.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (labels.length - 1)) * plotW;
      if (v !== null) {
        const y = pad.top + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;
        points.push({ x, y, v, i });
      }
      const step = labels.length > 10 ? Math.ceil(labels.length / 6) : 1;
      if (i % step === 0 || i === labels.length - 1) {
        ctx.fillStyle = colors.muted;
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(lbl), x, height - 10);
      }
    });

    // Stroke line
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    // Points
    points.forEach((pt) => {
      ctx.fillStyle = colors.bg;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  global.MDT_CHARTS = {
    renderBarChart,
    renderLineChart
  };
})(window);
