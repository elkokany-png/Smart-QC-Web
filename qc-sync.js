/* Qc.web sync — keeps the app's local records in his own Supabase project.
   Loaded by index.html. Nothing here changes how the app stores data locally:
   it wraps localStorage.setItem, pushes what changed, and pulls what is newer
   on the other device. Every row is locked to his login by row-level security. */
(function () {
  var URL = 'https://obqsvapqwgzfbiydomht.supabase.co';
  var KEY = 'sb_publishable_Ggs0OGfyvL5UfBlFd8AdLA_nG6Eme1l';
  var SESS = 'qcweb_sync_session';
  var META = 'qcweb_sync_meta'; // key -> last synced updated_at
  var SKIP = { qcweb_sync_session: 1, qcweb_sync_meta: 1 };
  var busy = false;
  var timer = null;

  function readJSON(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  }
  function writeJSON(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function session() { return readJSON(SESS, null); }
  function saveSession(s) {
    if (s) writeJSON(SESS, s); else { try { localStorage.removeItem(SESS); } catch (e) {} }
    paint();
  }
  function headers(auth) {
    var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (auth) h.Authorization = 'Bearer ' + auth;
    return h;
  }

  /* ---- auth: email + one code, no password ---- */
  function sendCode(email) {
    return fetch(URL + '/auth/v1/otp', {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ email: email, create_user: true })
    }).then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t); }); return true; });
  }
  function verifyCode(email, code) {
    return fetch(URL + '/auth/v1/verify', {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ email: email, token: code, type: 'email' })
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.msg || j.error_description || 'verify failed'); return j; }); })
      .then(function (j) { saveSession({ access_token: j.access_token, refresh_token: j.refresh_token, email: email }); return j; });
  }
  function refresh() {
    var s = session();
    if (!s || !s.refresh_token) return Promise.reject(new Error('no session'));
    return fetch(URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.access_token) throw new Error('refresh failed');
      saveSession({ access_token: j.access_token, refresh_token: j.refresh_token, email: s.email });
      return j.access_token;
    });
  }
  function token() {
    var s = session();
    if (!s) return Promise.reject(new Error('signed out'));
    if (!s.access_token) return refresh();
    return Promise.resolve(s.access_token);
  }
  function call(path, opts, retried) {
    return token().then(function (t) {
      opts = opts || {};
      opts.headers = headers(t);
      return fetch(URL + path, opts).then(function (r) {
        if (r.status === 401 && !retried) return refresh().then(function () { return call(path, opts, true); });
        return r;
      });
    });
  }

  /* ---- sync ---- */
  function push(key, value) {
    if (!session() || SKIP[key] || busy) return;
    call('/rest/v1/qc_store?on_conflict=user_id,key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() })
    }).then(function (r) { if (r.ok) { var m = readJSON(META, {}); m[key] = Date.now(); writeJSON(META, m); } }).catch(function () {});
  }
  function removeKey(key) {
    if (!session() || SKIP[key]) return;
    call('/rest/v1/qc_store?key=eq.' + encodeURIComponent(key), { method: 'DELETE' }).catch(function () {});
  }
  function pull() {
    if (!session()) return Promise.resolve();
    busy = true;
    return call('/rest/v1/qc_store?select=key,value,updated_at').then(function (r) { return r.json(); }).then(function (rows) {
      if (!Array.isArray(rows)) return;
      var meta = readJSON(META, {});
      rows.forEach(function (row) {
        if (SKIP[row.key]) return;
        var remote = Date.parse(row.updated_at) || 0;
        var local = meta[row.key] || 0;
        if (remote > local) {
          try { localStorage.setItem(row.key, row.value); } catch (e) {}
          meta[row.key] = remote;
        }
      });
      writeJSON(META, meta);
    }).catch(function () {}).then(function () { busy = false; paint(); });
  }

  /* every save the app makes goes out */
  var rawSet = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (k, v) {
    rawSet(k, v);
    try { push(k, String(v)); } catch (e) {}
  };
  var rawDel = localStorage.removeItem.bind(localStorage);
  localStorage.removeItem = function (k) {
    rawDel(k);
    try { removeKey(k); } catch (e) {}
  };

  /* ---- small UI: one button, one dialog ---- */
  function paint() {
    var b = document.getElementById('qcSyncBtn');
    if (!b) return;
    var s = session();
    b.textContent = s ? 'المزامنة ✓' : 'المزامنة';
    b.style.background = s ? '#12805c' : '#6b7280';
  }
  function dialog(html) {
    var d = document.getElementById('qcSyncDlg');
    if (!d) {
      d = document.createElement('div');
      d.id = 'qcSyncDlg';
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;direction:rtl;font-family:inherit';
      document.body.appendChild(d);
    }
    d.innerHTML = '<div style="background:#fff;color:#111;border-radius:16px;padding:20px;width:min(92vw,360px);box-shadow:0 20px 60px rgba(0,0,0,.3)">' + html + '</div>';
    d.style.display = 'flex';
    return d;
  }
  function closeDialog() { var d = document.getElementById('qcSyncDlg'); if (d) d.style.display = 'none'; }

  function openLogin() {
    dialog(
      '<div style="font-weight:900;font-size:18px;margin-bottom:10px">مزامنة البيانات</div>' +
      '<div style="font-size:14px;line-height:1.7;margin-bottom:12px">اكتب بريدك، هيوصلك كود ٦ أرقام على الإيميل. الكود مرة واحدة بس على كل جهاز.</div>' +
      '<input id="qcSyncEmail" type="email" placeholder="البريد الإلكتروني" style="width:100%;padding:12px;border:1px solid #ccc;border-radius:10px;font-size:15px" />' +
      '<button id="qcSyncSend" style="width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#12805c;color:#fff;font-weight:800;font-size:15px">ابعت الكود</button>' +
      '<div id="qcSyncMsg" style="font-size:13px;color:#b91c1c;margin-top:8px;min-height:18px"></div>' +
      '<button id="qcSyncClose" style="width:100%;margin-top:6px;padding:10px;border:0;background:transparent;color:#666">إغلاق</button>'
    );
    document.getElementById('qcSyncClose').onclick = closeDialog;
    document.getElementById('qcSyncSend').onclick = function () {
      var email = document.getElementById('qcSyncEmail').value.trim();
      var msg = document.getElementById('qcSyncMsg');
      if (!email) { msg.textContent = 'اكتب البريد'; return; }
      msg.style.color = '#666'; msg.textContent = 'بيبعت...';
      sendCode(email).then(function () {
        msg.style.color = '#12805c'; msg.textContent = 'وصلك كود على الإيميل';
        dialog(
          '<div style="font-weight:900;font-size:18px;margin-bottom:10px">كود التحقق</div>' +
          '<div style="font-size:14px;margin-bottom:12px">الكود اللي وصلك على ' + email + '</div>' +
          '<input id="qcSyncCode" inputmode="numeric" maxlength="8" placeholder="000000" style="width:100%;padding:12px;border:1px solid #ccc;border-radius:10px;font-size:22px;text-align:center;letter-spacing:6px" />' +
          '<button id="qcSyncGo" style="width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#12805c;color:#fff;font-weight:800;font-size:15px">تأكيد</button>' +
          '<div id="qcSyncMsg2" style="font-size:13px;color:#b91c1c;margin-top:8px;min-height:18px"></div>'
        );
        document.getElementById('qcSyncGo').onclick = function () {
          var code = document.getElementById('qcSyncCode').value.trim();
          var m2 = document.getElementById('qcSyncMsg2');
          verifyCode(email, code).then(function () {
            closeDialog(); pull();
          }).catch(function (e) { m2.textContent = 'الكود غلط، جرب تاني'; });
        };
      }).catch(function () { msg.style.color = '#b91c1c'; msg.textContent = 'ما قدرناش نبعت الكود'; });
    };
  }

  function mount() {
    if (document.getElementById('qcSyncBtn')) return;
    var b = document.createElement('button');
    b.id = 'qcSyncBtn';
    b.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:9999;padding:10px 16px;border:0;border-radius:999px;color:#fff;font-weight:800;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer';
    b.onclick = function () {
      if (session()) {
        dialog('<div style="font-weight:900;margin-bottom:8px">المزامنة شغالة</div><div style="font-size:14px;margin-bottom:12px">حسابك متصل والبيانات بتتزامن.</div><button id="qcSyncOut" style="width:100%;padding:12px;border:0;border-radius:10px;background:#b91c1c;color:#fff;font-weight:800">خروج</button><button id="qcSyncClose2" style="width:100%;margin-top:8px;padding:10px;border:0;background:transparent;color:#666">إغلاق</button>');
        document.getElementById('qcSyncClose2').onclick = closeDialog;
        document.getElementById('qcSyncOut').onclick = function () { saveSession(null); closeDialog(); };
      } else {
        openLogin();
      }
    };
    document.body.appendChild(b);
    paint();
    if (session()) pull();
    if (timer) clearInterval(timer);
    timer = setInterval(function () { if (session() && !document.hidden) pull(); }, 45000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && session()) pull(); });
  }

  window.qcSync = { sendCode: sendCode, verifyCode: verifyCode, pull: pull, push: push, session: session, saveSession: saveSession, openLogin: openLogin, URL: URL, KEY: KEY };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
