# Google Sheets Sync Setup Guide (v3 Multi-Tab)

Family Finance Hub stores your data **local-first in IndexedDB** (instant startup, offline support, unlimited transaction history) and syncs across your phones & laptops via a **Google Sheet + Apps Script Web App**.

Upgrading to **Apps Script v3** moves storage out of single cell `Data!A1` (which caps at 50,000 characters) into clean multi-row tabs (`Meta`, `Transactions`, `Balances`, `Planned`) — plus enables optional 1-click read-only **IBKR Flex Web Service** sync.

> **Note:** Your existing v1/v2 sheet continues to work automatically on first boot; upgrading the Apps Script takes 2 minutes and unlocks unlimited multi-device transaction sync.

---

## Step 1: Open Your Google Sheet's Apps Script

1. Open your existing **Finance App Database** Google Sheet (or create a new blank Sheet).
2. Click **Extensions → Apps Script**.
3. Replace the entire script with the **v3 code** below and save (`Cmd+S`).

```javascript
// Family Finance Hub — Google Apps Script Backend v3 (Multi-Tab + IBKR Flex Proxy)

function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  var action = (e && e.parameter && e.parameter.action) || '';
  try {
    var result;
    switch (action) {
      case 'load_v3':
        result = loadV3();
        break;
      case 'save_v3':
        result = saveV3(JSON.parse(e.parameter.data));
        break;
      case 'sync_ibkr':
        result = syncIbkrFlex(e.parameter.token, e.parameter.queryId);
        break;
      // Backward compatibility with legacy v1/v2 clients
      case 'load':
        result = loadLegacy();
        break;
      case 'save':
        result = saveLegacy(JSON.parse(e.parameter.data));
        break;
      default:
        result = { error: 'Unknown action: ' + action };
    }
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getOrCreateSheet(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function readTable(sheetName) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var val = row[j];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function writeTable(sheetName, headers, rows) {
  var sh = getOrCreateSheet(sheetName);
  sh.clearContents();
  var matrix = [headers];
  for (var i = 0; i < rows.length; i++) {
    var item = rows[i];
    matrix.push(headers.map(function (h) {
      var v = item[h];
      return v === undefined || v === null ? '' : v;
    }));
  }
  sh.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
}

function loadV3() {
  var metaSh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Meta');
  if (!metaSh || !metaSh.getRange('A1').getValue()) {
    // No v3 data yet — fall back to legacy Data!A1 so client migrates seamlessly
    return loadLegacy();
  }
  var meta = JSON.parse(metaSh.getRange('A1').getValue());
  var transactions = readTable('Transactions').map(function (t) {
    t.amount = Number(t.amount) || 0;
    t.amountPLN = Number(t.amountPLN) || 0;
    t.needsReview = t.needsReview === true || t.needsReview === 'true' || t.needsReview === 'TRUE';
    t.date = String(t.date || '').slice(0, 10);
    return t;
  });
  var balances = readTable('Balances').map(function (b) {
    b.amount = Number(b.amount) || 0;
    return b;
  });
  var planned = readTable('Planned').map(function (p) {
    p.amount = p.amount === '' ? null : Number(p.amount);
    p.savedPLN = Number(p.savedPLN) || 0;
    p.done = p.done === true || p.done === 'true' || p.done === 'TRUE';
    return p;
  });

  meta.version = 3;
  meta.transactions = transactions;
  meta.balances = balances;
  meta.planned = planned;
  return meta;
}

function saveV3(doc) {
  var metaCopy = Object.assign({}, doc);
  var transactions = doc.transactions || [];
  var balances = doc.balances || [];
  var planned = doc.planned || [];
  delete metaCopy.transactions;
  delete metaCopy.balances;
  delete metaCopy.planned;
  // Never persist IBKR Flex secret token into the spreadsheet
  if (metaCopy.settings) {
    metaCopy.settings = Object.assign({}, metaCopy.settings, { ibkrToken: '' });
  }

  var metaSh = getOrCreateSheet('Meta');
  metaSh.getRange('A1').setValue(JSON.stringify(metaCopy));

  writeTable(
    'Transactions',
    ['id', 'date', 'at', 'accountId', 'amount', 'currency', 'amountPLN', 'type', 'categoryId', 'merchant', 'note', 'owner', 'needsReview', 'source', 'fingerprint'],
    transactions
  );
  writeTable('Balances', ['id', 'accountId', 'amount', 'at', 'note'], balances);
  writeTable('Planned', ['id', 'emoji', 'label', 'month', 'amount', 'currency', 'savedPLN', 'done'], planned);

  return { success: true, version: 3, txCount: transactions.length };
}

function loadLegacy() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Data');
  if (!sh) return { error: 'No Data sheet yet' };
  var cell = sh.getRange('A1').getValue();
  if (!cell) return { error: 'Empty sheet' };
  return JSON.parse(cell);
}

function saveLegacy(data) {
  var sh = getOrCreateSheet('Data');
  sh.getRange('A1').setValue(JSON.stringify(data));
  return { success: true, version: 2 };
}

// Optional: Read-only IBKR Flex Web Service two-step fetch (avoids browser CORS limits)
function syncIbkrFlex(token, queryId) {
  if (!token || !queryId) throw new Error('Missing IBKR Flex token or queryId');
  var reqUrl =
    'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/SendRequest?t=' +
    encodeURIComponent(token) +
    '&q=' +
    encodeURIComponent(queryId) +
    '&v=3';
  var r1 = UrlFetchApp.fetch(reqUrl, { muteHttpExceptions: true });
  var xml1 = r1.getContentText();
  var refMatch = xml1.match(/<ReferenceCode>([^<]+)<\/ReferenceCode>/i);
  if (!refMatch) {
    var errMatch = xml1.match(/<ErrorMessage>([^<]+)<\/ErrorMessage>/i);
    throw new Error(errMatch ? errMatch[1] : 'IBKR SendRequest failed');
  }

  Utilities.sleep(4000);
  var stmtUrl =
    'https://ndcdyn.interactivebrokers.com/Universal/servlet/FlexStatementService.GetStatement?q=' +
    encodeURIComponent(refMatch[1]) +
    '&t=' +
    encodeURIComponent(token) +
    '&v=3';
  var r2 = UrlFetchApp.fetch(stmtUrl, { muteHttpExceptions: true });
  return { success: true, xml: r2.getContentText() };
}
```

---

## Step 2: Deploy / Update Deployment

1. Click **Deploy → Manage deployments** (or **New deployment** if first time).
2. Click the pencil icon ✏️ → Version: **New version** → **Deploy**.
3. Copy the Web App URL (if new) and paste it inside the app under **Settings → Google Sheets Cloud Sync**.

---

## Optional: Setting Up IBKR Flex Web Service (Read-Only)

1. Log in to **IBKR Client Portal → Performance & Reports → Flex Queries**.
2. Create an **Activity Flex Query** (Format: `XML`) with sections: **Equity Summary in Base**, **Cash Transactions**, and **Open Positions**. Note the **Query ID**.
3. Open **Flex Web Service Configuration** → enable status → **Generate New Token**.
4. Enter the **Query ID** and **Token** in **Settings** inside Family Finance Hub (the token stays in your local browser IndexedDB and is never written to Google Sheets).
