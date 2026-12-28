/*!
 * DGM TRAINING HUB: đăng nhập và dữ liệu 2026 (hub-app.js)
 * Phiên bản 1.3 (28/12/2026), đi cùng hub v4.3 và máy chủ Quiz.gs 5.1
 * Thay đổi so với 1.2: cài hub ra màn hình chính (nút ở màn hình đăng nhập, đầu trang, menu tên).
 * Thay đổi của 1.2 so với 1.0:
 *  - Bỏ dòng nhắc tạo bài test ở đầu trang của Manager. Dòng ở đầu trang chỉ hiện với người còn bài test đang mở phải làm.
 *  - Hub đang mở mà có bài test mới thì tự hiện: hỏi máy chủ khi quay lại trang và mỗi phút một lần.
 *  - Chỉ báo "chưa có bài test" khi vừa hỏi máy chủ xong, không dựa vào bản lưu cũ trên máy.
 *  - Manager làm bài như mọi người, ở tab Kiểm tra.
 * Có gì:
 *  1. Đăng nhập: chọn tên, nhập đúng mật khẩu đã tạo ở Field Report. Máy nhớ trong 30 ngày.
 *  2. Nhóm "Dữ liệu 2026": danh mục và giá, điểm bán theo vùng, hồ sơ công bố.
 *  3. Dòng báo bài test đang mở, chỉ người chưa làm mới thấy. Manager đăng nhập xong là tới chỗ tạo bài test.
 *  4. Dữ liệu chỉ tải về sau khi đăng nhập, lưu tạm trên máy, xóa khi bấm Đăng xuất.
 * File này công khai trên GitHub: không ghi giá, tên khách hàng hay mật khẩu vào đây.
 */
