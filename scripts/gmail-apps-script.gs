// SIRIN · ส่งรายงานประจำวัน (PDF แนบในอีเมล) ขึ้นเว็บ SIRIN
var SITE = 'https://sirin-pink.vercel.app/api/gmail';
var SECRET = 'ใส่ค่าเดียวกับ GMAIL_PUSH_SECRET';
var SENDERS = ['sirachaino01@gmail.com', 'concrete2src@gmail.com'];

function post_(body) {
  var r = UrlFetchApp.fetch(SITE, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-push-secret': SECRET }, payload: JSON.stringify(body)
  });
  if (r.getResponseCode() >= 300) throw new Error('SIRIN ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText() || '{}');
}

function pullReports(days) {
  days = days || 3;
  var q = '(' + SENDERS.map(function (s) { return 'from:' + s; }).join(' OR ') + ') has:attachment newer_than:' + days + 'd';
  var msgs = [];
  GmailApp.search(q, 0, 50).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      var from = m.getFrom().toLowerCase();
      if (SENDERS.some(function (s) { return from.indexOf(s) >= 0; })) msgs.push(m);
    });
  });
  var have = post_({ action: 'has', ids: msgs.map(function (m) { return m.getId(); }) }).have || [];
  var saved = 0;
  msgs.forEach(function (m) {
    if (have.indexOf(m.getId()) >= 0) return;
    var pdfs = m.getAttachments().filter(function (a) { return /\.pdf$/i.test(a.getName()); });
    if (!pdfs.length) return;
    var meta = {
      message_id: m.getId(),
      report_date: Utilities.formatDate(m.getDate(), 'Asia/Bangkok', 'yyyy-MM-dd'),
      sender: m.getFrom(), subject: m.getSubject()
    };
    pdfs.forEach(function (a, i) {
      post_(Object.assign({ action: 'file', no: parseInt(a.getName(), 10) || (90 + i), name: a.getName(),
        data: Utilities.base64Encode(a.getBytes()) }, meta));
    });
    post_(Object.assign({ action: 'done', count: pdfs.length }, meta));
    saved++;
  });
  return { found: msgs.length, saved: saved };
}

// ตั้งเวลาทุกวัน 20:00 น. (รันครั้งเดียว)
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('daily').timeBased().atHour(20).nearMinute(0).everyDays(1).inTimezone('Asia/Bangkok').create();
  return pullReports(7);
}

function daily() { pullReports(3); }

// ปุ่ม "ดึงตอนนี้" บนเว็บเรียกที่นี่
function doGet(e) {
  var out = (e && e.parameter.key === SECRET) ? pullReports(7) : { error: 'forbidden' };
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
