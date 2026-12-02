/* Detail MPP presentation-only enhancements.
   Formula mirrors Summary MPP exactly: (JOIN + MPE) / MPP * 100.
   No source records, imports, database calls, or business functions are changed. */
(function () {
  'use strict';
  const page = document.getElementById('mpp-detail');
  if (!page) return;

  const table = page.querySelector('.mpp-detail-table');
  const body = table && table.querySelector('tbody');
  const filter = page.querySelector('#mppStoreFilter');
  if (!table || !body || !filter) return;

  const num = (cell) => {
    if (!cell) return 0;
    const raw = String(cell.textContent || '').replace(/[^\d,.-]/g, '').replace(',', '.');
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  };
  const pct = (row) => {
    const cells = Array.from(row.children).filter((x) => x.tagName === 'TD');
    // Original data columns: name, MPP, GAP, MPE, Pelamar, Interview 1, Interview 2, JOIN...
    const mpp = num(cells[1]);
    const mpe = num(cells[3]);
    const join = num(cells[7]);
    return mpp > 0 ? ((join + mpe) / mpp) * 100 : 0;
  };
  const pctText = (value) =>
    value.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

  function ensureHeading() {
    const head = table.querySelector('thead tr');
    if (!head) return;
    const first = head.querySelector('th:first-child');
    if (first) first.textContent = 'CABANG';
    if (!head.querySelector('.mpp-fulfillment-heading')) {
      const th = document.createElement('th');
      th.className = 'mpp-fulfillment-heading';
      th.textContent = 'PEMENUHAN';
      head.insertBefore(th, head.children[1] || null);
    }
  }

  function getGroups() {
    const rows = Array.from(body.querySelectorAll(':scope > tr'));
    const total = rows.find((r) => r.classList.contains('mpp-total')) || null;
    const groups = [];
    let current = null;
    rows.forEach((row) => {
      if (row.classList.contains('mpp-total')) return;
      if (row.classList.contains('mpp-branch')) {
        current = { branch: row, rows: [row], pct: pct(row), stores: [] };
        groups.push(current);
      } else if (current) {
        current.rows.push(row);
        if (row.classList.contains('mpp-store')) {
          current.stores.push({ row, name: storeName(row), pct: pct(row) });
        }
      }
    });
    return { total, groups };
  }

  function storeName(row) {
    const cell = row && row.querySelector('td:first-child');
    if (!cell) return '';
    const nameNode = cell.querySelector('.mpp-store-name');
    return String(nameNode ? nameNode.textContent : cell.textContent || '')
      .replace(/KURANG\s+\d+/ig, '').replace(/\s+/g, ' ').trim();
  }

  function sortGroups() {
    const { total, groups } = getGroups();
    const sorted = groups.slice().sort((a, b) => b.pct - a.pct);
    const desired = (total ? [total] : []).concat(...sorted.map((g) => g.rows));
    const current = Array.from(body.children);
    if (desired.length === current.length && desired.every((row, i) => row === current[i])) return;
    const fragment = document.createDocumentFragment();
    desired.forEach((row) => fragment.appendChild(row));
    body.appendChild(fragment);
  }

  function decorateRows() {
    body.querySelectorAll(':scope > tr').forEach((row) => {
      if (row.querySelector('.mpp-fulfillment-cell')) return;
      const cells = Array.from(row.children).filter((x) => x.tagName === 'TD');
      if (!cells.length) return;
      const value = pct(row);
      const width = Math.max(0, Math.min(100, value));
      const tone = value >= 90 ? 'good' : value >= 50 ? 'mid' : 'low';
      const td = document.createElement('td');
      td.className = 'mpp-fulfillment-cell';
      td.innerHTML =
        '<div class="mpp-fulfillment-wrap">' +
          '<span class="mpp-fulfillment-track"><i class="mpp-fulfillment-bar ' + tone + '" style="width:' + width.toFixed(2) + '%"></i></span>' +
          '<strong class="mpp-fulfillment-value">' + pctText(value) + '</strong>' +
        '</div>';
      row.insertBefore(td, cells[1] || null);
    });
  }

  function updateFilterOptions() {
    const previous = filter.value;
    const names = [];
    body.querySelectorAll('tr.mpp-store').forEach((row) => {
      const name = storeName(row);
      if (name && !names.includes(name)) names.push(name);
    });
    filter.innerHTML = '<option value="">Semua Gerai</option>' +
      names.map((name) => '<option value="' + name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '">' +
        name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</option>').join('');
    if (names.includes(previous)) filter.value = previous;
  }

  function applyStoreFilter() {
    const selected = filter.value;
    const { total, groups } = getGroups();
    if (total) total.style.display = '';
    groups.forEach((group) => {
      const matching = selected
        ? group.stores.filter((store) => store.name === selected)
        : group.stores;
      const branchVisible = !selected || matching.length > 0;
      group.branch.style.display = branchVisible ? '' : 'none';

      let activeStore = null;
      group.rows.slice(1).forEach((row) => {
        if (row.classList.contains('mpp-store')) {
          activeStore = row;
          const visible = !selected || storeName(row) === selected;
          row.style.display = visible ? '' : 'none';
        } else if (row.classList.contains('mpp-role')) {
          const visible = (!selected || (activeStore && storeName(activeStore) === selected));
          row.style.display = visible ? '' : 'none';
        }
      });
    });
  }

  let busy = false;
  function refresh() {
    if (busy) return;
    busy = true;
    ensureHeading();
    sortGroups();
    decorateRows();
    updateFilterOptions();

    // On first opening, keep branch detail rows closed.
    // The existing BUKA SEMUA button remains the only way to expand them.
    const allButton = page.querySelector('#mppCollapseAll');
    const isExpanded = allButton && allButton.dataset.open === 'true';
    if (!isExpanded) {
      body.querySelectorAll(':scope > tr.mpp-store, :scope > tr.mpp-role')
        .forEach((row) => row.classList.add('collapsed'));
      if (allButton) {
        allButton.dataset.open = 'false';
        allButton.textContent = '＋ BUKA SEMUA';
      }
    }

    applyStoreFilter();
    busy = false;
  }

  filter.addEventListener('change', applyStoreFilter);
  refresh();
  const observer = new MutationObserver(() => refresh());
  observer.observe(body, { childList: true, subtree: false });
})();
