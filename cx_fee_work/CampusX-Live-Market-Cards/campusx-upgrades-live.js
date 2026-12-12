// CampusX Live-Market-Cards Upgrades: Auto-Withdrawal persistence, Daily Streak, Live Ticker, Admin Revenue & Bulk Templates
(() => {
  'use strict';

  const API_BASE = window.CAMPUSX_API_BASE || 'https://campusx-99l2.onrender.com';
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => '₦' + Number(v || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 });

  async function getToken() {
    try {
      const sb = window.__campusxSupabaseClient || window.supabaseClient;
      if (sb?.auth?.getSession) {
        const { data } = await sb.auth.getSession();
        if (data?.session?.access_token) return data.session.access_token;
      }
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          if (parsed?.access_token) return parsed.access_token;
        }
      }
    } catch {}
    return '';
  }

  async function api(path, opts = {}) {
    const token = await getToken();
    const res = await fetch(API_BASE + path, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  // 1. Live Ticker & Daily Streak on Overview
  async function enhanceOverview() {
    if (typeof state === 'undefined' || state.page !== 'overview') return;
    const appEl = document.getElementById('app');
    const hero = appEl?.querySelector('.overview-hero, .welcome-hero, .page-heading');
    if (!hero) return;

    if (!document.getElementById('cxLiveTickerHost')) {
      const ticker = document.createElement('div');
      ticker.id = 'cxLiveTickerHost';
      ticker.style.cssText = 'display:flex;align-items:center;gap:10px;padding:9px 12px;margin:10px 0;border-radius:14px;border:1px solid var(--line,rgba(255,255,255,.1));background:var(--panel,rgba(255,255,255,.04));overflow-x:auto;scrollbar-width:none';
      ticker.innerHTML = `<span style="flex-shrink:0;font-size:10px;font-weight:800;padding:4px 8px;border-radius:999px;background:#16a36a22;color:#22c55e">● LIVE FEED</span><div id="cxLiveTickerItems" style="display:flex;gap:10px;white-space:nowrap;font-size:12px">Loading recent predictions…</div>`;
      hero.insertAdjacentElement('afterend', ticker);
      api('/api/markets/ticker/recent')
        .then((res) => {
          const host = document.getElementById('cxLiveTickerItems');
          if (!host) return;
          const items = res?.ticker || [];
          host.innerHTML = items.length
            ? items
                .slice(0, 10)
                .map((t) => `<span style="padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.06)"><b>${esc(t.collegeCode)}</b> ${t.side === 'SELL' ? 'sold' : 'bought'} ${money(t.amountNgn)} on <b>${esc(t.outcomeCode)}</b></span>`)
                .join('')
            : '<span style="opacity:.7">Be the first to place a prediction today!</span>';
        })
        .catch(() => {});
    }

    if (!document.getElementById('cxDailyStreakHost')) {
      const card = document.createElement('div');
      card.id = 'cxDailyStreakHost';
      card.className = 'panel';
      card.style.cssText = 'margin:10px 0;padding:13px 15px;border:1px solid rgba(34,197,94,.3);background:linear-gradient(135deg,rgba(22,163,74,.14),rgba(11,104,68,.04))';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <b style="font-size:14px;display:inline-flex;align-items:center;gap:6px"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c.5 3.5-2 5.5-2 8.5a4 4 0 0 0 8 0c0-2.5-1.5-4.5-3-6.5"/></svg> Daily Streak Bonus</b>
            <div id="cxStreakSub" style="font-size:12px;opacity:.8">Check in daily for free trading points (₦10–₦50)</div>
          </div>
          <button type="button" class="btn" id="cxStreakClaimBtn" style="padding:8px 14px;font-size:12px">Claim daily bonus</button>
        </div>
      `;
      document.getElementById('cxLiveTickerHost')?.insertAdjacentElement('afterend', card);
      api('/api/community/streak')
        .then((s) => {
          const btn = document.getElementById('cxStreakClaimBtn');
          const sub = document.getElementById('cxStreakSub');
          if (sub) sub.textContent = `Current streak: ${s.streakDays || 0} day(s) · Next reward: ₦${s.nextRewardNgn || 10}`;
          if (btn) {
            if (s.checkedInToday) {
              btn.disabled = true;
              btn.textContent = '✓ Claimed today';
            } else {
              btn.textContent = `Claim +₦${s.nextRewardNgn || 10}`;
            }
          }
        })
        .catch(() => {});
    }
  }

  // 2. Persistent Admin Enhancements: Auto-Withdrawal Card, Revenue Analytics, Bulk Templates & Ambassadors
  async function enhanceAdmin() {
    if (typeof state === 'undefined' || state.page !== 'admin') return;
    const anchor = document.querySelector('.cx-admin-hero') || document.querySelector('.page-heading');
    if (!anchor) return;

    if (!document.getElementById('cxAdminLiveExtras')) {
      const wrap = document.createElement('section');
      wrap.id = 'cxAdminLiveExtras';
      wrap.className = 'panel';
      wrap.style.cssText = 'margin-bottom:16px;display:grid;gap:14px';
      wrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <div class="eyebrow">REVENUE &amp; GROWTH</div>
            <strong style="font-size:15px">Platform Fee Analytics &amp; Quick Tools</strong>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn secondary" data-cx-bulk="debate" style="padding:7px 11px;font-size:12px">Launch Debate Pack</button>
            <button type="button" class="btn secondary" data-cx-bulk="football" style="padding:7px 11px;font-size:12px">Football Pack</button>
            <button type="button" class="btn secondary" data-cx-bulk="sug" style="padding:7px 11px;font-size:12px">SUG Pack</button>
          </div>
        </div>
        <div id="cxAdminRevSummary" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
          <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,.04)"><small style="opacity:.7">Trading Fees (2%)</small><div id="cxLiveRevTrade" style="font-weight:800;font-size:16px">—</div></div>
          <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,.04)"><small style="opacity:.7">Withdrawal Fees (8%)</small><div id="cxLiveRevWd" style="font-weight:800;font-size:16px">—</div></div>
          <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,.04)"><small style="opacity:.7">Total Revenue</small><div id="cxLiveRevTot" style="font-weight:800;font-size:16px;color:#22c55e">—</div></div>
        </div>
        <form id="cxLiveAmbForm" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input name="code" required placeholder="Ambassador code (e.g. COLENG)" style="flex:1;min-width:150px;padding:8px 10px;border-radius:10px;border:1px solid var(--line,rgba(255,255,255,.15));background:transparent;color:inherit">
          <input name="ownerEmail" type="email" required placeholder="Ambassador email" style="flex:1;min-width:180px;padding:8px 10px;border-radius:10px;border:1px solid var(--line,rgba(255,255,255,.15));background:transparent;color:inherit">
          <button type="submit" class="btn" style="padding:8px 14px;font-size:12px">+ Create Ambassador Code</button>
        </form>
      `;
      anchor.insertAdjacentElement('afterend', wrap);

      api('/api/admin/revenue-analytics')
        .then((r) => {
          if (document.getElementById('cxLiveRevTrade')) document.getElementById('cxLiveRevTrade').textContent = money((r.totalTradingFeesKobo || 0) / 100);
          if (document.getElementById('cxLiveRevWd')) document.getElementById('cxLiveRevWd').textContent = money((r.totalWithdrawalFeesKobo || 0) / 100);
          if (document.getElementById('cxLiveRevTot')) document.getElementById('cxLiveRevTot').textContent = money((r.totalRevenueKobo || 0) / 100);
        })
        .catch(() => {});
    }

    // Always ensure Auto-Withdrawal card is hydrated even after re-renders
    if (!document.getElementById('cxWithdrawalModeCard')) {
      api('/api/admin/withdrawal-settings')
        .then((cfg) => {
          window.__cxWithdrawalSettings = cfg;
          if (typeof window.__cxInjectWithdrawalCard === 'function') window.__cxInjectWithdrawalCard();
        })
        .catch(() => {});
    }
  }

  document.addEventListener('click', async (e) => {
    if (e.target.closest('#cxStreakClaimBtn')) {
      const btn = document.getElementById('cxStreakClaimBtn');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await api('/api/community/streak/checkin', { method: 'POST' });
        if (typeof toast === 'function') toast(res.alreadyCheckedIn ? 'Already claimed today!' : `🔥 Day ${res.streakDays} streak! +₦${res.rewardNgn} added!`);
        btn.textContent = '✓ Claimed today';
      } catch (err) {
        btn.disabled = false;
        if (typeof toast === 'function') toast(err.message);
      }
      return;
    }

    const bulkBtn = e.target.closest('[data-cx-bulk]');
    if (bulkBtn) {
      const key = bulkBtn.dataset.cxBulk;
      const closesAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      const packs = {
        debate: [
          { title: 'Will COLENG reach the Collegiate Debate Finals?', categorySlug: 'academics', description: 'FUNAABSU Literary & Debating Society', marketType: 'BINARY', liquidityB: 150, feeBps: 200, closesAt, resolutionCriteria: 'Resolves YES if COLENG reaches the Finals.', resolutionSource: 'FUNAABSU Literary & Debating Society', outcomes: [{ code: 'YES', label: 'YES', initialProbability: 0.55 }, { code: 'NO', label: 'NO', initialProbability: 0.45 }] },
          { title: 'Will COLCOMPS win their Debate Quarterfinal?', categorySlug: 'academics', description: 'FUNAABSU Literary & Debating Society', marketType: 'BINARY', liquidityB: 150, feeBps: 200, closesAt, resolutionCriteria: 'Resolves YES if COLCOMPS wins their round.', resolutionSource: 'FUNAABSU Literary & Debating Society', outcomes: [{ code: 'YES', label: 'YES', initialProbability: 0.52 }, { code: 'NO', label: 'NO', initialProbability: 0.48 }] },
        ],
        football: [
          { title: 'Inter-College Cup: Will COLENG beat COLPHYS in 90 mins?', categorySlug: 'sports', description: 'Inter-College football matchday', marketType: 'BINARY', liquidityB: 150, feeBps: 200, closesAt, resolutionCriteria: 'Resolves YES if COLENG wins in 90 minutes.', resolutionSource: 'FUNAAB Sports Council', outcomes: [{ code: 'YES', label: 'YES', initialProbability: 0.54 }, { code: 'NO', label: 'NO', initialProbability: 0.46 }] },
          { title: 'Inter-College Cup: Over 2.5 goals in COLBIOS vs COLAMRUD?', categorySlug: 'sports', description: 'Total regular-time goals', marketType: 'BINARY', liquidityB: 150, feeBps: 200, closesAt, resolutionCriteria: 'Resolves YES if 3+ goals are scored.', resolutionSource: 'FUNAAB Sports Council', outcomes: [{ code: 'YES', label: 'YES', initialProbability: 0.50 }, { code: 'NO', label: 'NO', initialProbability: 0.50 }] },
        ],
        sug: [
          { title: 'SUG Elections: Will voter turnout exceed 60%?', categorySlug: 'campus-life', description: 'Campus election turnout', marketType: 'BINARY', liquidityB: 150, feeBps: 200, closesAt, resolutionCriteria: 'Resolves YES if turnout exceeds 60%.', resolutionSource: 'FUNAABSU Electoral Committee', outcomes: [{ code: 'YES', label: 'YES', initialProbability: 0.52 }, { code: 'NO', label: 'NO', initialProbability: 0.48 }] },
        ],
      };
      const pack = packs[key];
      if (!pack || !confirm(`Publish ${pack.length} ${key.toUpperCase()} markets now?`)) return;
      bulkBtn.disabled = true;
      try {
        const res = await api('/api/admin/markets/bulk', { method: 'POST', body: JSON.stringify({ markets: pack }) });
        if (typeof toast === 'function') toast(`Published ${res.count || pack.length} markets!`);
      } catch (err) {
        if (typeof toast === 'function') toast(err.message);
      } finally {
        bulkBtn.disabled = false;
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'cxLiveAmbForm') return;
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api('/api/admin/ambassadors', {
        method: 'POST',
        body: JSON.stringify({
          code: String(f.get('code') || '').trim(),
          ownerEmail: String(f.get('ownerEmail') || '').trim(),
          label: 'Campus Ambassador',
        }),
      });
      e.target.reset();
      if (typeof toast === 'function') toast('Ambassador code created!');
    } catch (err) {
      if (typeof toast === 'function') toast(err.message);
    }
  });

  function boot() {
    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        enhanceOverview();
        enhanceAdmin();
      }).observe(appEl, { childList: true });
    }
    setTimeout(() => {
      enhanceOverview();
      enhanceAdmin();
    }, 600);
  }

  if (document.readyState !== 'loading') boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
