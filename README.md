# DukaLedger — Tuckshop Stock & Credit Manager

An offline-first **Stock, Point-of-Sale (POS) & Customer Credit Manager** built for tuckshops, spaza shops, and small retail businesses — with dual **USD / ZiG** currency support, **EcoCash / Cash / Bank / Split / Credit** checkout, WhatsApp payment reminders, receipts, and JSON/CSV backups.

## Features

- **Overview Dashboard**: Today's revenue, gross profit margin, total owed on credit (with overdue badges), low-stock alerts, interactive 7-day sales & profit chart, payment method breakdown, and one-click restock / collect actions.
- **Quick Sell (POS)**:
  - Fast tap-to-add product grid with category filters and instant search (press `/` to focus search).
  - Supports **Custom / One-off Items**, fixed (`$`) or percentage (`%`) discounts.
  - **Cash, EcoCash, Bank/ZIPIT, Credit (Tab), and Split (partial deposit + tab)** payments.
  - Built-in **USD / ZiG** currency toggle and **live change calculator**.
  - Auto-deducts stock and posts credit balances with credit-limit warnings.
  - Printable, copyable, and **WhatsApp-shareable receipts**.
- **Stock & Inventory**:
  - Track cost price, selling price (USD & ZiG), profit margin %, stock quantity, reorder level, and supplier.
  - One-click **Restock**, **Set Exact Count**, or **Damaged/Lost Write-off** with full movement history log.
  - Filter by status (`Healthy`, `Low/Out`, `Out Only`), category, and sort by stock, price, or margin.
  - Export stock sheet to **CSV**.
- **Credit Book**:
  - Customer accounts with phone, address, credit limit progress bar, and overdue status.
  - Record repayments in **USD or ZiG** (auto-converted at your active rate) via Cash, EcoCash, or Bank.
  - Add manual tab charges, view full chronological customer **Ledger Drawer**.
  - One-tap **WhatsApp Payment Reminders** pre-filled with the exact USD & ZiG balance and your EcoCash code.
  - Export credit statements to **CSV**.
- **Sales History & Reports**:
  - Preset ranges (`Today`, `7 Days`, `30 Days`, `All Time`) plus custom date ranges.
  - Top-selling products, sales & profit by category, payment mix, and printable reports.
  - **Void / Refund Sale** automatically restores inventory quantities and reverses customer credit balances.
- **Settings, Theme & Backup**:
  - Customize shop profile, address, phone, **EcoCash / Merchant Code**, receipt footer, and **USD → ZiG exchange rate**.
  - **Light & Dark mode** themes.
  - Full **JSON Backup & Restore** (with preview before overwriting), demo data loader, and fresh-start reset.
  - Works offline (`localStorage` + PWA service worker) so you can install it directly to your phone's home screen.

## Run Locally (PC or Termux)

```bash
git clone https://github.com/manselah/tuckshop-manager.git
cd tuckshop-manager
npm install
npm run dev
```

Open the URL printed in your terminal (default `http://localhost:5173`).

## Build for Production

```bash
npx tsc --noEmit
npm run build
npm run preview
```

## Deploy to GitHub Pages

A GitHub Actions workflow is included at `.github/workflows/deploy.yml`:

1. Open your repository on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Every push to `main` automatically type-checks, builds, and publishes the app.

## Tech Stack

- **React 19 + TypeScript + Vite**
- **Vanilla CSS** design system with CSS custom properties (`light` / `dark` themes)
- **Lucide React** icons
- Offline-first `localStorage` persistence + Service Worker + Web App Manifest
