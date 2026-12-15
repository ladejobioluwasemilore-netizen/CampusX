/* CampusX Backend & Supabase Auth Bridge (preserves existing UI 100%) */
(function () {
  const SUPABASE_URL = 'https://curwpzacuhdxdptgucxz.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_4IcOLLY-g3v9tYdIZlMdvQ_5OLnqnkx';
  const API_BASE = /^(localhost|127\.0\.0\.1)$/i.test(location.hostname)
    ? 'http://localhost:4000'
    : 'https://campusx-99l2.onrender.com';
  const WS_BASE = API_BASE.replace(/^http/, 'ws') + '/ws/markets';
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'implicit' }
  }) : null;

  let welcomeTriggeredForSession = false;
  let recoveryPending = window.location.hash.includes('type=recovery');
  let wsSocket = null;

  function openForgotPasswordCard() {
    if (typeof modal !== 'function') return;
    modal(`
      <div class="eyebrow">ACCOUNT RECOVERY</div>
      <h2>Reset your password</h2>
      <p>Enter your registered email address. We will send a confirmation link to your inbox—you must click the link before setting a new password and signing in.</p>
      <form id="cxForgotForm" class="form-grid" style="margin-top:16px">
        <div class="field full">
          <label>Email address</label>
          <input type="email" name="email" required autocomplete="email" placeholder="name@example.com">
        </div>
        <div class="field full">
          <button class="btn" type="submit">Send reset link</button>
        </div>
      </form>
      <div id="cxForgotStatus" style="margin-top:12px"></div>
    `, 'money-flow-modal');

    const form = document.getElementById('cxForgotForm');
    if (form) {
      form.onsubmit = async function (ev) {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        const email = String(d.email || '').trim();
        const statusEl = document.getElementById('cxForgotStatus');
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (btn) btn.disabled = false;
        if (error) {
          showMsg(error.message);
          if (statusEl) statusEl.innerHTML = `<p class="money-security-note" style="color:#ff6b6b">${error.message}</p>`;
        } else {
          if (statusEl) {
            statusEl.innerHTML = `<div class="money-security-note"><strong>Check your email</strong><p style="margin:6px 0 0">A confirmation link has been sent to <b>${email}</b>. Open the link in your email to set and confirm your new password before signing in.</p></div>`;
          }
          showMsg('Password reset link sent to ' + email);
        }
      };
    }
  }

  function openSetNewPasswordCard() {
    if (typeof modal !== 'function') return;
    recoveryPending = true;
    modal(`
      <div class="eyebrow">EMAIL VERIFIED · SET NEW PASSWORD</div>
      <h2>Create a new password</h2>
      <p>Your reset link is confirmed. Enter and confirm your new password below before continuing to CampusX.</p>
      <form id="cxRecoveryResetForm" class="form-grid" style="margin-top:16px">
        <div class="field full">
          <label>New password</label>
          <input type="password" name="newPassword" required minlength="8" autocomplete="new-password" placeholder="Minimum 8 characters">
        </div>
        <div class="field full">
          <label>Confirm new password</label>
          <input type="password" name="confirmPassword" required minlength="8" autocomplete="new-password" placeholder="Re-enter your new password">
        </div>
        <div class="field full">
          <button class="btn" type="submit">Update password &amp; continue</button>
        </div>
      </form>
    `, 'money-flow-modal');

    const form = document.getElementById('cxRecoveryResetForm');
    if (form) {
      form.onsubmit = async function (ev) {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        const pw = String(d.newPassword || '');
        const cpw = String(d.confirmPassword || '');
        if (pw.length < 8) {
          showMsg('Password must be at least 8 characters.');
          return;
        }
        if (pw !== cpw) {
          showMsg('Passwords do not match. Please confirm your new password.');
          return;
        }
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        const { error } = await sb.auth.updateUser({ password: pw });
        if (btn) btn.disabled = false;
        if (error) {
          showMsg(error.message);
          return;
        }
        recoveryPending = false;
        if (typeof closeModal === 'function') closeModal();
        history.replaceState(null, '', window.location.pathname);
        showMsg('Password updated! Signing you in...');
        const { data } = await sb.auth.getSession();
        if (data?.session) {
          welcomeTriggeredForSession = false;
          await syncSessionToApp(data.session, true);
        }
      };
    }
  }

  function showMsg(text) {
    if (typeof window.toast === 'function') window.toast(text);
    else alert(text);
  }

  async function getToken() {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data?.session?.access_token || null;
  }

  async function apiCall(path, options, token) {
    const controller = new AbortController();
    const timeoutMs = (options && options.timeoutMs) || 45000;
    const timer = setTimeout(() => {
      try { controller.abort(new Error('Request timed out')); } catch { controller.abort(); }
    }, timeoutMs);
    const headers = Object.assign({ 'Content-Type': 'application/json' }, (options && options.headers) || {});
    if (token) headers['Authorization'] = 'Bearer ' + token;
    try {
      const res = await fetch(API_BASE + path, Object.assign({}, options || {}, { headers, signal: controller.signal }));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || ('Request failed (' + res.status + ')'));
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    } catch (err) {
      if (err && (err.name === 'AbortError' || String(err.message || '').toLowerCase().includes('aborted'))) {
        const timeoutErr = new Error('Server took too long to respond. Please try again.');
        timeoutErr.name = 'AbortError';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  function showImmediateWelcome(sbUser) {
    if (!sbUser || welcomeTriggeredForSession) return;
    welcomeTriggeredForSession = true;
    const email = (sbUser.email || '').toLowerCase();
    const fullName = sbUser.user_metadata?.full_name || sbUser.user_metadata?.name || email.split('@')[0] || 'CampusX Member';
    const username = sbUser.user_metadata?.username || email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_');

    if (typeof currentUser !== 'undefined' && !currentUser) {
      currentUser = {
        id: sbUser.id,
        name: fullName,
        username,
        email,
        adminRole: '',
        creatorAccess: false,
        adminAccess: false,
        active: true,
        accountStatus: 'active',
        createdAt: sbUser.created_at || new Date().toISOString()
      };
    }
    if (typeof state !== 'undefined') {
      state.page = 'welcome';
      if (typeof render === 'function') render();
      clearTimeout(state.welcomeTimer);
      state.welcomeTimer = setTimeout(() => {
        if (typeof continueFromWelcome === 'function') continueFromWelcome();
      }, 2700);
    }
  }

  function mapBackendMarket(m) {
    const rawSettle = Number(m.settlement_value_kobo || 10000);
    const settlementNgn = (rawSettle <= 100 ? 10000 : rawSettle) / 100;
    const outcomes = (m.outcomes || []).map(o => {
      const prob = Number(o.price ?? o.probability ?? 0.5);
      return {
        id: o.id,
        name: o.label || o.code,
        code: o.code,
        probability: Math.max(1, Math.min(99, Math.round(prob * 100))),
        price: Math.max(0.5, Number((prob * settlementNgn).toFixed(2)))
      };
    });
    const statusMap = {
      OPEN: 'Open',
      SUSPENDED: 'Paused',
      CLOSED: 'Closed',
      PENDING_RESOLUTION: 'Review',
      RESOLVED: 'Resolved',
      CANCELLED: 'Voided'
    };
    const catName = (m.category_slug || 'Campus').replace(/-/g, ' ');
    const category = catName.charAt(0).toUpperCase() + catName.slice(1);
    const firstPrice = outcomes[0]?.price ?? 50;
    const histArr = Array.isArray(m.history) && m.history.length
      ? m.history.map(p => Math.max(1, Math.min(99, Math.round(Number(p) * 100))))
      : [firstPrice];
    if (histArr[histArr.length - 1] !== firstPrice) histArr.push(firstPrice);
    return {
      id: m.id,
      title: m.title,
      category: category === 'Campus life' ? 'Campus' : category,
      college: (m.metadata && m.metadata.college) || 'Campus-wide',
      description: m.description || '',
      rules: m.resolution_criteria || '',
      source: m.resolution_source || '',
      closeDate: String(m.closes_at || '').slice(0, 10),
      status: statusMap[m.status] || 'Open',
      electionMarket: m.market_type === 'ELECTION' || m.category_slug === 'elections',
      outcomes: outcomes.length ? outcomes : [{ name: 'YES', price: 50 }, { name: 'NO', price: 50 }],
      history: histArr.slice(-48),
      volume: Number(m.total_volume_kobo || 0) / 100,
      resolvedAt: m.resolved_at || m.settled_at || m.proposed_at || null,
      resolution: m.resolution_action === 'CANCEL_VOID' || m.status === 'CANCELLED'
        ? 'VOIDED'
        : (m.winning_outcome_label || m.winning_outcome_code || outcomes.find(o => o.isWinner)?.name || null),
      resultRef: m.official_source_url || m.resolution_source || '',
      resolutionNote: m.evidence_notes || '',
      resolutionStatus: m.resolution_status || null,
      backendSynced: true
    };
  }

  let lastMarketsSig = '';
  async function syncMarketsFromBackend() {
    const firstSync = !lastMarketsSig;
    if (firstSync) window.__cxSyncingMarkets = true;
    try {
      const res = await apiCall('/api/markets', { method: 'GET' });
      const list = Array.isArray(res?.markets) ? res.markets : [];
      if (typeof markets === 'undefined') return;
      const mapped = list.map(mapBackendMarket);
      const nextSig = JSON.stringify(mapped.map(m => [m.id, m.title, m.description, m.rules, m.source, m.category, m.college, m.closeDate, m.status, m.resolution, m.resolvedAt, m.volume, m.outcomes.map(o => [o.name, o.price])]));
      if (nextSig === lastMarketsSig) return;
      lastMarketsSig = nextSig;

      // Authoritative sync: PostgreSQL markets are the single source of truth across all accounts
      const prevStruct = markets.map(m => `${m.id}:${m.status}:${m.title}:${m.description}:${m.category}:${m.college}:${m.closeDate}:${m.resolution}`).join('|');
      const prevById = new Map(markets.map(m => [m.id, m]));
      markets.length = 0;
      mapped.forEach(bm => {
        const prev = prevById.get(bm.id);
        const serverPricesKey = bm.outcomes.map(o => `${o.name}:${o.price}`).join(',');
        if (prev && prev._serverPricesKey === serverPricesKey && Array.isArray(prev.outcomes) && prev.outcomes.every(o => Boolean(o.id))) {
          bm.outcomes = prev.outcomes;
          bm.history = prev.history;
          bm.outcomeHistory = prev.outcomeHistory;
          bm.referencePrices = prev.referencePrices;
          bm.lastMove = prev.lastMove;
        }
        bm._serverPricesKey = serverPricesKey;
        markets.push(bm);
      });
      const nextStruct = markets.map(m => `${m.id}:${m.status}:${m.title}:${m.description}:${m.category}:${m.college}:${m.closeDate}:${m.resolution}`).join('|');
      if (typeof persist === 'function') persist();

      // Never wipe DOM while user is typing in an input/textarea/select or inside welcome/auth
      const activeTag = document.activeElement?.tagName;
      const isEditing = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      const detailModalOpen = Boolean(document.querySelector('#modalHost .market-detail-modal'));
      const otherModalOpen = Boolean(document.querySelector('#modalHost .modal-backdrop')) && !detailModalOpen;
      if (detailModalOpen && typeof refreshMarketDetail === 'function' && typeof state !== 'undefined' && state.selectedMarket) {
        refreshMarketDetail(state.selectedMarket);
      }
      if (!isEditing && !otherModalOpen && typeof state !== 'undefined' && !['welcome', 'login', 'register'].includes(state.page)) {
        if ((prevStruct !== nextStruct || state.page === 'landing') && typeof render === 'function') {
          const scrollY = window.scrollY;
          render();
          window.scrollTo(0, scrollY);
        } else {
          if (typeof refreshMarketCardsLive === 'function') refreshMarketCardsLive();
          if (typeof refreshOverviewMarketChart === 'function') refreshOverviewMarketChart();
          if (typeof refreshSlipLive === 'function') refreshSlipLive();
        }
      }
    } catch {
      // keep existing markets if offline
    } finally {
      if (window.__cxSyncingMarkets) {
        window.__cxSyncingMarkets = false;
        if (document.querySelector('.cx-skeleton-card') && typeof render === 'function') render();
      }
      const syncPill = document.querySelector('#cxSyncPill span');
      if (syncPill) syncPill.textContent = 'Synced ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }

  function safeRenderIfIdle(allowOnAdmin = false) {
    const activeTag = document.activeElement?.tagName;
    const isEditing = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    const modalOpen = Boolean(document.querySelector('#modalHost .modal-backdrop'));
    if (!isEditing && !modalOpen && typeof render === 'function' && typeof state !== 'undefined' && !['welcome', 'login', 'register'].includes(state.page)) {
      if (state.page === 'admin' && !allowOnAdmin) return;
      const scrollY = window.scrollY;
      render();
      if (state.page === 'admin') injectWithdrawalSettingsCard();
      window.scrollTo(0, scrollY);
    }
  }

  let lastWalletSig = '';
  let walletRetryTimer = null;
  async function syncWalletFromBackend(tokenArg, force) {
    try {
      const token = tokenArg || (await getToken());
      if (!token || typeof currentUser === 'undefined' || !currentUser || typeof wallet === 'undefined') return;
      const w = await apiCall('/api/wallet', { method: 'GET' }, token);
      if (!w?.wallet) return;
      const baseBal = Number(w.wallet.available_kobo || 0) / 100;
      const refPts = Number(w.wallet.referral_points_kobo || 0) / 100;
      const localBal = Number(wallet[currentUser.id]?.balance);
      const ledgerSig = Array.isArray(w.ledger) ? w.ledger.map(l => `${l.id}:${l.balance_after_kobo}`).join(',') : '';
      const nextSig = `${currentUser.id}|${w.wallet.available_kobo}|${w.wallet.reserved_kobo}|${w.wallet.test_credit_kobo}|${w.wallet.referral_points_kobo || 0}|${ledgerSig}`;
      if (!force && nextSig === lastWalletSig && localBal === baseBal) return;
      lastWalletSig = nextSig;

      wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, {
        balance: baseBal,
        referralPoints: refPts,
        testCreditApplied: true,
        nonWithdrawableTestCredit: 0
      });

      if (Array.isArray(w.ledger) && typeof transactions !== 'undefined') {
        const typeLabelMap = {
          TRADE_DEBIT: 'Market share purchase',
          TRADE_CREDIT: 'Market share sale',
          DEPOSIT: 'Deposit',
          WITHDRAWAL: 'Withdrawal',
          WITHDRAWAL_RESERVE: 'Withdrawal',
          WITHDRAWAL_RELEASE: 'Withdrawal refund',
          SETTLEMENT_CREDIT: 'Market settlement payout',
          REFUND_CREDIT: 'Market void refund',
          SANDBOX_FAUCET: 'Sandbox credit'
        };
        w.ledger.forEach(l => {
          const meta = (l.metadata && typeof l.metadata === 'object') ? l.metadata : {};
          const amt = Number(l.amount_kobo || 0) / 100;
          const feeAmt = meta.feeKobo ? Number(meta.feeKobo) / 100 : 0;
          const grossAmt = meta.grossKobo ? Number(meta.grossKobo) / 100 : amt;
          const isDebit = String(l.direction || '').toUpperCase() === 'DEBIT';
          const entry = {
            id: l.id,
            userId: currentUser.id,
            userName: currentUser.name,
            userEmail: currentUser.email,
            type: typeLabelMap[l.entry_type] || String(l.entry_type || 'LEDGER').replace(/_/g, ' '),
            direction: l.direction,
            amount: amt,
            grossAmount: grossAmt,
            fee: feeAmt,
            amountDebited: isDebit ? amt : 0,
            amountCredited: isDebit ? 0 : amt,
            totalDebit: isDebit ? amt : undefined,
            netAmount: isDebit ? undefined : amt,
            balanceAfter: Number(l.balance_after_kobo || 0) / 100,
            status: 'Completed',
            method: meta.bankName ? `${meta.bankName}${meta.accountNumber ? ' · ' + meta.accountNumber : ''}` : (isDebit ? 'Wallet debit' : 'Wallet credit'),
            bank: meta.bankName || '',
            accountNumber: meta.accountNumber || '',
            accountName: meta.accountName || '',
            reference: l.reference || l.id,
            date: l.created_at,
            createdAt: l.created_at
          };
          const idx = transactions.findIndex(t => t.id === l.id);
          if (idx >= 0) transactions[idx] = Object.assign({}, transactions[idx], entry);
          else transactions.unshift(entry);
        });
      }
      if (typeof persist === 'function') persist();
      if (typeof state !== 'undefined' && ['welcome', 'login', 'register'].includes(state.page)) {
        lastWalletSig = '';
      }
      safeRenderIfIdle();
      if (typeof window.maybeShowSettledResultCards === 'function') {
        setTimeout(() => window.maybeShowSettledResultCards(), 250);
      }
    } catch {
      if (!walletRetryTimer) {
        walletRetryTimer = setTimeout(() => {
          walletRetryTimer = null;
          syncWalletFromBackend(null, true);
        }, 2500);
      }
    }
  }

  let lastPortfolioSig = '';
  async function syncPortfolioFromBackend(tokenArg, force) {
    try {
      const token = tokenArg || (await getToken());
      if (!token || typeof currentUser === 'undefined' || !currentUser || typeof positions === 'undefined') return;
      const pRes = await apiCall('/api/portfolio', { method: 'GET' }, token);
      if (!Array.isArray(pRes?.positions)) return;
      const nextSig = JSON.stringify(pRes.positions.map(p => [p.id, p.shares, p.total_cost_kobo, p.cashout_kobo, p.market_status, p.position_status, p.is_winner, p.ticket_group]));
      if (!force && nextSig === lastPortfolioSig) return;
      lastPortfolioSig = nextSig;

      for (let i = positions.length - 1; i >= 0; i--) {
        const pos = positions[i];
        if (pos.userId !== currentUser.id) continue;
        const hasUuidMarket = (Array.isArray(pos.marketIds) && pos.marketIds.some(id => UUID_RE.test(id || ''))) ||
          (Array.isArray(pos.selections) && pos.selections.some(s => UUID_RE.test(s?.marketId || '')));
        if (pos.__backendSelf || hasUuidMarket) positions.splice(i, 1);
      }
      const grouped = new Map();
      pRes.positions.forEach(bp => {
        const mStat = String(bp.market_status || '').toUpperCase();
        const pStat = String(bp.position_status || '').toUpperCase();
        const mappedStatus =
          mStat === 'CANCELLED' || mStat === 'VOIDED' || pStat === 'REFUNDED' || pStat === 'VOIDED'
            ? 'Voided'
            : mStat === 'SUSPENDED' || mStat === 'PAUSED'
              ? 'Paused'
              : mStat === 'RESOLVED' || mStat === 'SETTLED' || pStat === 'SETTLED' || pStat === 'WON' || pStat === 'LOST'
                ? (pStat === 'WON' || bp.is_winner ? 'Won' : 'Lost')
                : pStat === 'CLOSED'
                  ? 'Closed'
                  : 'Open';
        const selStatus = ['Won', 'Lost', 'Voided'].includes(mappedStatus) ? mappedStatus : undefined;
        const selObj = {
          marketId: bp.market_id,
          marketTitle: bp.market_title,
          outcomeId: bp.outcome_id,
          outcomeCode: bp.outcome_code,
          selection: bp.outcome_label,
          shares: Number(bp.shares || 0),
          price: Math.round(Number(bp.avg_entry_price || 0.5) * 100),
          cost: Number(bp.total_cost_kobo || 0) / 100,
          cashoutValue: bp.cashout_kobo != null ? Number(bp.cashout_kobo) / 100 : null,
          priceImpactBps: Number(bp.price_impact_bps || 0),
          roiPct: Number(bp.roi_pct || 0),
          potentialPayout: Number(bp.potential_settlement_kobo || 0) / 100,
          settled: ['Won', 'Lost', 'Voided'].includes(mappedStatus),
          ...(selStatus ? { status: selStatus } : {})
        };
        const groupKey = bp.ticket_group ? `grp:${bp.ticket_group}` : bp.id;
        if (!grouped.has(groupKey)) {
          grouped.set(groupKey, {
            id: bp.ticket_group || bp.id,
            __backendSelf: true,
            __backendIds: [bp.id],
            userId: currentUser.id,
            marketTitle: bp.market_title || 'Market position',
            marketIds: [bp.market_id],
            selection: bp.outcome_label || 'Outcome',
            selections: [selObj],
            stake: Number(bp.total_cost_kobo || 0) / 100,
            potentialReturn: Number(bp.potential_settlement_kobo || 0) / 100,
            shares: Number(bp.shares || 0),
            status: mappedStatus,
            date: bp.created_at || new Date().toISOString()
          });
        } else {
          const entry = grouped.get(groupKey);
          entry.__backendIds.push(bp.id);
          entry.marketIds.push(bp.market_id);
          entry.selections.push(selObj);
          entry.marketTitle = entry.selections.map(s => s.marketTitle).join(' + ');
          entry.selection = entry.selections.map(s => s.selection).join(' / ');
          entry.stake += Number(bp.total_cost_kobo || 0) / 100;
          entry.potentialReturn += Number(bp.potential_settlement_kobo || 0) / 100;
          entry.shares += Number(bp.shares || 0);
          const sts = entry.selections.map(s => s.status || 'Open');
          entry.status = sts.includes('Lost')
            ? 'Lost'
            : sts.every(x => x === 'Voided')
              ? 'Voided'
              : sts.every(x => x === 'Won' || x === 'Voided')
                ? 'Won'
                : sts.includes('Paused')
                  ? 'Paused'
                  : 'Open';
        }
      });
      Array.from(grouped.values()).reverse().forEach(mapped => {
        const idx = positions.findIndex(x => x.id === mapped.id);
        if (idx >= 0) positions[idx] = Object.assign({}, positions[idx], mapped);
        else positions.unshift(mapped);
      });
      if (typeof persist === 'function') persist();
      if (typeof state !== 'undefined' && ['welcome', 'login', 'register'].includes(state.page)) {
        lastWalletSig = '';
      }
      safeRenderIfIdle();
      if (typeof window.maybeShowSettledResultCards === 'function') {
        setTimeout(() => window.maybeShowSettledResultCards(), 250);
      }
    } catch {
      if (!walletRetryTimer) {
        walletRetryTimer = setTimeout(() => {
          walletRetryTimer = null;
          syncWalletFromBackend(null, true);
        }, 2500);
      }
    }
  }

  let lastMeSig = '';
  async function syncCurrentUserFromBackend(tokenArg) {
    try {
      const token = tokenArg || (await getToken());
      if (!token || typeof currentUser === 'undefined' || !currentUser) return;
      const res = await apiCall('/api/auth/me', { method: 'GET' }, token);
      const me = res?.user;
      if (!me) return;
      const isSuper = Boolean(me.isSuperAdmin);
      const isAdm = Boolean(me.isAdmin || isSuper);
      const rawStatus = (me.status || 'ACTIVE').toUpperCase();
      const nextSig = `${me.id}|${rawStatus}|${isSuper}|${isAdm}|${(me.roles || []).join(',')}|${me.full_name || ''}|${me.phone || ''}|${me.campus || ''}|${me.department || ''}`;
      if (nextSig === lastMeSig) return;
      lastMeSig = nextSig;
      const prevAdm = Boolean(currentUser.adminAccess);
      const prevSuper = Boolean(currentUser.creatorAccess);
      currentUser.name = me.full_name || currentUser.name;
      currentUser.phone = me.phone ?? currentUser.phone ?? '';
      currentUser.college = me.campus ?? currentUser.college ?? '';
      currentUser.campus = me.campus ?? currentUser.campus ?? '';
      currentUser.department = me.department ?? currentUser.department ?? '';
      currentUser.adminRole = isSuper ? 'Super Admin' : (isAdm ? (me.roles?.[0] || 'Admin') : '');
      currentUser.creatorAccess = isSuper;
      currentUser.adminAccess = isAdm;
      currentUser.active = rawStatus === 'ACTIVE' || rawStatus === 'RESTRICTED';
      currentUser.accountStatus = rawStatus === 'SUSPENDED' ? 'suspended' : rawStatus === 'CLOSED' ? 'permanently_disabled' : rawStatus === 'RESTRICTED' ? 'deactivated' : 'active';
      currentUser.restricted = rawStatus === 'RESTRICTED';
      if (typeof persist === 'function') persist();
      if (isAdm !== prevAdm || isSuper !== prevSuper) {
        if (!isAdm && typeof state !== 'undefined' && state.page === 'admin') {
          state.page = 'overview';
        }
        if (isAdm) {
          syncAdminUsersFromBackend(token);
          if (isSuper) syncCreatorWalletFromBackend(token, true);
        }
        if (typeof render === 'function' && typeof state !== 'undefined' && !['welcome', 'login', 'register'].includes(state.page)) {
          render();
        }
        if (!prevAdm && isAdm) {
          showMsg('Administrator access has been granted to your account.');
        }
      } else {
        safeRenderIfIdle();
      if (typeof window.maybeShowSettledResultCards === 'function') {
        setTimeout(() => window.maybeShowSettledResultCards(), 250);
      }
      }
    } catch (err) {
      if (err?.status === 403 && sb) {
        await sb.auth.signOut();
        if (typeof currentUser !== 'undefined') currentUser = null;
        if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
        if (typeof state !== 'undefined') state.page = 'login';
        if (typeof render === 'function') render();
        showMsg(err.message || 'This account is suspended or closed.');
      }
    }
  }

  let lastUserSupportSig = '';
  async function syncUserSupportFromBackend(tokenArg) {
    try {
      const token = tokenArg || (await getToken());
      if (!token || typeof currentUser === 'undefined' || !currentUser || typeof disputes === 'undefined') return;
      const [supRes, dspRes] = await Promise.all([
        apiCall('/api/support', { method: 'GET' }, token).catch(() => null),
        apiCall('/api/disputes', { method: 'GET' }, token).catch(() => null)
      ]);
      const tickets = Array.isArray(supRes?.tickets) ? supRes.tickets : [];
      const userDisputes = Array.isArray(dspRes?.disputes) ? dspRes.disputes : [];
      const nextSig = JSON.stringify([tickets.map(t => [t.id, t.status]), userDisputes.map(d => [d.id, d.status])]);
      if (nextSig === lastUserSupportSig) return;
      lastUserSupportSig = nextSig;

      tickets.forEach(t => {
        const entry = {
          id: t.id,
          __backendSelf: true,
          userId: currentUser.id,
          userName: currentUser.name,
          type: t.subject || 'Support ticket',
          reference: t.category || 'GENERAL',
          detail: t.message || '',
          status: t.status === 'OPEN' ? 'Open' : t.status === 'IN_PROGRESS' ? 'Under review' : t.status === 'RESOLVED' ? 'Resolved' : t.status,
          adminNote: t.admin_reply || '',
          createdAt: t.created_at
        };
        const idx = disputes.findIndex(x => x.id === t.id);
        if (idx >= 0) disputes[idx] = Object.assign({}, disputes[idx], entry);
        else disputes.unshift(entry);
      });
      userDisputes.forEach(d => {
        const entry = {
          id: d.id,
          __backendSelf: true,
          userId: currentUser.id,
          userName: currentUser.name,
          type: 'Market report',
          reference: d.market_title || d.market_id,
          detail: d.reason || '',
          status: d.status === 'OPEN' ? 'Open' : d.status === 'UNDER_REVIEW' ? 'Under review' : d.status === 'RESOLVED' ? 'Resolved' : d.status,
          adminNote: d.resolution_notes || '',
          createdAt: d.created_at
        };
        const idx = disputes.findIndex(x => x.id === d.id);
        if (idx >= 0) disputes[idx] = Object.assign({}, disputes[idx], entry);
        else disputes.unshift(entry);
      });
      if (typeof persist === 'function') persist();
      if (typeof state !== 'undefined' && state.page === 'support') safeRenderIfIdle();
    } catch {}
  }

  let lastLeaderboardSig = '';
  async function syncLeaderboardFromBackend() {
    try {
      const res = await apiCall('/api/community/leaderboard', { method: 'GET' });
      if (!Array.isArray(res?.leaderboard)) return;
      const nextSig = JSON.stringify(res.leaderboard.map(r => [r.id, r.trades_count, r.won, r.settled, r.hit_rate]));
      if (nextSig === lastLeaderboardSig) return;
      lastLeaderboardSig = nextSig;
      window.__cxTopReferrers = Array.isArray(res.topReferrers) ? res.topReferrers : [];
      window.__cxLeaderboard = res.leaderboard.map(r => ({
        id: r.id,
        name: r.name || r.username || 'Member',
        username: r.username || 'member',
        trades: Number(r.trades_count || 0),
        positions: Number(r.positions_count || 0),
        won: Number(r.won || 0),
        settled: Number(r.settled || 0),
        hitRate: Number(r.hit_rate || 0)
      }));
      if (typeof state !== 'undefined' && state.page === 'leaderboard') safeRenderIfIdle();
    } catch {}
  }

  let lastAdminActivitySig = '';
  async function syncAdminActivityFromBackend(tokenArg, force) {
    try {
      const token = tokenArg || (await getToken());
      if (!token) return;
      const data = await apiCall('/api/admin/activity', { method: 'GET' }, token);
      if (!data) return;
      const nextSig = JSON.stringify([
        data.summary?.total_volume_kobo,
        data.summary?.total_orders,
        data.summary?.unique_participants,
        data.summary?.pending_deposits,
        data.summary?.pending_withdrawals,
        (data.trades || []).slice(0, 10).map(t => t.id),
        (data.ledger || []).slice(0, 10).map(l => l.id),
        (data.deposits || []).slice(0, 15).map(d => [d.id, d.status]),
        (data.withdrawals || []).slice(0, 15).map(w => [w.id, w.status]),
        (data.auditEvents || []).slice(0, 10).map(a => a.id),
        (data.disputes || []).slice(0, 10).map(d => [d.id, d.status]),
        (data.suggestions || []).slice(0, 10).map(s => [s.id, s.status]),
        (data.supportTickets || []).slice(0, 10).map(t => [t.id, t.status])
      ]);
      if (!force && nextSig === lastAdminActivitySig) return;
      lastAdminActivitySig = nextSig;

      if (typeof window !== 'undefined') {
        window.__cxAdminSuggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
        window.__cxAdminSupportTickets = Array.isArray(data.supportTickets) ? data.supportTickets : [];
      }

      if (typeof window !== 'undefined' && data.summary) {
        window.__cxAdminPerf = {
          totalVolumeNgn: Number(data.summary.total_volume_kobo || 0) / 100,
          totalOrders: Number(data.summary.total_orders || 0),
          uniqueParticipants: Number(data.summary.unique_participants || 0),
          pendingDeposits: Number(data.summary.pending_deposits || 0),
          pendingWithdrawals: Number(data.summary.pending_withdrawals || 0)
        };
      }

      if (typeof activityLog !== 'undefined') {
        for (let i = activityLog.length - 1; i >= 0; i--) {
          if (activityLog[i].__backendAdmin) activityLog.splice(i, 1);
        }
        const merged = [];
        (data.trades || []).forEach(t => {
          merged.push({
            __backendAdmin: true,
            userId: t.user_id,
            name: t.user_name || t.user_email || 'Member',
            type: `${t.side === 'SELL' ? 'Sold' : 'Bought'} ${Number(t.shares || 0)} ${t.outcome_label || ''} shares`,
            detail: `${t.market_title || 'Market'} · ₦${(Number(t.net_kobo || 0) / 100).toLocaleString('en-NG')}`,
            date: t.created_at
          });
        });
        (data.ledger || []).forEach(l => {
          merged.push({
            __backendAdmin: true,
            userId: l.user_id,
            name: l.user_name || l.user_email || 'Member',
            type: String(l.entry_type || 'LEDGER').replace(/_/g, ' '),
            detail: `${l.direction} ₦${(Number(l.amount_kobo || 0) / 100).toLocaleString('en-NG')} · Bal ₦${(Number(l.balance_after_kobo || 0) / 100).toLocaleString('en-NG')}`,
            date: l.created_at
          });
        });
        (data.auditEvents || []).forEach(a => {
          merged.push({
            __backendAdmin: true,
            userId: a.actor_id,
            name: a.actor_name || a.actor_email || 'Admin',
            type: String(a.action || 'EVENT').replace(/_/g, ' '),
            detail: `${a.entity_type || 'SYSTEM'} · ${a.entity_id || ''}`,
            date: a.created_at
          });
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        merged.slice(0, 250).forEach(item => activityLog.push(item));
        activityLog.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      }

      if (typeof window !== 'undefined') {
        window.__cxAdminTradeCount = Array.isArray(data.trades) ? data.trades.length : 0;
      }

      if (typeof transactions !== 'undefined') {
        for (let i = transactions.length - 1; i >= 0; i--) {
          if (transactions[i].__backendAdmin) transactions.splice(i, 1);
        }
        const txMerged = [];
        (data.trades || []).forEach(t => {
          txMerged.push({
            id: 'TRD-' + String(t.id).slice(0, 8).toUpperCase(),
            rawId: t.id,
            txKind: 'trade',
            __backendAdmin: true,
            userId: t.user_id,
            userName: t.user_name || t.user_email,
            userEmail: t.user_email,
            type: (t.side === 'SELL' ? 'Sell' : 'Buy') + ' · ' + (t.outcome_label || 'Share'),
            method: `${t.market_title || 'Market'} (${Number(t.shares || 0)} shares)`,
            amount: Number(t.net_kobo || t.gross_kobo || 0) / 100,
            status: 'Completed',
            createdAt: t.created_at
          });
        });
        (data.deposits || []).forEach(d => {
          const dStat = String(d.status || 'PENDING').toUpperCase();
          txMerged.push({
            id: d.reference || String(d.id).slice(0, 8).toUpperCase(),
            rawId: d.id,
            txKind: 'deposit',
            reference: d.reference,
            __backendAdmin: true,
            userId: d.user_id,
            userName: d.user_name || d.user_email,
            userEmail: d.user_email,
            type: 'Deposit',
            method: String(d.provider || 'PAYSTACK').toUpperCase(),
            amount: Number(d.amount_kobo || 0) / 100,
            status: dStat === 'COMPLETED' ? 'Completed' : (dStat === 'FAILED' ? 'Failed' : 'Pending'),
            createdAt: d.created_at
          });
        });
        (data.withdrawals || []).forEach(w => {
          const wStat = String(w.status || 'PENDING').toUpperCase();
          const mappedWdStatus = wStat === 'COMPLETED'
            ? 'Completed'
            : wStat === 'APPROVED'
              ? 'Approved'
              : (wStat === 'REJECTED' || wStat === 'FAILED')
                ? 'Rejected'
                : 'Pending';
          txMerged.push({
            id: w.id,
            rawId: w.id,
            txKind: 'withdrawal',
            reference: w.reference || ('WD-' + String(w.id).slice(0, 8).toUpperCase()),
            bankTransferReference: w.bank_transfer_reference || '',
            __backendAdmin: true,
            userId: w.user_id,
            userName: w.user_name || w.user_email,
            userEmail: w.user_email,
            type: 'Withdrawal',
            method: `${w.bank_name || 'Bank'}${w.account_number ? ' · ' + w.account_number : ''}`,
            bank: w.bank_name || '',
            accountNumber: w.account_number || '',
            accountName: w.account_name || '',
            amount: Number(w.amount_kobo || 0) / 100,
            fee: Number(w.fee_kobo || 0) / 100,
            totalDebit: Number(w.amount_kobo || 0) / 100,
            netAmount: Number(w.net_kobo || w.amount_kobo || 0) / 100,
            status: mappedWdStatus,
            rejectionReason: w.rejection_reason || '',
            createdAt: w.created_at
          });
        });
        (data.ledger || []).forEach(l => {
          if (l.entry_type === 'TRADE_DEBIT' || l.entry_type === 'TRADE_CREDIT') return;
          txMerged.push({
            id: 'LDG-' + String(l.id).slice(0, 8).toUpperCase(),
            rawId: l.id,
            txKind: 'ledger',
            __backendAdmin: true,
            userId: l.user_id,
            userName: l.user_name || l.user_email,
            userEmail: l.user_email,
            type: String(l.entry_type || 'LEDGER').replace(/_/g, ' '),
            method: `${l.direction} · ${l.reference || 'Wallet'}`,
            amount: Number(l.amount_kobo || 0) / 100,
            status: 'Completed',
            createdAt: l.created_at
          });
        });
        const seenTxKeys = new Set();
        txMerged.forEach(entry => {
          const canon = `${entry.txKind || ''}:${entry.rawId || entry.reference || entry.id}`;
          if (seenTxKeys.has(canon)) return;
          seenTxKeys.add(canon);
          const dupIdx = transactions.findIndex(x =>
            x.id === entry.id ||
            (entry.rawId && (x.rawId === entry.rawId || x.id === entry.rawId)) ||
            (entry.reference && x.reference && x.reference === entry.reference && x.type === entry.type)
          );
          if (dupIdx >= 0) {
            transactions[dupIdx] = entry;
          } else {
            transactions.push(entry);
          }
        });
        transactions.sort((a, b) => new Date(b.createdAt || b.date || 0).getTime() - new Date(a.createdAt || a.date || 0).getTime());
      }

      if (Array.isArray(data.positions) && typeof positions !== 'undefined') {
        for (let i = positions.length - 1; i >= 0; i--) {
          if (positions[i].__backendAdmin) positions.splice(i, 1);
        }
        data.positions.forEach(p => {
          const shares = Number(p.shares || 0);
          const costNgn = Number(p.total_cost_kobo || 0) / 100;
          const mappedPos = {
            id: p.id,
            __backendAdmin: true,
            userId: p.user_id,
            marketId: p.market_id,
            marketTitle: p.market_title,
            stake: costNgn,
            potentialReturn: shares * 100,
            status: p.market_status === 'RESOLVED' ? 'Settled' : (p.market_status === 'CANCELLED' ? 'Voided' : 'Open'),
            date: p.updated_at || new Date().toISOString(),
            selections: [{
              marketId: p.market_id,
              marketTitle: p.market_title,
              selection: p.outcome_label,
              shares,
              cost: costNgn,
              potentialPayout: shares * 100
            }]
          };
          const existingIdx = positions.findIndex(x => x.id === p.id);
          if (existingIdx >= 0) positions[existingIdx] = Object.assign({}, positions[existingIdx], mappedPos);
          else positions.push(mappedPos);
        });
      }

      if (Array.isArray(data.disputes) && typeof disputes !== 'undefined') {
        for (let i = disputes.length - 1; i >= 0; i--) {
          if (disputes[i].__backendAdmin) disputes.splice(i, 1);
        }
        data.disputes.forEach(d => {
          if (!disputes.some(x => x.id === d.id)) {
            disputes.push({
              id: d.id,
              __backendAdmin: true,
              userId: d.user_id,
              userName: d.user_name || 'Member',
              type: 'Market report',
              reference: d.market_title || d.market_id,
              detail: d.reason,
              status: d.status === 'OPEN' ? 'Open' : d.status,
              adminNote: d.resolution_notes || '',
              createdAt: d.created_at
            });
          }
        });
      }

      if (typeof persist === 'function') persist();
      if (typeof state !== 'undefined' && state.page === 'admin') {
        const nextActSig = JSON.stringify([
          (data.withdrawals || []).map(w => [w.id, w.status]),
          (data.deposits || []).slice(0, 20).map(d => [d.id, d.status]),
          (data.disputes || []).length,
          (data.suggestions || []).length,
          (data.auditEvents || []).slice(0, 5).map(a => a.id)
        ]);
        if (force || nextActSig !== window.__lastAdminActSig) {
          window.__lastAdminActSig = nextActSig;
          safeRenderIfIdle(true);
        }
      }
    } catch {}
  }

  let lastCreatorWalletSig = '';
  async function syncCreatorWalletFromBackend(tokenArg, force) {
    try {
      const isSup = typeof isSuperAdmin === 'function' ? isSuperAdmin() : currentUser?.adminRole === 'Super Admin';
      if (!isSup) return;
      const token = tokenArg || (await getToken());
      if (!token) return;
      const res = await apiCall('/api/admin/creator-wallet', { method: 'GET' }, token);
      if (!res?.wallet) return;
      const sig = JSON.stringify([res.wallet.availableKobo, res.wallet.totalIncomeKobo, (res.ledger || []).slice(0, 5).map(l => l.id)]);
      if (!force && sig === lastCreatorWalletSig) return;
      lastCreatorWalletSig = sig;
      window.__cxCreatorWallet = res;
      if (typeof state !== 'undefined' && state.page === 'admin') safeRenderIfIdle(true);
    } catch {}
  }

  let lastAdminUsersSig = '';
  async function syncAdminUsersFromBackend(token) {
    try {
      const t = token || (await getToken());
      if (!t) return;
      const res = await apiCall('/api/admin/users', { method: 'GET' }, t);
      if (Array.isArray(res?.users) && typeof users !== 'undefined') {
        const nextSig = JSON.stringify(res.users.map(u => [u.id, u.status, u.admin_roles]));
        const synced = res.users.map(u => {
          const roles = Array.isArray(u.admin_roles) ? u.admin_roles : [];
          const uSuper = roles.includes('SUPER_ADMIN') || roles.includes('CEO');
          const uAdm = roles.length > 0;
          const st = (u.status || 'ACTIVE').toUpperCase();
          return {
            id: u.id,
            name: u.full_name || u.email,
            username: u.username || (u.email || '').split('@')[0],
            email: (u.email || '').toLowerCase(),
            department: u.department || '',
            adminRole: uSuper ? 'Super Admin' : (uAdm ? roles[0] : ''),
            creatorAccess: uSuper,
            adminAccess: uAdm,
            tradeCount: Number(u.trade_count || 0),
            tradedAmount: Number(u.traded_kobo || 0) / 100,
            active: st === 'ACTIVE' || st === 'RESTRICTED',
            accountStatus: st === 'SUSPENDED' ? 'suspended' : st === 'CLOSED' ? 'permanently_disabled' : st === 'RESTRICTED' ? 'deactivated' : 'active',
            createdAt: u.created_at,
            lastLoginAt: u.last_login_at || null
          };
        });
        users.length = 0;
        synced.forEach(entry => users.push(entry));
        res.users.forEach(u => {
          if (typeof wallet !== 'undefined') {
            wallet[u.id] = Object.assign({}, wallet[u.id] || {}, {
              balance: Number(u.available_kobo || 0) / 100
            });
          }
        });
        if (nextSig !== lastAdminUsersSig) {
          lastAdminUsersSig = nextSig;
          if (typeof persist === 'function') persist();
          safeRenderIfIdle(true);
        }
      }

      // Sync withdrawal queue, approval mode, analytics, payment config, reconciliation, and all-users activity for admins
      const [wdRes, wdSet, anRes, payCfg, reconRes, freezeRes] = await Promise.all([
        apiCall('/api/admin/withdrawals', { method: 'GET' }, t).catch(() => null),
        apiCall('/api/admin/withdrawal-settings', { method: 'GET' }, t).catch(() => null),
        apiCall('/api/analytics/summary', { method: 'GET' }, t).catch(() => null),
        apiCall('/api/admin/payment-settings', { method: 'GET' }, t).catch(() => null),
        apiCall('/api/admin/reconciliation', { method: 'GET' }, t).catch(() => null),
        apiCall('/api/admin/withdrawal-freeze', { method: 'GET' }, t).catch(() => null),
        syncAdminActivityFromBackend(t)
      ]);
      if (wdSet && typeof window !== 'undefined') {
        window.__cxWithdrawalMode = wdSet.mode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO';
      }
      if (freezeRes && typeof window !== 'undefined') {
        window.__cxWithdrawalFreeze = freezeRes;
      }
      if (reconRes && typeof window !== 'undefined') {
        window.__cxAdminReconciliation = reconRes;
      }
      if (anRes && typeof window !== 'undefined') {
        window.__cxAdminAnalytics = {
          totalFeesNgn: Number(anRes.totalFeesKobo || 0) / 100,
          depositsNgn: Number(anRes.depositsKobo || 0) / 100,
          withdrawalsNgn: Number(anRes.withdrawalsKobo || 0) / 100
        };
      }
      if (payCfg?.bankName && typeof paymentConfig !== 'undefined') {
        Object.assign(paymentConfig, payCfg);
      }
      if (Array.isArray(wdRes?.withdrawals) && typeof transactions !== 'undefined') {
        wdRes.withdrawals.forEach(w => {
          const wStat = String(w.status || '').toUpperCase();
          const mappedStatus = wStat === 'COMPLETED' ? 'Completed' : wStat === 'APPROVED' ? 'Approved' : (wStat === 'REJECTED' || wStat === 'FAILED') ? 'Rejected' : 'Pending';
          const entry = {
            id: w.id,
            userId: w.user_id,
            userName: w.user_name || w.user_email,
            userEmail: w.user_email,
            type: 'Withdrawal',
            amount: Number(w.net_kobo || w.amount_kobo || 0) / 100,
            requestedAmount: Number(w.amount_kobo || 0) / 100,
            fee: Number(w.fee_kobo || 0) / 100,
            totalDebit: Number(w.amount_kobo || 0) / 100,
            status: mappedStatus,
            bankTransferReference: w.bank_transfer_reference || '',
            method: w.bank_name || 'Bank payout',
            bank: w.bank_name,
            accountNumber: w.account_number,
            recipientName: w.account_name,
            rejectionReason: w.rejection_reason || '',
            adminNotes: w.admin_notes || '',
            accountVerificationStatus: 'Verified',
            reference: w.reference,
            date: w.created_at,
            createdAt: w.created_at
          };
          const i = transactions.findIndex(x => x.id === entry.id || (x.reference && x.reference === entry.reference));
          if (i >= 0) transactions[i] = Object.assign({}, transactions[i], entry);
          else transactions.unshift(entry);
        });
        const nextWdSig = JSON.stringify(wdRes.withdrawals.map(w => [w.id, w.status, w.updated_at || w.created_at]));
        if (nextWdSig !== window.__lastAdminWdSig) {
          window.__lastAdminWdSig = nextWdSig;
          if (typeof persist === 'function') persist();
          safeRenderIfIdle(true);
        }
      }
      if (wdSet) {
        window.__cxWithdrawalSettings = wdSet;
        injectWithdrawalSettingsCard();
      }
    } catch {}
  }

  function injectWithdrawalSettingsCard() {
    if (typeof state === 'undefined' || state.page !== 'admin') return;
    const host = document.querySelector('.cx-admin-hero') || document.querySelector('.page-heading');
    if (!host) return;
    let box = document.getElementById('cxWithdrawalModeCard');
    if (box && box.dataset.sig === 'MANUAL_ONLY') return;
    if (!box) {
      box = document.createElement('section');
      box.id = 'cxWithdrawalModeCard';
      box.className = 'panel';
      box.style.marginBottom = '16px';
      host.insertAdjacentElement('afterend', box);
    }
    box.dataset.sig = 'MANUAL_ONLY';
    box.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <div class="eyebrow">PAYOUT GOVERNANCE</div>
          <strong style="font-size:15px">Withdrawal Mode: Semi-Automatic Manual Bank Transfer</strong>
          <div style="font-size:12px;color:var(--muted);margin-top:2px">
            1. User requests &amp; funds reserve → 2. Admin approves → 3. Transfer from business bank → 4. Enter bank ref &amp; confirm payment.
          </div>
        </div>
        <span class="pill" style="background:rgba(16,185,129,.14);color:#10b981;font-weight:700">Manual Bank Settlement Active</span>
      </div>
    `;
  }
  window.__cxInjectWithdrawalCard = injectWithdrawalSettingsCard;

  let lastNotifSig = '';
  async function syncNotificationsFromBackend(tokenArg) {
    try {
      const token = tokenArg || (await getToken());
      if (!token || typeof currentUser === 'undefined' || !currentUser || typeof notifications === 'undefined') return;
      const nt = await apiCall('/api/community/notifications', { method: 'GET' }, token);
      if (!Array.isArray(nt?.notifications)) return;
      const nextSig = JSON.stringify(nt.notifications.map(n => [n.id, n.is_read]));
      if (nextSig === lastNotifSig) return;
      const hadPrev = lastNotifSig !== '';
      const prevIds = new Set(notifications.map(x => x.id));
      lastNotifSig = nextSig;

      nt.notifications.forEach(n => {
        const idx = notifications.findIndex(x => x.id === n.id);
        const mapped = {
          id: n.id,
          userIds: [currentUser.id],
          title: n.title,
          message: n.message,
          type: String(n.type || 'announcement').toLowerCase(),
          priority: String(n.type || '').toUpperCase() === 'URGENT' ? 'urgent' : 'normal',
          sender: 'CampusX Admin',
          createdAt: n.created_at,
          readBy: n.is_read ? [currentUser.id] : []
        };
        if (idx >= 0) notifications[idx] = mapped;
        else {
          notifications.unshift(mapped);
          const titleLow = String(n.title || '').toLowerCase();
          const isWdSubmitNotif = titleLow.includes('withdrawal request submitted') || (String(n.type || '').toUpperCase() === 'WITHDRAWAL' && titleLow.includes('submitted'));
          if (hadPrev && !prevIds.has(n.id) && !n.is_read && !isWdSubmitNotif) {
            showMsg(n.title + ': ' + n.message);
          }
        }
      });
      if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.notifications, notifications);
      if (typeof renderNotificationBadge === 'function') renderNotificationBadge();
      if (typeof render === 'function' && typeof state !== 'undefined' && state.page === 'notifications') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          const scrollY = window.scrollY;
          render();
          window.scrollTo(0, scrollY);
        }
      }
    } catch {}
  }

  function connectLiveWs() {
    if (wsSocket && wsSocket.readyState <= 1) return;
    try {
      wsSocket = new WebSocket(WS_BASE);
      wsSocket.onmessage = function (evt) {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'MARKET_UPDATE' && msg.marketId && Array.isArray(msg.prices) && typeof markets !== 'undefined') {
            const m = markets.find(x => x.id === msg.marketId);
            if (m) {
              msg.prices.forEach(p => {
                const o = (m.outcomes || []).find(x => x.id === p.outcomeId || x.code === p.code);
                if (o) o.price = Math.max(1, Math.min(99, Math.round(Number(p.price) * 100)));
              });
              m.referencePrices = (m.outcomes || []).map(o => o.price);
              m.volume = Number(msg.totalVolumeKobo || 0) / 100;
              m.history = (m.history || []).concat(m.outcomes[0]?.price ?? 50).slice(-48);
              if (typeof persist === 'function') persist();
              if (typeof refreshMarketCardsLive === 'function') refreshMarketCardsLive();
              if (typeof refreshOverviewMarketChart === 'function') refreshOverviewMarketChart();
              if (typeof refreshSlipLive === 'function') refreshSlipLive();
              if (typeof state !== 'undefined' && state.selectedMarket === m.id && typeof refreshMarketDetail === 'function') {
                refreshMarketDetail(m.id);
              }
            } else {
              syncMarketsFromBackend();
      syncLeaderboardFromBackend();
            }
          } else if (msg.type === 'MARKETS_SYNC') {
            const ev = msg.eventType;
            if (ev === 'NOTIFICATION_PUSHED') {
              syncNotificationsFromBackend();
            } else if (ev === 'WALLET_UPDATED' || ev === 'WITHDRAWAL_UPDATED') {
              syncWalletFromBackend();
              syncNotificationsFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) {
                syncAdminUsersFromBackend();
                syncAdminActivityFromBackend(null, true);
                if (typeof isSuperAdmin === 'function' ? isSuperAdmin() : currentUser?.adminRole === 'Super Admin') {
                  syncCreatorWalletFromBackend(null, true);
                }
              }
            } else if (ev === 'USER_STATUS_UPDATED' || ev === 'ROLE_UPDATED') {
              syncCurrentUserFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminUsersFromBackend();
            } else if (ev === 'USER_ACTIVITY') {
              syncLeaderboardFromBackend();
              syncUserSupportFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) {
                syncAdminUsersFromBackend();
                if (typeof isSuperAdmin === 'function' ? isSuperAdmin() : currentUser?.adminRole === 'Super Admin') {
                  syncCreatorWalletFromBackend(null, true);
                }
              }
            } else if (ev === 'MARKET_SETTLED' || ev === 'MARKET_EDITED' || ev === 'MARKET_CREATED' || ev === 'MARKET_DELETED') {
              if (ev === 'MARKET_SETTLED' && (typeof isSuperAdmin === 'function' ? isSuperAdmin() : currentUser?.adminRole === 'Super Admin')) {
                syncCreatorWalletFromBackend(null, true);
              }
              lastMarketsSig = '';
              syncMarketsFromBackend();
              syncLeaderboardFromBackend();
              syncWalletFromBackend(null, true);
              syncPortfolioFromBackend(null, true);
              syncNotificationsFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminUsersFromBackend();
            } else if (ev === 'WITHDRAWAL_SETTINGS_UPDATED') {
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminUsersFromBackend();
            } else if (ev === 'SUGGESTION_UPDATED') {
              syncNotificationsFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminUsersFromBackend();
            } else if (ev === 'EVENT_UPDATED' || ev === 'COMMUNITY_POST') {
              Promise.all([
                apiCall('/api/community/events', { method: 'GET' }).catch(() => null),
                apiCall('/api/community/posts', { method: 'GET' }).catch(() => null)
              ]).then(([evRes, cpRes]) => {
                if (Array.isArray(evRes?.events) && typeof campusEvents !== 'undefined') {
                  campusEvents.length = 0;
                  evRes.events.forEach(e => campusEvents.push({
                    id: e.id, title: e.title, category: e.category, college: e.college,
                    date: String(e.event_date || '').slice(0, 10), description: e.description || ''
                  }));
                }
                if (evRes?.electionConfig?.electionAt && typeof electionConfig !== 'undefined') {
                  electionConfig.electionAt = evRes.electionConfig.electionAt;
                }
                if (Array.isArray(cpRes?.posts) && typeof communityPosts !== 'undefined') {
                  cpRes.posts.forEach(p => {
                    if (!communityPosts.some(x => x.id === p.id)) {
                      communityPosts.unshift({
                        id: p.id, userId: p.user_id, userName: p.author_name || 'CampusX Member',
                        marketId: p.market_id, marketTitle: p.market_title, eventTitle: p.event_title,
                        body: p.body, images: p.images || [], hidden: p.hidden, createdAt: p.created_at
                      });
                    }
                  });
                }
                if (typeof persist === 'function') persist();
                safeRenderIfIdle();
      if (typeof window.maybeShowSettledResultCards === 'function') {
        setTimeout(() => window.maybeShowSettledResultCards(), 250);
      }
              });
            } else {
              syncMarketsFromBackend();
      syncLeaderboardFromBackend();
              if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminActivityFromBackend();
            }
          }
        } catch {}
      };
      wsSocket.onopen = function () {
        syncMarketsFromBackend();
      syncLeaderboardFromBackend();
        syncNotificationsFromBackend();
        syncWalletFromBackend();
        syncCurrentUserFromBackend();
        if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) syncAdminUsersFromBackend();
      };
      wsSocket.onclose = function () {
        setTimeout(connectLiveWs, 3000);
      };
    } catch {}
  }

  let lastSyncedSessionToken = '';
  let sessionSyncInFlight = false;
  async function syncSessionToApp(session, enterWorkspace) {
    if (!session || !session.access_token || !session.user) return;
    if (sessionSyncInFlight || (session.access_token === lastSyncedSessionToken && typeof currentUser !== 'undefined' && currentUser)) return;
    sessionSyncInFlight = true;
    lastSyncedSessionToken = session.access_token;
    try {
      return await _syncSessionToAppInner(session, enterWorkspace);
    } finally {
      sessionSyncInFlight = false;
    }
  }
  async function _syncSessionToAppInner(session, enterWorkspace) {
    if (!session || !session.access_token || !session.user) return;
    if (enterWorkspace) showImmediateWelcome(session.user);

    const token = session.access_token;
    const sbUser = session.user;
    let me = null;

    try {
      const res = await apiCall('/api/auth/me', { method: 'GET' }, token);
      me = res.user;
      apiCall('/api/auth/sessions/touch', { method: 'POST', body: '{}' }, token).catch(() => {});
    } catch (err) {
      if (err.status === 403) {
        await sb.auth.signOut();
        if (typeof currentUser !== 'undefined') currentUser = null;
        if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
        if (typeof state !== 'undefined') state.page = 'login';
        if (typeof render === 'function') render();
        showMsg(err.message || 'This account is suspended or closed.');
        return;
      }
      console.warn('Backend /api/auth/me fallback:', err.message);
    }

    const email = (me?.email || sbUser.email || '').toLowerCase();
    const fullName = me?.full_name || sbUser.user_metadata?.full_name || sbUser.user_metadata?.name || email.split('@')[0] || 'CampusX Member';
    const username = me?.username || sbUser.user_metadata?.username || email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_');
    const isSuper = Boolean(me?.isSuperAdmin);
    const isAdm = Boolean(me?.isAdmin || isSuper);
    const rawStatus = (me?.status || 'ACTIVE').toUpperCase();

    const mappedUser = {
      id: me?.id || sbUser.id,
      name: fullName,
      username,
      email,
      phone: me?.phone || '',
      department: me?.department || '',
      college: me?.campus || '',
      campus: me?.campus || 'FUNAAB',
      adminRole: isSuper ? 'Super Admin' : (isAdm ? (me?.roles?.[0] || 'Admin') : ''),
      creatorAccess: isSuper,
      adminAccess: isAdm,
      active: rawStatus === 'ACTIVE' || rawStatus === 'RESTRICTED',
      accountStatus: rawStatus === 'SUSPENDED' ? 'suspended' : rawStatus === 'CLOSED' ? 'permanently_disabled' : rawStatus === 'RESTRICTED' ? 'deactivated' : 'active',
      restricted: rawStatus === 'RESTRICTED',
      createdAt: me?.created_at || sbUser.created_at || new Date().toISOString()
    };

    try {
      if (typeof users !== 'undefined' && Array.isArray(users)) {
        const idx = users.findIndex(u => u.id === mappedUser.id || (u.email && u.email.toLowerCase() === email));
        if (idx >= 0) users[idx] = Object.assign({}, users[idx], mappedUser);
        else users.push(mappedUser);
      }
      if (typeof currentUser !== 'undefined') currentUser = mappedUser;
      if (typeof wallet !== 'undefined') wallet[mappedUser.id] = wallet[mappedUser.id] || { balance: 0 };

      // Apply persisted settings from database to user account (keep mobile light-first unless user explicitly chose light/dark)
      if (me?.display_preferences?.theme && typeof setThemePreference === 'function') {
        const dbTheme = me.display_preferences.theme;
        const isMob = typeof isMobileViewport === 'function' ? isMobileViewport() : window.innerWidth <= 980;
        const allowDbTheme = dbTheme === 'light' || dbTheme === 'dark' || (dbTheme === 'system' && !isMob);
        if (allowDbTheme && ['system', 'light', 'dark'].includes(dbTheme) && typeof state !== 'undefined' && state.themePreference !== dbTheme) {
          state.themePreference = dbTheme;
          if (typeof write === 'function' && typeof THEME_PREFERENCE_KEY !== 'undefined') write(THEME_PREFERENCE_KEY, dbTheme);
          if (typeof applyTheme === 'function') applyTheme();
        }
      }
      if (me?.notification_preferences && typeof userPreferences !== 'undefined') {
        userPreferences[mappedUser.id] = Object.assign({}, userPreferences[mappedUser.id] || {}, me.notification_preferences);
        if (typeof saveUserPrefs === 'function') saveUserPrefs();
      }

      syncWalletFromBackend(token, true);

      apiCall('/api/wallet/pin-status', { method: 'GET' }, token).then(ps => {
        if (ps && typeof wallet !== 'undefined') {
          wallet[mappedUser.id] = Object.assign({}, wallet[mappedUser.id] || {}, {
            pinHash: ps.hasPin ? 'server-hashed' : undefined
          });
        }
      }).catch(() => {});

      // Sync watchlist, notifications, suggestions, price alerts, community posts, and campus events
      Promise.all([
        apiCall('/api/community/watchlist', { method: 'GET' }, token).catch(() => null),
        apiCall('/api/community/notifications', { method: 'GET' }, token).catch(() => null),
        apiCall('/api/community/suggestions', { method: 'GET' }, token).catch(() => null),
        apiCall('/api/community/price-alerts', { method: 'GET' }, token).catch(() => null),
        apiCall('/api/community/posts', { method: 'GET' }).catch(() => null),
        apiCall('/api/community/events', { method: 'GET' }).catch(() => null)
      ]).then(([wl, nt, sg, pa, cp, ev]) => {
        if (wl?.watchlist && typeof watchlists !== 'undefined') {
          watchlists[mappedUser.id] = wl.watchlist.map(x => x.market_id);
        }
        if (Array.isArray(nt?.notifications) && typeof notifications !== 'undefined') {
          nt.notifications.forEach(n => {
            if (!notifications.some(x => x.id === n.id)) {
              notifications.unshift({
                id: n.id,
                userIds: [mappedUser.id],
                title: n.title,
                message: n.message,
                type: String(n.type || 'announcement').toLowerCase(),
                priority: String(n.type || '').toUpperCase() === 'URGENT' ? 'urgent' : 'normal',
                sender: 'CampusX Admin',
                createdAt: n.created_at,
                readBy: n.is_read ? [mappedUser.id] : []
              });
            }
          });
          if (typeof renderNotificationBadge === 'function') renderNotificationBadge();
        }
        if (Array.isArray(sg?.suggestions) && typeof suggestions !== 'undefined') {
          sg.suggestions.forEach(s => {
            if (!suggestions.some(x => x.id === s.id)) {
              suggestions.unshift({
                id: s.id,
                userId: mappedUser.id,
                userName: mappedUser.name,
                title: s.title,
                category: s.category_slug,
                rules: s.description,
                status: s.status,
                date: s.created_at
              });
            }
          });
        }
        if (Array.isArray(pa?.alerts) && typeof priceAlerts !== 'undefined') {
          pa.alerts.forEach(a => {
            if (!priceAlerts.some(x => x.id === a.id)) {
              priceAlerts.unshift({
                id: a.id,
                userId: mappedUser.id,
                marketId: a.market_id,
                outcome: a.outcome_label,
                direction: a.direction.toLowerCase(),
                target: Number(a.target_pct),
                active: a.active,
                createdAt: a.created_at
              });
            }
          });
        }
        if (Array.isArray(cp?.posts) && typeof communityPosts !== 'undefined') {
          cp.posts.forEach(p => {
            if (!communityPosts.some(x => x.id === p.id)) {
              communityPosts.unshift({
                id: p.id,
                userId: p.user_id,
                userName: p.author_name || 'CampusX Member',
                marketId: p.market_id,
                marketTitle: p.market_title,
                eventTitle: p.event_title,
                body: p.body,
                images: p.images || [],
                hidden: p.hidden,
                createdAt: p.created_at
              });
            }
          });
        }
        if (Array.isArray(ev?.events) && typeof campusEvents !== 'undefined') {
          ev.events.forEach(e => {
            if (!campusEvents.some(x => x.id === e.id)) {
              campusEvents.unshift({
                id: e.id,
                title: e.title,
                category: e.category,
                college: e.college,
                date: String(e.event_date || '').slice(0, 10),
                description: e.description || ''
              });
            }
          });
        }
        if (ev?.electionConfig?.electionAt && typeof electionConfig !== 'undefined') {
          electionConfig.electionAt = ev.electionConfig.electionAt;
        }
        if (typeof persist === 'function') persist();
        if (typeof render === 'function' && typeof state !== 'undefined' && state.page !== 'welcome') render();
      });

      syncPortfolioFromBackend(token, true);

      if (isAdm) {
        syncAdminUsersFromBackend(token);
      }

      if (typeof persist === 'function') persist();
      syncMarketsFromBackend();
      syncLeaderboardFromBackend();
      if (!enterWorkspace && typeof render === 'function') {
        if (typeof state !== 'undefined' && ['landing', 'login', 'register'].includes(state.page)) {
          state.page = 'overview';
        }
        render();
      }
      apiCall('/api/auth/sessions', { method: 'GET' }, token).then(sRes => {
        if (Array.isArray(sRes?.sessions)) {
          window.__cxUserSessions = sRes.sessions;
          if (typeof state !== 'undefined' && state.page === 'security') safeRenderIfIdle();
        }
      }).catch(() => {});
      syncUserSupportFromBackend(token);
      apiCall('/api/wallet/beneficiaries', { method: 'GET' }, token).then(bRes => {
        if (Array.isArray(bRes?.beneficiaries) && typeof savedBeneficiaries !== 'undefined') {
          savedBeneficiaries[mappedUser.id] = bRes.beneficiaries.map(b => ({
            id: b.id, bank: b.bank_name, accountNumber: b.account_number, accountName: b.account_name
          }));
          if (typeof write === 'function' && typeof BENEFICIARIES_KEY !== 'undefined') write(BENEFICIARIES_KEY, savedBeneficiaries);
        }
      }).catch(() => {});
    } catch (e) {
      console.error('CampusX bridge sync error:', e);
    }
  }

  // Backend Wallet PIN & Transactional Bridge Helpers for Confirmation PIN Card
  if (!window.__cxPinBridgeReady) {
    window.__cxPinBridgeReady = true;
    let singleStepPinSupported = null;
    async function checkSingleStepPinSupport() {
      if (singleStepPinSupported !== null) return singleStepPinSupported;
      try {
        const res = await fetch(API_BASE + '/api/wallet/pin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        });
        singleStepPinSupported = res.status !== 404;
      } catch {
        singleStepPinSupported = false;
      }
      return singleStepPinSupported;
    }
    checkSingleStepPinSupport();

    window.__cxVerifyPin = async function (walletPin) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      // When the backend supports single-step PIN verification inside /deposits/init, /withdrawals, and /trades,
      // skip the extra pre-flight roundtrip so confirmation is twice as fast.
      if (await checkSingleStepPinSupport()) {
        return { ok: true, singleStep: true };
      }
      // Fallback for older backend before deploy: verify directly against /api/wallet/pin
      try {
        return await apiCall('/api/wallet/pin', {
          method: 'POST',
          body: JSON.stringify({ currentPin: walletPin, newPin: walletPin })
        }, token);
      } catch (pinErr) {
        if (/incorrect/i.test(pinErr?.message || '')) {
          throw new Error('Wallet PIN is incorrect.');
        }
        throw pinErr;
      }
    };
    window.__cxSaveProfile = async function ({ name, phone, college, department }) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to save your profile.');
      return await apiCall('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: name ? String(name).trim() : undefined,
          phone: phone ? String(phone).trim() : null,
          campus: college ? String(college).trim() : undefined,
          department: department ? String(department).trim() : null
        })
      }, token);
    };
    window.__cxSaveWalletPin = async function ({ currentPin, newPin }) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to save your PIN.');
      return await apiCall('/api/wallet/pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin: currentPin || undefined, newPin })
      }, token);
    };
    window.__cxBulkMarketStatus = async function (marketIds, status) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/admin/markets/bulk-status', {
        method: 'POST',
        body: JSON.stringify({ marketIds, status })
      }, token);
      await syncMarketsFromBackend();
      return res;
    };
    window.__cxReplySupportTicket = async function (id, status, adminReply) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/admin/support/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ status, adminReply })
      }, token);
      await syncAdminActivityFromBackend(token, true);
      return res;
    };
    window.__cxDeleteBeneficiary = async function (id) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      return await apiCall('/api/wallet/beneficiaries/' + encodeURIComponent(id), { method: 'DELETE' }, token);
    };
    window.__cxEnableAdminPush = async function () {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Push notifications are not supported on this browser. On iPhone, add CampusX to your Home Screen first.');
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Notification permission was denied. Please allow notifications in browser settings.');
      }
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      let keyRes;
      try {
        keyRes = await apiCall('/api/admin/push-vapid-key', { method: 'GET', timeoutMs: 25000 }, token);
      } catch (firstErr) {
        if (String(firstErr?.message || '').toLowerCase().includes('too long')) {
          keyRes = await apiCall('/api/admin/push-vapid-key', { method: 'GET', timeoutMs: 25000 }, token);
        } else {
          throw firstErr;
        }
      }
      const pubKey = String(keyRes?.publicKey || '');
      if (!pubKey) throw new Error('Could not load push notification key.');
      const pad = '='.repeat((4 - (pubKey.length % 4)) % 4);
      const b64 = (pubKey + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64);
      const appKey = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) appKey[i] = raw.charCodeAt(i);
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
      ]);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
      }
      await apiCall('/api/admin/push-subscribe', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify(sub.toJSON())
      }, token);
      window.__cxAdminPushActive = true;
      return true;
    };
    window.__cxTestAdminPush = async function () {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      return await apiCall('/api/admin/push-test', { method: 'POST', timeoutMs: 25000 }, token);
    };
    window.__cxEnableUserPush = async function () {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Device notifications are not supported on this browser. On iPhone, add CampusX to your Home Screen first.');
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Notification permission was denied.');
      }
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const keyRes = await apiCall('/api/wallet/push-vapid-key', { method: 'GET', timeoutMs: 25000 }, token);
      const pubKey = String(keyRes?.publicKey || '');
      if (!pubKey) throw new Error('Could not load push key.');
      const pad = '='.repeat((4 - (pubKey.length % 4)) % 4);
      const b64 = (pubKey + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64);
      const appKey = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) appKey[i] = raw.charCodeAt(i);
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
      ]);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
      await apiCall('/api/wallet/push-subscribe', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify(sub.toJSON())
      }, token);
      window.__cxUserPushActive = true;
      return true;
    };
    window.__cxDailyCheckIn = async function () {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/community/checkin', { method: 'POST' }, token);
      if (typeof currentUser !== 'undefined' && currentUser && res) {
        currentUser.streakDays = Number(res.streakDays || currentUser.streakDays || 0);
        currentUser.checkedInToday = true;
      }
      await syncWalletFromBackend(token, true);
      if (typeof render === 'function') render();
      return res;
    };
    window.__cxFetchMarketComments = async function (marketId) {
      if (!UUID_RE.test(marketId || '')) return [];
      const res = await apiCall('/api/markets/' + encodeURIComponent(marketId) + '/comments', { method: 'GET' });
      return Array.isArray(res?.comments) ? res.comments : [];
    };
    window.__cxPostMarketComment = async function (marketId, body) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in to post a comment.');
      return await apiCall('/api/markets/' + encodeURIComponent(marketId) + '/comments', {
        method: 'POST',
        body: JSON.stringify({ body })
      }, token);
    };
    window.__cxDeleteMarketComment = async function (marketId, commentId) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      return await apiCall('/api/markets/' + encodeURIComponent(marketId) + '/comments/' + encodeURIComponent(commentId), { method: 'DELETE' }, token);
    };
    window.__cxToggleWithdrawalMode = async function (nextMode) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/admin/withdrawal-settings', {
        method: 'POST',
        body: JSON.stringify({ mode: nextMode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO' })
      }, token);
      window.__cxWithdrawalMode = res?.mode === 'MANUAL' ? 'MANUAL' : 'SQUAD_AUTO';
      if (typeof render === 'function') render();
      return res;
    };
    window.__cxRetrySquadPayout = async function (withdrawalId) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/admin/withdrawals/' + encodeURIComponent(withdrawalId) + '/retry-squad', {
        method: 'POST'
      }, token);
      await syncAdminUsersFromBackend(token);
      if (typeof closeModal === 'function') closeModal();
      if (typeof render === 'function') render();
      return res;
    };
    window.__cxToggleWithdrawalFreeze = async function (frozen, message) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await apiCall('/api/admin/withdrawal-freeze', {
        method: 'POST',
        body: JSON.stringify({ frozen, message })
      }, token);
      window.__cxWithdrawalFreeze = res;
      if (typeof render === 'function') render();
      return res;
    };
    if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
      navigator.serviceWorker.ready.then(r => r.pushManager?.getSubscription()).then(s => {
        if (s) {
          window.__cxAdminPushActive = true;
          window.__cxUserPushActive = true;
          document.querySelectorAll('[data-enable-admin-push]').forEach(btn => {
            btn.classList.add('is-active');
            btn.innerHTML = (typeof icon === 'function' ? icon('check', 14) : '✓') + ' Device Alerts On';
          });
          document.querySelectorAll('[data-enable-user-push]').forEach(btn => {
            btn.classList.add('is-active');
            btn.textContent = '✓ Device Alerts On';
          });
        }
      }).catch(() => {});
    }
    window.__cxQuoteMarket = async function ({ marketId, outcomeId, side, shares }) {
      if (!UUID_RE.test(marketId || '') || !UUID_RE.test(outcomeId || '')) return null;
      const res = await apiCall('/api/markets/' + encodeURIComponent(marketId) + '/quote', {
        method: 'POST',
        body: JSON.stringify({ outcomeId, side: side || 'SELL', shares: Number(shares) })
      });
      return res?.quote || null;
    };
    window.__cxFetchMarketTrades = async function (marketId) {
      if (!UUID_RE.test(marketId || '')) return [];
      const res = await apiCall('/api/markets/' + encodeURIComponent(marketId) + '/trades', { method: 'GET' });
      return Array.isArray(res?.trades) ? res.trades : [];
    };
    window.__cxFetchPortfolioHistory = async function () {
      const token = await getToken();
      if (!token) return [];
      const res = await apiCall('/api/trades/portfolio/history', { method: 'GET' }, token);
      return Array.isArray(res?.points) ? res.points : [];
    };
    window.__cxFetchLimitOrders = async function () {
      const token = await getToken();
      if (!token) return [];
      const res = await apiCall('/api/trades/limit-orders', { method: 'GET' }, token);
      window.__cxLimitOrders = Array.isArray(res?.orders) ? res.orders : [];
      return window.__cxLimitOrders;
    };
    window.__cxCreateLimitOrder = async function (payload) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in first.');
      const res = await apiCall('/api/trades/limit-orders', { method: 'POST', body: JSON.stringify(payload) }, token);
      await window.__cxFetchLimitOrders();
      return res?.order;
    };
    window.__cxCancelLimitOrder = async function (id) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in first.');
      await apiCall('/api/trades/limit-orders/' + encodeURIComponent(id), { method: 'DELETE' }, token);
      await window.__cxFetchLimitOrders();
    };
    window.__cxFetchBeneficiaries = async function () {
      const token = await getToken();
      if (!token) return [];
      const res = await apiCall('/api/wallet/beneficiaries', { method: 'GET' }, token);
      return Array.isArray(res?.beneficiaries) ? res.beneficiaries : [];
    };
    window.__cxFetchReferrals = async function () {
      const token = await getToken();
      if (!token) return { referrals: [], totalCount: 0, totalRewardKobo: 0, referralPointsKobo: 0 };
      const res = await apiCall('/api/community/referrals', { method: 'GET' }, token);
      window.__cxReferrals = res;
      if (typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser && res?.referralPointsKobo != null) {
        wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, {
          referralPoints: Number(res.referralPointsKobo || 0) / 100
        });
      }
      return res;
    };
    window.__cxClaimReferral = async function (code) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in first.');
      const res = await apiCall('/api/community/referrals/claim', { method: 'POST', body: JSON.stringify({ code }) }, token);
      await window.__cxFetchReferrals();
      return res;
    };
    try {
      const refQ = new URLSearchParams(window.location.search).get('ref');
      if (refQ) localStorage.setItem('cx_pending_ref', refQ);
      const pendingRef = localStorage.getItem('cx_pending_ref');
      if (pendingRef) {
        getToken().then(tok => {
          if (tok) {
            apiCall('/api/community/referrals/claim', { method: 'POST', body: JSON.stringify({ code: pendingRef }) }, tok)
              .then(() => localStorage.removeItem('cx_pending_ref'))
              .catch(() => {});
          }
        });
      }
    } catch {}
    window.__cxSyncCreatorWallet = async function (force) {
      return syncCreatorWalletFromBackend(null, force);
    };
    window.__cxCreatorWithdraw = async function (payload) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      const res = await apiCall('/api/admin/creator-wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify(payload)
      }, token);
      await syncCreatorWalletFromBackend(token, true);
      if (typeof closeModal === 'function') closeModal();
      if (typeof render === 'function') render();
      const balAfter = Number(res.balanceAfterKobo || 0) / 100;
      if (typeof openMoneySuccessCard === 'function') {
        openMoneySuccessCard({
          type: 'withdrawal',
          status: 'success',
          title: 'Creator Payout Successful',
          subtitle: 'Funds have been sent from the Creator Treasury Wallet via Paystack.',
          amount: Number(payload.amountNgn || 0),
          reference: res.reference || '',
          destination: `${payload.bankName || 'Bank'} · ${payload.accountNumber || ''}${payload.accountName ? ' (' + payload.accountName + ')' : ''}`,
          statusLabel: 'Successful withdrawal',
          balanceAfter: balAfter
        });
      }
      return res;
    };
    window.__cxDepositInit = async function (amountNgn, walletPin) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      const res = await apiCall('/api/wallet/deposits/init', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'dep_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) },
        body: JSON.stringify({ amountNgn, callbackUrl: window.location.origin, walletPin })
      }, token);
      if (res?.authorizationUrl) {
        window.location.href = res.authorizationUrl;
      } else {
        throw new Error('Could not initialize SquadCo checkout.');
      }
    };
    window.__cxResolveBankAccount = async function (bankName, accountNumber) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      return apiCall('/api/wallet/resolve-account?bankName=' + encodeURIComponent(bankName) + '&accountNumber=' + encodeURIComponent(accountNumber), { method: 'GET' }, token);
    };
    window.__cxWithdrawSubmit = async function (payload) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      const res = await apiCall('/api/wallet/withdrawals', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'wd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) },
        body: JSON.stringify(payload)
      }, token);
      apiCall('/api/wallet/beneficiaries', {
        method: 'POST',
        body: JSON.stringify({ bankName: payload.bankName, accountNumber: payload.accountNumber })
      }, token).catch(() => {});
      if (typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
        wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, {
          balance: Number(res.balanceAfterKobo || 0) / 100
        });
      }
      if (typeof transactions !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
        transactions.unshift({
          id: res.reference || ('wd_' + Date.now()),
          userId: currentUser.id,
          userName: currentUser.name,
          userEmail: currentUser.email,
          type: 'Withdrawal',
          amount: Number(payload.amountNgn || 0),
          fee: Number(res.feeKobo || 0) / 100,
          status: res.status === 'APPROVED' && !res.payoutError ? 'Completed' : 'Pending',
          method: `${payload.bankName || 'Bank'}${payload.accountNumber ? ' · ' + payload.accountNumber : ''}`,
          bank: payload.bankName || '',
          accountNumber: payload.accountNumber || '',
          accountName: res.accountName || payload.accountName || '',
          reference: res.reference || '',
          date: new Date().toISOString(),
          createdAt: new Date().toISOString()
        });
      }
      if (typeof closeModal === 'function') closeModal();
      if (typeof persist === 'function') persist();
      if (typeof render === 'function') render();
      const balAfter = Number(res.balanceAfterKobo || 0) / 100;
      const isInstantApproved = (res.status === 'APPROVED' || res.status === 'COMPLETED') && !res.payoutError;
      if (typeof openMoneySuccessCard === 'function') {
        openMoneySuccessCard({
          type: 'withdrawal',
          status: 'pending',
          title: 'Withdrawal Pending',
          subtitle: res.payoutError || (isInstantApproved ? 'Your payout is processing via SquadCo. You should receive it in about 5 minutes.' : 'Your payout request is queued for processing. Expect your funds in about 5 minutes.'),
          amount: Number(payload.amountNgn || 0),
          reference: res.transferCode || res.reference || '',
          destination: `${payload.bankName || 'Bank'} · ${payload.accountNumber || ''}${res.accountName ? ' (' + res.accountName + ')' : ''}`,
          statusLabel: isInstantApproved ? 'Processing via SquadCo' : 'Pending review',
          balanceAfter: balAfter
        });
      } else if (res.payoutError) {
        showMsg(res.payoutError);
      }
    };
    window.__cxSlipBuy = async function (walletPin) {
      const token = await getToken();
      if (!token) throw new Error('Please sign in again to continue.');
      const slipSnapshot = state.slip.map(p => ({ ...p }));
      const backendPicks = slipSnapshot.filter(p => UUID_RE.test(p.marketId || ''));
      if (!backendPicks.length) {
        if (typeof closeModal === 'function') closeModal();
        if (typeof commitSlipPurchase === 'function') commitSlipPurchase();
        return;
      }
      let latestBalanceKobo = null;
      let totalSharesBought = 0;
      let totalCostKobo = 0;
      const boughtTitles = [];
      const boughtSelections = [];
      const boughtSummarySels = [];
      const ticketGroup = backendPicks.length > 1
        ? 'tkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
        : undefined;
      for (const p of backendPicks) {
        const m = (typeof markets !== 'undefined') && markets.find(x => x.id === p.marketId);
        const selLow = String(p.selection || '').toLowerCase();
        const o = m && (m.outcomes || []).find(x => x.name === p.selection || x.code === p.selection || String(x.name || '').toLowerCase() === selLow);
        if (!m || !o || !o.id) {
          throw new Error('Market outcome out of sync — refreshing markets...');
        }
        const sh = Math.max(1, Math.floor(Number(p.shares) || 1));
        const res = await apiCall('/api/trades', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'cx_' + Date.now() + '_' + m.id.slice(0, 6) + '_' + Math.random().toString(36).slice(2, 8) },
          body: JSON.stringify({
            marketId: m.id,
            outcomeId: o.id,
            side: 'BUY',
            shares: sh,
            walletPin,
            ...(ticketGroup ? { ticketGroup } : {})
          })
        }, token);
        if (res?.trade?.balanceAfterKobo != null) latestBalanceKobo = Number(res.trade.balanceAfterKobo);
        const trShares = Number(res?.trade?.shares || sh);
        const trCostKobo = Number(res?.trade?.totalCostKobo || res?.trade?.costKobo || Math.round(trShares * Number(o.price || 50) * 100));
        totalSharesBought += trShares;
        totalCostKobo += trCostKobo;
        boughtTitles.push(m.title);
        boughtSelections.push(o.name || p.selection);
        boughtSummarySels.push({
          marketId: m.id,
          selection: o.name || p.selection,
          shares: trShares,
          cost: trCostKobo / 100,
          potentialPayout: trShares * 100,
        });
      }
      state.slip = [];
      state.slipOpen = false;
      if (typeof closeModal === 'function') closeModal();
      if (latestBalanceKobo != null && typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
        wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, { balance: latestBalanceKobo / 100 });
      }
      if (typeof persist === 'function') persist();
      if (typeof render === 'function' && typeof state !== 'undefined' && !['welcome', 'login', 'register'].includes(state.page)) {
        const scrollY = window.scrollY;
        render();
        window.scrollTo(0, scrollY);
      }
      if (typeof window.openSharesPurchasedPopupCard === 'function') {
        window.openSharesPurchasedPopupCard({
          marketId: backendPicks[0]?.marketId,
          marketTitle: boughtTitles.length === 1 ? boughtTitles[0] : `${boughtTitles.length} markets combined`,
          selection: boughtSelections.join(' + '),
          shares: totalSharesBought,
          invested: totalCostKobo / 100,
          potential: totalSharesBought * 100,
          balanceAfter: latestBalanceKobo != null ? latestBalanceKobo / 100 : null,
          selections: boughtSummarySels,
        });
      } else {
        showMsg(latestBalanceKobo != null
          ? 'Trade confirmed · Balance: ₦' + (latestBalanceKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : 'Your market share purchase has been recorded.');
      }
      syncMarketsFromBackend();
      syncLeaderboardFromBackend();
      syncWalletFromBackend(token, true);
      syncPortfolioFromBackend(token, true);
    };
    window.__cxSellShares = async function ({ marketId, outcomeName, outcomeId, shares, walletPin }) {
      const token = await getToken();
      if (!token || !UUID_RE.test(marketId || '')) throw new Error('Please sign in again to continue.');
      let oid = outcomeId || '';
      const selLow = String(outcomeName || '').trim().toLowerCase();
      if (!UUID_RE.test(oid)) {
        const m = (typeof markets !== 'undefined') && markets.find(x => x.id === marketId);
        let o = m && (m.outcomes || []).find(x =>
          x.id === oid ||
          String(x.name || '').trim().toLowerCase() === selLow ||
          String(x.code || '').trim().toLowerCase() === selLow
        );
        if (!o || !o.id) {
          const mRes = await apiCall('/api/markets/' + marketId, { method: 'GET' });
          const srvOutcomes = mRes?.market?.outcomes || [];
          o = srvOutcomes.find(x =>
            String(x.label || '').trim().toLowerCase() === selLow ||
            String(x.code || '').trim().toLowerCase() === selLow
          );
        }
        oid = o?.id || '';
      }
      if (!UUID_RE.test(oid)) throw new Error('Could not match outcome for sale.');
      try {
        const res = await apiCall('/api/trades', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'sell_' + Date.now() + '_' + marketId.slice(0, 6) + '_' + Math.random().toString(36).slice(2, 6) },
          body: JSON.stringify({ marketId, outcomeId: oid, side: 'SELL', shares, walletPin })
        }, token);
        if (typeof closeModal === 'function') closeModal();
        if (res?.trade?.balanceAfterKobo != null && typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
          wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, { balance: Number(res.trade.balanceAfterKobo) / 100 });
          if (typeof persist === 'function') persist();
        }
        syncMarketsFromBackend();
        syncWalletFromBackend(token, true);
        syncPortfolioFromBackend(token, true);
        showMsg(`Sold ${shares} shares · Proceeds ₦${(Number(res?.trade?.netKobo || 0) / 100).toLocaleString('en-NG')}`);
      } catch (err) {
        if (/insufficient shares/i.test(err?.message || '')) {
          syncPortfolioFromBackend(token, true);
          if (typeof closeModal === 'function') closeModal();
        }
        throw err;
      }
    };
  }

  document.addEventListener('submit', async function (e) {
    const form = e.target;
    if (!form || !sb) return;

    if (form.id === 'authForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      const mode = form.dataset.mode;

      if (mode === 'register') {
        if (data.password !== data.confirmPassword) { showMsg('Your passwords do not match.'); return; }
        if (!data.terms) { showMsg('Please accept the Terms and Privacy Policy to continue.'); return; }
        const username = String(data.username || '').trim().replace(/^@/, '');
        const email = String(data.email || '').trim().toLowerCase();
        const password = String(data.password || '');
        const fullName = String(data.name || '').trim();
        const phone = String(data.phone || '').trim();
        const department = String(data.department || '').trim();
        const refCodeInput = String(data.referralCode || '').trim().replace(/^@/, '');
        if (refCodeInput) { try { localStorage.setItem('cx_pending_ref', refCodeInput); } catch {} }
        const submitBtn = form.querySelector('button[type="submit"]');
        const prevBtnHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Creating account…'; }
        let sbRes, sbErr;
        const authRedirectUrl = window.location.origin + window.location.pathname;
        try {
          const out = await sb.auth.signUp({
            email,
            password,
            options: {
              emailRedirectTo: authRedirectUrl,
              data: { full_name: fullName, username, phone, department, campus: 'FUNAAB' }
            }
          });
          sbRes = out.data;
          sbErr = out.error;
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = prevBtnHtml; }
        }
        if (sbErr) {
          showMsg(sbErr.message || 'Could not create your account.');
          return;
        }
        if (sbRes?.user && Array.isArray(sbRes.user.identities) && sbRes.user.identities.length === 0) {
          showMsg('An account with this email already exists. Please sign in.');
          return;
        }
        try { localStorage.setItem('cx_pending_new_user_tour', '1'); } catch {}
        if (sbRes?.session) {
          welcomeTriggeredForSession = false;
          await syncSessionToApp(sbRes.session, true);
        } else if (typeof openEmailConfirmationCard === 'function') {
          openEmailConfirmationCard({
            email,
            username,
            onResend: async () => {
              const { error: resendErr } = await sb.auth.resend({
                type: 'signup',
                email,
                options: { emailRedirectTo: window.location.origin }
              });
              if (resendErr) throw resendErr;
            }
          });
        } else {
          showMsg('Confirmation link sent! Check your email and click the link to verify your account.');
        }
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      const prevBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Signing in…'; }
      try {
        let loginEmail = String(data.identity || '').trim();
        if (!loginEmail.includes('@')) {
          try {
            const resolved = await apiCall('/api/auth/resolve-identity', {
              method: 'POST',
              body: JSON.stringify({ identity: loginEmail })
            });
            loginEmail = resolved.email;
          } catch (err) {
            const msg = err?.name === 'AbortError' || err?.status >= 500
              ? 'Server is waking up. Please try again in a few seconds or sign in with your email address.'
              : (err?.message || 'The login details are not recognised.');
            showMsg(msg);
            return;
          }
        } else {
          loginEmail = loginEmail.toLowerCase();
        }

        const { data: res, error } = await sb.auth.signInWithPassword({
          email: loginEmail,
          password: String(data.password || '')
        });
        if (error) {
          const low = String(error.message || '').toLowerCase();
          if (low.includes('email not confirmed')) {
            if (typeof openEmailConfirmationCard === 'function') {
              openEmailConfirmationCard({
                email: loginEmail,
                onResend: async () => {
                  const { error: resendErr } = await sb.auth.resend({
                    type: 'signup',
                    email: loginEmail,
                    options: { emailRedirectTo: window.location.origin + window.location.pathname }
                  });
                  if (resendErr) throw resendErr;
                }
              });
            } else {
              showMsg('Please confirm your email link before signing in.');
            }
            return;
          }
          if (low.includes('invalid login credentials')) {
            showMsg('Incorrect email/username or password.');
            return;
          }
          showMsg(error.message || 'Could not sign in.');
          return;
        }
        if (res?.session) {
          welcomeTriggeredForSession = false;
          await syncSessionToApp(res.session, true);
        }
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = prevBtnHtml; }
      }
      return;
    }

    if (form.id === 'profileForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      try {
        const res = await apiCall('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({
            fullName: d.name ? String(d.name).trim() : undefined,
            phone: d.phone ? String(d.phone).trim() : null,
            campus: d.college ? String(d.college).trim() : undefined,
            department: d.department ? String(d.department).trim() : null
          })
        }, token);
        const p = res?.profile;
        if (typeof currentUser !== 'undefined' && currentUser) {
          if (p?.full_name || d.name) currentUser.name = p?.full_name || String(d.name).trim();
          if (p?.phone !== undefined || d.phone !== undefined) currentUser.phone = p?.phone ?? String(d.phone || '').trim();
          if (p?.campus !== undefined || d.college !== undefined) {
            currentUser.college = p?.campus ?? String(d.college || '').trim();
            currentUser.campus = currentUser.college;
          }
          if (p?.department !== undefined || d.department !== undefined) currentUser.department = p?.department ?? String(d.department || '').trim();
          if (typeof users !== 'undefined' && Array.isArray(users)) {
            const idx = users.findIndex(u => u.id === currentUser.id);
            if (idx >= 0) users[idx] = Object.assign({}, users[idx], currentUser);
          }
          if (typeof persist === 'function') persist();
          if (typeof render === 'function') render();
        }
      } catch (err) {
        showMsg(err.message);
      }
      return;
    }

    if (form.id === 'changePasswordForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const d = Object.fromEntries(new FormData(form));
      if (String(d.newPassword || '').length < 8) { showMsg('Use at least 8 characters for your new password.'); return; }
      if (d.newPassword !== d.confirmPassword) { showMsg('The new passwords do not match.'); return; }
      const { error } = await sb.auth.updateUser({ password: String(d.newPassword) });
      if (error) showMsg(error.message);
      else { form.reset(); showMsg('Password updated securely.'); }
      return;
    }

    if (form.id === 'newMarketForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      const category = d.category === 'Other / custom' ? String(d.customCategory || '').trim() : d.category;
      const isElection = category === 'Elections';
      const names = (isElection ? d.candidates : d.outcomes || '').split(',').map(x => x.trim()).filter(Boolean);
      const rawPrices = (isElection ? d.candidatePrices : d.prices || '').split(',').map(x => Number(x.trim()));
      const sum = rawPrices.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) || 100;
      const outcomes = names.map((label, i) => ({
        code: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 20) || ('OUTCOME_' + i),
        label,
        initialProbability: Math.max(0.02, Math.min(0.98, (rawPrices[i] || 50) / sum))
      }));
      apiCall('/api/admin/markets', {
        method: 'POST',
        body: JSON.stringify({
          title: String(d.title || '').trim(),
          description: String(d.description || '').trim(),
          categorySlug: String(category || 'campus-life').toLowerCase().replace(/\s+/g, '-'),
          marketType: isElection ? 'ELECTION' : (category === 'Sports' ? 'SPORTS' : (outcomes.length === 2 ? 'BINARY' : 'MULTI_OUTCOME')),
          outcomes,
          liquidityB: 100,
          feeBps: 200,
          closesAt: new Date(String(d.closeDate) + 'T23:59:59Z').toISOString(),
          resolutionCriteria: String(d.rules || '').trim(),
          resolutionSource: String(d.source || '').trim(),
          status: d.status === 'Paused' ? 'PAUSED' : (d.status === 'Coming soon' ? 'COMING_SOON' : 'OPEN'),
          scheduledOpenAt: d.scheduledOpenAt ? new Date(d.scheduledOpenAt).toISOString() : undefined
        })
      }, token).then(() => syncMarketsFromBackend()).catch(err => showMsg(err.message));
      return;
    }

    if (form.id === 'manageMarketForm' && typeof state !== 'undefined' && state.selectedMarket && UUID_RE.test(state.selectedMarket)) {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      const m = (typeof markets !== 'undefined') && markets.find(x => x.id === state.selectedMarket);
      let rawProbs = [];
      if (m && m.category === 'Elections' && d.candidatePrices) {
        rawProbs = String(d.candidatePrices).split(',').map(v => Number(v.trim())).filter(n => Number.isFinite(n) && n > 0);
      } else if (m) {
        rawProbs = m.outcomes.map((_, i) => Number(d['price_' + i] ?? 50));
      }
      const sum = rawProbs.reduce((a, b) => a + b, 0) || 100;
      const statusMap = { Open: 'OPEN', Paused: 'SUSPENDED', Closed: 'CLOSED', Review: 'PENDING_RESOLUTION', 'Coming soon': 'OPEN' };
      const categorySlug = String(d.category || '').trim().toLowerCase().replace(/\s+/g, '-');
      apiCall('/api/admin/markets/' + state.selectedMarket, {
        method: 'PATCH',
        body: JSON.stringify({
          title: String(d.title || '').trim(),
          description: String(d.description || '').trim(),
          categorySlug: categorySlug || undefined,
          college: String(d.college || '').trim() || undefined,
          closesAt: d.closeDate ? new Date(String(d.closeDate) + 'T23:59:59Z').toISOString() : undefined,
          resolutionCriteria: String(d.rules || '').trim(),
          resolutionSource: String(d.source || '').trim(),
          status: statusMap[d.status] || 'OPEN',
          ...(rawProbs.length >= 2 ? { outcomeProbabilities: rawProbs.map(p => Math.max(0.01, Math.min(0.99, p / sum))) } : {})
        })
      }, token).then(() => {
        lastMarketsSig = '';
        syncMarketsFromBackend();
      }).catch(err => showMsg(err.message));
      return;
    }

    // Temporary Market Price override synced to all accounts
    if (form.id === 'temporaryPriceForm' && typeof state !== 'undefined' && UUID_RE.test(state.selectedMarket || '')) {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      const m = (typeof markets !== 'undefined') && markets.find(x => x.id === state.selectedMarket);
      const rawProbs = m ? m.outcomes.map((_, i) => Number(d['temp_price_' + i] ?? 50)) : [];
      const sum = rawProbs.reduce((a, b) => a + b, 0) || 100;
      if (rawProbs.length >= 2) {
        apiCall('/api/admin/markets/' + state.selectedMarket, {
          method: 'PATCH',
          body: JSON.stringify({
            outcomeProbabilities: rawProbs.map(p => Math.max(0.01, Math.min(0.99, p / sum)))
          })
        }, token).then(() => {
          lastMarketsSig = '';
          syncMarketsFromBackend();
        }).catch(err => showMsg(err.message));
      }
      return;
    }

    // Admin Push Notification to all user accounts immediately
    if (form.id === 'creatorNotificationForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      const title = String(d.title || '').trim();
      const message = String(d.body || d.message || '').trim();
      if (title && message) {
        apiCall('/api/admin/notifications', {
          method: 'POST',
          body: JSON.stringify({
            title,
            message,
            type: String(d.priority || d.type || 'ANNOUNCEMENT').toUpperCase(),
            targetAudience: d.targetAudience || 'ALL',
            targetCollege: d.targetCollege || undefined,
            sendPush: Boolean(d.sendPush)
          })
        }, token).then(() => syncNotificationsFromBackend(token)).catch(err => showMsg(err.message));
      }
      return;
    }

    // Forgot Wallet PIN reset with account password verification
    if (form.id === 'forgotWalletPinForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const token = await getToken();
      if (!token) { showMsg('Please sign in again to reset your PIN.'); return; }
      const d = Object.fromEntries(new FormData(form));
      const accountPassword = String(d.accountPassword || '');
      const newPin = String(d.newPin || '');
      const confirmPin = String(d.confirmPin || '');
      if (!accountPassword) { showMsg('Enter your account password.'); return; }
      if (!/^\d{4}$/.test(newPin)) { showMsg('Use exactly four digits.'); return; }
      if (newPin !== confirmPin) { showMsg('PIN entries do not match.'); return; }
      const btn = document.getElementById('forgotPinSubmit');
      if (btn) btn.disabled = true;
      apiCall('/api/wallet/pin/reset', {
        method: 'POST',
        body: JSON.stringify({ accountPassword, newPin })
      }, token).then(() => {
        if (typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
          wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, { pinHash: 'server-hashed' });
          if (typeof persist === 'function') persist();
        }
        if (typeof closeModal === 'function') closeModal();
        if (typeof render === 'function') render();
        showMsg('Wallet PIN reset successfully.');
      }).catch(err => {
        if (btn) btn.disabled = false;
        const msg = (err?.status === 404 || /404|cannot post/i.test(err?.message || ''))
          ? 'Server update is still deploying. Please wait 1-2 minutes and try again.'
          : (err?.message || 'Could not reset Wallet PIN.');
        showMsg(msg);
      });
      return;
    }

    // Wallet PIN server-side bcrypt hash
    if (form.id === 'walletPinForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const token = await getToken();
      if (!token) { showMsg('Please sign in again to save your PIN.'); return; }
      const d = Object.fromEntries(new FormData(form));
      const hasPin = Boolean(typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && wallet[currentUser?.id]?.pinHash);
      const newPin = hasPin ? d.newPin : d.pin;
      const confirmPin = hasPin ? d.confirmPin : d.newPin;
      if (!/^\d{4}$/.test(String(newPin || ''))) { showMsg('Use exactly four digits.'); return; }
      if (newPin !== confirmPin) { showMsg('PIN entries do not match.'); return; }
      if (hasPin && String(d.pin || '') === String(newPin)) {
        showMsg('New wallet PIN cannot be the same as your old PIN.');
        return;
      }
      const btn = form.querySelector('button[type="submit"], button:not([type])');
      if (btn) btn.disabled = true;
      apiCall('/api/wallet/pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin: hasPin ? d.pin : undefined, newPin })
      }, token).then(() => {
        if (typeof wallet !== 'undefined' && typeof currentUser !== 'undefined' && currentUser) {
          wallet[currentUser.id] = Object.assign({}, wallet[currentUser.id] || {}, { pinHash: 'server-hashed' });
          if (typeof persist === 'function') persist();
        }
        if (typeof closeModal === 'function') closeModal();
        if (typeof render === 'function') render();
        showMsg('Wallet PIN saved successfully.');
        if (typeof state !== 'undefined' && Array.isArray(state.slip) && state.slip.length && typeof placeSlip === 'function') {
          setTimeout(() => placeSlip(), 120);
        }
      }).catch(err => {
        if (btn) btn.disabled = false;
        showMsg(err.message);
      });
      return;
    }

    // Price Alert persistence
    if (form.id === 'priceAlertForm' && typeof state !== 'undefined' && UUID_RE.test(state.selectedMarket || '')) {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      apiCall('/api/community/price-alerts', {
        method: 'POST',
        body: JSON.stringify({
          marketId: state.selectedMarket,
          outcomeLabel: String(d.outcome || 'YES'),
          direction: String(d.direction || 'above').toUpperCase(),
          targetPct: Number(d.target || 50)
        })
      }, token).catch(err => showMsg(err.message));
      return;
    }

    // Market Dispute / Report persistence
    if (form.id === 'marketReportForm' && typeof state !== 'undefined' && UUID_RE.test(state.selectedMarket || '')) {
      const token = await getToken();
      if (!token) return;
      const detail = String(new FormData(form).get('detail') || '').trim();
      if (detail.length >= 10) {
        apiCall('/api/disputes', {
          method: 'POST',
          body: JSON.stringify({ marketId: state.selectedMarket, reason: detail })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'electionSettingsForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      if (d.electionAt) {
        apiCall('/api/community/election-config', {
          method: 'PUT',
          body: JSON.stringify({ electionAt: new Date(String(d.electionAt)).toISOString() })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'campusEventForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      if (d.title && d.date) {
        apiCall('/api/community/events', {
          method: 'POST',
          body: JSON.stringify({
            title: String(d.title).trim(),
            category: String(d.category || 'Campus'),
            college: String(d.college || 'Campus-wide'),
            eventDate: new Date(String(d.date)).toISOString(),
            description: String(d.description || '').trim()
          })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'suggestForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      if (d.title && d.rules) {
        apiCall('/api/community/suggestions', {
          method: 'POST',
          body: JSON.stringify({
            title: String(d.title).trim(),
            description: String(d.rules).trim(),
            categorySlug: String(d.category || 'campus').toLowerCase().replace(/\s+/g, '-'),
            additionalInfo: String(d.source || '').trim() || undefined
          })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'communityPostForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      const bodyText = String(d.body || '').trim();
      if (bodyText.length >= 2) {
        const linked = (typeof markets !== 'undefined') && markets.find(x => x.id === d.marketId);
        apiCall('/api/community/posts', {
          method: 'POST',
          body: JSON.stringify({
            marketId: UUID_RE.test(String(d.marketId || '')) ? String(d.marketId) : null,
            marketTitle: linked?.title || null,
            eventTitle: linked?.title || null,
            body: bodyText
          })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'supportCaseForm') {
      const d = Object.fromEntries(new FormData(form));
      const token = await getToken();
      if (token && String(d.detail || '').trim().length >= 10) {
        const catMap = { 'Deposit issue': 'WALLET', 'Withdrawal issue': 'WALLET', 'Market dispute': 'TRADING', 'Account access': 'ACCOUNT' };
        apiCall('/api/support', {
          method: 'POST',
          body: JSON.stringify({
            subject: String(d.type || 'Support request') + (d.reference ? ` (${d.reference})` : ''),
            category: catMap[d.type] || 'GENERAL',
            message: String(d.detail || '').trim()
          })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'paymentSettingsForm') {
      const d = Object.fromEntries(new FormData(form));
      const token = await getToken();
      if (token) {
        apiCall('/api/admin/payment-settings', {
          method: 'PUT',
          body: JSON.stringify({
            bankName: String(d.bankName || '').trim(),
            accountName: String(d.accountName || '').trim(),
            accountNumber: String(d.accountNumber || '').trim(),
            accountType: String(d.accountType || 'Business')
          })
        }, token).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'selfExcludeForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const days = Number(new FormData(form).get('days') || 7);
      const token = await getToken();
      if (token) {
        apiCall('/api/auth/responsible-use', {
          method: 'PUT',
          body: JSON.stringify({ selfExcludeDays: days })
        }, token).then(() => showMsg(`Trading pause activated for ${days} day(s).`)).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'closureRequestForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const reason = String(new FormData(form).get('reason') || '').trim();
      const token = await getToken();
      if (token && reason.length >= 5) {
        apiCall('/api/auth/closure-request', {
          method: 'POST',
          body: JSON.stringify({ reason })
        }, token).then(() => {
          form.reset();
          showMsg('Account closure request submitted for review.');
        }).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'disputeReviewForm') {
      const eyebrow = document.querySelector('#modalHost .eyebrow')?.textContent || '';
      const idMatch = eyebrow.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      const d = Object.fromEntries(new FormData(form));
      const token = await getToken();
      if (token && idMatch) {
        const stMap = { Open: 'OPEN', 'Under review': 'UNDER_REVIEW', Resolved: 'RESOLVED', Rejected: 'DISMISSED' };
        apiCall('/api/admin/disputes/' + idMatch[0], {
          method: 'PATCH',
          body: JSON.stringify({
            status: stMap[d.status] || 'UNDER_REVIEW',
            resolutionNotes: String(d.adminNote || '').trim()
          })
        }, token).then(() => syncAdminUsersFromBackend(token)).catch(err => showMsg(err.message));
      }
      return;
    }

    if (form.id === 'publishResultForm' && typeof state !== 'undefined' && UUID_RE.test(state.selectedMarket || '')) {
      const targetMarketId = state.selectedMarket;
      const d = Object.fromEntries(new FormData(form));
      const m = (typeof markets !== 'undefined') && markets.find(x => x.id === targetMarketId);
      const outcome = m && (m.outcomes || []).find(o => o.name === d.resolution);
      const token = await getToken();
      if (!token) return;
      if (m && outcome?.id) {
        apiCall('/api/admin/markets/' + m.id + '/propose-resolution', {
          method: 'POST',
          body: JSON.stringify({
            action: 'RESOLVE',
            immediate: true,
            winningOutcomeId: outcome.id,
            evidenceNotes: `${String(d.resultRef || '').trim()} — ${String(d.resolutionNote || '').trim()}`.slice(0, 2000)
          })
        }, token)
          .then(async (res) => {
            if (!res?.settlement) {
              await apiCall('/api/admin/markets/' + m.id + '/approve-settlement', { method: 'POST', body: '{}' }, token).catch(() => {});
            }
            await Promise.all([
              syncMarketsFromBackend(),
              syncWalletFromBackend(token, true),
              syncPortfolioFromBackend(token, true),
              typeof window.__cxSyncCreatorWallet === 'function' ? window.__cxSyncCreatorWallet(true) : Promise.resolve()
            ]);
            showMsg('Result published! Winners paid and lost stakes settled to Admin Treasury.');
          })
          .catch(err => {
            syncMarketsFromBackend();
            showMsg(err.message);
          });
      }
    }
  }, true);

  // Persist notification preferences & theme changes to PostgreSQL
  document.addEventListener('change', async function (e) {
    const pref = e.target.closest('[data-pref]');
    if (pref && sb) {
      const token = await getToken();
      if (token && typeof userPrefs === 'function') {
        setTimeout(() => {
          apiCall('/api/auth/preferences', {
            method: 'PUT',
            body: JSON.stringify({ notificationPreferences: userPrefs() })
          }, token).catch(() => {});
        }, 50);
      }
    }
  });

  document.addEventListener('click', async function (e) {
    if (!sb) return;

    const themeBtn = e.target.closest('[data-theme-choice], [data-action="theme"]');
    if (themeBtn) {
      const token = await getToken();
      if (token) {
        setTimeout(() => {
          const pref = typeof state !== 'undefined' ? (state.themePreference || state.theme || 'dark') : 'dark';
          apiCall('/api/auth/preferences', {
            method: 'PUT',
            body: JSON.stringify({ displayPreferences: { theme: pref } })
          }, token).catch(() => {});
        }, 50);
      }
    }

    const viewUserBtn = e.target.closest('[data-view-user]');
    if (viewUserBtn && UUID_RE.test(viewUserBtn.dataset.viewUser || '')) {
      const uid = viewUserBtn.dataset.viewUser;
      const token = await getToken();
      if (token) {
        apiCall('/api/admin/users/' + uid + '/activity', { method: 'GET' }, token).then(data => {
          if (data?.user && typeof wallet !== 'undefined') {
            wallet[uid] = Object.assign({}, wallet[uid] || {}, {
              balance: Number(data.user.available_kobo || 0) / 100
            });
          }
          if (Array.isArray(data?.positions) && typeof positions !== 'undefined') {
            for (let i = positions.length - 1; i >= 0; i--) {
              if (positions[i].userId === uid && (positions[i].__backend || positions[i].__backendAdmin)) positions.splice(i, 1);
            }
            data.positions.forEach(p => {
              const shares = Number(p.shares || 0);
              const costNgn = Number(p.total_cost_kobo || 0) / 100;
              positions.push({
                id: p.id,
                __backend: true,
                userId: uid,
                marketId: p.market_id,
                marketTitle: p.market_title,
                stake: costNgn,
                potentialReturn: shares * 100,
                status: p.market_status === 'RESOLVED' ? 'Settled' : (p.market_status === 'VOIDED' ? 'Voided' : 'Open'),
                date: p.updated_at || new Date().toISOString(),
                selections: [{
                  marketId: p.market_id,
                  marketTitle: p.market_title,
                  selection: p.outcome_label,
                  shares,
                  cost: costNgn,
                  potentialPayout: shares * 100
                }]
              });
            });
          }
          if (typeof transactions !== 'undefined') {
            for (let i = transactions.length - 1; i >= 0; i--) {
              if (transactions[i].userId === uid && (transactions[i].__backend || transactions[i].__backendAdmin)) transactions.splice(i, 1);
            }
            (data?.trades || []).forEach(t => {
              transactions.push({
                id: 'TRD-' + String(t.id).slice(0, 8).toUpperCase(),
                __backend: true,
                userId: uid,
                type: (t.side === 'SELL' ? 'Sell' : 'Buy') + ' · ' + (t.outcome_label || 'Share'),
                method: `${t.market_title || 'Market'} (${Number(t.shares || 0)} shares)`,
                amount: Number(t.net_kobo || t.gross_kobo || 0) / 100,
                status: 'Completed',
                createdAt: t.created_at
              });
            });
            (data?.deposits || []).forEach(d => {
              transactions.push({
                id: d.reference || String(d.id).slice(0, 8).toUpperCase(),
                __backend: true,
                userId: uid,
                type: 'Deposit',
                method: String(d.provider || 'PAYSTACK').toUpperCase(),
                amount: Number(d.amount_kobo || 0) / 100,
                status: d.status || 'PENDING',
                createdAt: d.created_at
              });
            });
            (data?.withdrawals || []).forEach(w => {
              const wStat = String(w.status || 'PENDING').toUpperCase();
              transactions.push({
                id: w.id,
                rawId: w.id,
                reference: w.reference || ('WD-' + String(w.id).slice(0, 8).toUpperCase()),
                __backend: true,
                userId: uid,
                type: 'Withdrawal',
                method: `${w.bank_name || 'Bank'} · ${w.account_number || ''}`,
                amount: Number(w.amount_kobo || 0) / 100,
                status: (wStat === 'APPROVED' || wStat === 'COMPLETED') ? 'Successful withdrawal' : (wStat === 'REJECTED' || wStat === 'FAILED' ? 'Failed' : 'Pending'),
                createdAt: w.created_at
              });
            });
            (data?.ledger || []).forEach(l => {
              if (l.entry_type === 'TRADE_DEBIT' || l.entry_type === 'TRADE_CREDIT') return;
              transactions.push({
                id: 'LDG-' + String(l.id).slice(0, 8).toUpperCase(),
                __backend: true,
                userId: uid,
                type: String(l.entry_type || 'LEDGER').replace(/_/g, ' '),
                method: `${l.direction} · ${l.reference || 'Wallet'}`,
                amount: Number(l.amount_kobo || 0) / 100,
                status: 'Completed',
                createdAt: l.created_at
              });
            });
          }
          if (typeof activityLog !== 'undefined') {
            for (let i = activityLog.length - 1; i >= 0; i--) {
              if (activityLog[i].userId === uid && (activityLog[i].__backend || activityLog[i].__backendAdmin)) activityLog.splice(i, 1);
            }
            (data?.trades || []).forEach(t => {
              activityLog.push({
                __backend: true,
                userId: uid,
                type: `${t.side === 'SELL' ? 'Sold' : 'Bought'} ${Number(t.shares || 0)} ${t.outcome_label || ''} shares`,
                detail: `${t.market_title || 'Market'} · ₦${(Number(t.net_kobo || 0) / 100).toLocaleString('en-NG')}`,
                date: t.created_at
              });
            });
            (data?.ledger || []).forEach(l => {
              activityLog.push({
                __backend: true,
                userId: uid,
                type: String(l.entry_type || 'LEDGER').replace(/_/g, ' '),
                detail: `${l.direction} ₦${(Number(l.amount_kobo || 0) / 100).toLocaleString('en-NG')} · Bal ₦${(Number(l.balance_after_kobo || 0) / 100).toLocaleString('en-NG')}`,
                date: l.created_at
              });
            });
            (data?.auditEvents || []).forEach(a => {
              activityLog.push({
                __backend: true,
                userId: uid,
                type: String(a.action || 'EVENT').replace(/_/g, ' '),
                detail: `${a.entity_type || 'ACCOUNT'} · ${a.entity_id || ''}`,
                date: a.created_at
              });
            });
            (data?.disputes || []).forEach(d => {
              activityLog.push({
                __backend: true,
                userId: uid,
                type: `Dispute (${d.status || 'OPEN'})`,
                detail: `${d.market_title || 'Market'} · ${d.reason || ''}`,
                date: d.created_at
              });
            });
            (data?.suggestions || []).forEach(s => {
              activityLog.push({
                __backend: true,
                userId: uid,
                type: `Market suggestion (${s.status || 'PENDING'})`,
                detail: `${s.title || ''} · ${s.category_slug || ''}`,
                date: s.created_at
              });
            });
          }
          if (typeof openAdminUser === 'function') openAdminUser(uid);
        }).catch(err => {
          showMsg(err?.message || 'Could not load user activity.');
        });
      }
    }

    const statusBtn = e.target.closest('[data-user-status]');
    if (statusBtn) {
      const token = await getToken();
      if (token && UUID_RE.test(statusBtn.dataset.userId || '')) {
        const uid = statusBtn.dataset.userId;
        const next = statusBtn.dataset.userStatus;
        const apiStatus = next === 'suspended' ? 'SUSPENDED' : next === 'deactivated' ? 'RESTRICTED' : next === 'permanently_disabled' ? 'CLOSED' : 'ACTIVE';
        apiCall('/api/admin/users/' + uid + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ status: apiStatus, reason: 'Admin Console status update' })
        }, token).then(() => syncAdminUsersFromBackend(token)).catch(err => showMsg(err.message));
      }
    }

    const adminRoleBtn = e.target.closest('[data-admin-role]');
    if (adminRoleBtn && UUID_RE.test(adminRoleBtn.dataset.adminRole || '') && typeof users !== 'undefined') {
      const token = await getToken();
      const uid = adminRoleBtn.dataset.adminRole;
      const targetUser = users.find(u => u.id === uid);
      if (token && targetUser?.email) {
        const removing = Boolean(targetUser.adminAccess);
        const reqPromise = removing
          ? apiCall('/api/admin/roles/revoke', {
              method: 'POST',
              body: JSON.stringify({ userId: uid, roleCode: targetUser.adminRole || 'PRODUCT_MANAGER' })
            }, token)
          : apiCall('/api/admin/roles/assign', {
              method: 'POST',
              body: JSON.stringify({ email: targetUser.email, roleCode: 'PRODUCT_MANAGER', roleTitle: 'Admin' })
            }, token);
        reqPromise.then(() => {
          syncAdminUsersFromBackend(token);
          syncCurrentUserFromBackend(token);
        }).catch(err => showMsg(err.message));
      }
    }

    const marketOp = e.target.closest('[data-market-op]');
    if (marketOp && UUID_RE.test(marketOp.dataset.marketId || '')) {
      const token = await getToken();
      const op = marketOp.dataset.marketOp;
      const mid = marketOp.dataset.marketId;
      if (token && (op === 'pause' || op === 'resume')) {
        apiCall('/api/admin/markets/' + mid + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ status: op === 'pause' ? 'SUSPENDED' : 'OPEN' })
        }, token)
          .then(() => syncMarketsFromBackend())
          .catch(err => { syncMarketsFromBackend(); showMsg(err.message); });
      } else if (token && op === 'confirm-void') {
        apiCall('/api/admin/markets/' + mid + '/propose-resolution', {
          method: 'POST',
          body: JSON.stringify({ action: 'CANCEL_VOID', immediate: true, evidenceNotes: 'Market voided from Admin Console' })
        }, token)
          .then(async (res) => {
            if (!res?.settlement) {
              await apiCall('/api/admin/markets/' + mid + '/approve-settlement', { method: 'POST', body: '{}' }, token).catch(() => {});
            }
            await Promise.all([
              syncMarketsFromBackend(),
              syncWalletFromBackend(token, true),
              syncPortfolioFromBackend(token, true)
            ]);
            showMsg('Market voided and all unsettled purchases refunded!');
          })
          .catch(err => { syncMarketsFromBackend(); showMsg(err.message); });
      } else if (token && op === 'approve-settlement') {
        apiCall('/api/admin/markets/' + mid + '/approve-settlement', {
          method: 'POST',
          body: '{}'
        }, token).then(async () => {
          await Promise.all([
            syncMarketsFromBackend(),
            syncWalletFromBackend(token, true),
            syncPortfolioFromBackend(token, true),
            typeof window.__cxSyncCreatorWallet === 'function' ? window.__cxSyncCreatorWallet(true) : Promise.resolve()
          ]);
          showMsg('Market settlement approved and payouts credited!');
        }).catch(err => { syncMarketsFromBackend(); showMsg(err.message); });
      } else if (token && op === 'confirm-delete') {
        apiCall('/api/admin/markets/' + mid, { method: 'DELETE' }, token)
          .then(() => syncMarketsFromBackend())
          .catch(err => { syncMarketsFromBackend(); showMsg(err.message); });
      }
    }

    const wdDecisionBtn = e.target.closest('[data-withdrawal-decision]');
    if (wdDecisionBtn) {
      const txEl = document.querySelector('#modalHost .eyebrow');
      const txIdMatch = txEl?.textContent?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      const token = await getToken();
      if (token && txIdMatch) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const act = wdDecisionBtn.dataset.withdrawalDecision;
        const decision = act === 'complete' ? 'COMPLETE' : act === 'approve' ? 'APPROVE' : 'REJECT';
        const bankTransferReference = String(document.getElementById('cxBankTransferRef')?.value || '').trim();
        const notes = String(document.getElementById('cxAdminWdNotes')?.value || '').trim();
        if (decision === 'COMPLETE' && bankTransferReference.length < 3) {
          showMsg('Enter the bank transaction reference (at least 3 characters) first.');
          return;
        }
        wdDecisionBtn.disabled = true;
        const endpoint = decision === 'COMPLETE'
          ? '/api/admin/withdrawals/' + txIdMatch[0] + '/confirm-payment'
          : '/api/admin/withdrawals/' + txIdMatch[0];
        apiCall(endpoint, {
          method: decision === 'COMPLETE' ? 'POST' : 'PATCH',
          body: JSON.stringify(
            decision === 'COMPLETE'
              ? { bankTransferReference, notes: notes || undefined }
              : { decision, notes: notes || undefined }
          )
        }, token).then(() => {
          if (typeof closeModal === 'function') closeModal();
          if (typeof transactions !== 'undefined') {
            transactions.forEach(t => {
              if (t.id === txIdMatch[0] || t.rawId === txIdMatch[0]) {
                t.status = decision === 'COMPLETE' ? 'Completed' : decision === 'APPROVE' ? 'Approved' : 'Rejected';
                if (bankTransferReference) t.bankTransferReference = bankTransferReference;
              }
            });
          }
          if (typeof render === 'function') render();
          syncAdminUsersFromBackend(token);
          syncAdminActivityFromBackend(token, true);
          syncWalletFromBackend(token, true);
          if (decision === 'COMPLETE') {
            showMsg(`Payment confirmed (Ref: ${bankTransferReference}) — withdrawal marked Completed!`);
          } else if (decision === 'APPROVE') {
            showMsg('Withdrawal approved — transfer from business bank account, then confirm with Bank Ref.');
          } else {
            showMsg('Withdrawal rejected & refunded to wallet.');
          }
        }).catch(err => {
          wdDecisionBtn.disabled = false;
          showMsg(err.message);
        });
      }
      return;
    }

    const quickWdBtn = e.target.closest('[data-admin-wd-action]');
    if (quickWdBtn) {
      const wdId = quickWdBtn.dataset.wdId;
      const decision = quickWdBtn.dataset.adminWdAction === 'approve' ? 'APPROVE' : 'REJECT';
      const token = await getToken();
      if (token && wdId) {
        e.preventDefault();
        e.stopImmediatePropagation();
        quickWdBtn.disabled = true;
        apiCall('/api/admin/withdrawals/' + encodeURIComponent(wdId), {
          method: 'PATCH',
          body: JSON.stringify({ decision, reason: decision === 'REJECT' ? 'Rejected by admin from Pending Transactions' : undefined })
        }, token).then(() => {
          if (typeof transactions !== 'undefined') {
            transactions.forEach(t => {
              if (t.id === wdId || t.rawId === wdId) {
                t.status = decision === 'APPROVE' ? 'Approved' : 'Rejected';
              }
            });
          }
          if (typeof render === 'function') render();
          syncAdminActivityFromBackend(token, true);
          syncAdminUsersFromBackend(token);
          syncWalletFromBackend(token, true);
          showMsg(decision === 'APPROVE'
            ? 'Approved! Transfer from your business bank account, then open the item to enter Bank Ref & confirm.'
            : 'Withdrawal rejected & refunded to wallet.');
        }).catch(err => {
          quickWdBtn.disabled = false;
          showMsg(err.message);
        });
      }
      return;
    }

    const quickDepBtn = e.target.closest('[data-admin-dep-action]');
    if (quickDepBtn) {
      const depId = quickDepBtn.dataset.depId;
      const action = quickDepBtn.dataset.adminDepAction;
      const token = await getToken();
      if (token && depId) {
        e.preventDefault();
        e.stopImmediatePropagation();
        quickDepBtn.disabled = true;
        const reqPromise = action === 'verify'
          ? apiCall('/api/admin/deposits/' + encodeURIComponent(depId) + '/verify', { method: 'POST' }, token)
          : apiCall('/api/admin/deposits/' + encodeURIComponent(depId), {
              method: 'PATCH',
              body: JSON.stringify({ decision: action === 'approve' ? 'APPROVE' : 'REJECT' })
            }, token);
        reqPromise.then(res => {
          syncAdminActivityFromBackend(token, true);
          syncAdminUsersFromBackend(token);
          syncWalletFromBackend(token, true);
          showMsg(res?.message || (res?.ok ? 'Deposit updated successfully.' : 'Deposit status updated.'));
        }).catch(err => {
          quickDepBtn.disabled = false;
          showMsg(err.message);
        });
      }
      return;
    }

    const delTxBtn = e.target.closest('[data-admin-delete-tx]');
    if (delTxBtn) {
      const txId = delTxBtn.dataset.adminDeleteTx;
      const kind = delTxBtn.dataset.txKind || 'ledger';
      const token = await getToken();
      if (token && txId) {
        e.preventDefault();
        e.stopImmediatePropagation();
        delTxBtn.disabled = true;
        apiCall('/api/admin/transactions/' + encodeURIComponent(kind) + '/' + encodeURIComponent(txId), {
          method: 'DELETE'
        }, token).then(() => {
          if (typeof transactions !== 'undefined') {
            for (let i = transactions.length - 1; i >= 0; i--) {
              const t = transactions[i];
              if (t.id === txId || t.rawId === txId || t.reference === txId) transactions.splice(i, 1);
            }
          }
          if (typeof render === 'function') render();
          syncAdminActivityFromBackend(token, true);
          showMsg('Transaction deleted from admin dashboard.');
        }).catch(err => {
          delTxBtn.disabled = false;
          showMsg(err.message);
        });
      }
      return;
    }

    const pageNav = e.target.closest('[data-page="admin"]');
    if (pageNav) {
      setTimeout(injectWithdrawalSettingsCard, 30);
      syncAdminUsersFromBackend();
      syncAdminActivityFromBackend(null, true);
      if (typeof isSuperAdmin === 'function' ? isSuperAdmin() : currentUser?.adminRole === 'Super Admin') {
        syncCreatorWalletFromBackend(null, true);
      }
    }

    const watchBtn = e.target.closest('[data-watch-toggle]');
    if (watchBtn && UUID_RE.test(watchBtn.dataset.watchToggle || '')) {
      const token = await getToken();
      if (token) {
        const mid = watchBtn.dataset.watchToggle;
        const already = typeof isWatched === 'function' && isWatched(mid);
        apiCall('/api/community/watchlist/' + mid, { method: already ? 'DELETE' : 'POST' }, token).catch(() => {});
      }
    }

    const delEventBtn = e.target.closest('[data-delete-campus-event]');
    if (delEventBtn && UUID_RE.test(delEventBtn.dataset.deleteCampusEvent || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/community/events/' + delEventBtn.dataset.deleteCampusEvent, { method: 'DELETE' }, token).catch(() => {});
      }
    }

    const hidePostBtn = e.target.closest('[data-hide-post]');
    if (hidePostBtn && UUID_RE.test(hidePostBtn.dataset.hidePost || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/community/posts/' + hidePostBtn.dataset.hidePost + '/hide', { method: 'PATCH', body: '{}' }, token).catch(() => {});
      }
    }

    const removeAlertBtn = e.target.closest('[data-remove-alert]');
    if (removeAlertBtn && UUID_RE.test(removeAlertBtn.dataset.removeAlert || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/community/price-alerts/' + removeAlertBtn.dataset.removeAlert, { method: 'DELETE' }, token).catch(() => {});
      }
    }

    const delPosBtn = e.target.closest('[data-delete-position]');
    if (delPosBtn) {
      const pid = delPosBtn.dataset.deletePosition || '';
      const posObj = (typeof positions !== 'undefined') && positions.find(x => x.id === pid);
      const idsToDelete = Array.isArray(posObj?.__backendIds) && posObj.__backendIds.length
        ? posObj.__backendIds.filter(id => UUID_RE.test(id || ''))
        : (UUID_RE.test(pid) ? [pid] : []);
      if (idsToDelete.length) {
        const token = await getToken();
        if (token) {
          Promise.all(idsToDelete.map(id => apiCall('/api/trades/portfolio/' + id, { method: 'DELETE' }, token)))
            .then(() => syncPortfolioFromBackend(token, true))
            .catch(err => showMsg(err.message));
        }
      }
    }

    const sugBtn = e.target.closest('[data-suggestion-op]');
    if (sugBtn && UUID_RE.test(sugBtn.dataset.suggestionId || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/admin/suggestions/' + sugBtn.dataset.suggestionId, {
          method: 'PATCH',
          body: JSON.stringify({ status: sugBtn.dataset.suggestionOp })
        }, token).then(() => {
          syncAdminActivityFromBackend(token, true);
          showMsg('Suggestion updated.');
        }).catch(err => showMsg(err.message));
      }
    }

    const supBtn = e.target.closest('[data-support-op]');
    if (supBtn && UUID_RE.test(supBtn.dataset.supportId || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/admin/support/' + supBtn.dataset.supportId, {
          method: 'PATCH',
          body: JSON.stringify({ status: supBtn.dataset.supportOp })
        }, token).then(() => {
          syncAdminActivityFromBackend(token, true);
          showMsg('Support ticket updated.');
        }).catch(err => showMsg(err.message));
      }
    }

    const revSessBtn = e.target.closest('[data-revoke-session]');
    if (revSessBtn && UUID_RE.test(revSessBtn.dataset.revokeSession || '')) {
      const token = await getToken();
      if (token) {
        apiCall('/api/auth/sessions/' + revSessBtn.dataset.revokeSession, { method: 'DELETE' }, token)
          .then(() => apiCall('/api/auth/sessions', { method: 'GET' }, token))
          .then(sRes => {
            if (Array.isArray(sRes?.sessions)) window.__cxUserSessions = sRes.sessions;
            safeRenderIfIdle();
      if (typeof window.maybeShowSettledResultCards === 'function') {
        setTimeout(() => window.maybeShowSettledResultCards(), 250);
      }
            showMsg('Session revoked.');
          })
          .catch(err => showMsg(err.message));
      }
    }

    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'mark-notifications-read') {
      const token = await getToken();
      if (token) apiCall('/api/community/notifications/read-all', { method: 'POST', body: '{}' }, token).catch(() => {});
    } else if (action === 'google-auth') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof state !== 'undefined' && state.page === 'register') {
        try { localStorage.setItem('cx_pending_new_user_tour', '1'); } catch {}
      }
      const prevHtml = el.innerHTML;
      el.disabled = true;
      el.textContent = 'Connecting to Google…';
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          queryParams: { prompt: 'select_account' }
        }
      });
      if (error) {
        el.disabled = false;
        el.innerHTML = prevHtml;
        showMsg(error.message || 'Could not start Google sign-in.');
      }
    } else if (action === 'forgot-password') {
      e.preventDefault();
      e.stopImmediatePropagation();
      openForgotPasswordCard();
    } else if (action === 'logout') {
      e.preventDefault();
      e.stopImmediatePropagation();
      welcomeTriggeredForSession = false;
      await sb.auth.signOut();
      if (typeof currentUser !== 'undefined') currentUser = null;
      if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
      if (typeof state !== 'undefined') { state.slip = []; state.page = 'landing'; }
      if (typeof render === 'function') render();
    }
  }, true);

  function hasStoredSupabaseSession() {
    try {
      return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token') && Boolean(localStorage.getItem(k)));
    } catch {
      return false;
    }
  }

  function initMobileSwipeTabs() {
    let startX = 0;
    let startY = 0;
    let tracking = false;
    document.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target.closest('.cx-bottom-nav, .cx-subnav, input, textarea, select')) return;
      if (!document.querySelector('.cx-subnav .cx-subnav-btn')) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const btns = Array.from(document.querySelectorAll('.cx-subnav .cx-subnav-btn'));
      if (btns.length < 2) return;
      const activeIdx = btns.findIndex(b => b.classList.contains('active'));
      if (activeIdx === -1) return;
      const nextIdx = dx < 0 ? activeIdx + 1 : activeIdx - 1;
      if (nextIdx >= 0 && nextIdx < btns.length) btns[nextIdx].click();
    }, { passive: true });
  }

  let initialHydrationDone = false;
  function showHydrationSkeletonIfNeeded() {
    if (initialHydrationDone) return;
    const content = document.querySelector('.content');
    if (!content || document.getElementById('cxHydrationSkeleton')) return;
    const activePage = typeof state !== 'undefined' ? state.page : '';
    if (activePage !== 'overview' && activePage !== 'wallet' && activePage !== 'markets') return;
    const sk = document.createElement('div');
    sk.id = 'cxHydrationSkeleton';
    sk.className = 'cx-skeleton-banner';
    sk.innerHTML = '<div class="cx-skeleton cx-skeleton-row"></div><div class="cx-skeleton cx-skeleton-card"></div>';
    content.prepend(sk);
    setTimeout(() => {
      initialHydrationDone = true;
      document.getElementById('cxHydrationSkeleton')?.remove();
    }, 8000);
  }

  window.__cxPullRefreshSync = async function () {
    lastMarketsSig = '';
    lastWalletSig = '';
    const token = await getToken().catch(() => null);
    await Promise.allSettled([
      syncMarketsFromBackend(),
      token ? syncWalletFromBackend(token, true) : Promise.resolve(),
      token ? syncPortfolioFromBackend(token, true) : Promise.resolve(),
      token ? syncNotificationsFromBackend(token) : Promise.resolve(),
      token && typeof currentUser !== 'undefined' && currentUser?.adminAccess ? syncAdminUsersFromBackend(token) : Promise.resolve(),
    ]);
    if (typeof render === 'function') render();
  };

  window.addEventListener('DOMContentLoaded', async function () {
    initMobileSwipeTabs();
    showHydrationSkeletonIfNeeded();
    Promise.resolve(syncMarketsFromBackend()).finally(() => {
      initialHydrationDone = true;
      document.getElementById('cxHydrationSkeleton')?.remove();
    });
    connectLiveWs();
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncMarketsFromBackend();
        syncNotificationsFromBackend();
        syncWalletFromBackend();
        syncPortfolioFromBackend();
        syncCurrentUserFromBackend();
        if (typeof state !== 'undefined' && state.page === 'leaderboard') syncLeaderboardFromBackend();
        if (typeof state !== 'undefined' && state.page === 'support') syncUserSupportFromBackend();
        if (typeof currentUser !== 'undefined' && currentUser?.adminAccess) {
          syncAdminUsersFromBackend();
        }
      }
    }, 5000);

    document.addEventListener('click', function (ev) {
      if (ev.target.closest('.notification-bell') || ev.target.closest('[data-page="notifications"]')) {
        getToken().then(token => {
          if (token) apiCall('/api/community/notifications/read-all', { method: 'POST', body: '{}' }, token).catch(() => {});
        });
      }
    });

    if (!sb) return;
    const isRecovery = window.location.hash.includes('type=recovery');
    const isOAuthCallback = !isRecovery && (window.location.hash.includes('access_token') || window.location.search.includes('code='));

    // Immediately show welcome loading screen on refresh/re-open if already signed in on this device
    if (!isRecovery && (isOAuthCallback || hasStoredSupabaseSession() || (typeof currentUser !== 'undefined' && currentUser))) {
      if (typeof state !== 'undefined') {
        state.page = 'welcome';
        if (typeof render === 'function') render();
      }
    }

    const urlParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const authErrorDesc = urlParams.get('error_description') || hashParams.get('error_description') || urlParams.get('error') || hashParams.get('error');
    if (authErrorDesc) {
      showMsg(decodeURIComponent(String(authErrorDesc).replace(/\+/g, ' ')));
      history.replaceState(null, '', window.location.pathname);
    }

    const tokenHash = urlParams.get('token_hash');
    const otpType = urlParams.get('type') || hashParams.get('type');
    if (tokenHash && otpType) {
      const { error: verifyErr } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
      if (verifyErr) showMsg(verifyErr.message || 'Verification link expired or invalid. Please request a new one.');
      else if (otpType === 'recovery') recoveryPending = true;
      history.replaceState(null, '', window.location.pathname);
    }

    const pkceCode = urlParams.get('code');
    const hashAccess = hashParams.get('access_token');
    const hashRefresh = hashParams.get('refresh_token');
    const isAuthCallback = Boolean(tokenHash || pkceCode || hashAccess);

    let { data } = await sb.auth.getSession();
    const CX_SESSION_EPOCH = '2026-12-10-onboarding-reset-1';
    try {
      if (!isAuthCallback && localStorage.getItem('cx_session_epoch_v1') !== CX_SESSION_EPOCH) {
        localStorage.setItem('cx_session_epoch_v1', CX_SESSION_EPOCH);
        const sessEmail = String(data?.session?.user?.email || (typeof currentUser !== 'undefined' && currentUser?.email) || '').trim().toLowerCase();
        if (sessEmail !== 'progjossytech@gmail.com') {
          if (data?.session) {
            await sb.auth.signOut().catch(() => {});
            data = { session: null };
          }
          if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
          if (typeof currentUser !== 'undefined') currentUser = null;
          try {
            localStorage.removeItem('cx_active_slip_v1');
            localStorage.removeItem('cx_mobile_onboarded_v1');
            sessionStorage.removeItem('cx_mobile_onboarded_v1');
          } catch {}
          if (typeof state !== 'undefined') state.page = 'landing';
        }
      } else if (isAuthCallback) {
        localStorage.setItem('cx_session_epoch_v1', CX_SESSION_EPOCH);
      }
    } catch {}
    if (!data?.session && pkceCode) {
      const { data: exData, error: exErr } = await sb.auth.exchangeCodeForSession(pkceCode);
      if (exErr) {
        showMsg('Your email is confirmed! Please sign in with your email and password.');
        if (typeof state !== 'undefined') { state.page = 'login'; if (typeof render === 'function') render(); }
      } else if (exData?.session) {
        data = { session: exData.session };
      }
      history.replaceState(null, '', window.location.pathname);
    }
    if (!data?.session && hashAccess && hashRefresh) {
      const { data: setData } = await sb.auth.setSession({ access_token: hashAccess, refresh_token: hashRefresh }).catch(() => ({ data: null }));
      if (setData?.session) data = { session: setData.session };
    }
    const payRef = urlParams.get('reference') || urlParams.get('trxref') || urlParams.get('transaction_ref');
    const verifyCheckoutDeposit = (ref, accessToken, userObj) => {
      return apiCall('/api/wallet/deposits/verify/' + encodeURIComponent(ref), { method: 'GET' }, accessToken)
        .then(res => {
          const balAfter = Number(res.balanceAfterKobo || 0) / 100;
          const depAmt = Number(res.amountKobo || res.amount_kobo || 0) / 100;
          if (res.ok === false || res.status === 'PENDING') {
            if (typeof openMoneySuccessCard === 'function') {
              openMoneySuccessCard({
                type: 'deposit',
                status: 'pending',
                title: 'Payment Pending Confirmation',
                subtitle: res.error || 'Paystack has not confirmed this payment yet. You can check again in a moment.',
                amount: depAmt,
                reference: ref,
                destination: 'Paystack Checkout',
                statusLabel: 'Pending (' + (res.paystackStatus || 'awaiting confirmation') + ')',
                onRetry: (btn) => {
                  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
                  verifyCheckoutDeposit(ref, accessToken, userObj);
                }
              });
            } else {
              showMsg(res.error || 'Payment is still pending confirmation.');
            }
            return;
          }
          if (typeof wallet !== 'undefined' && userObj) {
            wallet[userObj.id] = Object.assign({}, wallet[userObj.id] || {}, { balance: balAfter });
          }
          if (typeof persist === 'function') persist();
          if (typeof render === 'function') render();
          if (typeof openMoneySuccessCard === 'function') {
            openMoneySuccessCard({
              type: 'deposit',
              status: 'success',
              title: res.alreadyCredited ? 'Deposit Already Confirmed' : 'Deposit Successful',
              subtitle: res.alreadyCredited
                ? 'This Paystack payment was already verified and credited to your wallet.'
                : 'Your Paystack payment has been verified and credited.',
              amount: depAmt || balAfter,
              reference: ref,
              destination: 'Paystack Checkout',
              statusLabel: 'Successful',
              balanceAfter: balAfter
            });
          } else {
            showMsg(res.alreadyCredited ? 'Deposit already verified.' : 'Paystack deposit verified and credited!');
          }
          syncWalletFromBackend(accessToken, true);
        })
        .catch(err => {
          const d = err?.data || {};
          const depAmt = Number(d.amountKobo || 0) / 100;
          const isPending = d.status === 'PENDING';
          if (typeof openMoneySuccessCard === 'function') {
            openMoneySuccessCard({
              type: 'deposit',
              status: isPending ? 'pending' : 'failed',
              title: isPending ? 'Payment Pending Confirmation' : 'Checkout Payment Failed',
              subtitle: isPending
                ? 'Your payment is still being processed by Paystack.'
                : 'We could not verify this Paystack checkout payment.',
              amount: depAmt,
              reference: ref,
              destination: 'Paystack Checkout',
              statusLabel: isPending ? 'Pending' : ('Failed' + (d.paystackStatus ? ' (' + d.paystackStatus + ')' : '')),
              reason: err?.message || 'Verification failed',
              onRetry: isPending
                ? (btn) => {
                    if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
                    verifyCheckoutDeposit(ref, accessToken, userObj);
                  }
                : null
            });
          } else {
            showMsg(err.message);
          }
        });
    };
    if (payRef && data?.session?.access_token) {
      verifyCheckoutDeposit(payRef, data.session.access_token, data.session.user)
        .finally(() => {
          history.replaceState(null, '', window.location.pathname);
        });
    }
    if (isRecovery && data?.session) {
      openSetNewPasswordCard();
    } else if (data?.session && !recoveryPending) {
      await syncSessionToApp(data.session, true);
      if (isOAuthCallback) history.replaceState(null, '', window.location.pathname);
    } else if (!isRecovery && typeof state !== 'undefined' && state.page === 'welcome') {
      // Session expired or invalid: return cleanly to landing page so it never gets stuck
      if (typeof currentUser !== 'undefined') currentUser = null;
      if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
      state.page = 'landing';
      if (typeof render === 'function') render();
    }

    sb.auth.onAuthStateChange(async function (event, session) {
      if (event === 'PASSWORD_RECOVERY') {
        openSetNewPasswordCard();
        return;
      }
      if (event === 'SIGNED_IN' && session && !recoveryPending) {
        await syncSessionToApp(session, true);
      }
      if (event === 'SIGNED_OUT') {
        lastSyncedSessionToken = '';
        welcomeTriggeredForSession = false;
        if (typeof currentUser !== 'undefined') currentUser = null;
        if (typeof state !== 'undefined') state.page = 'landing';
        if (typeof render === 'function') render();
      }
    });
  });
})();
