# InsuranceIQ — Node.js + React Dashboard

Insurance analytics dashboard featuring a **Node.js/Express** backend API and a **React + Recharts** frontend. The application provides interactive charts, KPI cards, and a dark terminal-inspired aesthetic for monitoring insurance policy data.

## 🚀 Overview

- **Backend:** Express.js API serving insurance metrics and aggregations.
- **Frontend:** React dashboard built with Vite, using Recharts for data visualization.
- **Data:** Currently uses simulated data (2,000 records) with a schema designed for SQL Server integration.
- **Key Features:** 8 interactive charts, 6 KPI cards, and a chatbot-style filter panel.

---

## 📂 Project Structure

```text
insurance-dashboard-node/
├── server/
│   ├── server.js        ← Express API (Entry point, Port 3001)
│   ├── package.json     ← Backend dependencies & scripts
│   └── node_modules/
└── client/
    ├── src/
    │   ├── App.jsx      ← Main Dashboard UI & Charts logic
    │   └── main.jsx     ← React entry point
    ├── index.html       ← Vite entry point
    ├── vite.config.js   ← Vite configuration
    ├── package.json     ← Frontend dependencies & scripts
    └── node_modules/
```

---

## 🛠 Requirements

- **Node.js:** v16.x or higher (Recommended)
- **npm:** v8.x or higher

---

## ⚡️ Setup & Run

The project is split into two parts: `server` and `client`. You need to run both simultaneously.

### 1. Start the Backend API
```bash
cd server
npm install
npm start
```
- **Port:** `3001`
- **Base URL:** `http://localhost:3001/api`
- **Dev Mode (with nodemon):** `npm run dev`

### 2. Start the Frontend App
```bash
cd client
npm install
npm run dev
```
- **Port:** `3000` (Default Vite port, may vary if occupied)
- **URL:** `http://localhost:3000`

---

## 📜 Scripts

### Backend (`/server`)
- `npm start`: Runs the server using `node`.
- `npm run dev`: Runs the server using `nodemon` for auto-restarts on changes.

### Frontend (`/client`)
- `npm run dev`: Starts the Vite development server.
- `npm run build`: Builds the production-ready assets.
- `npm run preview`: Previews the production build locally.

---

## 🔌 API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /api/kpis` | KPI summary (totals, averages, claim rates) |
| `GET /api/monthly` | Monthly premium, policy count, and cumulative revenue |
| `GET /api/policy-types` | Breakdown of premiums & claims by policy type |
| `GET /api/claim-status` | Distribution of claim statuses |
| `GET /api/region-risk` | Matrix of regions vs. risk levels |
| `GET /api/agents` | Agent performance metrics and loss ratios |
| `GET /api/age-groups` | Policy distribution by customer age group |
| `GET /api/scatter` | Sampled data for Credit Score vs. Claim Amount |

---

## 🗄 Database Configuration

### Current State
The application uses a simulated dataset generated in `server/server.js`. This allows the dashboard to be fully functional immediately after installation.

### Connecting to SQL Server (SSMS)
To use a real database, you can integrate `mssql`.
1. **Install Driver:** `cd server && npm install mssql`
2. **Environment Variables:** TODO: Move credentials to a `.env` file.
3. **Update `server.js`:** Replace the dummy data generation with a connection pool. 

Example configuration:
```javascript
const config = {
  user: "YOUR_USER",
  password: "YOUR_PASSWORD",
  server: "YOUR_SERVER",
  database: "YOUR_DB",
  options: { encrypt: true, trustServerCertificate: true },
};
```

---

## ⚙️ Environment Variables

Currently, the project uses hardcoded values for local development. 
- **TODO:** Implement `dotenv` support in the server for:
  - `PORT` (Backend port)
  - `DB_USER`, `DB_PASSWORD`, `DB_SERVER`, `DB_NAME`

---

## 🧪 Tests

- **Status:** No automated tests are currently implemented.
- **TODO:** 
  - Add backend unit tests for API endpoints (e.g., using Jest/Supertest).
  - Add frontend component tests (e.g., using Vitest/React Testing Library).

---

## ⚖️ License

This project is currently unlicensed. 
- **TODO:** Add a `LICENSE` file (e.g., MIT) if intended for distribution.
