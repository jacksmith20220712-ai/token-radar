// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, the live-token set, the model's
// method, and a detail view for every protocol. No network: every byte it
// shows is in data.js. Detail views are hash-routed (#/protocol/<slug>),
// so each one has an address the screenshots can open directly.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;

  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, watchlistOnly: false, sort: 'implied', dir: -1, tab: 'board', selected: null };
  var rowsBySlug = {};
  DATA.rows.forEach(function (r) { rowsBySlug[r.slug] = r; });

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return (Math.round(n * 10000) / 10000).toFixed(2) + 'x'; }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (k === 'hidden') { if (attrs[k]) node.hidden = true; }
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var extra = Math.max(0, Math.min((row.chains || []).length - 1, model.breadth_max_chains));
    var breadth = 1 + extra * model.breadth_per_chain;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity * breadth));
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.minTvl > 0 && r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function renderMeta() {
    var meta = document.getElementById('top-meta');
    meta.textContent = '';
    meta.appendChild(el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })));
    meta.appendChild(el('span', null, 'Model ', el('b', { text: DATA.model_version })));
    meta.appendChild(el('span', null, 'Rows ', el('b', { text: String(DATA.board_size) })));
    document.getElementById('hero-lede').textContent =
      'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) +
      'M of TVL and no token on record. This board ranks all ' + DATA.board_size +
      ' launch candidates — the ' + DATA.watchlist_size + ' watchlist protocols plus ' + DATA.early_size +
      ' more below the floor — by implied value, and gives each one a farm plan. Implied value is a model, not a promise.';
    document.getElementById('foot-source').textContent = 'Source: ' + DATA.source + '.';
    var stats = document.getElementById('stats');
    stats.textContent = '';
    stats.appendChild(el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug on the list' })));
    stats.appendChild(el('div', { class: 'stat' }, el('span', { text: 'Launch candidates ranked' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' found below the floor' })));
    stats.appendChild(el('div', { class: 'stat' }, el('span', { text: 'Total implied value' }), el('b', { text: fmtUsd(DATA.total_implied_usd) }), el('small', { text: 'sum of the whole board' })));
    stats.appendChild(el('div', { class: 'stat' }, el('span', { text: 'Live tokens set aside' }), el('b', { text: String(DATA.live_size) }), el('small', { text: 'already trading, market cap shown' })));
  }

  function fillSelects() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var catSel = document.getElementById('category');
    catSel.appendChild(el('option', { value: 'all', text: 'All categories' }));
    cats.forEach(function (c) { catSel.appendChild(el('option', { value: c, text: c })); });
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var chainSel = document.getElementById('chain');
    chainSel.appendChild(el('option', { value: 'all', text: 'All chains' }));
    chains.forEach(function (c) { chainSel.appendChild(el('option', { value: c, text: c })); });
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function renderBoard() {
    var view = document.getElementById('view-board');
    view.textContent = '';
    var list = sortedRows(filteredRows());
    document.getElementById('count').textContent = list.length + ' of ' + DATA.board_size + ' rows';
    if (list.length === 0) {
      view.appendChild(el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or TVL floor to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { clearFilters(); } })
      )));
      return;
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', null, el('span', { class: 'rank-num', text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'one chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, r.watchlist ? el('span', { class: 'badge', text: 'Watchlist' }) : el('span', { class: 'badge live', text: 'Early' }))
      );
      tbody.appendChild(tr);
    });
    view.appendChild(el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Launch candidates, strongest implied value first. Select a row for its model breakdown and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'List' })
          )),
          tbody
        )
      )
    ));
  }

  function renderLive() {
    var view = document.getElementById('view-live');
    view.textContent = '';
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'one chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_tvl === null ? 'n/a' : r.mcap_tvl.toFixed(2) + 'x' })
      ));
    });
    view.appendChild(el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Already trading: the market has priced these, so their market cap is a fact, not a model. Their median mcap/TVL is what the board prices launches at.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }),
            el('th', { scope: 'col', text: 'TVL' }),
            el('th', { scope: 'col', text: '7d' }),
            el('th', { scope: 'col', text: 'Market cap' }),
            el('th', { scope: 'col', text: 'Mcap / TVL' })
          )),
          tbody
        )
      )
    ));
  }

  function renderModel() {
    var view = document.getElementById('view-model');
    view.textContent = '';
    var m = DATA.model;
    view.appendChild(el('div', { class: 'panel model-doc' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', null, 'Every row is scored by one function of the snapshot figures. ', el('b', { text: 'No protocol name is special-cased, and no row is hand-picked.' })),
      el('div', { class: 'formula', text:
        'implied = round( tvl_usd x ' + m.base_multiple + ' x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ')' +
        ' x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ')' +
        ' x (1 + 0.05 x min(chains - 1, ' + m.breadth_max_chains + ')) )' }),
      el('ul', null,
        el('li', null, el('b', { text: 'Base multiple 0.20. ' }), 'The median market-cap-to-TVL ratio of the 129 live protocols in this snapshot that report both (median 0.205, used as 0.20). A launch is priced the way the market already prices live protocols.'),
        el('li', null, el('b', { text: 'Growth. ' }), 'Seven-day TVL change, clamped to -50%..+100% so one spike cannot carry a row; each point of growth moves the value by 0.4%.'),
        el('li', null, el('b', { text: 'Maturity. ' }), 'Age is the time since the protocol was first listed — the best record of how long it has run with no token on record. A protocol listed 3 years ago scores 1.00x; a new one scores 0.70x. An unlisted age uses 365 days.'),
        el('li', null, el('b', { text: 'Breadth. ' }), 'Each extra chain adds 5%, up to four, because a launch on several chains reaches more users than one on a single chain.'),
        el('li', null, el('b', { text: 'Who ranks. ' }), 'A protocol ranks when it records no token and is not a wrapped, staked or bridged product of a token that already trades: the watchlist rule, applied to the whole snapshot. Exchanges, bridges, liquid-staking products and versioned pools are out.'),
        el('li', null, el('b', { text: 'What it is not. ' }), 'The model does not predict whether or when a token launches, and it never uses a name, a rumour or anything outside the snapshot.')
      ),
      el('p', { text: 'Farm plans are derived the same way: the protocol\'s category, chains, TVL and age decide the action, the capital, the hold and every cost and time. Each step states what it costs and how long it takes.' })
    ));
  }

  function comparables(row) {
    var same = DATA.live.filter(function (l) { return l.category === row.category; }).slice(0, 4);
    var col = el('div', { class: 'detail-col' },
      el('h3', { text: 'Live comparables in ' + (row.category || 'this category') }),
      same.length === 0
        ? el('p', { class: 'note', text: 'No live-token protocol in this category is in the snapshot\'s top 24 by market cap, so there is nothing to compare against here.' })
        : el('div', { class: 'comps' }, same.map(function (l) {
          return el('div', null, el('span', { text: l.name }), el('b', { text: 'mcap/TVL ' + (l.mcap_tvl === null ? 'n/a' : l.mcap_tvl.toFixed(2) + 'x') }));
        })),
      el('p', { class: 'note', text: 'The board prices every launch at 0.20x TVL, the median of all 129 live protocols that report both figures. A category whose live names trade above that median is a category the market already pays up for.' })
    );
    return col;
  }

  function renderDetail() {
    var view = document.getElementById('view-detail');
    view.textContent = '';
    var row = rowsBySlug[state.selected];
    if (!row) { view.hidden = true; return; }
    view.hidden = false;
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var recomputed = impliedOf(row, m);
    var base = Math.round(row.tvl_usd * m.base_multiple);
    var head = el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' · on the watchlist' : ' · found below the floor') }),
        el('h2', { text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' · ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'one chain') + ' · TVL ' + fmtUsd(row.tvl_usd) })
      ),
      el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { closeDetail(); } })
    );
    var modelCol = el('div', { class: 'detail-col' },
      el('h3', { text: 'Implied value — the working' }),
      el('div', { class: 'kv' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Base at 0.20x TVL' }), el('b', { text: fmtUsd(base) })),
        el('div', null, el('span', { text: 'Seven-day growth (clamped)' }), el('b', { text: fmtPct(growth) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: fmtMult(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Age with no token on record' }), el('b', { text: fmtAge(row.age_days) + (row.age_days === null ? ' (assumed 365d)' : '') })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: fmtMult(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Chains (' + (row.chains || []).length + ')' }), el('b', { text: fmtMult(row.breadth_multiplier) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'note', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board — the data would be stale.') + ' This is an estimate, not a price, and not a prediction of a launch.' })
    );
    var farmCol = el('div', { class: 'detail-col' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      })),
      el('p', { class: 'note', text: 'Steps, capital and hold follow from this protocol\'s own record — category, chains, TVL and age — not from its name. Never pay anyone to claim for you, and never connect a wallet to a link that is not the protocol\'s own site.' })
    );
    var grid = el('div', { class: 'detail-grid' }, modelCol, farmCol);
    var compRow = el('div', { class: 'detail-grid' }, comparables(row),
      el('div', { class: 'detail-col' },
        el('h3', { text: 'What would move this rank' }),
        el('p', { class: 'note', text: 'TVL growth is the fastest lever: a +20% week lifts the growth multiplier by 0.08x. A second chain adds 0.05x. Time alone adds at most 0.30x over three years. A token appearing on its record would take it off this board entirely.' })
      ));
    view.appendChild(el('div', { class: 'panel detail' }, head, grid, compRow));
    // A hash-routed detail opens scrolled to itself, so its address shows the detail, not the board.
    view.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  function setTab(tab) {
    state.tab = tab;
    document.getElementById('tab-board').setAttribute('aria-pressed', tab === 'board' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', tab === 'live' ? 'true' : 'false');
    document.getElementById('tab-model').setAttribute('aria-pressed', tab === 'model' ? 'true' : 'false');
    document.getElementById('view-live').hidden = tab !== 'live';
    document.getElementById('view-model').hidden = tab !== 'model';
    document.getElementById('view-board').hidden = tab !== 'board';
    if (tab === 'live') { document.getElementById('count').textContent = DATA.live_size + ' live-token protocols'; renderLive(); }
    if (tab === 'model') { document.getElementById('count').textContent = 'model ' + DATA.model_version; renderModel(); }
    if (tab === 'board') renderBoard();
  }

  function openDetail(slug) {
    if (!rowsBySlug[slug]) return;
    state.selected = slug;
    window.location.hash = '#/protocol/' + slug;
    renderDetail();
    renderBoard();
    document.getElementById('view-detail').scrollIntoView({ behavior: 'auto', block: 'start' });
  }
  function closeDetail() {
    state.selected = null;
    window.location.hash = '#/board';
    document.getElementById('view-detail').hidden = true;
    renderBoard();
  }

  function clearFilters() {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; state.watchlistOnly = false;
    document.getElementById('q').value = '';
    document.getElementById('category').value = 'all';
    document.getElementById('chain').value = 'all';
    document.getElementById('min-tvl').value = '0';
    document.getElementById('watchlist-only').checked = false;
    render();
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#\/?/, '');
    if (hash.indexOf('protocol/') === 0) {
      var slug = decodeURIComponent(hash.slice('protocol/'.length));
      if (rowsBySlug[slug]) { state.selected = slug; state.tab = 'board'; return; }
    }
    if (hash === 'live') state.tab = 'live';
    else if (hash === 'model') state.tab = 'model';
    else state.tab = 'board';
  }

  function render() {
    renderMeta();
    setTab(state.tab);
    renderDetail();
  }

  function bind() {
    fillSelects();
    document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
    document.getElementById('category').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
    document.getElementById('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
    document.getElementById('min-tvl').addEventListener('change', function (e) { state.minTvl = Number(e.target.value); renderBoard(); });
    document.getElementById('watchlist-only').addEventListener('change', function (e) { state.watchlistOnly = e.target.checked; renderBoard(); });
    document.getElementById('sort').addEventListener('change', function (e) {
      state.sort = e.target.value;
      state.dir = state.sort === 'name' ? 1 : -1;
      renderBoard();
    });
    document.getElementById('tab-board').addEventListener('click', function () { setTab('board'); });
    document.getElementById('tab-live').addEventListener('click', function () { setTab('live'); });
    document.getElementById('tab-model').addEventListener('click', function () { setTab('model'); });
    window.addEventListener('hashchange', function () { readHash(); render(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected) closeDetail(); });
  }

  readHash();
  bind();
  render();
})();
