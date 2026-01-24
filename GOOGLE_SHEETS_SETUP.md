# Google Sheets Setup Guide

Follow these steps to connect your Finance App to Google Sheets:

---

## Step 1: Create Google Sheet

1. Go to [Google Sheets](https://sheets.google.com)
2. Create a new blank spreadsheet
3. Name it **"Finance App Database"**
4. Create these sheets (tabs at bottom):
   - `Data` (rename Sheet1)

---

## Step 2: Add Apps Script

1. In your Google Sheet, click **Extensions → Apps Script**
2. Delete any existing code
3. Paste this entire script:

```javascript
// Finance App - Google Apps Script Backend

function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Data');
  const action = e.parameter.action;
  
  try {
    let result;
    
    switch(action) {
      case 'load':
        result = loadData(sheet);
        break;
      case 'save':
        const data = JSON.parse(e.parameter.data);
        result = saveData(sheet, data);
        break;
      default:
        result = { error: 'Unknown action' };
    }
    
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch(error) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function loadData(sheet) {
  const cell = sheet.getRange('A1').getValue();
  if (!cell) {
    // Return default data if empty
    return {
      savings: 92000,
      incomes: [
        { id: 1, name: 'Yernar', amount: 29800, date: '2026-01-01' },
        { id: 2, name: 'Ayazhan', amount: 18300, date: '2026-01-01' }
      ],
      expenses: [
        { id: 1, name: 'Rent', amount: 4600 },
        { id: 2, name: 'Food', amount: 2500 },
        { id: 3, name: 'Ayazhan Personal', amount: 3000 },
        { id: 4, name: 'Yernar Personal', amount: 2000 },
        { id: 5, name: 'Error Budget', amount: 3160 }
      ],
      investments: [
        { id: 'emergency', name: 'Emergency Fund', amount: 30000, icon: '🏦' },
        { id: 'stocks', name: 'Stock Portfolio', amount: 20000, icon: '📈' },
        { id: 'crypto', name: 'Crypto', amount: 5000, icon: '₿' },
        { id: 'realestate', name: 'Real Estate', amount: 0, icon: '🏠' }
      ],
      debts: [],
      history: [],
      salaryAddedToSavings: { month: null, year: null, added: false }
    };
  }
  return JSON.parse(cell);
}

function saveData(sheet, data) {
  sheet.getRange('A1').setValue(JSON.stringify(data));
  return { success: true };
}
```

---

## Step 3: Deploy as Web App

1. Click **Deploy → New deployment**
2. Click the gear icon ⚙️ → Select **Web app**
3. Configure:
   - **Description**: Finance App API
   - **Execute as**: Me
   - **Who has access**: Anyone
4. Click **Deploy**
5. Click **Authorize access** → Choose your Google account → Allow
6. **Copy the Web app URL** (looks like: `https://script.google.com/macros/s/AKfy.../exec`)

---

## Step 4: Configure the App

1. Open `/Users/yoka/repos/finance-app/src/db.js`
2. Find the line: `const GOOGLE_SCRIPT_URL = null;`
3. Replace `null` with your Web app URL:

```javascript
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
```

4. Save the file and refresh the app

---

## ✅ Done!

Your data now syncs to Google Sheets! You can:
- View raw data in cell A1 of your Sheet
- Access from any device
- Share the Sheet with your wife for joint access

> **Note**: First load may take 2-3 seconds as it contacts Google. Data is cached locally for speed.
