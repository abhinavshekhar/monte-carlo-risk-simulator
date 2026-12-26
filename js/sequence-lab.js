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

  function render(barCanvas, lineCanvas, metricsEl, { startCapital, startLabel, annualWithdrawal, currency }) {
    const { setupCanvas, getColors } = window.MCCharts;
    const c = getColors();
    const fwd = simulateSeq(returns, startCapital, annualWithdrawal);
    const rev = simulateSeq([...returns].reverse(), startCapital, annualWithdrawal);
    const fmt = v => window.MCCharts.formatMoney(v, currency);

    metricsEl.innerHTML = `
      <span>Start: <strong>${fmt(startCapital)}</strong> (${startLabel})</span>
      <span>Withdrawal: <strong>${fmt(annualWithdrawal)}</strong>/yr</span>
      <span>Forward Terminal: <strong style="color:var(--blue)">${fmt(fwd[fwd.length - 1])}</strong></span>
      <span>Reversed Terminal: <strong style="color:var(--accent)">${fmt(rev[rev.length - 1])}</strong></span>
      <span>Spread (Sequence Risk): <strong>${fmt(Math.abs(fwd[fwd.length - 1] - rev[rev.length - 1]))}</strong></span>
    `;

    const { ctx, w: bw, h: bh } = setupCanvas(barCanvas);
    ctx.clearRect(0, 0, bw, bh);

    const pad = { top: 20, right: 20, bottom: 26, left: 46 };
    const pw = bw - pad.left - pad.right;
    const ph = bh - pad.top - pad.bottom;
    const zeroY = pad.top + ph / 2;
    const barW = pw / returns.length;

    ctx.strokeStyle = c.muted;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(bw - pad.right, zeroY);
    ctx.stroke();

    returns.forEach((r, i) => {
      const clamped = Math.max(-45, Math.min(45, r));
      const h = (clamped / 45) * (ph / 2);
      ctx.fillStyle = r >= 0 ? c.green : c.accent;
      ctx.fillRect(pad.left + i * barW + 3, h >= 0 ? zeroY - h : zeroY, barW - 6, Math.abs(h));
      ctx.fillStyle = c.ink;
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${r}%`, pad.left + i * barW + barW / 2, h >= 0 ? zeroY - h - 4 : zeroY - h + 10);
    });

    const { ctx: lctx, w: lw, h: lh } = setupCanvas(lineCanvas);
    lctx.clearRect(0, 0, lw, lh);

    const maxV = Math.max(1, ...fwd, ...rev) * 1.1;
    const lx = i => pad.left + (i / (fwd.length - 1)) * (lw - pad.left - pad.right);
    const ly = v => pad.top + (lh - pad.top - pad.bottom) * (1 - v / maxV);

    function drawLine(arr, color) {
      lctx.beginPath();
      arr.forEach((v, i) => (i === 0 ? lctx.moveTo(lx(i), ly(v)) : lctx.lineTo(lx(i), ly(v))));
      lctx.strokeStyle = color;
      lctx.lineWidth = 2.5;
      lctx.stroke();
    }

    drawLine(fwd, c.blue);
    drawLine(rev, c.accent);
    lctx.strokeStyle = c.ink;
    lctx.lineWidth = 1;
    lctx.strokeRect(pad.left, pad.top, lw - pad.left - pad.right, lh - pad.top - pad.bottom);
  }

  function bindDrag(barCanvas, onUpdate) {
    const padLeft = 46, padRight = 20, padTop = 20, padBottom = 26;

    const locate = e => {
      const rect = barCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const halfH = (rect.height - padTop - padBottom) / 2;
      const zeroY = padTop + halfH;
      const idx = Math.floor(((x - padLeft) / (rect.width - padLeft - padRight)) * returns.length);
      return { idx, y, zeroY, halfH };
    };
    const inRange = idx => idx >= 0 && idx < returns.length;

    // On touch, only a touch on or near a bar grabs it, so the page can still scroll elsewhere.
    const touchesBar = e => {
      const { idx, y, zeroY, halfH } = locate(e);
      if (!inRange(idx)) return false;
      const tipY = zeroY - (returns[idx] / 45) * halfH;
      return y >= Math.min(zeroY, tipY) - 18 && y <= Math.max(zeroY, tipY) + 18;
    };

    const applyDrag = e => {
      const { y, zeroY, halfH } = locate(e);
      const pct = Math.round(((zeroY - y) / halfH) * 45);
      returns[draggingIdx] = Math.max(-45, Math.min(45, pct));
      onUpdate();
    };

    barCanvas.addEventListener('touchstart', e => {
      if (e.touches.length === 1 && touchesBar(e.touches[0])) e.preventDefault();
    }, { passive: false });

    barCanvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const { idx } = locate(e);
      if (!inRange(idx) || (e.pointerType === 'touch' && !touchesBar(e))) return;
      draggingIdx = idx;
      barCanvas.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'touch') applyDrag(e);
    });
    barCanvas.addEventListener('pointermove', e => { if (draggingIdx !== -1) applyDrag(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type =>
      barCanvas.addEventListener(type, () => { draggingIdx = -1; })
    );
  }

  return { randomize, crashEarly, crashLate, render, bindDrag };
})();
