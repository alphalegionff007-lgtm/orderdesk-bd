const byId = (id) => document.getElementById(id);
const labels = { pending: 'Pending', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered' };
const next = { pending: 'packed', packed: 'shipped', shipped: 'delivered' };
const actions = { pending: 'Mark packed', packed: 'Mark shipped', shipped: 'Mark delivered' };
const currency = new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', maximumFractionDigits: 0 });
let orders = null;
let loading = false;
const busy = new Set();
const narrow = window.matchMedia('(max-width: 640px)');
const scrollRegion = byId('table-wrap');
function syncScrollRegion() {
  if (narrow.matches) scrollRegion.tabIndex = 0;
  else scrollRegion.removeAttribute('tabindex');
}
narrow.addEventListener('change', syncScrollRegion);
syncScrollRegion();

const cloneCell = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function showError(message) {
  byId('notice').hidden = !message;
  byId('error').textContent = message;
}
function render() {
  const focus = document.activeElement?.dataset?.orderId;
  const filter = byId('filter').value;
  const all = orders ?? [];
  const summary = { total: all.length, pending: 0, moving: 0, delivered: 0 };
  for (const { status } of all) {
    if (status === 'pending') summary.pending++;
    if (status === 'packed' || status === 'shipped') summary.moving++;
    if (status === 'delivered') summary.delivered++;
  }
  for (const [name, value] of Object.entries(summary)) byId('m-' + name).textContent = orders ? String(value) : '–';
  const results = all.filter(({ status }) => filter === 'all' || status === filter);
  const rows = byId('order-rows');
  rows.replaceChildren();
  for (const order of results) {
    const row = document.createElement('tr');
    const heading = cloneCell('th');
    heading.scope = 'row';
    heading.append(cloneCell('strong', order.product), cloneCell('small', order.id));
    const status = cloneCell('td');
    const knownStatus = Object.hasOwn(labels, order.status);
    status.append(cloneCell('span', knownStatus ? labels[order.status] : 'Unknown', 'badge' + (knownStatus ? ' status-' + order.status : '')));
    const action = cloneCell('td');
    if (Object.hasOwn(next, order.status)) {
      const button = cloneCell('button', busy.has(order.id) ? 'Updating…' : actions[order.status], 'advance');
      button.type = 'button';
      button.dataset.orderId = order.id;
      button.setAttribute('aria-label', actions[order.status] + ' for ' + order.id);
      button.disabled = busy.has(order.id) || loading;
      button.addEventListener('click', () => advance(order));
      action.append(button);
    } else {
      action.textContent = order.status === 'delivered' ? 'Complete' : 'Unavailable';
    }
    row.append(heading, cloneCell('td', order.city), cloneCell('td', currency.format(order.total), 'amount'), status, action);
    rows.append(row);
  }
  scrollRegion.hidden = !results.length;
  byId('table-hint').hidden = !results.length;
  byId('empty').hidden = results.length > 0;
  byId('empty').textContent = loading ? 'Loading sample orders…' : orders ? 'No sample orders match this status.' : 'No order data is available.';
  byId('count').textContent = orders ? 'Showing ' + results.length + ' of ' + all.length + ' orders' : '';
  if (focus) {
    const replacement = Array.from(rows.querySelectorAll('button')).find((button) => button.dataset.orderId === focus);
    if (replacement && !replacement.disabled) replacement.focus();
    else if (!busy.has(focus)) byId('filter').focus();
  }
}
async function request(path, options) {
  const res = await fetch(path, options);
  if (!res.ok) throw new Error('Request failed (' + res.status + ')');
  return res.json();
}
async function refresh() {
  if (loading || busy.size) return;
  loading = true;
  byId('retry').disabled = true;
  showError('');
  render();
  try {
    const data = await request('/api/orders');
    if (!Array.isArray(data.orders)) throw new Error('Unexpected response');
    orders = data.orders;
    byId('activity').textContent = 'Orders loaded.';
  } catch {
    showError('Could not load the order queue. Refresh to try again.');
  } finally {
    loading = false;
    byId('retry').disabled = false;
    render();
  }
}
async function advance(order) {
  if (busy.has(order.id) || loading || !Object.hasOwn(next, order.status)) return;
  busy.add(order.id);
  showError('');
  render();
  try {
    const data = await request('/api/orders/' + encodeURIComponent(order.id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next[order.status] }),
    });
    if (data.order?.id !== order.id) throw new Error('Unexpected response');
    orders = orders.map((current) => current.id === order.id ? data.order : current);
    byId('activity').textContent = order.id + ' is now ' + labels[data.order.status] + '.';
  } catch {
    showError('Could not update order ' + order.id + '. Refresh to check its current status.');
  } finally {
    busy.delete(order.id);
    const restoreFocus = document.activeElement === document.body;
    render();
    if (restoreFocus) {
      const replacement = Array.from(byId('order-rows').querySelectorAll('button')).find((button) => button.dataset.orderId === order.id);
      if (replacement && !replacement.disabled) replacement.focus();
      else byId('filter').focus();
    }
  }
}
byId('filter').addEventListener('change', render);
byId('retry').addEventListener('click', refresh);
refresh();
