# ⚡ Electricity Bill Checker

Check real Indian electricity bills via BBPS — no login, no OTP, no PhonePe redirect.

Supports **~91 DISCOMs** across all states. Works in **Single** (one CA number) and **Bulk** (up to 50) modes with CSV export.

---

## How it works

Proxies through Vi's (Vodafone Idea) public BBPS bill-payment page at `https://www.myvi.in`. Vi exposes unauthenticated BBPS endpoints for anonymous users to check bills before paying — this app replicates exactly what their page does.

---

## Local Development

### Prerequisites
- Node.js 20+
- npm 10+

### Setup

```bash
# Install all dependencies (root workspace)
npm install

# Terminal 1 — Backend (Express on port 3001)
npm run dev:api

# Terminal 2 — Frontend (Vite on port 5173)
npm run dev:ui
```

Open http://localhost:5173 — Vite proxies `/api/*` to the Express backend automatically.

---

## Deploy to Render.com

### One-click via Blueprint (render.yaml)

1. Push this repo to GitHub/GitLab
2. Go to https://dashboard.render.com/
3. Click **New → Blueprint**
4. Connect your repo
5. Render reads `render.yaml` and creates a single **Web Service**
6. Click **Apply** — deployment starts automatically

The build process:
- Installs all npm workspaces
- Builds the React frontend (Vite → `bill-checker/dist/`)
- Builds the Express backend (esbuild → `api-server/dist/`)
- Express serves both the API and static frontend from one service

### Manual deploy (without Blueprint)

1. Create a new **Web Service** on Render
2. Connect your repo
3. Set:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `node api-server/dist/index.js`
   - **Environment Variable:** `PORT = 10000`
4. Deploy!

---

## Project Structure

```
electricity-bill-checker/
├── render.yaml                    ← Render Blueprint
├── package.json                   ← npm workspaces root
├── api-server/                    ← Express backend
│   └── src/
│       ├── index.ts               ← Server bootstrap
│       ├── app.ts                 ← Express + static serving
│       ├── lib/vi-bbps.ts         ← Vi BBPS reverse-engineering
│       └── routes/
│           ├── health.ts          ← GET /api/health
│           └── electricity.ts     ← GET /api/electricity/billers
│                                     POST /api/electricity/fetch-bill
└── bill-checker/                  ← React + Vite frontend
    └── src/
        ├── main.tsx
        └── App.tsx                ← Full UI (single + bulk modes)
```

---

## API Reference

### `GET /api/electricity/billers`
Returns list of ~91 electricity billers from BBPS. Cached 1 hour.

### `POST /api/electricity/fetch-bill`
```json
{
  "billerId": "BESCOM000KAR01",
  "mobile": "9876543210",
  "fields": [
    { "name": "Customer ID / Account ID", "value": "1234567890" }
  ]
}
```

Response:
```json
{
  "status": "SUCCESS",
  "consumerName": "RAMESH KUMAR",
  "billNumber": "B12345",
  "billDate": "2026-04-20",
  "dueDate": "2026-05-08",
  "amount": { "unit": "INR", "value": 1350.00 },
  "billDetails": [{ "name": "Units consumed", "value": "245" }]
}
```

---

## Error Codes

| Code | Meaning |
|------|---------|
| `BFR001` | Invalid CA / account number |
| `BFR004` | Payment already received — no bill due ✓ |
| `BFR008` | Biller couldn't find the account |
| `VALIDATION` | Input failed regex/length check |

---

## Notes

- **Amount** is returned in paise by Vi and converted to rupees (÷100) in the backend
- **Rate limiting:** If Vi detects too many rapid requests, it returns HTML. The backend throws a clear error. Concurrency is capped at 4 for bulk mode
- **Multi-field billers:** Some DISCOMs need 2+ inputs (rare). Bulk mode is disabled for these; use Single mode
