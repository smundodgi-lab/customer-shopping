/* =========================================================
   Shopping Trends Analytics — EDA Dashboard (analysis.js)
   Uses window.SHOPPING_DATA with exact CSV headers, safe
   Number() parsing, zero-NaN guards, and clean Chart.js
   lifecycle management across filters and theme changes.
   ========================================================= */

(function () {
  const RAW = Array.isArray(window.SHOPPING_DATA) ? window.SHOPPING_DATA : [];
  const charts = {};

  function toNum(val, fallback = NaN) {
    if (val === null || val === undefined || val === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function safeStr(val, fallback = 'Unknown') {
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : fallback;
  }

  function numSeries(rows, key) {
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const n = toNum(rows[i][key]);
      if (Number.isFinite(n)) out.push(n);
    }
    return out;
  }

  function palette() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      text: isDark ? '#cbd5e1' : '#334155',
      grid: isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)',
      surface: isDark ? '#0f182d' : '#ffffff',
      blue: '#2563eb',
      cyan: '#0ea5e9',
      emerald: '#10b981',
      amber: '#f59e0b',
      violet: '#8b5cf6',
      rose: '#f43f5e'
    };
  }

  function getFilteredRows() {
    const searchEl = document.getElementById('fSearch');
    const genderEl = document.getElementById('fGender');
    const catEl = document.getElementById('fCategory');
    const seasonEl = document.getElementById('fSeason');
    const subEl = document.getElementById('fSub');

    const search = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const gender = genderEl ? genderEl.value : 'All';
    const cat = catEl ? catEl.value : 'All';
    const season = seasonEl ? seasonEl.value : 'All';
    const sub = subEl ? subEl.value : 'All';

    return RAW.filter(r => {
      if (gender !== 'All' && r['Gender'] !== gender) return false;
      if (cat !== 'All' && r['Category'] !== cat) return false;
      if (season !== 'All' && r['Season'] !== season) return false;
      if (sub !== 'All' && r['Subscription Status'] !== sub) return false;
      if (search) {
        const hay = `${safeStr(r['Item Purchased'], '')} ${safeStr(r['Location'], '')} ${safeStr(r['Color'], '')} ${safeStr(r['Payment Method'], '')} ${safeStr(r['Category'], '')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  function calcStats(arr) {
    if (!arr.length) {
      return { count: 0, mean: 0, std: 0, min: 0, q1: 0, median: 0, q3: 0, max: 0, sum: 0 };
    }
    const sorted = [...arr].sort((a, b) => a - b);
    const n = sorted.length;
    const sum = sorted.reduce((s, v) => s + v, 0);
    const mean = sum / n;
    const variance = n > 1 ? sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
    const std = Math.sqrt(variance);
    function pct(p) {
      const idx = (n - 1) * p;
      const lo = Math.floor(idx);
      const hi = Math.ceil(idx);
      return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
    }
    return {
      count: n, mean, std,
      min: sorted[0], q1: pct(0.25), median: pct(0.5), q3: pct(0.75), max: sorted[n - 1], sum
    };
  }

  function upsertChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return;

    if (typeof Chart === 'undefined') {
      const wrap = canvas.parentElement;
      if (wrap && !wrap.querySelector('.chart-fallback')) {
        const msg = document.createElement('div');
        msg.className = 'chart-fallback observation-box';
        msg.textContent = 'Chart.js library could not be loaded (check internet access for CDN).';
        wrap.appendChild(msg);
      }
      return;
    }

    if (charts[id]) {
      charts[id].destroy();
      delete charts[id];
    }
    const existing = Chart.getChart(canvas);
    if (existing) existing.destroy();

    charts[id] = new Chart(canvas, config);
  }

  function baseOptions(p, opts = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: {
          display: opts.legend ?? false,
          labels: { color: p.text, font: { family: 'Inter, sans-serif', size: 12 } }
        },
        tooltip: {
          backgroundColor: '#0a152e',
          titleColor: '#ffffff',
          bodyColor: '#e2e8f0',
          padding: 10,
          cornerRadius: 8
        }
      },
      scales: opts.noScales ? {} : {
        x: {
          ticks: { color: p.text, font: { size: 11 }, maxRotation: 35, autoSkip: false },
          grid: { display: false }
        },
        y: {
          beginAtZero: opts.beginAtZero ?? true,
          min: opts.yMin,
          max: opts.yMax,
          ticks: { color: p.text, font: { size: 11 } },
          grid: { color: p.grid }
        }
      }
    };
  }

  function groupCount(rows, key) {
    const m = {};
    rows.forEach(r => {
      const val = safeStr(r[key]);
      m[val] = (m[val] || 0) + 1;
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  function buildHistogram(vals, minV, maxV, bins) {
    const counts = new Array(bins).fill(0);
    const labels = [];
    const step = (maxV - minV) / bins || 1;
    for (let i = 0; i < bins; i++) {
      const lo = minV + i * step;
      const hi = minV + (i + 1) * step;
      labels.push(`${Math.round(lo)}–${Math.round(hi)}`);
    }
    vals.forEach(v => {
      let b = Math.floor((v - minV) / step);
      if (b >= bins) b = bins - 1;
      if (b < 0) b = 0;
      counts[b]++;
    });
    return { labels, counts };
  }

  function pearson(x, y) {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;
    let sumX = 0, sumY = 0;
    for (let i = 0; i < n; i++) {
      sumX += x[i];
      sumY += y[i];
    }
    const mx = sumX / n;
    const my = sumY / n;
    let num = 0, dx2 = 0, dy2 = 0;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - mx;
      const dy = y[i] - my;
      num += dx * dy;
      dx2 += dx * dx;
      dy2 += dy * dy;
    }
    const denom = Math.sqrt(dx2 * dy2);
    return denom === 0 ? 0 : num / denom;
  }

  function setHtml(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function renderAll() {
    const rows = getFilteredRows();
    const p = palette();
    const n = rows.length;
    const totalRaw = RAW.length || 1;

    const ids = numSeries(rows, 'Customer ID');
    const ages = numSeries(rows, 'Age');
    const amounts = numSeries(rows, 'Purchase Amount (USD)');
    const ratings = numSeries(rows, 'Review Rating');
    const prevs = numSeries(rows, 'Previous Purchases');

    const idS = calcStats(ids);
    const ageS = calcStats(ages);
    const amtS = calcStats(amounts);
    const rateS = calcStats(ratings);
    const prevS = calcStats(prevs);

    // 1. KPI Cards (Never NaN)
    const catCounts = groupCount(rows, 'Category');
    setText('kpiCount', n.toLocaleString());
    setText('kpiShare', `${((n / totalRaw) * 100).toFixed(1)}% of ${RAW.length.toLocaleString()} records`);
    setText('kpiAvgPurchase', n ? `$${amtS.mean.toFixed(2)}` : '$0.00');
    setText('kpiTotalRev', `Total Spend: $${amtS.sum.toLocaleString()}`);
    setText('kpiAvgAge', n ? ageS.mean.toFixed(2) : '0.00');
    setText('kpiMedianAge', n ? `Median Age: ${ageS.median.toFixed(1)} yrs` : 'Median Age: —');
    setText('kpiAvgRating', n ? rateS.mean.toFixed(2) : '0.00');
    setText('kpiTopCat', catCounts.length ? `Top Category: ${catCounts[0][0]}` : 'Top Category: —');

    // 2. Descriptive Statistics Table
    const statSpecs = [
      ['Customer ID', idS, 0],
      ['Age', ageS, 2],
      ['Purchase Amount (USD)', amtS, 2],
      ['Review Rating', rateS, 2],
      ['Previous Purchases', prevS, 2]
    ];
    setHtml('descStatsBody', statSpecs.map(([name, st, dec]) => {
      const f = dec === 0 ? 0 : 1;
      return `<tr>
        <td><strong>${name}</strong></td>
        <td>${st.count.toLocaleString()}</td>
        <td>${st.count ? st.mean.toFixed(dec) : '—'}</td>
        <td>${st.count ? st.std.toFixed(dec) : '—'}</td>
        <td>${st.count ? st.min.toFixed(f) : '—'}</td>
        <td>${st.count ? st.q1.toFixed(f) : '—'}</td>
        <td>${st.count ? st.median.toFixed(f) : '—'}</td>
        <td>${st.count ? st.q3.toFixed(f) : '—'}</td>
        <td>${st.count ? st.max.toFixed(f) : '—'}</td>
      </tr>`;
    }).join(''));

    // Chart 1: Category Countplot (Cell 21)
    upsertChart('chartCategoryCount', {
      type: 'bar',
      data: {
        labels: catCounts.map(x => x[0]),
        datasets: [{
          label: 'Purchases',
          data: catCounts.map(x => x[1]),
          backgroundColor: [p.blue, p.cyan, p.violet, p.emerald],
          borderRadius: 8
        }]
      },
      options: baseOptions(p)
    });
    setHtml('obsCategoryCount', catCounts.length
      ? `<strong>Observation:</strong> <strong>${catCounts[0][0]}</strong> is the leading category with <strong>${catCounts[0][1].toLocaleString()}</strong> purchases (${((catCounts[0][1] / n) * 100).toFixed(1)}%), followed by ${catCounts.slice(1).map(x => `${x[0]} (${x[1].toLocaleString()})`).join(', ') || 'none'}.`
      : '<strong>Observation:</strong> No matching records for the current filter.');

    // Chart 2: Gender Distribution (Cell 22)
    const genCounts = groupCount(rows, 'Gender');
    upsertChart('chartGender', {
      type: 'doughnut',
      data: {
        labels: genCounts.map(x => x[0]),
        datasets: [{
          data: genCounts.map(x => x[1]),
          backgroundColor: [p.blue, p.rose],
          borderColor: p.surface,
          borderWidth: 2
        }]
      },
      options: baseOptions(p, { legend: true, noScales: true })
    });
    const maleCnt = (genCounts.find(x => x[0] === 'Male') || [0, 0])[1];
    const femCnt = (genCounts.find(x => x[0] === 'Female') || [0, 0])[1];
    setHtml('obsGender', n
      ? `<strong>Observation:</strong> Male shoppers account for <strong>${maleCnt.toLocaleString()}</strong> records (${((maleCnt / n) * 100).toFixed(1)}%), while Female shoppers represent <strong>${femCnt.toLocaleString()}</strong> records (${((femCnt / n) * 100).toFixed(1)}%).`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 3: Age Histogram (Cell 23, 15 bins)
    const ageHist = buildHistogram(ages, 18, 70, 15);
    upsertChart('chartAgeHist', {
      type: 'bar',
      data: {
        labels: ageHist.labels,
        datasets: [{
          label: 'Customers',
          data: ageHist.counts,
          backgroundColor: 'rgba(37, 99, 235, 0.8)',
          borderColor: p.blue,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: baseOptions(p)
    });
    setHtml('obsAgeHist', n
      ? `<strong>Observation:</strong> Customer ages span from <strong>${ageS.min}</strong> to <strong>${ageS.max}</strong> years with a mean of <strong>${ageS.mean.toFixed(2)}</strong> and median of <strong>${ageS.median.toFixed(1)}</strong>, showing balanced engagement across all adult cohorts.`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 4: Purchase Amount Histogram (Cell 24, 15 bins)
    const amtHist = buildHistogram(amounts, 20, 100, 15);
    upsertChart('chartPurchaseHist', {
      type: 'bar',
      data: {
        labels: amtHist.labels,
        datasets: [{
          label: 'Purchases',
          data: amtHist.counts,
          backgroundColor: 'rgba(14, 165, 233, 0.8)',
          borderColor: p.cyan,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: baseOptions(p)
    });
    setHtml('obsPurchaseHist', n
      ? `<strong>Observation:</strong> Purchase amounts are broadly distributed between <strong>$${amtS.min}</strong> and <strong>$${amtS.max}</strong> (mean <strong>$${amtS.mean.toFixed(2)}</strong>, median <strong>$${amtS.median.toFixed(1)}</strong>, SD <strong>$${amtS.std.toFixed(2)}</strong>), without heavy skew.`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 5: Avg Purchase by Category (Cell 25)
    const catOrder = ['Clothing', 'Footwear', 'Outerwear', 'Accessories'].filter(c => rows.some(r => r['Category'] === c));
    const catAvgSpend = catOrder.map(c => {
      const sub = numSeries(rows.filter(r => r['Category'] === c), 'Purchase Amount (USD)');
      return sub.length ? Number((sub.reduce((s, v) => s + v, 0) / sub.length).toFixed(2)) : 0;
    });
    const spendMin = catAvgSpend.length ? Math.max(0, Math.floor(Math.min(...catAvgSpend) - 5)) : 0;
    const spendMax = catAvgSpend.length ? Math.ceil(Math.max(...catAvgSpend) + 4) : 100;
    upsertChart('chartCatAvgSpend', {
      type: 'bar',
      data: {
        labels: catOrder,
        datasets: [{
          label: 'Avg Spend ($)',
          data: catAvgSpend,
          backgroundColor: [p.blue, p.emerald, p.amber, p.violet],
          borderRadius: 8
        }]
      },
      options: baseOptions(p, { beginAtZero: false, yMin: spendMin, yMax: spendMax })
    });
    const maxSpendCatIdx = catAvgSpend.length ? catAvgSpend.indexOf(Math.max(...catAvgSpend)) : -1;
    setHtml('obsCatAvgSpend', maxSpendCatIdx >= 0
      ? `<strong>Observation:</strong> <strong>${catOrder[maxSpendCatIdx]}</strong> achieves the highest average order value at <strong>$${catAvgSpend[maxSpendCatIdx].toFixed(2)}</strong>, while average ticket size remains steady around $57–$61 across categories.`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 6: Payment Methods (Cell 26)
    const payCounts = groupCount(rows, 'Payment Method');
    upsertChart('chartPayment', {
      type: 'bar',
      data: {
        labels: payCounts.map(x => x[0]),
        datasets: [{
          label: 'Customers',
          data: payCounts.map(x => x[1]),
          backgroundColor: p.cyan,
          borderRadius: 8
        }]
      },
      options: baseOptions(p)
    });
    setHtml('obsPayment', payCounts.length
      ? `<strong>Observation:</strong> <strong>${payCounts[0][0]}</strong> leads with <strong>${payCounts[0][1].toLocaleString()}</strong> transactions, while all payment channels show balanced adoption (${payCounts[payCounts.length - 1][1]}–${payCounts[0][1]} orders).`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 7: Avg Rating by Category (Cell 27)
    const catAvgRate = catOrder.map(c => {
      const sub = numSeries(rows.filter(r => r['Category'] === c), 'Review Rating');
      return sub.length ? Number((sub.reduce((s, v) => s + v, 0) / sub.length).toFixed(3)) : 0;
    });
    const rateMin = catAvgRate.length ? Math.max(0, Number((Math.min(...catAvgRate) - 0.3).toFixed(1))) : 0;
    const rateMax = catAvgRate.length ? Math.min(5, Number((Math.max(...catAvgRate) + 0.2).toFixed(1))) : 5;
    upsertChart('chartCatRating', {
      type: 'bar',
      data: {
        labels: catOrder,
        datasets: [{
          label: 'Avg Rating',
          data: catAvgRate,
          backgroundColor: p.emerald,
          borderRadius: 8
        }]
      },
      options: baseOptions(p, { beginAtZero: false, yMin: rateMin, yMax: rateMax })
    });
    const bestRateIdx = catAvgRate.length ? catAvgRate.indexOf(Math.max(...catAvgRate)) : -1;
    setHtml('obsCatRating', bestRateIdx >= 0
      ? `<strong>Observation:</strong> <strong>${catOrder[bestRateIdx]}</strong> holds the highest average customer rating (<strong>${catAvgRate[bestRateIdx].toFixed(2)} / 5.0</strong>). Overall ratings cluster tightly around 3.72–3.79 across categories.`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 8: Frequency of Purchases (Cell 28)
    const freqCounts = groupCount(rows, 'Frequency of Purchases');
    upsertChart('chartFrequency', {
      type: 'bar',
      data: {
        labels: freqCounts.map(x => x[0]),
        datasets: [{
          label: 'Customers',
          data: freqCounts.map(x => x[1]),
          backgroundColor: p.violet,
          borderRadius: 8
        }]
      },
      options: baseOptions(p)
    });
    setHtml('obsFrequency', freqCounts.length
      ? `<strong>Observation:</strong> <strong>${freqCounts[0][0]}</strong> is the most common shopping cadence (<strong>${freqCounts[0][1]}</strong> customers), with intervals evenly distributed.`
      : '<strong>Observation:</strong> No matching records.');

    // Chart 9: Avg Purchase by Age Group (Cell 29)
    const agDefs = [
      ['Below 20', a => a <= 20],
      ['20-30', a => a > 20 && a <= 30],
      ['31-40', a => a > 30 && a <= 40],
      ['41-50', a => a > 40 && a <= 50],
      ['51-60', a => a > 50 && a <= 60],
      ['Above 60', a => a > 60]
    ];
    const agLabels = agDefs.map(d => d[0]);
    const agAvgs = agDefs.map(([, fn]) => {
      const sub = numSeries(rows.filter(r => {
        const ageVal = toNum(r['Age']);
        return Number.isFinite(ageVal) && fn(ageVal);
      }), 'Purchase Amount (USD)');
      return sub.length ? Number((sub.reduce((s, v) => s + v, 0) / sub.length).toFixed(2)) : 0;
    });
    const nonZeroAgs = agAvgs.filter(v => v > 0);
    const agMin = nonZeroAgs.length ? Math.max(0, Math.floor(Math.min(...nonZeroAgs) - 5)) : 0;
    const agMax = nonZeroAgs.length ? Math.ceil(Math.max(...nonZeroAgs) + 4) : 100;
    upsertChart('chartAgeGroup', {
      type: 'bar',
      data: {
        labels: agLabels,
        datasets: [{
          label: 'Avg Purchase ($)',
          data: agAvgs,
          backgroundColor: p.amber,
          borderRadius: 8
        }]
      },
      options: baseOptions(p, { beginAtZero: false, yMin: agMin, yMax: agMax })
    });
    const maxAgIdx = agAvgs.length ? agAvgs.indexOf(Math.max(...agAvgs)) : -1;
    setHtml('obsAgeGroup', maxAgIdx >= 0 && agAvgs[maxAgIdx] > 0
      ? `<strong>Observation:</strong> The <strong>${agLabels[maxAgIdx]}</strong> age group spends the most per order on average (<strong>$${agAvgs[maxAgIdx].toFixed(2)}</strong>), closely followed by 51–60 year olds.`
      : '<strong>Observation:</strong> Insufficient records across age groups for this filter.');

    // Chart 10: Discount Usage by Gender (Cell 32)
    const maleYes = rows.filter(r => r['Gender'] === 'Male' && r['Discount Applied'] === 'Yes').length;
    const maleNo = rows.filter(r => r['Gender'] === 'Male' && r['Discount Applied'] === 'No').length;
    const femYes = rows.filter(r => r['Gender'] === 'Female' && r['Discount Applied'] === 'Yes').length;
    const femNo = rows.filter(r => r['Gender'] === 'Female' && r['Discount Applied'] === 'No').length;
    upsertChart('chartDiscountGender', {
      type: 'bar',
      data: {
        labels: ['Discount: Yes', 'Discount: No'],
        datasets: [
          { label: 'Male', data: [maleYes, maleNo], backgroundColor: p.blue, borderRadius: 6 },
          { label: 'Female', data: [femYes, femNo], backgroundColor: p.rose, borderRadius: 6 }
        ]
      },
      options: baseOptions(p, { legend: true })
    });
    setHtml('obsDiscountGender', `<strong>Observation:</strong> Striking promotional pattern from the dataset—<strong>${maleYes.toLocaleString()} Male</strong> orders applied a discount, whereas <strong>Female</strong> shoppers recorded <strong>${femYes}</strong> discounted transactions (${femNo.toLocaleString()} without discount).`);

    // Chart 11: Shopping Patterns by Season (Cell 33)
    const seasonCounts = groupCount(rows, 'Season');
    const seasonRevs = seasonCounts.map(([sName]) =>
      numSeries(rows.filter(r => r['Season'] === sName), 'Purchase Amount (USD)').reduce((sum, v) => sum + v, 0)
    );
    upsertChart('chartSeason', {
      type: 'bar',
      data: {
        labels: seasonCounts.map(x => x[0]),
        datasets: [
          {
            label: 'Orders',
            data: seasonCounts.map(x => x[1]),
            backgroundColor: p.blue,
            borderRadius: 8,
            yAxisID: 'y'
          },
          {
            label: 'Total Revenue ($)',
            data: seasonRevs,
            backgroundColor: p.cyan,
            borderRadius: 8,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        plugins: {
          legend: { display: true, labels: { color: p.text } }
        },
        scales: {
          x: { ticks: { color: p.text }, grid: { display: false } },
          y: {
            type: 'linear', position: 'left', beginAtZero: true,
            title: { display: true, text: 'Order Count', color: p.text },
            ticks: { color: p.text }, grid: { color: p.grid }
          },
          y1: {
            type: 'linear', position: 'right', beginAtZero: true,
            title: { display: true, text: 'Revenue (USD)', color: p.text },
            ticks: { color: p.text }, grid: { drawOnChartArea: false }
          }
        }
      }
    });
    setHtml('obsSeason', seasonCounts.length
      ? `<strong>Observation:</strong> <strong>${seasonCounts[0][0]}</strong> records the highest purchase count (<strong>${seasonCounts[0][1]} orders</strong>), while <strong>Fall</strong> achieves peak total revenue ($60,018 overall) due to higher average ticket size ($61.56).`
      : '<strong>Observation:</strong> No matching records.');

    // 12. Correlation Matrix (Cell 30)
    const numCols = [
      ['Customer ID', ids],
      ['Age', ages],
      ['Purchase ($)', amounts],
      ['Rating', ratings],
      ['Prev. Purch.', prevs]
    ];
    let corrHtml = `<thead><tr><th>Variable</th>${numCols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>`;
    let maxAbsOffDiag = -1;
    let maxPair = '';
    numCols.forEach(([n1, a1], i) => {
      corrHtml += `<tr><th>${n1}</th>`;
      numCols.forEach(([n2, a2], j) => {
        const r = i === j ? 1 : pearson(a1, a2);
        if (i < j && Math.abs(r) > maxAbsOffDiag) {
          maxAbsOffDiag = Math.abs(r);
          maxPair = `${n1} & ${n2} (r = ${r.toFixed(2)})`;
        }
        const bg = i === j
          ? 'rgba(37, 99, 235, 0.28)'
          : r >= 0
            ? `rgba(16, 185, 129, ${Math.min(0.45, Math.abs(r) * 3 + 0.06)})`
            : `rgba(244, 63, 94, ${Math.min(0.45, Math.abs(r) * 3 + 0.06)})`;
        corrHtml += `<td class="corr-cell" style="background:${bg}">${r.toFixed(2)}</td>`;
      });
      corrHtml += '</tr>';
    });
    corrHtml += '</tbody>';
    setHtml('corrMatrixTable', corrHtml);
    setHtml('obsCorrelation', `<strong>Observation:</strong> All off-diagonal Pearson correlations are near zero (strongest pair: <strong>${maxPair || 'N/A'}</strong>). Customer age, rating, prior purchase count, and order amount vary independently.`);

    // 13. Outlier Detection / IQR Summary Chart (Cell 31)
    const iqr = amtS.q3 - amtS.q1;
    const lowerFence = amtS.q1 - 1.5 * iqr;
    const upperFence = amtS.q3 + 1.5 * iqr;
    const outlierCount = amounts.filter(v => v < lowerFence || v > upperFence).length;
    upsertChart('chartOutlier', {
      type: 'bar',
      data: {
        labels: ['Min', 'Q1 (25%)', 'Median (50%)', 'Q3 (75%)', 'Max'],
        datasets: [{
          label: 'Purchase Amount (USD)',
          data: [amtS.min, amtS.q1, amtS.median, amtS.q3, amtS.max],
          backgroundColor: [p.cyan, p.blue, p.emerald, p.blue, p.violet],
          borderRadius: 8
        }]
      },
      options: baseOptions(p, { yMin: 0, yMax: 110 })
    });
    setHtml('obsOutlier', n
      ? `<strong>Observation:</strong> Five-number summary: Min <strong>$${amtS.min}</strong>, Q1 <strong>$${amtS.q1.toFixed(1)}</strong>, Median <strong>$${amtS.median.toFixed(1)}</strong>, Q3 <strong>$${amtS.q3.toFixed(1)}</strong>, Max <strong>$${amtS.max}</strong> (IQR = $${iqr.toFixed(1)}). Tukey fences [$${lowerFence.toFixed(1)}, $${upperFence.toFixed(1)}] yield <strong>${outlierCount} outliers</strong>.`
      : '<strong>Observation:</strong> No matching records.');
  }

  document.addEventListener('DOMContentLoaded', () => {
    ['fGender', 'fCategory', 'fSeason', 'fSub'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderAll);
    });
    const fSearch = document.getElementById('fSearch');
    if (fSearch) fSearch.addEventListener('input', renderAll);
    const resetBtn = document.getElementById('resetFilters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (fSearch) fSearch.value = '';
        ['fGender', 'fCategory', 'fSeason', 'fSub'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = 'All';
        });
        renderAll();
      });
    }
    window.addEventListener('sta:themechange', renderAll);
    renderAll();
  });
})();
