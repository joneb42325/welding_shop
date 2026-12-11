let dayChart = null;
let weekdayChart = null;

const typeLabels = {
  retail: 'Роздріб',
  company: 'ФОП / ТОВ',
  wholesale: 'Опт',
};

function escapeText(v) {
  return String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );
}

async function loadAnalytics(days = 30) {
  const res = await fetch(`/admin/analytics?days=${days}`);
  if (res.status === 401) {
    window.location.href = '/admin/login.html';
    return;
  }
  if (!res.ok) {return;}

  const data = await res.json();

  document.getElementById('kpi-revenue').textContent =
    `${data.kpi.revenue.toLocaleString('uk-UA')} грн`;
  document.getElementById('kpi-profit').textContent =
    `${data.kpi.grossProfit.toLocaleString('uk-UA')} грн`;
  document.getElementById('kpi-margin').textContent = `Маржа: ${data.kpi.marginPct}%`;
  document.getElementById('kpi-orders').textContent = data.kpi.ordersCount;
  document.getElementById('kpi-avg').textContent =
    `${data.kpi.avgCheck.toLocaleString('uk-UA')} грн`;
  const share25 = Number(data.kpi.marginShare25 ?? data.kpi.grossProfit * 0.25);
  const share75 = Number(data.kpi.marginShare75 ?? data.kpi.grossProfit * 0.75);

  document.getElementById('kpi-margin-split').textContent =
    `25%: ${share25.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн · ` +
    `75%: ${share75.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн`;

  renderCharts(data);
  renderTables(data);
}

function renderCharts(data) {
  const dayCtx = document.getElementById('chart-revenue-day').getContext('2d');
  if (dayChart) {dayChart.destroy();}
  dayChart = new Chart(dayCtx, {
    type: 'line',
    data: {
      labels: data.byDay.map((d) => String(d.day).slice(0, 10)),
      datasets: [
        {
          label: 'Виручка (виконані), грн',
          data: data.byDay.map((d) => d.revenue),
          tension: 0.25,
        },
      ],
    },
  });

  const wdCtx = document.getElementById('chart-weekday').getContext('2d');
  if (weekdayChart) {weekdayChart.destroy();}
  weekdayChart = new Chart(wdCtx, {
    type: 'bar',
    data: {
      labels: data.byWeekday.map((w) => w.weekday),
      datasets: [
        {
          label: 'Виконаних замовлень по днях тижня',
          data: data.byWeekday.map((w) => w.orders_count),
        },
      ],
    },
  });
}

function renderTables(data) {
  const topBody = document.querySelector('#analytics-top-products tbody');
  topBody.innerHTML =
    data.topProducts
      .map(
        (p) => `
      <tr>
        <td>${escapeText(p.product_name)}${p.product_manufacturer ? ` (${escapeText(p.product_manufacturer)})` : ''}</td>
        <td style="text-align:center;">${p.total_qty}</td>
        <td style="text-align:right;">${Number(p.revenue).toFixed(0)} грн</td>
        <td style="text-align:right;">${Number(p.profit).toFixed(0)} грн</td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="4">Немає виконаних замовлень за період</td></tr>';

  const typesBody = document.querySelector('#analytics-price-types tbody');
  typesBody.innerHTML =
    data.byPriceType
      .map(
        (t) => `
      <tr>
        <td>${escapeText(typeLabels[t.price_type] || t.price_type)}</td>
        <td style="text-align:center;">${t.orders_count}</td>
        <td style="text-align:right;">${Number(t.items_sum).toFixed(0)} грн</td>
      </tr>
    `
      )
      .join('') || '<tr><td colspan="3">Немає даних</td></tr>';
}

document.querySelectorAll('.period-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.period-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    loadAnalytics(Number(btn.dataset.days));
  });
});

loadAnalytics(30);
