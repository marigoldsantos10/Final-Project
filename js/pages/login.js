/* Staff / admin sign-in (simulated, front-end only) */
CA.page = function () {
  'use strict';
  var ui = CA.ui, cfg = CA.config, store = CA.store;
  var role = 'admin';

  // Already signed in? Go straight to the dashboard.
  if (store.session.get()) { location.replace('dashboard.html'); return; }

  function setRole(r) {
    role = r;
    ui.$$('.role-tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-role') === r)); });
    ui.$('#login-btn span').textContent = 'Sign in as ' + (r === 'admin' ? 'Admin' : 'Staff');
    ui.$('#login-error').innerHTML = '';
  }
  ui.$$('.role-tabs button').forEach(function (b) {
    b.addEventListener('click', function () { setRole(b.getAttribute('data-role')); });
  });

  // Only list demo accounts that still exist with their demo password (an admin may have deleted or changed them).
  var demos = cfg.demoAccounts.filter(function (a) { var u = CA.store.users.find(a.username); return u && u.builtIn; });
  ui.$('#demo-list').innerHTML = (demos.length ? '' : '<p class="small muted mb-0">The demo accounts were deleted by an admin. Sign in with your own account.</p>') + demos.map(function (a) {
    return '<button type="button" data-user="' + a.username + '">' +
      '<span><strong style="text-transform:capitalize">' + a.role + '</strong> <span class="muted">· ' + ui.esc(a.title) + '</span></span>' +
      '<span><code>' + ui.esc(a.username) + '</code> / <code>' + ui.esc(a.password) + '</code></span></button>';
  }).join('');
  ui.$$('#demo-list button').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = cfg.demoAccounts.filter(function (x) { return x.username === b.getAttribute('data-user'); })[0];
      setRole(a.role);
      ui.$('#l-user').value = a.username;
      ui.$('#l-pass').value = a.password;
      ui.setError('l-user', null); ui.setError('l-pass', null);
      ui.$('#login-btn').focus();
    });
  });

  ui.$('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var user = ui.$('#l-user').value.trim().toLowerCase(), pass = ui.$('#l-pass').value;
    var errors = {};
    if (!user) errors['l-user'] = 'Enter your username.';
    if (!pass) errors['l-pass'] = 'Enter your password.';
    if (!ui.showErrors(errors, ['l-user', 'l-pass'])) return;

    var acct = store.users.authenticate(user, pass);
    var err = ui.$('#login-error');
    if (!acct) {
      err.innerHTML = '<div class="notice notice-danger mb-16">' + ui.icon('circle-alert') + '<div>Incorrect username or password.</div></div>';
      ui.refreshIcons();
      return;
    }
    if (acct.role !== role) {
      err.innerHTML = '<div class="notice notice-warn mb-16">' + ui.icon('shield-alert') + '<div>This account is a' + (acct.role === 'admin' ? 'n' : '') + ' <strong>' + acct.role + '</strong> account. Switch to the ' + acct.role + ' tab to sign in.</div></div>';
      ui.refreshIcons();
      return;
    }
    store.session.set(acct);
    location.href = 'dashboard.html';
  });

  setRole('admin');
};
