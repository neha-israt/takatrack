# TakaTrack — Student Allowance & Expense Management

TakaTrack is a modern student financial tracking application designed for Bangladeshi students to manage multiple wallets (cash, bKash, Nagad, bank), track income and expenses, monitor allowance cycles, and set aside savings goals with robust offline-first durability and Supabase cloud synchronization.

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- npm or bun

### Setup Instructions

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment Variables**
   Copy the example environment template to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and configure your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
   ```

3. **Run Development Server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

4. **Production Build**
   To create an optimized production build:
   ```bash
   npm run build
   ```
