# TransitOps — Fleet & Logistics Management

TransitOps is a fleet and logistics management platform with a vanilla HTML/Tailwind/Chart.js frontend and a Node.js/Express/Prisma/SQLite backend API.

## Project Structure

- `index.html`, `styles.css`, `app.js` — Frontend application (supports both live backend API mode and offline demo mode via `localStorage`).
- `server/` — Express + TypeScript + Prisma backend API.
- `render.yaml` — Render deployment blueprint.

## Backend Setup (`server/`)

```bash
cd server
npm install
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

Build and run in production:

```bash
npm run build
JWT_SECRET="replace-with-a-strong-secret" CORS_ORIGIN="https://your-frontend.example" npm start
```

### Seeded Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `a.morgan@transitops.com` | `admin` |
| Fleet Manager | `admin@transitops.com` | `admin` |
| Driver | `driver@transitops.com` | `driver` |
| Safety Officer | `safety@transitops.com` | `safety` |
| Financial Analyst | `finance@transitops.com` | `finance` |

## Frontend Usage

Serve the root folder with any static HTTP server (or open `index.html`):

- When `http://localhost:3001/api` (or a configured `API_BASE`) is reachable and you sign in with a password, the frontend authenticates with JWT and syncs with the backend.
- When running offline without the backend, you can use **Offline Demo Mode** backed by `localStorage`.
