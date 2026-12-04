/* =========================================================
   Shopping Trends Analytics — DBMS Page Logic (database.js)
   Uses window.SHOPPING_DATA with exact CSV header names and
   safe Number() coercion to prevent NaN / undefined values.
   ========================================================= */

(function () {
  const RAW = Array.isArray(window.SHOPPING_DATA) ? window.SHOPPING_DATA : [];

  function toNum(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function safeStr(val, fallback = 'N/A') {
    return val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : fallback;
  }

  // Build lookup IDs deterministically from actual CSV values
  const categoryNames = Array.from(new Set(RAW.map(r => safeStr(r['Category'])))).sort();
  const catIdMap = Object.fromEntries(categoryNames.map((n, i) => [n, i + 1]));

  const itemPairs = [];
  const seenItems = new Set();
  RAW.forEach(r => {
    const itemName = safeStr(r['Item Purchased']);
    if (!seenItems.has(itemName)) {
      seenItems.add(itemName);
      itemPairs.push({ name: itemName, category: safeStr(r['Category']) });
    }
  });
  itemPairs.sort((a, b) => a.name.localeCompare(b.name));
  const itemIdMap = Object.fromEntries(itemPairs.map((it, i) => [it.name, i + 101]));

  const paymentNames = Array.from(new Set(RAW.map(r => safeStr(r['Payment Method'])))).sort();
  const payIdMap = Object.fromEntries(paymentNames.map((n, i) => [n, i + 1]));

  const shippingNames = Array.from(new Set(RAW.map(r => safeStr(r['Shipping Type'])))).sort();
  const shipIdMap = Object.fromEntries(shippingNames.map((n, i) => [n, i + 1]));

  // ---------------------------------------------------------
  // 1. Normalization Tabs
  // ---------------------------------------------------------
  function initTabs() {
    const btns = document.querySelectorAll('.tab-btn');
    const panels = document.querySelectorAll('.tab-panel');
    btns.forEach(btn => {
      btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        const target = document.getElementById(btn.getAttribute('data-tab'));
        if (target) target.classList.add('active');
      });
    });
  }

  // ---------------------------------------------------------
  // 2. Sample Database Table Browser (Search + Filter)
  // ---------------------------------------------------------
  function renderSampleTable() {
    const tableSelect = document.getElementById('dbTableSelect');
    const searchEl = document.getElementById('dbSearch');
    const catEl = document.getElementById('dbCategoryFilter');
    const seasonEl = document.getElementById('dbSeasonFilter');
    const thead = document.getElementById('dbTableHead');
    const tbody = document.getElementById('dbTableBody');
    const meta = document.getElementById('dbResultMeta');
    if (!tableSelect || !searchEl || !catEl || !seasonEl || !thead || !tbody || !meta) return;

    const tableType = tableSelect.value;
    const query = (searchEl.value || '').trim().toLowerCase();
    const catFilter = catEl.value;
    const seasonFilter = seasonEl.value;

    let headers = [];
    let rowsHtml = '';
    let totalMatches = 0;

    if (tableType === 'categories') {
      headers = ['category_id (PK)', 'category_name', 'total_orders', 'total_revenue_usd'];
      const filtered = categoryNames.filter(c =>
        (catFilter === 'All' || c === catFilter) &&
        (!query || c.toLowerCase().includes(query))
      );
      totalMatches = filtered.length;
      rowsHtml = filtered.map(c => {
        const sub = RAW.filter(r => r['Category'] === c);
        const rev = sub.reduce((s, r) => s + toNum(r['Purchase Amount (USD)']), 0);
        return `<tr>
          <td class="mono">${catIdMap[c]}</td>
          <td><strong>${c}</strong></td>
          <td>${sub.length.toLocaleString()}</td>
          <td>$${rev.toLocaleString()}</td>
        </tr>`;
      }).join('');
    } else if (tableType === 'items') {
      headers = ['item_id (PK)', 'item_name', 'category_id (FK)', 'category_name', 'orders'];
      const filtered = itemPairs.filter(it =>
        (catFilter === 'All' || it.category === catFilter) &&
        (!query || it.name.toLowerCase().includes(query) || it.category.toLowerCase().includes(query))
      );
      totalMatches = filtered.length;
      rowsHtml = filtered.slice(0, 25).map(it => {
        const cnt = RAW.filter(r => r['Item Purchased'] === it.name).length;
        return `<tr>
          <td class="mono">${itemIdMap[it.name]}</td>
          <td><strong>${it.name}</strong></td>
          <td class="mono">${catIdMap[it.category]}</td>
          <td>${it.category}</td>
          <td>${cnt}</td>
        </tr>`;
      }).join('');
    } else if (tableType === 'payments') {
      headers = ['payment_method_id (PK)', 'method_name', 'transactions_count'];
      const filtered = paymentNames.filter(p => !query || p.toLowerCase().includes(query));
      totalMatches = filtered.length;
      rowsHtml = filtered.map(p => {
        const cnt = RAW.filter(r => r['Payment Method'] === p).length;
        return `<tr>
          <td class="mono">${payIdMap[p]}</td>
          <td><strong>${p}</strong></td>
          <td>${cnt.toLocaleString()}</td>
        </tr>`;
      }).join('');
    } else if (tableType === 'shipping') {
      headers = ['shipping_type_id (PK)', 'shipping_name', 'transactions_count'];
      const filtered = shippingNames.filter(s => !query || s.toLowerCase().includes(query));
      totalMatches = filtered.length;
      rowsHtml = filtered.map(s => {
        const cnt = RAW.filter(r => r['Shipping Type'] === s).length;
        return `<tr>
          <td class="mono">${shipIdMap[s]}</td>
          <td><strong>${s}</strong></td>
          <td>${cnt.toLocaleString()}</td>
        </tr>`;
      }).join('');
    } else if (tableType === 'customers') {
      headers = ['customer_id (PK)', 'age', 'gender', 'location', 'subscription_status', 'previous_purchases', 'preferred_payment_id (FK)', 'frequency'];
      const filtered = RAW.filter(r => {
        if (catFilter !== 'All' && r['Category'] !== catFilter) return false;
        if (seasonFilter !== 'All' && r['Season'] !== seasonFilter) return false;
        if (!query) return true;
        return (
          String(r['Customer ID']).includes(query) ||
          safeStr(r['Gender']).toLowerCase().includes(query) ||
          safeStr(r['Location']).toLowerCase().includes(query) ||
          safeStr(r['Frequency of Purchases']).toLowerCase().includes(query)
        );
      });
      totalMatches = filtered.length;
      rowsHtml = filtered.slice(0, 15).map(r => {
        const prefPay = safeStr(r['Preferred Payment Method']);
        return `<tr>
          <td class="mono">${toNum(r['Customer ID'])}</td>
          <td>${toNum(r['Age'])}</td>
          <td>${safeStr(r['Gender'])}</td>
          <td>${safeStr(r['Location'])}</td>
          <td>${safeStr(r['Subscription Status'])}</td>
          <td>${toNum(r['Previous Purchases'])}</td>
          <td class="mono">${payIdMap[prefPay] || '-'} (${prefPay})</td>
          <td>${safeStr(r['Frequency of Purchases'])}</td>
        </tr>`;
      }).join('');
    } else {
      headers = ['transaction_id (PK)', 'customer_id (FK)', 'item_id (FK)', 'item_name', 'category', 'amount_usd', 'season', 'rating', 'discount', 'payment'];
      const filtered = RAW.filter(r => {
        if (catFilter !== 'All' && r['Category'] !== catFilter) return false;
        if (seasonFilter !== 'All' && r['Season'] !== seasonFilter) return false;
        if (!query) return true;
        return (
          String(r['Customer ID']).includes(query) ||
          safeStr(r['Item Purchased']).toLowerCase().includes(query) ||
          safeStr(r['Category']).toLowerCase().includes(query) ||
          safeStr(r['Location']).toLowerCase().includes(query) ||
          safeStr(r['Color']).toLowerCase().includes(query) ||
          safeStr(r['Payment Method']).toLowerCase().includes(query)
        );
      });
      totalMatches = filtered.length;
      rowsHtml = filtered.slice(0, 15).map(r => {
        const cid = toNum(r['Customer ID']);
        const item = safeStr(r['Item Purchased']);
        return `<tr>
          <td class="mono">TXN-${String(cid).padStart(4, '0')}</td>
          <td class="mono">${cid}</td>
          <td class="mono">${itemIdMap[item] || '-'}</td>
          <td><strong>${item}</strong></td>
          <td>${safeStr(r['Category'])}</td>
          <td>$${toNum(r['Purchase Amount (USD)'])}</td>
          <td>${safeStr(r['Season'])}</td>
          <td>${toNum(r['Review Rating']).toFixed(1)}</td>
          <td>${safeStr(r['Discount Applied'])}</td>
          <td>${safeStr(r['Payment Method'])}</td>
        </tr>`;
      }).join('');
    }

    thead.innerHTML = `<tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>`;
    tbody.innerHTML = rowsHtml || `<tr><td colspan="${headers.length}" style="text-align:center;padding:24px;">No matching records found.</td></tr>`;
    const shown = Math.min(totalMatches, tableType === 'items' ? 25 : 15);
    meta.textContent = `Showing ${shown} of ${totalMatches.toLocaleString()} matching rows`;
  }

  // ---------------------------------------------------------
  // 3. Six Meaningful SQL Queries Computed Live from RAW
  // ---------------------------------------------------------
  function buildQueries() {
    // Q1: Category Revenue & Avg Rating
    const q1Map = {};
    RAW.forEach(r => {
      const k = safeStr(r['Category']);
      if (!q1Map[k]) q1Map[k] = { category: k, orders: 0, rev: 0, rateSum: 0 };
      q1Map[k].orders++;
      q1Map[k].rev += toNum(r['Purchase Amount (USD)']);
      q1Map[k].rateSum += toNum(r['Review Rating']);
    });
    const q1Rows = Object.values(q1Map)
      .sort((a, b) => b.rev - a.rev)
      .map(x => [x.category, x.orders.toLocaleString(), '$' + x.rev.toLocaleString(), '$' + (x.rev / x.orders).toFixed(2), (x.rateSum / x.orders).toFixed(2)]);

    // Q2: Gender-wise Discount Usage
    const q2Map = {};
    RAW.forEach(r => {
      const g = safeStr(r['Gender']);
      const d = safeStr(r['Discount Applied']);
      const k = g + '|' + d;
      if (!q2Map[k]) q2Map[k] = { gender: g, discount: d, orders: 0, rev: 0 };
      q2Map[k].orders++;
      q2Map[k].rev += toNum(r['Purchase Amount (USD)']);
    });
    const q2Rows = Object.values(q2Map)
      .sort((a, b) => b.orders - a.orders)
      .map(x => [x.gender, x.discount, x.orders.toLocaleString(), '$' + (x.rev / x.orders).toFixed(2), '$' + x.rev.toLocaleString()]);

    // Q3: Seasonal Revenue & Average Order Value
    const q3Map = {};
    RAW.forEach(r => {
      const k = safeStr(r['Season']);
      if (!q3Map[k]) q3Map[k] = { season: k, orders: 0, rev: 0, rateSum: 0 };
      q3Map[k].orders++;
      q3Map[k].rev += toNum(r['Purchase Amount (USD)']);
      q3Map[k].rateSum += toNum(r['Review Rating']);
    });
    const q3Rows = Object.values(q3Map)
      .sort((a, b) => b.rev - a.rev)
      .map(x => [x.season, x.orders.toLocaleString(), '$' + x.rev.toLocaleString(), '$' + (x.rev / x.orders).toFixed(2), (x.rateSum / x.orders).toFixed(2)]);

    // Q4: Top 8 US States by Total Revenue
    const q4Map = {};
    RAW.forEach(r => {
      const k = safeStr(r['Location']);
      if (!q4Map[k]) q4Map[k] = { state: k, orders: 0, rev: 0 };
      q4Map[k].orders++;
      q4Map[k].rev += toNum(r['Purchase Amount (USD)']);
    });
    const q4Rows = Object.values(q4Map)
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 8)
      .map(x => [x.state, x.orders.toLocaleString(), '$' + x.rev.toLocaleString(), '$' + (x.rev / x.orders).toFixed(2)]);

    // Q5: Payment Method Usage & Spend
    const q5Map = {};
    RAW.forEach(r => {
      const k = safeStr(r['Payment Method']);
      if (!q5Map[k]) q5Map[k] = { method: k, orders: 0, rev: 0 };
      q5Map[k].orders++;
      q5Map[k].rev += toNum(r['Purchase Amount (USD)']);
    });
    const q5Rows = Object.values(q5Map)
      .sort((a, b) => b.orders - a.orders)
      .map(x => [x.method, x.orders.toLocaleString(), '$' + (x.rev / x.orders).toFixed(2), '$' + x.rev.toLocaleString()]);

    // Q6: Subscription Status vs Previous Purchases & Spend
    const q6Map = {};
    RAW.forEach(r => {
      const k = safeStr(r['Subscription Status']);
      if (!q6Map[k]) q6Map[k] = { sub: k, customers: 0, rev: 0, prevSum: 0 };
      q6Map[k].customers++;
      q6Map[k].rev += toNum(r['Purchase Amount (USD)']);
      q6Map[k].prevSum += toNum(r['Previous Purchases']);
    });
    const q6Rows = Object.values(q6Map)
      .sort((a, b) => b.customers - a.customers)
      .map(x => [x.sub, x.customers.toLocaleString(), ((x.customers / (RAW.length || 1)) * 100).toFixed(1) + '%', '$' + (x.rev / x.customers).toFixed(2), (x.prevSum / x.customers).toFixed(2)]);

    return [
      {
        id: 'q1',
        title: '1. Category Revenue & Avg Rating (JOIN)',
        subtitle: 'Multi-table JOIN across TRANSACTIONS, ITEMS & CATEGORIES',
        desc: 'Joins normalized transaction records with ITEMS and CATEGORIES to rank product categories by total revenue, average order value, and customer rating.',
        sql: `SELECT c.category_name,\n       COUNT(t.transaction_id) AS total_orders,\n       SUM(t.purchase_amount_usd) AS total_revenue,\n       ROUND(AVG(t.purchase_amount_usd), 2) AS avg_purchase,\n       ROUND(AVG(t.review_rating), 2) AS avg_rating\nFROM TRANSACTIONS t\nJOIN ITEMS i ON t.item_id = i.item_id\nJOIN CATEGORIES c ON i.category_id = c.category_id\nGROUP BY c.category_name\nORDER BY total_revenue DESC;`,
        cols: ['category_name', 'total_orders', 'total_revenue', 'avg_purchase', 'avg_rating'],
        rows: q1Rows
      },
      {
        id: 'q2',
        title: '2. Gender-wise Discount Usage Anomaly',
        subtitle: 'JOIN CUSTOMERS & TRANSACTIONS grouped by Gender & Discount',
        desc: 'Verifies the notebook discovery: 1,677 discount transactions belong exclusively to Male shoppers, while Female shoppers recorded 0 discounted purchases.',
        sql: `SELECT cu.gender,\n       t.discount_applied,\n       COUNT(t.transaction_id) AS total_customers,\n       ROUND(AVG(t.purchase_amount_usd), 2) AS avg_spend,\n       SUM(t.purchase_amount_usd) AS total_revenue\nFROM TRANSACTIONS t\nJOIN CUSTOMERS cu ON t.customer_id = cu.customer_id\nGROUP BY cu.gender, t.discount_applied\nORDER BY total_customers DESC;`,
        cols: ['gender', 'discount_applied', 'total_customers', 'avg_spend', 'total_revenue'],
        rows: q2Rows
      },
      {
        id: 'q3',
        title: '3. Seasonal Revenue vs Order Volume',
        subtitle: 'Aggregating TRANSACTIONS by Season',
        desc: 'Compares transaction volume and revenue across all four seasons, showing Spring leads in order count (999) while Fall leads in total revenue ($60,018).',
        sql: `SELECT season,\n       COUNT(transaction_id) AS total_orders,\n       SUM(purchase_amount_usd) AS total_revenue,\n       ROUND(AVG(purchase_amount_usd), 2) AS avg_order_value,\n       ROUND(AVG(review_rating), 2) AS avg_rating\nFROM TRANSACTIONS\nGROUP BY season\nORDER BY total_revenue DESC;`,
        cols: ['season', 'total_orders', 'total_revenue', 'avg_order_value', 'avg_rating'],
        rows: q3Rows
      },
      {
        id: 'q4',
        title: '4. Top 8 States by Total Revenue',
        subtitle: 'Geographic revenue ranking across 50 US states',
        desc: 'Identifies the highest-revenue US states from customer locations, led by Montana ($5,784 across 96 orders) and Illinois ($5,617).',
        sql: `SELECT cu.location AS state,\n       COUNT(t.transaction_id) AS total_orders,\n       SUM(t.purchase_amount_usd) AS total_revenue,\n       ROUND(AVG(t.purchase_amount_usd), 2) AS avg_spend\nFROM TRANSACTIONS t\nJOIN CUSTOMERS cu ON t.customer_id = cu.customer_id\nGROUP BY cu.location\nORDER BY total_revenue DESC\nLIMIT 8;`,
        cols: ['state', 'total_orders', 'total_revenue', 'avg_spend'],
        rows: q4Rows
      },
      {
        id: 'q5',
        title: '5. Payment Method Adoption & Spend',
        subtitle: 'JOIN PAYMENT_METHODS & TRANSACTIONS',
        desc: 'Measures customer adoption and average transaction value across all 6 payment channels, led by Credit Card in volume (696) and Venmo in average spend ($61.24).',
        sql: `SELECT pm.method_name,\n       COUNT(t.transaction_id) AS total_orders,\n       ROUND(AVG(t.purchase_amount_usd), 2) AS avg_purchase,\n       SUM(t.purchase_amount_usd) AS total_revenue\nFROM TRANSACTIONS t\nJOIN PAYMENT_METHODS pm ON t.payment_method_id = pm.payment_method_id\nGROUP BY pm.method_name\nORDER BY total_orders DESC;`,
        cols: ['method_name', 'total_orders', 'avg_purchase', 'total_revenue'],
        rows: q5Rows
      },
      {
        id: 'q6',
        title: '6. Subscription Status & Loyalty Metrics',
        subtitle: 'Evaluating subscriber share, spend & previous purchases',
        desc: 'Compares subscribed (27.0%) vs non-subscribed (73.0%) customers on average spend and historical purchase count.',
        sql: `SELECT cu.subscription_status,\n       COUNT(cu.customer_id) AS customer_count,\n       ROUND(COUNT(*) * 100.0 / 3900, 1) AS share_pct,\n       ROUND(AVG(t.purchase_amount_usd), 2) AS avg_spend,\n       ROUND(AVG(cu.previous_purchases), 2) AS avg_prev_purchases\nFROM CUSTOMERS cu\nJOIN TRANSACTIONS t ON cu.customer_id = t.customer_id\nGROUP BY cu.subscription_status\nORDER BY customer_count DESC;`,
        cols: ['subscription_status', 'customer_count', 'share_pct', 'avg_spend', 'avg_prev_purchases'],
        rows: q6Rows
      }
    ];
  }

  function highlightSql(sql) {
    return sql
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\b(SELECT|FROM|JOIN|ON|GROUP BY|ORDER BY|DESC|ASC|LIMIT|AS|ROUND|COUNT|SUM|AVG)\b/g, '<span class="sql-kw">$1</span>');
  }

  function initSqlConsole() {
    const queries = buildQueries();
    const listEl = document.getElementById('sqlQueryList');
    const titleEl = document.getElementById('sqlTitle');
    const descEl = document.getElementById('sqlDesc');
    const badgeEl = document.getElementById('sqlRowBadge');
    const codeEl = document.getElementById('sqlCode');
    const headEl = document.getElementById('sqlResultHead');
    const bodyEl = document.getElementById('sqlResultBody');
    if (!listEl || !titleEl || !descEl || !badgeEl || !codeEl || !headEl || !bodyEl) return;

    function showQuery(q) {
      document.querySelectorAll('.sql-item-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-qid') === q.id);
      });
      titleEl.textContent = q.title;
      descEl.textContent = q.desc;
      badgeEl.textContent = `${q.rows.length} rows returned`;
      codeEl.innerHTML = highlightSql(q.sql);
      headEl.innerHTML = `<tr>${q.cols.map(c => `<th>${c}</th>`).join('')}</tr>`;
      bodyEl.innerHTML = q.rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('');
    }

    listEl.innerHTML = queries.map(q => `
      <button type="button" class="sql-item-btn" data-qid="${q.id}">
        <strong>${q.title}</strong>
        <small>${q.subtitle}</small>
      </button>
    `).join('');

    listEl.querySelectorAll('.sql-item-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = queries.find(x => x.id === btn.getAttribute('data-qid'));
        if (q) showQuery(q);
      });
    });

    if (queries.length) showQuery(queries[0]);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    ['dbTableSelect', 'dbCategoryFilter', 'dbSeasonFilter'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderSampleTable);
    });
    const searchEl = document.getElementById('dbSearch');
    if (searchEl) searchEl.addEventListener('input', renderSampleTable);
    renderSampleTable();
    initSqlConsole();
  });
})();
