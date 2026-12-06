# SpendWise – Personal Finance & Expense Tracker

SpendWise is a modern full-stack personal finance and expense tracking web application built with **React**, **Vite**, **Tailwind CSS**, **Recharts**, and **Supabase**. It helps users track income and expenses, manage monthly category budgets, and export formatted CSV and PDF financial reports.

---

## Features

- **Authentication & User Isolation (Supabase Auth):**
  - Email and password Signup (supports email confirmation) and Login.
  - Persistent user sessions and route protection (`/dashboard`, `/transactions`, `/budgets`, `/reports`).
  - User profile and currency preference stored in `public.profiles` with Row Level Security (RLS).
- **Interactive Dashboard:**
  - Real-time KPI summary cards for **Total Balance**, **Total Income**, and **Total Expenses**.
  - **Income vs Expenses** monthly bar chart and **Category-wise Expenses** donut chart.
  - **Recent Transactions** table with quick **Add Transaction** modal access.
- **Transaction Management (`public.transactions`):**
  - Create, read, update, and delete income and expense transactions.
  - Search by title, filter by type (Income/Expense), category, and exact date, and sort by date or amount.
- **Monthly Budgets (`public.budgets`):**
  - Set, update, and delete monthly category spending caps (`month_start`).
  - Calculates live spending from actual `expense` transactions for the selected month with color-coded progress bars.
- **Financial Reports & Exports:**
  - Filter analytics by reporting period (`All Time`, `Last 6 Months`, `Last 3 Months`, `Current Month`).
  - Export filtered transactions as **CSV** or as a multi-page **PDF Financial Report** (including summary cards, embedded Income vs Expenses chart, category breakdown, and transaction table).
- **Currency Preference:**
  - Supports **INR (₹)** (default) and **USD ($)** display formatting across all pages, charts, and exports.

---

## Tech Stack

- **Frontend:** React 19, Vite, JavaScript
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Routing:** React Router (`react-router-dom`)
- **Charts:** Recharts
- **Icons:** Lucide React
- **PDF Generation:** `jspdf` & `jspdf-autotable`
- **Backend / Database / Auth:** Supabase (`@supabase/supabase-js`, PostgreSQL, Row Level Security)

---

## Project Structure

```text
src/
├── assets/       # Brand logo and static assets
├── components/   # Reusable UI components (Sidebar, TopNavbar, Modals, Charts, Tables, ProtectedRoute)
├── hooks/        # AuthContext, FinanceContext, and custom hooks (useAuth, useFinance)
├── layouts/      # DashboardLayout and AuthLayout
├── lib/          # Supabase client initialization (src/lib/supabase.js)
├── pages/        # Dashboard, Transactions, Budgets, Reports, Login, Signup
└── services/     # Supabase CRUD services (auth, transactions, budgets), formatters, PDF generator
```

---

## Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/SpendWise-Personal-Finance-Tracker.git
cd SpendWise-Personal-Finance-Tracker
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and add your Supabase project credentials:

```bash
cp .env.example .env
```

Update `.env`:

```env
VITE_SUPABASE_URL=your-supabase-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

> **Note:** Never commit `.env` or any secret keys to version control. `.env` and `.env.*` are excluded in `.gitignore`.

### 4. Supabase Database Tables

Ensure your Supabase project has Row Level Security (RLS) enabled on:
- `public.profiles` (`id`, `full_name`, `email`, `currency`)
- `public.transactions` (`id`, `user_id`, `title`, `type`, `category`, `amount`, `transaction_date`, `payment_method`, `notes`, `created_at`, `updated_at`)
- `public.budgets` (`id`, `user_id`, `category`, `amount`, `month_start`, `created_at`, `updated_at`)

### 5. Run the application

```bash
# Start development server
npm run dev

# Run linter
npm run lint

# Build for production
npm run build
```
