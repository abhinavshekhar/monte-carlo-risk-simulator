// Interactive Sequence-of-Returns Bar Lab
window.SequenceLab = (() => {
  let returns = [18, 12, 9, -22, -14, 15, 21, 7, 11, -8, 14, 19, 6, -12, 10, 16, 8, 5, 13, 7];
  let draggingIdx = -1;

  function randomize() {
    returns = returns.map(() => Math.round((Math.random() * 48 - 18)));
  }

  function crashEarly() {
    returns = [-28, -22, -14, -6, 12, 18, 22, 15, 10, 14, 19, 8, 11, 15, 17, 12, 9, 14, 11, 10];
  }

  function crashLate() {
    returns = [10, 11, 14, 9, 12, 17, 15, 11, 8, 19, 14, 10, 15, 22, 18, 12, -6, -14, -22, -28];
  }

  function simulateSeq(seq, startCapital, annualWithdrawal) {
    let bal = startCapital;
    const out = [bal];
    for (let i = 0; i < seq.length; i++) {
      bal = Math.max(0, (bal - annualWithdrawal) * (1 + seq[i] / 100));
      out.push(bal);
    }
    return out;
  }

  function render(barCanvas, lineCanvas, metricsEl, startCapital, annualWithdrawal, currency) {
    const fwd = simulateSeq(returns, startCapital, annualWithdrawal);
    const rev = simulateSeq([...returns].reverse(), startCapital, annualWithdrawal);
    const fmt = v => window.MCCharts.formatMoney(v, currency);

    metricsEl.innerHTML = `
      <span>Forward Terminal: <strong style="color:var(--blue)">${fmt(fwd[fwd.length - 1])}</strong></span>
      <span>Reversed Terminal: <strong style="color:var(--accent)">${fmt(rev[rev.length - 1])}</strong></span>
      <span>Spread (Sequence Risk): <strong>${fmt(Math.abs(fwd[fwd.length - 1] - rev[rev.length - 1]))}</strong></span>
    `;

    // Draw Bar Chart
    const dpr = window.devicePixelRatio || 1;
    const bw = Math.floor(barCanvas.getBoundingClientRect().width) || 800;
    const bh = 190;
    barCanvas.width = bw * dpr;
    barCanvas.height = bh * dpr;
    const ctx = barCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bw, bh);

    const pad = { top: 20, right: 20, bottom: 26, left: 46 };
    const pw = bw - pad.left - pad.right;
    const ph = bh - pad.top - pad.bottom;
    const zeroY = pad.top + ph / 2;
    const barW = pw / returns.length;

    ctx.strokeStyle = 'rgba(120,120,120,0.4)';
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(bw - pad.right, zeroY);
    ctx.stroke();

    returns.forEach((r, i) => {
      const clamped = Math.max(-45, Math.min(45, r));
      const h = (clamped / 45) * (ph / 2);
      ctx.fillStyle = r >= 0 ? '#15803d' : '#b92b27';
      ctx.fillRect(pad.left + i * barW + 3, h >= 0 ? zeroY - h : zeroY, barW - 6, Math.abs(h));
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${r}%`, pad.left + i * barW + barW / 2, h >= 0 ? zeroY - h - 4 : zeroY - h + 10);
    });

    // Draw Comparison Line Chart
    const lw = Math.floor(lineCanvas.getBoundingClientRect().width) || 800;
    const lh = 210;
    lineCanvas.width = lw * dpr;
    lineCanvas.height = lh * dpr;
    const lctx = lineCanvas.getContext('2d');
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.clearRect(0, 0, lw, lh);

    const maxV = Math.max(...fwd, ...rev, startCapital) * 1.1;
    const lx = i => pad.left + (i / (fwd.length - 1)) * (lw - pad.left - pad.right);
    const ly = v => pad.top + (lh - pad.top - pad.bottom) * (1 - v / maxV);

    function drawLine(arr, color) {
      lctx.beginPath();
      arr.forEach((v, i) => (i === 0 ? lctx.moveTo(lx(i), ly(v)) : lctx.lineTo(lx(i), ly(v))));
      lctx.strokeStyle = color;
      lctx.lineWidth = 2.5;
      lctx.stroke();
    }

    drawLine(fwd, '#1d4ed8');
    drawLine(rev, '#b92b27');
    lctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
    lctx.lineWidth = 1;
    lctx.strokeRect(pad.left, pad.top, lw - pad.left - pad.right, lh - pad.top - pad.bottom);
  }

  function bindDrag(barCanvas, onUpdate) {
    const updateFromEvent = e => {
      const rect = barCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const padLeft = 46, padRight = 20, padTop = 20, padBottom = 26;
      const pw = rect.width - padLeft - padRight;
      const ph = rect.height - padTop - padBottom;
      const idx = Math.floor(((x - padLeft) / pw) * returns.length);
      if (draggingIdx === -1 && idx >= 0 && idx < returns.length) draggingIdx = idx;
      if (draggingIdx >= 0 && draggingIdx < returns.length) {
        const zeroY = padTop + ph / 2;
        const pct = Math.round(((zeroY - y) / (ph / 2)) * 45);
        returns[draggingIdx] = Math.max(-45, Math.min(45, pct));
        onUpdate();
      }
    };

    barCanvas.addEventListener('mousedown', e => { draggingIdx = -1; updateFromEvent(e); });
    window.addEventListener('mousemove', e => { if (draggingIdx !== -1) updateFromEvent(e); });
    window.addEventListener('mouseup', () => { draggingIdx = -1; });
  }

  return { randomize, crashEarly, crashLate, render, bindDrag };
})();
