/* CampusX Backend & Supabase Auth Bridge (preserves existing UI 100%) */
(function () {
  const SUPABASE_URL = 'https://curwpzacuhdxdptgucxz.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_4IcOLLY-g3v9tYdIZlMdvQ_5OLnqnkx';
  const API_BASE = /^(localhost|127\.0\.0\.1)$/i.test(location.hostname)
    ? 'http://localhost:4000'
    : 'https://campusx-99l2.onrender.com';

  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  }) : null;

  let welcomeTriggeredForSession = false;

  function showMsg(text) {
    if (typeof window.toast === 'function') {
      window.toast(text);
    } else {
      alert(text);
    }
  }

  async function getToken() {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data?.session?.access_token || null;
  }

  async function apiCall(path, options, token) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const headers = Object.assign({ 'Content-Type': 'application/json' }, (options && options.headers) || {});
    if (token) headers['Authorization'] = 'Bearer ' + token;
    try {
      const res = await fetch(API_BASE + path, Object.assign({}, options || {}, { headers, signal: controller.signal }));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || ('Request failed (' + res.status + ')'));
        err.status = res.status;
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function syncSessionToApp(session, enterWorkspace) {
    if (!session || !session.access_token || !session.user) return;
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
    const mappedStatus = rawStatus === 'SUSPENDED' ? 'suspended' : rawStatus === 'CLOSED' ? 'permanently_disabled' : rawStatus === 'RESTRICTED' ? 'deactivated' : 'active';

    const mappedUser = {
      id: me?.id || sbUser.id,
      name: fullName,
      username,
      email,
      phone: me?.phone || '',
      department: me?.department || '',
      campus: me?.campus || 'FUNAAB',
      adminRole: isSuper ? 'Super Admin' : (isAdm ? (me?.roles?.[0] || 'Admin') : ''),
      creatorAccess: isSuper,
      adminAccess: isAdm,
      active: rawStatus === 'ACTIVE' || rawStatus === 'RESTRICTED',
      accountStatus: mappedStatus,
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

      apiCall('/api/wallet', { method: 'GET' }, token).then(w => {
        if (w?.wallet && typeof wallet !== 'undefined') {
          wallet[mappedUser.id] = Object.assign({}, wallet[mappedUser.id], {
            balance: Number(w.wallet.available_kobo || 0) / 100
          });
          if (typeof persist === 'function') persist();
          if (typeof render === 'function') render();
        }
      }).catch(() => {});

      if (isAdm) {
        apiCall('/api/admin/users', { method: 'GET' }, token).then(res => {
          if (Array.isArray(res?.users) && typeof users !== 'undefined') {
            res.users.forEach(u => {
              const roles = Array.isArray(u.admin_roles) ? u.admin_roles : [];
              const uSuper = roles.includes('SUPER_ADMIN') || roles.includes('CEO');
              const uAdm = roles.length > 0;
              const st = (u.status || 'ACTIVE').toUpperCase();
              const entry = {
                id: u.id,
                name: u.full_name || u.email,
                username: u.username || (u.email || '').split('@')[0],
                email: (u.email || '').toLowerCase(),
                department: u.department || '',
                adminRole: uSuper ? 'Super Admin' : (uAdm ? roles[0] : ''),
                creatorAccess: uSuper,
                adminAccess: uAdm,
                active: st === 'ACTIVE' || st === 'RESTRICTED',
                accountStatus: st === 'SUSPENDED' ? 'suspended' : st === 'CLOSED' ? 'permanently_disabled' : st === 'RESTRICTED' ? 'deactivated' : 'active',
                createdAt: u.created_at
              };
              const i = users.findIndex(x => x.id === entry.id || (x.email && x.email.toLowerCase() === entry.email));
              if (i >= 0) users[i] = Object.assign({}, users[i], entry);
              else users.push(entry);
              if (typeof wallet !== 'undefined') {
                wallet[entry.id] = Object.assign({}, wallet[entry.id] || {}, { balance: Number(u.available_kobo || 0) / 100 });
              }
            });
            if (typeof persist === 'function') persist();
            if (typeof render === 'function') render();
          }
        }).catch(() => {});
      }

      if (typeof persist === 'function') persist();
      if (enterWorkspace && !welcomeTriggeredForSession && typeof state !== 'undefined') {
        welcomeTriggeredForSession = true;
        state.page = 'welcome';
        if (typeof render === 'function') render();
        clearTimeout(state.welcomeTimer);
        state.welcomeTimer = setTimeout(() => {
          if (typeof continueFromWelcome === 'function') continueFromWelcome();
        }, 2700);
      } else if (typeof render === 'function') {
        if (typeof state !== 'undefined' && ['landing', 'login', 'register'].includes(state.page)) {
          state.page = 'overview';
        }
        render();
      }
    } catch (e) {
      console.error('CampusX bridge sync error:', e);
    }
  }

  // Capture #authForm, profile update, and password change submits
  document.addEventListener('submit', async function (e) {
    const form = e.target;
    if (!form || !sb) return;

    // 1. Auth Login / Register
    if (form.id === 'authForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      const mode = form.dataset.mode;

      if (mode === 'register') {
        if (data.password !== data.confirmPassword) {
          showMsg('Your passwords do not match.');
          return;
        }
        if (!data.terms) {
          showMsg('Please accept the Terms and Privacy Policy to continue.');
          return;
        }
        const username = String(data.username || '').trim().replace(/^@/, '');
        const { data: res, error } = await sb.auth.signUp({
          email: String(data.email || '').trim(),
          password: String(data.password || ''),
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: String(data.name || '').trim(),
              username,
              phone: String(data.phone || '').trim(),
              department: String(data.department || '').trim(),
              campus: 'FUNAAB'
            }
          }
        });
        if (error) { showMsg(error.message); return; }
        if (res?.user && Array.isArray(res.user.identities) && res.user.identities.length === 0) {
          showMsg('An account with this email already exists. Please sign in.');
          return;
        }
        if (res?.session) {
          welcomeTriggeredForSession = false;
          await syncSessionToApp(res.session, true);
        } else {
          showMsg('Confirmation email sent! Check your Gmail inbox and click the link to verify your account.');
        }
        return;
      }

      let loginEmail = String(data.identity || '').trim();
      if (!loginEmail.includes('@')) {
        try {
          const resolved = await apiCall('/api/auth/resolve-identity', {
            method: 'POST',
            body: JSON.stringify({ identity: loginEmail })
          });
          loginEmail = resolved.email;
        } catch (err) {
          showMsg(err.message || 'The login details are not recognised.');
          return;
        }
      }

      const { data: res, error } = await sb.auth.signInWithPassword({
        email: loginEmail,
        password: String(data.password || '')
      });
      if (error) { showMsg(error.message); return; }
      if (res?.session) {
        welcomeTriggeredForSession = false;
        await syncSessionToApp(res.session, true);
      }
      return;
    }

    // 2. Profile Management submit
    if (form.id === 'profileForm') {
      const token = await getToken();
      if (!token) return;
      const d = Object.fromEntries(new FormData(form));
      apiCall('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: d.name ? String(d.name).trim() : undefined,
          phone: d.phone ? String(d.phone).trim() : null,
          campus: d.college ? String(d.college).trim() : undefined,
          department: d.department ? String(d.department).trim() : null
        })
      }, token).catch(err => showMsg(err.message));
      return;
    }

    // 3. Password Change submit (updates real Supabase Auth password hash)
    if (form.id === 'changePasswordForm') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const d = Object.fromEntries(new FormData(form));
      if (String(d.newPassword || '').length < 8) {
        showMsg('Use at least 8 characters for your new password.');
        return;
      }
      if (d.newPassword !== d.confirmPassword) {
        showMsg('The new passwords do not match.');
        return;
      }
      const { error } = await sb.auth.updateUser({ password: String(d.newPassword) });
      if (error) showMsg(error.message);
      else {
        form.reset();
        showMsg('Password updated securely.');
      }
    }
  }, true);

  // Capture Google OAuth, Forgot Password, Logout, and Admin User Status changes
  document.addEventListener('click', async function (e) {
    if (!sb) return;

    const statusBtn = e.target.closest('[data-user-status]');
    if (statusBtn) {
      const token = await getToken();
      if (token) {
        const uid = statusBtn.dataset.userId;
        const next = statusBtn.dataset.userStatus;
        const apiStatus = next === 'suspended' ? 'SUSPENDED' : next === 'deactivated' ? 'RESTRICTED' : next === 'permanently_disabled' ? 'CLOSED' : 'ACTIVE';
        apiCall('/api/admin/users/' + uid + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ status: apiStatus, reason: 'Admin Console status update' })
        }, token).catch(err => showMsg(err.message));
      }
    }

    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'google-auth') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
      });
      if (error) showMsg(error.message);
    } else if (action === 'forgot-password') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const email = prompt('Enter your registered email address for a password reset link:');
      if (!email) return;
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      showMsg(error ? error.message : 'Password reset link sent to ' + email.trim());
    } else if (action === 'logout') {
      e.preventDefault();
      e.stopImmediatePropagation();
      welcomeTriggeredForSession = false;
      await sb.auth.signOut();
      if (typeof currentUser !== 'undefined') currentUser = null;
      if (typeof write === 'function' && typeof STORE !== 'undefined') write(STORE.session, null);
      if (typeof state !== 'undefined') {
        state.slip = [];
        state.page = 'landing';
      }
      if (typeof render === 'function') render();
    }
  }, true);

  // Restore session, handle Google OAuth redirect (show welcome screen!), & Password Recovery
  window.addEventListener('DOMContentLoaded', async function () {
    if (!sb) return;
    const isOAuthCallback = window.location.hash.includes('access_token') || window.location.search.includes('code=');
    const { data } = await sb.auth.getSession();
    if (data?.session) {
      await syncSessionToApp(data.session, isOAuthCallback);
      if (isOAuthCallback) {
        history.replaceState(null, '', window.location.pathname);
      }
    }
    sb.auth.onAuthStateChange(async function (event, session) {
      if (event === 'PASSWORD_RECOVERY') {
        const nextPw = prompt('Password recovery verified. Enter your new password (min 8 characters):');
        if (nextPw && nextPw.length >= 8) {
          const { error } = await sb.auth.updateUser({ password: nextPw });
          showMsg(error ? error.message : 'Password updated! You are now signed in.');
        }
      }
      if (event === 'SIGNED_IN' && session) {
        await syncSessionToApp(session, true);
      }
    });
  });
})();
