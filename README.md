# NutriScan — BMI-Calibrated Nutrition & Portion Estimator

Full-Stack Development (FSD) mini-project built with the **MERN stack** (MongoDB/Mongoose, Express.js, React + Vite, Node.js), JWT authentication, body-metric target calibration, a 65-item food catalog with custom foods, and a two-layer food-photo gatekeeper with approximate portion estimation.

## Key Features
- **Authentication & Persistent Profiles:** Registration and login with `bcryptjs`, JWT tokens, `localStorage` session persistence, and user-scoped meal logs.
- **BMI & Target Engine:** Calculates BMI from height (`cm`) and weight (`kg`), labels the BMI category, and calibrates daily calorie, protein, carb, fat, and hydration targets across **Maintain**, **Gain**, and **Cut** goals.
- **65-Item Food Catalog & Custom Foods:** South Indian, North Indian, protein, breakfast, fruit, snack, and beverage items with category filtering, search, and custom per-100g foods.
- **Food-Photo Gatekeeper & Approx. Estimation:** Client-side canvas color/flatness check plus server-side validation (`/api/estimate-photo`) to reject non-food uploads, with editable approximate gram estimates and closest-match chips.
- **Tracking & Export:** Meal-wise calorie strip (`Breakfast`, `Lunch`, `Snack`, `Dinner`), water controls, CRUD history, and CSV export.
- **Resilient Persistence:** Uses MongoDB via Mongoose when `MONGO_URI` is set, with an automatic in-memory fallback for local demos.

## Project Structure
```text
NUTRISCAN/
├── client/
│   └── src/
│       ├── App.jsx
│       ├── App.css
│       └── index.css
├── server/
│   ├── foods.js
│   └── server.js
├── .gitignore
└── README.md
```

## Run Locally

### 1. Backend API
```bash
cd server
npm install
node server.js
```
Runs on `http://localhost:5000`. Optional `server/.env`:
```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_strong_secret
```

### 2. Frontend App
```bash
cd client
npm install
npm run dev
```
Runs on `http://localhost:5173`.

## API Endpoints
- `POST /api/auth/register` — Register a user with height, weight, and goal
- `POST /api/auth/login` — Authenticate and issue a JWT
- `GET /api/profile` & `PUT /api/profile` — Fetch/update profile, BMI targets, and water intake
- `GET /api/foods` & `POST /api/foods/custom` — List catalog + user custom foods, or create a custom food
- `POST /api/estimate-photo` — Validate food image and return approximate portion suggestions
- `GET /api/logs`, `POST /api/logs`, `DELETE /api/logs/:id` — Manage user meal logs

## Limitations & Future Scope
- Photo recognition uses filename and pixel-heuristic gating with approximate portion buckets rather than a trained vision model; verify/edit grams before saving.
- Future scope: integrate a vision classification API, barcode scanning, and multi-day trend charts.