(function () {
  'use strict';

  // ════════ CẤU HÌNH ════════
  // Link Web App của Quiz.gs (Deploy > Web app, kết thúc bằng /exec). quiz.js dùng chung link này.
  var API = window.DGM_QUIZ_API || 'https://script.google.com/macros/s/AKfycbwhcJp90kcx5yIcF1m6bpzVWsiXBLT7nGZoB4dpmq7ZWb26vrYIxZXaUIkoCrzjU1LcXw/exec';
  var FIELD = 'https://dgm-vietnam.github.io/fieldreport/';
  var BAN = 'v4.3';
  var CHO = 60000;        // máy chủ không trả lời sau 60 giây thì báo lỗi
  var MOI = 50;           // số điểm bán hiện mỗi lần
  window.DGM_QUIZ_API = API;

  var D = document, R = D.documentElement;
  var GOC = ((D.currentScript && D.currentScript.src) || '').replace(/hub-app\.js.*$/, '');

  // ════════ TIỆN ÍCH ════════
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Tìm không cần dấu: gõ "ca ngu" ra "Cá Ngừ"
  function plain(s) { return String(s === null || s === undefined ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function co(chuoi, q) { return plain(q).split(/\s+/).every(function (x) { return !x || chuoi.indexOf(x) >= 0; }); }
  var mem = {};
  function ls(k, v) { // một tham số: đọc. v = null: xóa. Máy chặn lưu thì giữ trong bộ nhớ của trang
    k = 'thub_' + k;
    if (v === undefined) { try { var x = localStorage.getItem(k); if (x !== null) return JSON.parse(x); } catch (e) { } return mem[k] === undefined ? null : mem[k]; }
    if (v === null) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { } return null; }
    mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function en() { return typeof currentLang !== 'undefined' && currentLang === 'en'; }
  function T(v, e) { return en() ? e : v; }
  function so(n) { return Number(n).toLocaleString(en() ? 'en-US' : 'vi-VN'); }
  function ngay(s) { var m = /^(\d{4})-(\d\d)-(\d\d)(?:\s(\d\d:\d\d))?/.exec(String(s || '')); return m ? (m[4] ? m[4] + ' ' : '') + m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); }
  function goi(l) { l.slice().forEach(function (f) { try { f(S.d); } catch (e) { if (window.console) console.error(e); } }); }
  function nhich(f, t) { var h; return function () { clearTimeout(h); h = setTimeout(f, t); }; }
  function chep(chu, nut) {
    var cu = nut.textContent, xong = function () { nut.textContent = T('Đã chép', 'Copied'); setTimeout(function () { nut.textContent = cu; }, 1600); };
    var tay = function () { var t = D.createElement('textarea'); t.value = chu; t.style.cssText = 'position:fixed;left:-99px;top:0'; D.body.appendChild(t); t.select(); try { if (D.execCommand('copy')) xong(); } catch (e) { } D.body.removeChild(t); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(chu).then(xong, tay); else tay();
  }

  // ════════ GỌI MÁY CHỦ ════════
  var S = { ve: null, d: null, luc: 0, loi: '', dang: null, vao: '', khiVao: [], khiCo: [], khiMo: [], kho: null, moLuc: 0, hoi: null, loiMo: 0, mayCu: 0 };
  function toi() { return S.ve ? S.ve.me : null; }
  function call(viec, dl) {
    var b = { action: viec }, k, gui, dong; for (k in dl || {}) b[k] = dl[k];
    if (S.ve && viec !== 'names' && viec !== 'hubLogin') b.tk = S.ve.tk;
    if (typeof window.DGM_QUIZ_MOCK === 'function') gui = new Promise(function (ok) { setTimeout(function () { ok(window.DGM_QUIZ_MOCK(b)); }, 60); });
    else gui = fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b) }).then(function (r) { return r.json(); });
    var cho = new Promise(function (ok) { dong = setTimeout(function () { ok({ ok: false, net: true, error: 'Máy chủ trả lời quá lâu. Thử lại.' }); }, CHO); });
    return Promise.race([gui, cho]).then(function (r) {
      clearTimeout(dong);
      if (r && r.auth === false && b.tk && S.ve && S.ve.tk === b.tk) hetHan(r.error);
      return r || { ok: false, error: 'Máy chủ không trả lời.' };
    }, function () { clearTimeout(dong); return { ok: false, net: true, error: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' }; });
  }

  // ════════ GIAO DIỆN CHUNG ════════
  var CSS = [
    'html.khoa,html.khoa body{background:#0b0b0c!important}',
    'html.khoa body>*:not(#hubGate){display:none!important}',
    '#hubGate{display:none}html.khoa #hubGate{display:block}',
    '#hubGate{min-height:100vh;background:#0b0b0c;color:#f4f4f5;font:16px/1.45 "Segoe UI",Arial,sans-serif}',
    '#hubGate *{box-sizing:border-box}',
    '.hg{max-width:460px;margin:0 auto;padding:26px 18px 40px}',
    '.hg-logo{display:block;width:170px;height:auto;margin:0 auto 14px}',
    '.hg h1{font-size:15px;font-weight:600;text-align:center;color:#b9b9c0;margin:0 0 18px;letter-spacing:.02em}',
    '.hg h2{font-size:21px;margin:0 0 12px;font-weight:700}',
    '.hg-f{display:block;margin:0 0 12px}.hg-f span{display:block;font-size:14px;color:#b9b9c0;margin-bottom:5px}',
    '.hg-f input{width:100%;height:50px;border:1px solid #3a3a40;border-radius:10px;background:#19191c;color:#fff;font:inherit;padding:0 14px}',
    '.hg input:focus,.hg button:focus{outline:2px solid #FFBC18;outline-offset:2px}',
    '.hg-n{display:block;width:100%;text-align:left;background:#19191c;border:1px solid #3a3a40;border-radius:10px;color:#f4f4f5;font:inherit;padding:11px 14px;margin:0 0 9px;cursor:pointer;min-height:58px}',
    '.hg-n:hover{border-color:#77777f}.hg-n b{display:block;font-size:17px}.hg-n small{display:block;font-size:14px;color:#b9b9c0;margin-top:1px}',
    '.hg-n.on{border-color:#C8102E;border-width:2px;background:#24161a}',
    '.hg-btn{display:block;width:100%;min-height:52px;border:0;border-radius:10px;background:#C8102E;color:#fff;font:inherit;font-weight:700;font-size:17px;cursor:pointer;margin:14px 0 10px;text-align:center;text-decoration:none;padding:13px 12px}',
    '.hg-btn[disabled]{opacity:.65}.hg-btn.phu{background:#19191c;border:1px solid #55555d;font-weight:600;font-size:16px}',
    '.hg-link{display:inline-block;background:none;border:0;color:#FFD15C;font:inherit;font-size:15px;text-decoration:underline;padding:10px 14px 10px 0;cursor:pointer;min-height:44px}',
    '.hg-c{display:inline-flex;align-items:center;gap:8px;font-size:15px;color:#d6d6da;min-height:36px;cursor:pointer}.hg-c input{width:19px;height:19px;margin:0}',
    '.hg-mut{color:#b9b9c0;font-size:15px;margin:6px 0}.hg-foot{color:#8a8a92;font-size:13px;text-align:center;margin:26px 0 0}',
    '.hg-warn{background:#3a1c10;border:1px solid #E65100;border-radius:10px;padding:11px 14px;margin:0 0 14px;font-size:15px}',
    '.hg-box{background:#19191c;border:1px solid #3a3a40;border-radius:10px;padding:13px 15px;margin:8px 0;font-size:15px}.hg-box ol{margin:6px 0 4px;padding-left:20px}.hg-box li{margin:5px 0}',
    '.hg-an{position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0}',
    // nút tên và menu người dùng
    '.hub-me{background:rgba(255,255,255,.12);border:1.5px solid rgba(255,255,255,.35);color:#fff;border-radius:20px;padding:4px 12px;font:600 13px/1.4 "Segoe UI",Arial,sans-serif;cursor:pointer;white-space:nowrap;min-height:32px;max-width:130px;overflow:hidden;text-overflow:ellipsis}',
    '.hub-menu{position:fixed;right:10px;z-index:420;background:#fff;color:#3E4A59;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.28);width:270px;padding:14px;font:14px/1.45 "Segoe UI",Arial,sans-serif}',
    '.hub-menu b{color:#1B3A57;font-size:15.5px}.hub-menu small{display:block;color:#6b7684;font-size:12.5px;margin-top:2px}',
    '.hub-menu a,.hub-menu button{display:block;width:100%;text-align:left;border:0;border-top:1px solid #eceae4;background:none;color:#1B3A57;font:600 14px/1.4 "Segoe UI",Arial,sans-serif;padding:12px 2px;cursor:pointer;text-decoration:none}',
    '.hub-menu .do{color:#C8102E}',
    // dòng nhắc bài test
    '.hub-nt{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;background:#FFF6DB;border:1.5px solid #FFBC18;border-radius:12px;padding:11px 14px;margin-bottom:16px;color:#4a3a00;font-size:14.5px}',
    '.hub-nt p{margin:0;flex:1 1 210px}.hub-nt b{color:#1B3A57}',
    '.hub-b{border:0;border-radius:10px;background:var(--red,#C8102E);color:#fff;font:700 14px/1.3 "Segoe UI",Arial,sans-serif;padding:11px 16px;cursor:pointer;min-height:42px}',
    '.hub-b.nhe{background:#fff;color:#1B3A57;border:1.5px solid #d8d3c4}.hub-b[disabled]{opacity:.6}',
    // cài ra màn hình chính
    '.hub-ov{position:fixed;top:0;right:0;bottom:0;left:0;z-index:500;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.hub-ov>div{background:#fff;color:#3E4A59;border-radius:14px;padding:18px;width:100%;max-width:420px;max-height:92vh;overflow:auto;font:15px/1.5 "Segoe UI",Arial,sans-serif;box-sizing:border-box}',
    '.hub-ov h2{font-size:18px;margin:0 0 10px;color:#1B3A57}.hub-ov ol{margin:0 0 14px;padding-left:22px}.hub-ov li{margin:0 0 8px}.hub-ov p{margin:0 0 12px;font-size:14px;color:#5f6b7a}',
    '.hub-ov .hub-b{display:block;width:100%;margin:8px 0 0;text-align:center;text-decoration:none;box-sizing:border-box;min-height:46px;line-height:22px}',
    '@media(max-width:640px){#hubCai p{flex-basis:100%}}.hg-cai{background:#19191c;border:1px solid #FFBC18;border-radius:10px;padding:13px 15px;margin:0 0 18px;font-size:15px}.hg-cai p{margin:3px 0 10px;color:#b9b9c0;font-size:14px}.hg-cai button{min-height:44px;border-radius:10px;font:inherit;font-weight:700;padding:9px 16px;margin-right:8px;cursor:pointer;border:1px solid #55555d;background:none;color:#fff}.hg-cai button:first-of-type{background:#C8102E;border-color:#C8102E}',
    // trang dữ liệu
    '.dp-note{font-size:13.5px;color:#5f6b7a;margin:0 0 12px;line-height:1.55}',
    '.dp-seg{display:flex;gap:8px;margin:0 0 12px;flex-wrap:wrap}',
    '.dp-seg button{flex:1 1 150px;border:1.5px solid #ddd8cc;background:#fff;border-radius:10px;padding:10px 12px;font:600 14px/1.3 "Segoe UI",Arial,sans-serif;color:#3E4A59;cursor:pointer;min-height:44px}',
    '.dp-seg button.on{background:var(--navy,#1B3A57);border-color:var(--navy,#1B3A57);color:#fff}.dp-seg b{font-size:16px;margin-left:4px}',
    '.dp-tim{width:100%;height:46px;border:2px solid #e0e0e0;border-radius:10px;font:inherit;font-size:16px;padding:0 14px;margin-bottom:12px;background:#fff;color:#3E4A59}.dp-tim:focus{outline:none;border-color:var(--teal,#2F7898)}',
    '.dp-dem{font-size:13px;color:#6b7684;margin:0 0 8px}',
    '.dp-gr{font-size:13px;font-weight:700;color:var(--teal,#2F7898);margin:16px 0 6px;text-transform:uppercase;letter-spacing:.03em}',
    '.dp-i{border:1px solid #e6e2d8;border-radius:12px;padding:12px 14px;margin-bottom:9px;background:#fff}',
    '.dp-h{display:flex;gap:14px;align-items:flex-start}.dp-n{flex:1;min-width:0}',
    '.dp-n b{display:block;color:var(--navy,#1B3A57);font-size:15px;line-height:1.35}.dp-n small{display:block;font-size:12.5px;color:#6b7684;margin-top:2px;line-height:1.45}',
    '.dp-p{display:flex;gap:8px;flex:0 0 auto}.dp-p div{min-width:88px;background:#F8F6F0;border-radius:9px;padding:6px 10px;text-align:right}',
    '.dp-p span{display:block;font-size:11.5px;color:#6b7684}.dp-p b{font-size:16px;color:var(--navy,#1B3A57);font-variant-numeric:tabular-nums}.dp-p .cua{background:#FFF6DB;box-shadow:inset 0 0 0 1.5px #FFBC18}',
    '.dp-tag{display:inline-block;background:#FDECEE;color:#9B0D22;border-radius:8px;font-size:12px;font-weight:700;padding:2px 9px;margin-top:5px}',
    '.dp-k{display:flex;justify-content:space-between;gap:10px;width:100%;margin-top:9px;border:0;border-top:1px dashed #e0dccf;background:none;padding:9px 0 0;font:600 13.5px/1.45 "Segoe UI",Arial,sans-serif;color:var(--teal,#2F7898);cursor:pointer;text-align:left;min-height:34px}',
    '.dp-k b{color:var(--navy,#1B3A57)}.dp-k i{font-style:normal}',
    '.dp-kb{margin-top:8px;font-size:13.5px}.dp-kb table{width:100%;border-collapse:collapse}.dp-kb th{font-size:12px;text-align:left;color:#6b7684;font-weight:600;padding:5px 6px;border-bottom:1px solid #e6e2d8}',
    '.dp-kb td{padding:7px 6px;border-bottom:1px solid #f1eee6;vertical-align:top;line-height:1.4}.dp-kb .s{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.dp-kb td.s{font-weight:700;color:var(--navy,#1B3A57)}.dp-kb em{font-style:normal;color:#C8102E;font-weight:700}.dp-kb small{display:block;color:#6b7684;font-weight:400}',
    '.dp-at{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#6b7684;margin-top:12px}.dp-at button{border:1.5px solid #d8d3c4;background:#fff;color:#1B3A57;border-radius:9px;font:600 13px/1.3 "Segoe UI",Arial,sans-serif;padding:8px 12px;cursor:pointer;min-height:38px}',
    '.dp-cho{text-align:center;color:#6b7684;padding:26px 10px;font-size:14px}.dp-loi{background:#FDECEE;color:#9B0D22;border-radius:10px;padding:11px 14px;font-size:14px;margin-bottom:12px}',
    '.ds-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 14px}',
    '.ds-r button{border:1.5px solid #e6e2d8;border-top:4px solid var(--teal,#2F7898);border-radius:12px;background:#fff;padding:11px 12px;text-align:left;cursor:pointer;font:13px/1.4 "Segoe UI",Arial,sans-serif;color:#5f6b7a}',
    '.ds-r button b{display:block;font-size:25px;line-height:1.15;color:var(--red,#C8102E);font-variant-numeric:tabular-nums}.ds-r button.on{background:#EEF3F8;border-color:var(--navy,#1B3A57)}.ds-r button strong{color:var(--navy,#1B3A57);display:block;font-size:14px}',
    '.ds-c{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:6px 26px}.ds-c h3{font-size:14px;margin:8px 0 6px;color:var(--navy,#1B3A57)}',
    '.ds-b{display:grid;grid-template-columns:minmax(0,1fr) 46px;gap:2px 8px;font-size:13.5px;margin-bottom:7px}.ds-b span:nth-child(2){text-align:right;font-weight:700;color:var(--navy,#1B3A57);font-variant-numeric:tabular-nums}.ds-b i{grid-column:1/-1;height:6px;border-radius:4px;background:#EEEAE0;overflow:hidden;display:block}.ds-b i u{display:block;height:100%;background:var(--teal,#2F7898);border-radius:4px}',
    '.ds-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}.ds-f label{font-size:12.5px;font-weight:600;color:#5f6b7a;display:block}.ds-f select{width:100%;height:44px;margin-top:4px;border:1.5px solid #ddd8cc;border-radius:10px;background:#fff;color:#3E4A59;font:15px "Segoe UI",Arial,sans-serif;padding:0 8px}',
    '.ds-i{border-bottom:1px solid #eeeae0;padding:10px 2px}.ds-i b{display:block;color:var(--navy,#1B3A57);font-size:15px;line-height:1.35}.ds-i span{display:block;font-size:13.5px;color:#5f6b7a;margin-top:2px;line-height:1.45}',
    '.dh-so{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:9px 0 6px}.dh-so code{background:#EEF3F8;color:#1B3A57;border-radius:8px;padding:7px 11px;font:700 14.5px/1.35 Consolas,"Courier New",monospace;word-break:break-all}',
    '.dh-so button,.dh-so a{border:1.5px solid #d8d3c4;background:#fff;color:#1B3A57;border-radius:9px;font:600 13px/1.3 "Segoe UI",Arial,sans-serif;padding:9px 13px;cursor:pointer;min-height:38px;text-decoration:none}',
    '.dh-m{font-size:13.5px;color:#5f6b7a;line-height:1.6;margin:0}.dh-m b{color:#3E4A59}.dh-tp{margin-top:7px;font-size:13.5px;line-height:1.6;color:#3E4A59;background:#F8F6F0;border-radius:9px;padding:9px 12px}',
    '@media(max-width:640px){.dp-h{display:block}.dp-p{margin-top:9px}.dp-p div{flex:1;min-width:0;text-align:left}.topbar{padding:8px 12px}.topbar .brand h1{font-size:15px}.topbar .brand h1 span,.topbar .v-badge{display:none}.topbar-right{gap:7px}.hub-me{max-width:96px;padding:4px 11px}.dp-i{padding:12px}.ds-r{grid-template-columns:1fr 1fr}}',
    '@media print{.hub-nt,.hub-menu,.hub-me{display:none!important}}'
  ].join('\n');
  (function () { var c = D.createElement('style'); c.textContent = CSS; D.head.appendChild(c); })();

  // ════════ MÀN HÌNH ĐĂNG NHẬP ════════
  var G = $('#hubGate');
  if (!G) { G = D.createElement('div'); G.id = 'hubGate'; D.body.insertBefore(G, D.body.firstChild); }
  var L = { ds: null, chon: null };
  function khoa(bat) { R.className = R.className.replace(/\s*\bkhoa\b/g, '') + (bat ? ' khoa' : ''); }
  function cong(bao) {
    khoa(true); dongMenu(); window.scrollTo(0, 0);
    G.innerHTML = '<div class="hg"><img class="hg-logo" src="' + GOC + 'img/logo-ayam.png" alt="Ayam Brand"><h1>Sales Training Hub</h1>' +
      (bao ? '<div class="hg-warn" role="alert">' + esc(bao) + '</div>' : '') + '<div id="hgI"></div><div id="hgB"></div><p class="hg-foot">Denis G.M. · Chỉ dùng nội bộ · ' + BAN + '</p></div>';
    moiCai(); L.ds = L.ds || ls('ten'); L.chon = null;
    var quen = ls('ma'); // người dùng máy này lần trước; chưa có thì lấy tên đang dùng ở Field Report trên cùng máy
    if (!quen) { try { quen = JSON.parse(localStorage.getItem('fr_me')); } catch (e) { } }
    var tim = function () { L.chon = (L.ds || []).filter(function (x) { return x.ma === quen || x.n === quen; })[0] || null; };
    tim(); L.chon ? veMatKhau(true) : veTen();
    call('names').then(function (r) {
      if (!r.ok || !r.names) {
        if (L.ds) return;
        var cu = !r.net && /Unknown action/i.test(r.error || '');
        $('#hgB').innerHTML = '<div class="hg-warn" role="alert">' + (cu ? 'Hub đang được cập nhật. Thử lại sau ít phút.<br><small>Người quản lý: máy chủ chưa lên bản 5.0, cần Deploy &gt; Manage deployments &gt; New version.</small>' : esc(r.error || 'Không tải được danh sách.')) + '</div><button class="hg-btn" type="button">Thử lại</button>';
        $('#hgB button').onclick = function () { cong(bao); };
        return;
      }
      var doi = JSON.stringify(r.names) !== JSON.stringify(L.ds); L.ds = r.names; ls('ten', r.names);
      if (!doi) return;
      if (L.chon) { // danh sách mới không còn tên đang chọn thì quay lại bước chọn tên
        var ma = L.chon.ma; L.chon = r.names.filter(function (x) { return x.ma === ma; })[0] || null; if (!L.chon) veTen(); return;
      }
      if ($('#hgT') && $('#hgT').value) return locTen();
      tim(); L.chon ? veMatKhau(true) : veTen();
    });
  }
  function chucDanh(x) { return [x.t, [x.k === 'Tất cả' ? '' : x.k, x.v].filter(Boolean).join(' ')].filter(Boolean).join(' · '); }
  function veTen() {
    $('#hgB').innerHTML = '<h2>Chọn tên của bạn</h2><label class="hg-f"><span>Tìm tên</span><input id="hgT" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div id="hgL"></div>';
    $('#hgT').oninput = locTen;
    $('#hgT').onkeydown = function (e) { var b = $$('#hgL .hg-n'); if (e.key === 'Enter' && b.length === 1) b[0].click(); };
    $('#hgL').onclick = function (e) {
      var b = e.target; while (b && b !== this && !(b.getAttribute && b.getAttribute('data-ma'))) b = b.parentNode;
      if (!b || b === this) return;
      L.chon = L.ds.filter(function (x) { return x.ma === b.getAttribute('data-ma'); })[0]; veMatKhau();
    };
    locTen();
  }
  function locTen() {
    var q = $('#hgT').value; if (!L.ds) { $('#hgL').innerHTML = '<p class="hg-mut">Đang tải danh sách…</p>'; return; }
    $('#hgL').innerHTML = L.ds.filter(function (x) { return co(plain(x.n), q); }).map(function (x) {
      return '<button type="button" class="hg-n" data-ma="' + esc(x.ma) + '"><b>' + esc(x.n) + '</b><small>' + esc(chucDanh(x)) + '</small></button>';
    }).join('') || '<p class="hg-mut">Không có tên này.</p>';
  }
  function veMatKhau(tuDong) {
    var x = L.chon;
    $('#hgB').innerHTML = '<div class="hg-n on" style="cursor:default"><b>' + esc(x.n) + '</b><small>' + esc(chucDanh(x)) + '</small></div>' +
      '<form id="hgF" autocomplete="on"><input class="hg-an" type="text" name="username" autocomplete="username" readonly tabindex="-1" aria-hidden="true" value="' + esc(x.n) + '">' +
      '<label class="hg-f" style="margin-top:14px"><span>Mật khẩu</span><input id="hgP" name="password" type="password" autocomplete="current-password"></label>' +
      '<label class="hg-c"><input type="checkbox" id="hgH"> Hiện mật khẩu</label><div id="hgM" role="alert"></div>' +
      '<button class="hg-btn" id="hgV" type="submit">Đăng nhập</button></form>' +
      '<p class="hg-mut">Dùng đúng mật khẩu bạn đã tạo ở Field Report.</p>' +
      '<button type="button" class="hg-link" id="hgK">Chọn tên khác</button><button type="button" class="hg-link" id="hgQ">Quên hoặc chưa có mật khẩu</button><div id="hgG"></div>';
    $('#hgH').onchange = function () { $('#hgP').type = this.checked ? 'text' : 'password'; };
    $('#hgK').onclick = function () { L.chon = null; window.scrollTo(0, 0); veTen(); };
    $('#hgQ').onclick = function () { $('#hgG').innerHTML ? $('#hgG').innerHTML = '' : chiCach(); };
    $('#hgF').onsubmit = function (e) { e.preventDefault(); vao(); };
    // Tự hiện sẵn tên thì không bật bàn phím trên điện thoại
    if (!tuDong || (window.matchMedia && matchMedia('(pointer:fine)').matches)) $('#hgP').focus();
  }
  function chiCach() {
    $('#hgG').innerHTML = '<div class="hg-box">Hub dùng chung mật khẩu với Field Report. Tạo hoặc đổi mật khẩu ở Field Report, trên đúng điện thoại bạn đang dùng để báo cáo:<ol><li>Mở Field Report, chọn tên của bạn.</li><li>Bấm <b>Lần đầu: gửi yêu cầu truy cập</b> hoặc <b>Quên mật khẩu / đổi máy</b>.</li><li>Được duyệt thì đặt mật khẩu mới.</li><li>Quay lại đây, đăng nhập bằng mật khẩu đó.</li></ol><a class="hg-btn phu" href="' + FIELD + '" target="_blank" rel="noopener">Mở Field Report</a></div>';
  }
  function may() { var u = navigator.userAgent, m = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build|\s*[;)])/.exec(u); return (m ? m[1] : /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Windows/.test(u) ? 'Windows' : /Macintosh/.test(u) ? 'Mac' : 'Máy khác') + ', ' + screen.width + 'x' + screen.height; }
  function vao() {
    var p = $('#hgP'), b = $('#hgV'), bao = $('#hgM'), ma = L.chon.ma, khac;
    if (!p.value) { bao.innerHTML = '<div class="hg-warn">Nhập mật khẩu.</div>'; return p.focus(); }
    b.disabled = true; b.textContent = 'Đang kiểm tra…'; bao.innerHTML = '';
    call('hubLogin', { ma: ma, pw: p.value, info: may() }).then(function (r) {
      if ($('#hgV') !== b) return; // đã bấm Chọn tên khác trong lúc chờ
      b.disabled = false; b.textContent = 'Đăng nhập';
      if (!r.ok) {
        bao.innerHTML = '<div class="hg-warn">' + esc(r.error) + '</div>';
        if (r.code === 'no_account' || r.code === 'reset') chiCach(); else if (r.code === 'wrong') { p.select(); p.focus(); }
        return;
      }
      khac = ls('ma'); if (khac && khac !== ma) { ls('data', null); ls('diem', null); S.d = S.kho = null; } // máy dùng chung: xóa dữ liệu của người trước
      ls('ma', ma); S.ve = { tk: r.tk, exp: r.exp, me: r.me }; ls('ve', S.ve); ls('moi', 1);
      if (S.vao && S.vao !== ma) { try { sessionStorage.removeItem('hub_pos_v1'); } catch (e) { } return location.reload(); }
      mo();
    });
  }
  function hetHan(bao) { S.ve = null; ls('ve', null); cong(bao || 'Cần đăng nhập lại.'); }
  function dangXuat() {
    ['ve', 'data', 'diem', 'moi'].forEach(function (k) { ls(k, null); });
    try { sessionStorage.removeItem('hub_pos_v1'); } catch (e) { }
    location.reload();
  }
  /** Mở hub sau khi có vé */
  function mo() {
    var m = toi(), c = ls('data'), dauTien = S.vao !== m.ma;
    khoa(false); G.innerHTML = ''; S.vao = m.ma;
    if (!S.d && c && c.ma === m.ma) { S.d = c.d; S.luc = c.at; }
    nutTen();
    if (dauTien) goi(S.khiVao);
    if (typeof fixSticky === 'function') fixSticky();
    tai(); if (S.d) kiem(1); // hỏi riêng bài test cho nhanh, danh mục tải về sau
    goi(S.khiCo);
    if (ls('moi')) { ls('moi', null); if (m.mgr) moTest('leader'); }
  }
  /** Mở tab Kiểm tra. trang: 'take' làm bài, 'leader' tạo và quản lý bài test */
  function moTest(trang) {
    if (window.DGMQuiz && DGMQuiz.open) return DGMQuiz.open(trang);
    window.addEventListener('load', function () { setTimeout(function () { if (window.DGMQuiz && DGMQuiz.open) DGMQuiz.open(trang); }, 700); });
  }

  // ════════ TẢI DỮ LIỆU ════════
  function tai(ep) {
    if (S.dang) return S.dang;
    var t = Date.now();
    S.dang = call('hubData', ep ? { force: 1 } : {}).then(function (r) {
      S.dang = null;
      if (!S.ve) return r;
      S.loiMo = r.ok ? 0 : 1;
      if (r.ok) {
        if (S.d && t < S.moLuc) r.open = S.d.open; else { S.moLuc = t; r.open = xep(r.open); } // trong lúc chờ đã hỏi riêng bài test thì giữ kết quả mới hơn
        S.loi = ''; S.d = r; S.luc = Date.now(); S.ve.me = r.me; ls('ve', S.ve); luu();
      } else S.loi = r.error || 'Chưa tải được dữ liệu.';
      goi(S.khiCo); return r;
    });
    return S.dang;
  }
  function luu() { ls('data', { ma: toi().ma, at: S.luc, d: S.d }); }
  function taiHet() { S.kho = null; ls('diem', null); return tai(true).then(function (r) { if (r.ok && trangDang() === 'm-d-store') taiDiem(); return r; }); }

  // ════════ HỎI BÀI TEST ĐANG MỞ ════════
  /** Vừa hỏi máy chủ trong 5 phút thì mới dám nói "chưa có bài test", lâu hơn thì coi như chưa biết */
  function chac() { return S.moLuc > 0 && Date.now() - S.moLuc < 3e5; }
  function hong() { return !!S.loiMo && !S.hoi && !S.dang; }
  /** Hỏi nhanh có bài test nào vừa mở hoặc vừa đóng. ngay: vừa tự tạo, đóng hoặc nộp bài nên hỏi lại liền */
  function kiem(ngay) {
    if (!S.ve) return Promise.resolve();
    if (!S.d || S.mayCu) return ngay || !S.d || Date.now() - S.luc > 3e5 ? tai() : Promise.resolve();
    if (!ngay && (S.hoi || S.dang)) return S.hoi || S.dang;
    var t = Date.now(), h = S.hoi = call('hubOpen').then(function (r) {
      if (S.hoi === h) S.hoi = null;
      if (!S.ve || !S.d) return r;
      if (!r.ok && /Unknown action/i.test(r.error || '')) { S.mayCu = 1; return tai(); } // máy chủ còn bản 5.0: tải hết như trước
      S.loiMo = r.ok ? 0 : 1;
      if (r.ok && t >= S.moLuc) { S.moLuc = t; r.open = xep(r.open); if (JSON.stringify(r.open) !== JSON.stringify(S.d.open)) { S.d.open = r.open; luu(); } }
      goi(S.khiMo); return r;
    });
    if (!chac()) goi(S.khiMo); // hiện "Đang xem" trong lúc chờ
    return h;
  }
  /** Bài đang làm dở lên đầu, bài đã nộp xuống cuối */
  function xep(ds) {
    var u = { doing: 0, late: 1, done: 3 };
    return (ds || []).map(function (o, i) { return [u[o.st] === undefined ? 2 : u[o.st], i, o]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  /** Vừa bắt đầu làm bài trên máy này: ghi nhận luôn, không cần hỏi máy chủ */
  function danhDau(ma, st) { if (!S.d) return; (S.d.open || []).forEach(function (o) { if (o.code === ma) o.st = st; }); S.d.open = xep(S.d.open); luu(); goi(S.khiMo); }
  /** Quay lại trang, hoặc mỗi phút khi đang mở trang. Danh mục cũ hơn 30 phút thì tải lại luôn. Đang làm bài thì thôi */
  function quayLai() {
    if (D.hidden || !S.ve || S.hoi || $('#qz-timer')) return;
    var cu = S.luc && Date.now() - S.luc > 18e5; if (cu) tai();
    if (Date.now() - S.moLuc > 5000) kiem(cu);
  }
  D.addEventListener('visibilitychange', quayLai);
  window.addEventListener('focus', quayLai); window.addEventListener('online', quayLai);
  window.addEventListener('pageshow', function (e) { if (e.persisted) quayLai(); });
  setInterval(quayLai, 60000);

  // ════════ NÚT TÊN VÀ MENU ════════
  function nutTen() {
    var m = toi(), cho = $('.topbar-right') || $('.top'); if (!cho) return;
    var b = $('#hubMe'); if (!b) { b = D.createElement('button'); b.id = 'hubMe'; b.type = 'button'; b.className = 'hub-me'; b.setAttribute('aria-haspopup', 'true'); cho.appendChild(b); }
    b.textContent = m.n.split(' ').pop() + ' ▾'; b.title = m.n;
    b.onclick = function (e) { e.stopPropagation(); $('#hubMenu') ? dongMenu() : moMenu(b); };
  }
  function dongMenu() { var x = $('#hubMenu'); if (x) x.parentNode.removeChild(x); }
  function moMenu(b) {
    var m = toi(), x = D.createElement('div'); x.id = 'hubMenu'; x.className = 'hub-menu'; x.style.top = (b.getBoundingClientRect().bottom + 8) + 'px';
    x.innerHTML = '<b>' + esc(m.n) + '</b><small>' + esc(chucDanh(m)) + '</small><small>' + (S.d ? T('Dữ liệu lúc ', 'Data at ') + esc(ngay(S.d.at)) : T('Chưa tải được dữ liệu', 'No data yet')) + '</small>' +
      '<div style="height:9px"></div><button type="button" data-v="tai">🔄 ' + T('Tải lại dữ liệu', 'Refresh data') + '</button>' +
      '<a href="' + FIELD + '" target="_blank" rel="noopener">📱 ' + T('Mở Field Report', 'Open Field Report') + '</a><a href="' + FIELD + 'dashboard.html" target="_blank" rel="noopener">📊 ' + T('Mở Dashboard', 'Open Dashboard') + '</a>' +
      (caiDuoc() ? '<button type="button" data-v="cai">📲 ' + T('Cài hub thành app', 'Install as an app') + '</button>' : '') +
      '<button type="button" class="do" data-v="ra">' + T('Đăng xuất', 'Log out') + '</button><small>' + T('Đổi mật khẩu thì làm ở Field Report. ', 'Change your password in Field Report. ') + 'Hub ' + BAN + '</small>';
    x.onclick = function (e) {
      e.stopPropagation(); var v = e.target.getAttribute('data-v'), n = e.target;
      if (v === 'ra') return dangXuat();
      if (v === 'cai') { dongMenu(); return cai(); }
      if (v === 'tai') { n.disabled = true; n.textContent = T('Đang tải…', 'Loading…'); taiHet().then(function (r) { n.textContent = r.ok ? T('Đã có số mới', 'Up to date') : r.error; setTimeout(dongMenu, r.ok ? 900 : 3000); }); }
    };
    D.body.appendChild(x);
  }
  D.addEventListener('click', dongMenu);
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape') dongMenu(); });

  // ════════ CÀI HUB RA MÀN HÌNH CHÍNH ════════
  // Android, máy tính: app cài xong dùng chung bộ nhớ với trình duyệt nên vẫn đăng nhập.
  // iPhone: app ngoài màn hình có bộ nhớ riêng, đăng nhập lại một lần bằng mật khẩu Field Report. Hub không gắn máy nên không phải xin duyệt.
  var CAI = null; // lời mời cài mà Chrome, Edge gửi cho trang
  function laIos() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function laAnd() { return /Android/.test(navigator.userAgent); }
  function laApp() { return navigator.standalone === true || !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches)); }
  function trinhDuyet() { var u = navigator.userAgent; return /Zalo/i.test(u) ? 'Zalo' : /FBAN|FBAV/.test(u) ? 'Facebook' : /Edg(A|iOS)?\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /coc_coc/i.test(u) ? 'Cốc Cốc' : /MiuiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser|HuaweiBrowser/i.test(u) ? 'Trình duyệt của máy' : /OPR\/|OPT\//.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /; wv\)/.test(u) ? 'App khác' : 'Chrome'; }
  function trongApp() { return /^(Zalo|Facebook|App khác)$/.test(trinhDuyet()); }
  function caiDuoc() { return !laApp() && (laIos() || laAnd() || !!CAI); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); CAI = e; ls('cai', null); moiCai(); });
  window.addEventListener('appinstalled', function () { CAI = null; ls('cai', 1); moiCai(); bang(T('Đã cài xong', 'Installed'), '<p>' + T('Từ nay mở hub bằng biểu tượng <b>Training Hub</b> ngoài màn hình.', 'Open the hub from the <b>Training Hub</b> icon from now on.') + '</p>'); });
  /** Ô mời cài, chỉ trên điện thoại: ở màn hình đăng nhập và đầu các trang, không hiện ở tab Kiểm tra. Bấm Để sau thì ẩn 30 ngày */
  function moiCai() {
    var c = S.ve ? $('.content') : null, x = $('#hubCai'), g = $('#hgI'), hien = !laApp() && (laIos() || laAnd()) && !ls('cai') && !(ls('caiSau') > Date.now());
    var gan = function (r) { var b = $$('button', r); if (b.length) { b[0].onclick = cai; b[1].onclick = function () { ls('caiSau', Date.now() + 30 * 864e5); moiCai(); }; } };
    if (g) { g.innerHTML = hien && !S.ve ? '<div class="hg-cai"><b>Cài hub ra màn hình chính</b><p>Mở như app thường, không còn thanh địa chỉ web.' + (laIos() ? ' Trên iPhone nên cài trước rồi mới đăng nhập.' : '') + '</p><button type="button">Cài app</button><button type="button">Để sau</button></div>' : ''; gan(g); }
    if (!c || !hien || /^m-quiz/.test(trangDang())) { if (x) x.parentNode.removeChild(x); return; }
    if (x && x.getAttribute('data-en') === String(en())) return;
    if (!x) { x = D.createElement('div'); x.id = 'hubCai'; x.className = 'hub-nt'; var nt = $('#hubNt'); c.insertBefore(x, nt ? nt.nextSibling : c.firstChild); }
    x.setAttribute('data-en', String(en()));
    x.innerHTML = '<p>📲 <b>' + T('Cài hub ra màn hình chính', 'Install the hub') + '</b>' + T(': mở như app thường, không còn thanh địa chỉ web.', ': opens like an app, without the address bar.') + '</p><button type="button" class="hub-b">' + T('Cài app', 'Install') + '</button><button type="button" class="hub-b nhe">' + T('Để sau', 'Later') + '</button>';
    gan(x);
  }
  function cai() {
    if (!CAI) return huongDanCai();
    var e = CAI; CAI = null; e.prompt();
    e.userChoice.then(function (r) { if (r && r.outcome === 'accepted') ls('cai', 1); moiCai(); });
  }
  function bang(ten, noiDung) {
    var x = $('.hub-ov'); if (x) x.parentNode.removeChild(x);
    x = D.createElement('div'); x.className = 'hub-ov'; x.innerHTML = '<div role="dialog" aria-modal="true"><h2>' + ten + '</h2>' + noiDung + '<button type="button" class="hub-b nhe" data-dong="1">' + T('Đóng', 'Close') + '</button></div>';
    x.onclick = function (e) { if (e.target === x || e.target.getAttribute('data-dong')) x.parentNode.removeChild(x); };
    (S.ve ? D.body : G).appendChild(x); $('[data-dong]', x).focus(); return x;
  }
  function huongDanCai() {
    var i = laIos(), b = trinhDuyet(), link = GOC || location.href.split('#')[0], ten, h;
    var ol = function (l) { return '<ol>' + l.map(function (y) { return '<li>' + y + '</li>'; }).join('') + '</ol>'; };
    var chr = '<a class="hub-b" href="intent://' + esc(link.replace(/^https?:\/\//, '')) + '#Intent;scheme=https;package=com.android.chrome;end">Mở bằng Chrome</a>', cp = '<button type="button" class="hub-b nhe" data-chep="1">Sao chép link</button>';
    if (trongApp()) {
      ten = 'Mở hub bằng ' + (i ? 'Safari' : 'Chrome');
      h = i ? ol(['Bấm dấu <b>⋯</b> ở góc trên bên phải.', 'Chọn <b>Mở bằng trình duyệt</b> hoặc <b>Mở bằng Safari</b>.', 'Không thấy thì bấm Sao chép link, mở Safari, dán vào ô địa chỉ.']) + cp : '<p>Đang mở bên trong ' + (b === 'App khác' ? 'app khác' : b) + ', ở đây không cài được. Mở bằng Chrome rồi bấm <b>Cài app</b>.</p>' + chr + cp;
    } else if (i) {
      ten = 'Cài trên iPhone, iPad';
      h = ol(['Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên). Không thấy thì bấm <b>⋯</b> trước.', 'Kéo xuống, chọn <b>Thêm vào MH chính</b>.', 'Có dòng <b>Mở dưới dạng ứng dụng web</b> thì để bật. Bấm <b>Thêm</b>.', 'Mở biểu tượng <b>Training Hub</b>, đăng nhập một lần bằng mật khẩu Field Report. Không phải xin duyệt.']);
    } else if (/^(Chrome|Edge|Samsung Internet)$/.test(b)) {
      ten = 'Cài bằng ' + b;
      h = (ls('cai') ? '<p>Hub đã cài trên máy này. Tìm biểu tượng <b>Training Hub</b> ngoài màn hình hoặc trong danh sách ứng dụng.</p>' : '') +
        ol([b === 'Samsung Internet' ? 'Bấm menu <b>≡</b>, chọn <b>Thêm trang vào</b>, rồi <b>Màn hình chính</b>.' : 'Bấm menu <b>⋮</b> ở góc trên bên phải' + (b === 'Edge' ? ' hoặc phía dưới' : '') + ', chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.', 'Được hỏi thì chọn <b>Cài đặt</b>, không chọn Tạo lối tắt.', 'Đợi vài giây, mở biểu tượng mới. Xóa biểu tượng cũ nếu có.']) +
        (b === 'Chrome' ? '' : '<p>Cài xong vẫn thấy thanh địa chỉ web thì cài bằng Chrome.</p>' + chr);
    } else {
      ten = esc(b) + ' chỉ lưu được lối tắt';
      h = '<p>Muốn có app không còn thanh địa chỉ thì mở bằng Chrome, đăng nhập bằng mật khẩu Field Report rồi bấm <b>Cài app</b>.</p>' + chr + cp;
    }
    var x = bang(ten, h), c = $('[data-chep]', x); if (c) c.onclick = function () { chep(link, c); };
  }

  // ════════ DÒNG NHẮC BÀI TEST ════════
  function trangDang() { var x = $('.module.active'); return x ? x.id : ''; }
  function nhac() {
    var c = $('.content'), h = $('#hubNt'), m = toi(); if (!c || !m) return;
    // Chỉ hiện với người còn bài test đang mở phải làm. Manager không có dòng này, xem ở tab Kiểm tra
    var ds = m.mgr || !S.d || /^m-quiz/.test(trangDang()) ? [] : (S.d.open || []).filter(function (o) { return o.st !== 'done'; }).slice(0, 2);
    if (!ds.length) { if (h) h.parentNode.removeChild(h); return; }
    if (!h) { h = D.createElement('div'); h.id = 'hubNt'; c.insertBefore(h, c.firstChild); }
    var ky = JSON.stringify([ds, en()]); if (h.getAttribute('data-ky') === ky) return; // không có gì khác thì để yên
    h.setAttribute('data-ky', ky);
    h.innerHTML = ds.map(function (o) {
      var chu, nut;
      if (o.st === 'doing') { chu = T(': bạn đang làm dở, đồng hồ vẫn chạy.', ': in progress, the clock is running.'); nut = T('Làm tiếp', 'Continue'); }
      else if (o.st === 'late') { chu = T(': đã hết giờ mà bài chưa được nộp.', ': time is up but not submitted.'); nut = T('Nộp bài', 'Submit'); }
      else { chu = T(' đang mở. Thời gian ' + o.dur + ' phút, đạt từ ' + o.pass + '%.' + (o.pw ? ' Cần mật khẩu bài test.' : ''), ' is open. ' + o.dur + ' minutes, pass from ' + o.pass + '%.' + (o.pw ? ' Test password required.' : '')); nut = T('Làm bài', 'Take the test'); }
      return '<div class="hub-nt"><p>📝 <b>' + esc(o.name) + '</b>' + chu + '</p><button type="button" class="hub-b">' + nut + '</button></div>';
    }).join('');
    $$('button', h).forEach(function (b) { b.onclick = function () { moTest('take'); }; });
  }

  // ════════ PHẦN CHUNG CỦA 3 TRANG DỮ LIỆU ════════
  var VUNG = { 'GT North': ['GT Miền Bắc', 'GT North'], 'GT Central': ['GT Miền Trung', 'GT Central'], 'GT South': ['GT Miền Nam', 'GT South'], 'MT': ['MT toàn quốc', 'MT nationwide'] };
  var NHOM = { 'Beans & Peas': ['Đậu', 'Beans'], 'Tomato': ['Cà chua', 'Tomato'], 'Corn': ['Bắp', 'Corn'], 'Sardines': ['Cá trích', 'Sardines'], 'Mackerel': ['Cá thu', 'Mackerel'], 'Tuna': ['Cá ngừ', 'Tuna'], 'Coconut': ['Nước cốt dừa', 'Coconut'], 'Sauce': ['Tương ớt', 'Chilli sauce'], 'Alce Nero': ['Alce Nero hữu cơ', 'Alce Nero organic'] };
  var THU_TU = ['Beans & Peas', 'Tomato', 'Corn', 'Sardines', 'Mackerel', 'Tuna', 'Coconut', 'Sauce', 'Alce Nero'];
  function vung(k) { var v = VUNG[k]; return v ? T(v[0], v[1]) : k; }
  function nhom(k) { var v = NHOM[k]; return v ? T(v[0], v[1]) : k; }
  // Nhóm hàng theo tên khi master ghi chưa đúng nhóm (ví dụ cá ngừ ghi nhóm "Ayam Brand")
  function nhomCua(p) {
    if (NHOM[p.gr]) return p.gr;
    var t = plain(p.vn + ' ' + p.en);
    return /ca ngu|tuna/.test(t) ? 'Tuna' : /ca trich|sardine/.test(t) ? 'Sardines' : /ca thu|mackerel/.test(t) ? 'Mackerel' : /cot dua|coconut/.test(t) ? 'Coconut' : /dau |bean|pea/.test(t) ? 'Beans & Peas' : p.gr || 'Khác';
  }
  function chan() { return '<div class="dp-at"><span>' + T('Lấy từ master DGM lúc ', 'From DGM master at ') + esc(ngay(S.d.at)) + (S.dang ? T(' · đang kiểm tra số mới…', ' · checking for updates…') : '') + '</span><button type="button" data-tai="1">' + T('Tải lại', 'Refresh') + '</button></div>'; }
  function loi() { return S.loi ? '<div class="dp-loi">' + esc(S.loi) + (S.d ? T(' Đang hiện số đã lưu trên máy.', ' Showing saved data.') : '') + '</div>' : ''; }
  function choTai(x) { // chưa có dữ liệu: hiện đang tải hoặc lỗi
    x.innerHTML = '<div class="card">' + (S.loi ? loi() + '<button type="button" class="hub-b" data-tai="1">' + T('Thử lại', 'Retry') + '</button>' : '<div class="dp-cho">' + T('Đang tải dữ liệu…', 'Loading…') + '</div>') + '</div>';
  }
  D.addEventListener('click', function (e) {
    var b = e.target; if (!b.getAttribute || !b.getAttribute('data-tai')) return;
    b.disabled = true; b.textContent = T('Đang tải…', 'Loading…'); S.loi = ''; taiHet();
  });

  // ════════ TRANG 1: DANH MỤC VÀ GIÁ ════════
  var P = { loai: 'on', nhom: '', q: '', mo: {} };
  function trangGia() {
    var x = $('#m-d-price'); if (!x) return; if (!S.d) return choTai(x);
    var ds = S.d.prods, on = ds.filter(function (p) { return !p.off; }), off = ds.filter(function (p) { return p.off; }), tu = {};
    ds.forEach(function (p) { if (p.from) tu[p.from] = 1; }); tu = Object.keys(tu).sort();
    x.innerHTML = '<div class="card"><h2>🏷️ ' + T('Danh mục và giá 2026', 'Product list and prices 2026') + '</h2>' + loi() +
      '<p class="dp-note">' + T('Giá DGM bán ra cho 1 lon, gói hoặc chai, đã gồm VAT' + (tu.length ? ', áp dụng từ ' + ngay(tu[tu.length - 1]) : '') + '. Giá GT là giá DGM bán cho agent.', 'DGM selling price per unit, VAT included' + (tu.length ? ', effective ' + ngay(tu[tu.length - 1]) : '') + '. GT price is the price to agents.') + '</p>' +
      '<div class="dp-seg"><button type="button" data-l="on">' + T('Đang bán', 'On sale') + ' <b>' + on.length + '</b></button><button type="button" data-l="off">' + T('Sẽ ngưng khi hết hàng', 'Phasing out') + ' <b>' + off.length + '</b></button></div>' +
      '<input class="dp-tim" id="dpQ" type="text" autocomplete="off" placeholder="' + T('Tìm tên sản phẩm, gõ không dấu cũng được', 'Search products') + '" value="' + esc(P.q) + '" aria-label="' + T('Tìm sản phẩm', 'Search products') + '">' +
      '<div class="sku-filter-row" id="dpG"></div><div id="dpL"></div>' + chan() + '</div>';
    $$('.dp-seg button', x).forEach(function (b) { b.onclick = function () { P.loai = b.getAttribute('data-l'); P.nhom = ''; veGia(); }; });
    $('#dpQ').oninput = nhich(function () { P.q = $('#dpQ').value; veGia(); }, 120);
    $('#dpG').onclick = function (e) { var g = e.target.getAttribute('data-g'); if (g === null) return; P.nhom = g; veGia(); };
    $('#dpL').onclick = function (e) {
      var b = e.target; while (b && b !== this && !(b.getAttribute && b.getAttribute('data-k'))) b = b.parentNode; if (!b || b === this) return;
      var k = b.getAttribute('data-k'), h = b.nextSibling; P.mo[k] = !P.mo[k];
      h.innerHTML = P.mo[k] ? keCua(ds[k]) : ''; b.setAttribute('aria-expanded', P.mo[k] ? 'true' : 'false'); b.lastChild.textContent = P.mo[k] ? '▴' : '▾';
    };
    veGia();
  }
  function veGia() {
    var x = $('#m-d-price'), ds = S.d.prods.map(function (p, i) { return { p: p, i: i, g: nhomCua(p) }; }).filter(function (o) { return P.loai === 'off' ? o.p.off : !o.p.off; }), nh = {};
    $$('.dp-seg button', x).forEach(function (b) { b.className = b.getAttribute('data-l') === P.loai ? 'on' : ''; });
    ds.forEach(function (o) { nh[o.g] = (nh[o.g] || 0) + 1; });
    var ten = Object.keys(nh).sort(function (a, b) { var i = THU_TU.indexOf(a), j = THU_TU.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    $('#dpG').innerHTML = [''].concat(ten).map(function (g) { return '<button type="button" class="sku-filter' + (P.nhom === g ? ' active' : '') + '" data-g="' + esc(g) + '">' + esc(g ? nhom(g) : T('Tất cả', 'All')) + '</button>'; }).join('');
    var loc = ds.filter(function (o) { return (!P.nhom || o.g === P.nhom) && co(plain(o.p.vn + ' ' + o.p.en + ' ' + o.p.br + ' ' + nhom(o.g)), P.q); });
    $('#dpL').innerHTML = (P.loai === 'off' ? '<p class="dp-note">' + T('Bán hết tồn kho thì ngưng kinh doanh. Khi chào khách mới, ưu tiên sản phẩm ở mục Đang bán.', 'Sold until stock runs out. For new customers, offer products on sale first.') + '</p>' : '') +
      (loc.length ? ten.map(function (g) { var l = loc.filter(function (o) { return o.g === g; }); return l.length ? '<div class="dp-gr">' + esc(nhom(g)) + ' (' + l.length + ')</div>' + l.map(motSp).join('') : ''; }).join('') : '<div class="dp-cho">' + T('Không có sản phẩm nào khớp.', 'No matching product.') + '</div>');
  }
  function gia(n) { return n ? so(n) + ' đ' : ''; }
  function khoang(a, b) { return a === b ? so(a) + ' đ' : so(a) + '–' + so(b) + ' đ'; }
  function motSp(o) {
    var p = o.p, m = toi(), ke = (S.d.shelf || {})[p.en] || [], b2 = p.b2b !== undefined;
    var o1 = function (ten, n, cua) { return '<div' + (cua ? ' class="cua"' : '') + '><span>' + ten + '</span><b>' + (n ? so(n) : '–') + '</b></div>'; };
    var gi = (p.mt || p.gt) ? o1(T('Giá MT', 'MT price'), p.mt, m.k === 'MT') + o1(T('Giá GT', 'GT price'), p.gt, m.k === 'GT') : '';
    if (b2 && p.b2b) gi += o1(T('Giá B2B', 'B2B price'), p.b2b);
    if (!gi) gi = '<div><span>' + T('Hàng B2B', 'B2B item') + '</span><b style="font-size:13px">' + T('hỏi Manager', 'ask Manager') + '</b></div>';
    var tom = ['MT', 'GT'].map(function (k) { var l = ke.filter(function (x) { return x[0] === k && !x[7]; }); return l.length ? k + ' <b>' + khoang(Math.min.apply(null, l.map(function (x) { return x[2]; })), Math.max.apply(null, l.map(function (x) { return x[3]; }))) + '</b>' : ''; }).filter(Boolean);
    return '<div class="dp-i"><div class="dp-h"><div class="dp-n"><b>' + esc(en() ? p.en : p.vn) + '</b><small>' + esc(en() ? p.vn : p.en) + '</small><small>' +
      [p.kg ? T('bao ', '') + so(p.kg) + ' kg' : p.pk ? p.pk + T(' đơn vị/thùng', ' units/case') : '', p.hsd ? T('HSD ' + p.hsd + ' tháng', p.hsd + ' months shelf life') : '', esc(p.org)].filter(Boolean).join(' · ') + '</small>' +
      (p.off ? '<span class="dp-tag">' + T('Sẽ ngưng khi hết hàng', 'Phasing out') + '</span>' : '') + '</div><div class="dp-p">' + gi + '</div></div>' +
      ((ke.length || p.pk > 1) && (p.mt || p.gt || ke.length) ? '<button type="button" class="dp-k" data-k="' + o.i + '" aria-expanded="' + (P.mo[o.i] ? 'true' : 'false') + '"><span>' + (tom.length ? T('Giá trên kệ: ', 'Shelf price: ') + tom.join(' · ') : T('Giá một thùng', 'Price per case')) + '</span><i>' + (P.mo[o.i] ? '▴' : '▾') + '</i></button><div class="dp-kb">' + (P.mo[o.i] ? keCua(p) : '') + '</div>' : '') + '</div>';
  }
  /** Chi tiết: giá một thùng và giá kệ từng chuỗi, từng chợ. Kênh của người xem đứng trước */
  function keCua(p) {
    var ke = ((S.d.shelf || {})[p.en] || []).slice(), m = toi(), h = '';
    if (p.pk > 1 && (p.mt || p.gt)) h += '<p class="dh-m">' + T('Giá một thùng ' + p.pk + ' đơn vị: ', 'Price per case of ' + p.pk + ': ') + [p.mt ? 'MT <b>' + gia(p.mt * p.pk) + '</b>' : '', p.gt ? 'GT <b>' + gia(p.gt * p.pk) + '</b>' : ''].filter(Boolean).join(' · ') + '</p>';
    if (!ke.length) return h + '<p class="dh-m">' + T('Chưa có giá trên kệ của sản phẩm này.', 'No shelf price yet.') + '</p>';
    ke.sort(function (a, b) { return a[0] === b[0] ? a[3] - b[3] : (a[0] === (m.k === 'GT' ? 'GT' : 'MT') ? -1 : 1); });
    h += '<table><thead><tr><th>' + T('Chuỗi hoặc chợ', 'Chain or market') + '</th><th class="s">' + T('Giá trên kệ', 'Shelf price') + '</th></tr></thead><tbody>' + ke.map(function (x) {
      return '<tr><td>' + esc(x[1]) + '<small>' + esc(x[0]) + (x[4] > 1 ? ' · ' + x[4] + T(' cửa hàng', ' stores') : '') + ' · ' + esc(ngay(x[5])) + '</small></td><td class="s">' + khoang(x[2], x[3]) + (x[6] ? '<small><em>' + T('đang khuyến mại', 'promotion') + '</em></small>' : '') + (x[7] ? '<small>' + T('chưa rõ giá lẻ hay lốc 2', 'single or twin pack not confirmed') + '</small>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (ke.some(function (x) { return x[0] === 'GT'; })) h += '<p class="dh-m" style="margin-top:7px">' + T('Giá ở chợ là giá cao nhất ghi nhận được trong chợ đó.', 'Market prices are the highest price seen in that market.') + '</p>';
    return h;
  }

  // ════════ TRANG 2: ĐIỂM BÁN ════════
  var B = { xem: '', f: ['', '', '', '', ''], q: '', n: MOI };
  function trangDiem() {
    var x = $('#m-d-store'); if (!x) return; if (!S.d) return choTai(x);
    var m = toi(), net = S.d.net, co1 = net.reg.map(function (r) { return r[0]; });
    if (co1.indexOf(B.xem) < 0) B.xem = co1.indexOf(m.region) >= 0 ? m.region : co1[0] || '';
    x.innerHTML = '<div class="card"><h2>📍 ' + T('Điểm bán theo vùng: ', 'Outlets by region: ') + so(net.n) + '</h2>' + loi() +
      '<p class="dp-note">' + T('Lấy thẳng từ danh sách điểm bán của Field Report. Không tính điểm đã ngưng, chờ duyệt hoặc mới là tiềm năng. Bấm vào từng vùng để xem tỉnh và loại điểm bán.', 'Live from the Field Report outlet list, excluding closed, pending and prospect outlets. Tap a region for details.') + '</p>' +
      '<div class="ds-r">' + net.reg.map(function (r) { return '<button type="button" data-r="' + esc(r[0]) + '"><b>' + so(r[1]) + '</b><strong>' + esc(vung(r[0])) + '</strong>' + (r[5] ? r[5] + T(' chợ', ' markets') : r[4].length ? r[4].length + T(' chuỗi', ' chains') : '') + '</button>'; }).join('') + '</div><div class="ds-c" id="dsC"></div>' + chan() + '</div>' +
      '<div class="card" id="dsK"></div>';
    $('.ds-r', x).onclick = function (e) {
      var b = e.target; while (b && b !== this && b.tagName !== 'BUTTON') b = b.parentNode; if (!b || b === this) return;
      B.xem = b.getAttribute('data-r'); veVung(); if (S.kho && S.kho.reg.length > 1) { B.f = [B.xem, '', '', '', '']; B.n = MOI; veLoc(); }
    };
    veVung(); veKho();
    if (!S.kho) { var c = ls('diem'); if (c && c.ma === m.ma) { S.kho = c.d; veKho(); if (Date.now() - c.at < 6e5) return; } taiDiem(); }
  }
  function veVung() {
    var r = S.d.net.reg.filter(function (x) { return x[0] === B.xem; })[0]; $$('#m-d-store .ds-r button').forEach(function (b) { b.className = b.getAttribute('data-r') === B.xem ? 'on' : ''; });
    if (!r) { $('#dsC').innerHTML = ''; return; }
    var cot = function (ten, l, mx) { if (!l.length) return ''; var to = l[0][1]; return '<div><h3>' + ten + '</h3>' + l.slice(0, mx).map(function (y) { return '<div class="ds-b"><span>' + esc(y[0] || T('Chưa ghi', 'Not set')) + '</span><span>' + so(y[1]) + '</span><i><u style="width:' + Math.max(2, Math.round(y[1] * 100 / to)) + '%"></u></i></div>'; }).join('') + (l.length > mx ? '<p class="dp-dem">' + T('và ' + (l.length - mx) + ' mục khác', 'and ' + (l.length - mx) + ' more') + '</p>' : '') + '</div>'; };
    $('#dsC').innerHTML = cot(vung(r[0]) + T(' theo tỉnh', ' by province'), r[2], 10) + (r[4].length ? cot(T('Theo chuỗi', 'By chain'), r[4], 10) : '') + cot(T('Theo loại điểm bán', 'By outlet type'), r[3], 10);
  }
  function taiDiem() {
    return call('hubStores').then(function (r) {
      if (r.ok) { S.kho = r; ls('diem', { ma: S.ve.me.ma, at: Date.now(), d: r }); veKho(); }
      else if (!S.kho && $('#dsK')) { $('#dsK').innerHTML = '<div class="dp-loi">' + esc(r.error) + '</div><button type="button" class="hub-b" id="dsT">' + T('Thử lại', 'Retry') + '</button>'; $('#dsT').onclick = function () { veKho(); taiDiem(); }; }
    });
  }
  function veKho() {
    var h = $('#dsK'), k = S.kho; if (!h) return;
    if (!k) { h.innerHTML = '<div class="dp-cho">' + T('Đang tải danh sách điểm bán…', 'Loading outlets…') + '</div>'; return; }
    if (!k.rows.length) { h.innerHTML = '<p class="dp-note" style="margin:0">' + T('Tài khoản của bạn chỉ xem số tổng, không có danh sách điểm bán riêng.', 'Your account shows totals only.') + '</p>'; return; }
    h.innerHTML = '<h2>📋 ' + T('Danh sách điểm bán', 'Outlet list') + (k.scope === 'ALL' ? '' : ': ' + esc(vung(k.scope))) + '</h2><input class="dp-tim" id="dsQ" type="text" autocomplete="off" placeholder="' + T('Tìm tên điểm bán, chợ, chuỗi, tỉnh', 'Search outlets') + '" value="' + esc(B.q) + '" aria-label="' + T('Tìm điểm bán', 'Search outlets') + '"><div class="ds-f" id="dsF"></div><div id="dsL"></div>';
    $('#dsQ').oninput = nhich(function () { B.q = $('#dsQ').value; B.n = MOI; veDs(); }, 150);
    veLoc();
  }
  var COT = [['Vùng', 'Region', 'reg'], ['Tỉnh, thành phố', 'Province', 'prov'], ['Chợ hoặc chuỗi', 'Market or chain', 'place'], ['Loại điểm bán', 'Outlet type', 'type'], ['Người phụ trách', 'Sales rep', 'nv']];
  function hop(r, bo) { for (var i = 0; i < 5; i++) if (i !== bo && B.f[i] && S.kho[COT[i][2]][r[i + 1]] !== B.f[i]) return false; return true; }
  function veLoc() { // mỗi ô lọc chỉ hiện lựa chọn còn khớp với các ô khác
    $('#dsF').innerHTML = COT.map(function (c, i) {
      var ds = S.kho[c[2]], dem = {}; if (ds.filter(Boolean).length < 2) return '';
      S.kho.rows.forEach(function (r) { if (hop(r, i)) { var v = ds[r[i + 1]]; if (v) dem[v] = (dem[v] || 0) + 1; } });
      if (B.f[i] && !dem[B.f[i]]) dem[B.f[i]] = 0;
      return '<label>' + T(c[0], c[1]) + '<select data-i="' + i + '"><option value="">' + T('Tất cả', 'All') + '</option>' + Object.keys(dem).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).map(function (v) { return '<option value="' + esc(v) + '"' + (v === B.f[i] ? ' selected' : '') + '>' + esc(i ? v : vung(v)) + ' (' + dem[v] + ')</option>'; }).join('') + '</select></label>';
    }).join('');
    $$('#dsF select').forEach(function (s) { s.onchange = function () { B.f[+s.getAttribute('data-i')] = s.value; B.n = MOI; veLoc(); }; });
    veDs();
  }
  function veDs() {
    var k = S.kho, l = k.rows.filter(function (r) { return hop(r, -1) && (!B.q || co(plain(r[0] + ' ' + k.prov[r[2]] + ' ' + k.place[r[3]] + ' ' + k.type[r[4]] + ' ' + k.nv[r[5]]), B.q)); });
    $('#dsL').innerHTML = '<p class="dp-dem">' + so(l.length) + T(' điểm bán', ' outlets') + (l.length > B.n ? T(', đang hiện ' + B.n, ', showing ' + B.n) : '') + '</p>' + l.slice(0, B.n).map(function (r) {
      return '<div class="ds-i"><b>' + esc(r[0]) + '</b><span>' + [k.place[r[3]], k.prov[r[2]], k.type[r[4]]].filter(Boolean).map(esc).join(' · ') + '</span>' + (k.nv[r[5]] ? '<span>' + T('Phụ trách: ', 'Sales rep: ') + esc(k.nv[r[5]]) + '</span>' : '') + '</div>';
    }).join('') + (l.length > B.n ? '<button type="button" class="hub-b nhe" id="dsM" style="margin-top:12px;width:100%">' + T('Xem thêm ' + Math.min(MOI, l.length - B.n) + ' điểm', 'Show ' + Math.min(MOI, l.length - B.n) + ' more') + '</button>' : '');
    var b = $('#dsM'); if (b) b.onclick = function () { B.n += MOI; veDs(); };
  }

  // ════════ TRANG 3: HỒ SƠ CÔNG BỐ ════════
  var H = { q: '' };
  function trangHoSo() {
    var x = $('#m-d-hscb'); if (!x) return; if (!S.d) return choTai(x);
    x.innerHTML = '<div class="card"><h2>📑 ' + T('Hồ sơ công bố sản phẩm', 'Product declaration files') + '</h2>' + loi() +
      '<p class="dp-note">' + T('Số hồ sơ đang dùng của từng sản phẩm. Hàng sản xuất trước ngày ký có thể còn in số cũ trên nhãn.', 'Current declaration number of each product. Goods made before the signing date may still carry the previous number.') + '</p>' +
      '<input class="dp-tim" id="dhQ" type="text" autocomplete="off" placeholder="' + T('Tìm tên sản phẩm hoặc số hồ sơ, cả số cũ', 'Search product or number') + '" value="' + esc(H.q) + '" aria-label="' + T('Tìm hồ sơ', 'Search files') + '"><div id="dhL"></div>' + chan() + '</div>';
    $('#dhQ').oninput = nhich(function () { H.q = $('#dhQ').value; veHoSo(); }, 120);
    $('#dhL').onclick = function (e) { var s = e.target.getAttribute('data-so'); if (s) chep(s, e.target); };
    veHoSo();
  }
  function veHoSo() {
    var g = {}, tt = [];
    (S.d.hscb || []).forEach(function (h) { var k = h.so || h.ten; if (!g[k]) { g[k] = []; tt.push(k); } g[k].push(h); });
    var loc = tt.filter(function (k) { return co(g[k].map(function (h) { return plain([h.ten, h.vn, h.en, h.so, h.cu, h.nsx, h.xx].join(' ')); }).join(' '), H.q); });
    $('#dhL').innerHTML = '<p class="dp-dem">' + loc.length + T(' hồ sơ', ' files') + '</p>' + (loc.map(function (k) {
      var l = g[k], h = l[0], ten = l.map(function (y) { return (en() ? y.en : y.vn) || y.ten; }).filter(function (s, i, a) { return a.indexOf(s) === i; });
      var chung = function (f) { return l.map(function (y) { return y[f]; }).filter(function (s, i, a) { return s && a.indexOf(s) === i; }).map(esc).join('; '); };
      return '<div class="dp-i"><div class="dp-n">' + ten.map(function (t) { return '<b>' + esc(t) + '</b>'; }).join('') + (l.every(function (y) { return tatDan(y.en); }) ? '<span class="dp-tag">' + T('Sẽ ngưng khi hết hàng', 'Phasing out') + '</span>' : '') + '</div>' +
        '<div class="dh-so"><code>' + esc(h.so || T('Chưa có số', 'No number')) + '</code>' + (h.so ? '<button type="button" data-so="' + esc(h.so) + '">' + T('Chép số', 'Copy') + '</button>' : '') + (h.pdf ? '<a href="' + esc(h.pdf) + '" target="_blank" rel="noopener">' + T('Mở PDF', 'Open PDF') + '</a>' : '') + '</div>' +
        '<p class="dh-m">' + [h.ngay ? T('Ngày ký ', 'Signed ') + '<b>' + esc(ngay(h.ngay)) + '</b>' : '', chung('cu') ? T('Số cũ ', 'Previous ') + '<b>' + chung('cu') + '</b>' : '', chung('hsd') ? T('HSD ', 'Shelf life ') + chung('hsd') : ''].filter(Boolean).join(' · ') + '</p>' +
        '<p class="dh-m">' + [chung('qc'), chung('nsx'), chung('xx')].filter(Boolean).join(' · ') + '</p>' + (chung('gc') ? '<p class="dh-m">' + T('Lưu ý: ', 'Note: ') + chung('gc') + '</p>' : '') +
        (h.tp ? '<div class="dh-tp"><b>' + T('Thành phần: ', 'Ingredients: ') + '</b>' + esc(h.tp) + '</div>' : '') + '</div>';
    }).join('') || '<div class="dp-cho">' + ((S.d.hscb || []).length ? T('Không có hồ sơ nào khớp.', 'No matching file.') : T('Chưa có dữ liệu hồ sơ. Người quản lý chạy hàm capNhat2026 trong Apps Script để tạo.', 'No data yet.')) + '</div>');
  }

  // ════════ TRANG THƯƠNG HIỆU: SỐ ĐIỂM BÁN ════════
  function theVung() {
    if (!S.d) return;
    var e = $('#statRow .num[data-hub="net"]'), t = $('#hubNet'), n = S.d.net.n;
    if (e && n) { e.setAttribute('data-target', n); e.setAttribute('data-suffix', ''); setTimeout(function () { e.textContent = so(n); e.setAttribute('data-done', '1'); }, e.getAttribute('data-done') === '1' ? 0 : 1800); }
    if (t) t.innerHTML = S.d.net.reg.map(function (r, i) { return '<div class="stat-box" style="border-top-color:var(--' + ['red', 'teal', 'green', 'yellow2'][i % 4] + ')"><div class="num" style="font-size:24px">' + so(r[1]) + '</div><div class="lbl">' + esc(vung(r[0])) + '</div></div>'; }).join('');
  }

  // ════════ NỐI VỚI HUB ════════
  function tatDan(e) { return !!(S.d && e && S.d.prods.some(function (p) { return p.en === e && p.off; })); }
  /** Mã SKU (dùng trong hub) có đang nằm trong danh mục "sẽ ngưng khi hết hàng" không */
  function off(sku) { return !!(S.d && (S.d.hscb || []).some(function (h) { return h.sku === sku && tatDan(h.en); })); }
  var TRANG = { 'm-d-price': trangGia, 'm-d-store': trangDiem, 'm-d-hscb': trangHoSo };
  function mTrang(id) { if (S.ve && TRANG[id]) TRANG[id](); nhac(); moiCai(); }
  function veLai() { // có dữ liệu mới hoặc đổi ngôn ngữ: vẽ lại trang đang mở, giữ chỗ đang gõ
    var id = trangDang(), a = D.activeElement, o = a && a.id && /^d[psh]Q$/.test(a.id) ? [a.id, a.selectionStart] : null, y = window.pageYOffset;
    theVung(); mTrang(id); if (!TRANG[id]) return;
    if (o && $('#' + o[0])) { $('#' + o[0]).focus(); try { $('#' + o[0]).setSelectionRange(o[1], o[1]); } catch (e) { } }
    if (Math.abs(window.pageYOffset - y) > 2) window.scrollTo(0, y);
  }
  S.khiCo.push(veLai); S.khiMo.push(nhac);

  window.DGMHub = {
    me: toi, data: function () { return S.d; }, call: call, refresh: tai, logout: dangXuat, off: off, copy: chep, page: mTrang, lang: function () { if (S.ve) veLai(); },
    /** f chạy khi có người đăng nhập (chạy ngay nếu đã vào rồi) */
    onReady: function (f) { S.khiVao.push(f); if (S.vao) f(S.d); },
    /** f chạy mỗi khi có dữ liệu mới */
    onData: function (f) { S.khiCo.push(f); if (S.vao && S.d) f(S.d); },
    /** f chạy sau mỗi lần hỏi lại danh sách bài test đang mở */
    onOpen: function (f) { S.khiMo.push(f); },
    /** check(1): hỏi lại ngay. sure(): danh sách vừa hỏi, tin được. failed(): hỏi không được. mark(mã, tình trạng): ghi nhận trên máy */
    check: kiem, sure: chac, failed: hong, mark: danhDau
  };

  // ════════ KHỞI ĐỘNG ════════
  S.ve = ls('ve');
  if (S.ve && S.ve.tk && S.ve.me && S.ve.exp > Date.now()) mo();
  else { var het = !!S.ve; S.ve = null; ls('ve', null); cong(het ? 'Đã 30 ngày từ lần đăng nhập trước. Nhập lại mật khẩu nhé.' : ''); }
})();
