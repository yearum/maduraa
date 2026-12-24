# Maduraa System Architecture

## Baseline

```
FIGMA
  ↓
React + TypeScript
  ↓
Tailwind CSS
  ↓
Supabase
 ├─ Authentication
 ├─ PostgreSQL Database
 ├─ Storage
 └─ Row Level Security
  ↓
Vercel
```

`docs/database_schema.sql` merupakan baseline aman yang mengaktifkan Row Level Security
pada keenam tabel. Policy, function, dan trigger produksi sengaja tidak disertakan.

## Repository workspaces

- `client/` — React, TypeScript, dan Vite frontend (`src/`, `public/`, `index.html`)
- `server/` — backend/database integration workspace
- `docs/` — architecture, database, API, security, and testing documentation
