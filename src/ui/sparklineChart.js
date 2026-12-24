/**
 * Minimal, high-DPI Canvas Sparkline for room temperature history.
 * Displays threshold guide lines (Fan On / AC On) with clean data-ink ratio.
 */
export function renderTempSparkline(canvas, history, rules) {
  if (!canvas || !history || history.length < 2) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const minV = Math.min(18, ...history, rules.allOffTemp - 2);
  const maxV = Math.max(36, ...history, rules.acOnTemp + 2);
  const span = Math.max(1, maxV - minV);

  const toY = (val) => h - 8 - ((val - minV) / span) * (h - 16);
  const toX = (idx) => 4 + (idx / Math.max(1, history.length - 1)) * (w - 8);

  // Subtle dashed guide lines for AC and Fan thresholds
  const guides = [
    { val: rules.acOnTemp, color: 'rgba(244, 63, 94, 0.35)' },
    { val: rules.fanOnTemp, color: 'rgba(245, 158, 11, 0.32)' },
    { val: rules.allOffTemp, color: 'rgba(56, 189, 248, 0.28)' },
  ];
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = 1;
  for (const g of guides) {
    const gy = toY(g.val);
    if (gy > 4 && gy < h - 4) {
      ctx.strokeStyle = g.color;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Area fill under curve
  const latest = history[history.length - 1];
  const strokeColor =
    latest > rules.acOnTemp
      ? '#f43f5e'
      : latest > rules.fanOnTemp
        ? '#f59e0b'
        : '#38bdf8';

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `${strokeColor}38`);
  grad.addColorStop(1, `${strokeColor}00`);

  ctx.beginPath();
  history.forEach((v, i) => {
    const x = toX(i);
    const y = toY(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(toX(history.length - 1), h);
  ctx.lineTo(toX(0), h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Data line
  ctx.beginPath();
  history.forEach((v, i) => {
    const x = toX(i);
    const y = toY(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // Current value endpoint dot
  const lastX = toX(history.length - 1);
  const lastY = toY(latest);
  ctx.fillStyle = strokeColor;
  ctx.beginPath();
  ctx.arc(lastX, lastY, 3.5, 0, Math.PI * 2);
  ctx.fill();
}
