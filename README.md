
# TakaTrack — Student Allowance & Expense Management

TakaTrack is a Bangladesh-first student financial tracking application designed to help students manage their money more effectively.

It provides a centralized way to manage multiple wallets, track income and expenses, monitor allowance cycles, and set aside money for savings goals. TakaTrack is built with offline-first durability and Supabase cloud synchronization.

## Features

- **Multi-wallet management** — Manage cash, bKash, Nagad, bank accounts, and other wallets in one place.
- **Income and expense tracking** — Record and monitor money received and spent.
- **Allowance management** — Track allowance cycles and manage your available budget.
- **Savings goals** — Set aside money and monitor your savings progress.
- **Offline-first durability** — Designed to maintain data durability and usability during offline usage.
- **Cloud synchronization** — Synchronize application data with Supabase.

## Tech Stack

- React
- TypeScript
- Vite
- Supabase

## Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) (v18 or later recommended)
- npm (included with Node.js) or [Bun](https://bun.sh/)

### Installation

1. Clone the repository:

   ```bash
   git clone <repository-url>
   cd takatrack
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

### Environment Configuration

1. Copy the example environment file:

   ```bash
   cp .env.example .env.local
   ```

2. Open `.env.local` and configure your Supabase credentials:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
   ```

   Replace the placeholder values with your actual Supabase project URL and publishable/anon key.

   > **Security:** Never expose your Supabase service-role key, secret keys, database passwords, or other private credentials in frontend environment variables or GitHub.

## Development

Start the local development server:

```bash
npm run dev
```

Vite will display the local URL in your terminal once the development server starts.

## Production Build

To create an optimized production build, run:

```bash
npm run build
```

The generated production files will be available in the `dist/` directory.

## License

This project is currently not licensed for redistribution. All rights reserved unless otherwise specified.
