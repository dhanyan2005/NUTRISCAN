# NutriScan — BMI-Calibrated Nutrition & Portion Estimator

Full-Stack Development (FSD) mini-project built with the **MERN stack** (MongoDB/Mongoose, Express.js, React + Vite, Node.js), JWT authentication, body-metric target calibration, a 65-item food catalog with custom foods, and a two-layer food-photo gatekeeper with approximate portion estimation.

## Key Features
- **Authentication & Persistent Profiles:** User registration and login with `bcryptjs` password hashing, JWT tokens, `localStorage` session persistence, and user-scoped meal logs.
- **BMI & Target Engine:** Computes BMI from height (`cm`) and weight (`kg`), classifies the BMI range, and sets daily calorie, protein, carb, fat, and hydration targets across **Maintain**, **Gain**, and **Cut** goals.
- **65-Item Food Catalog & Custom Foods:** South Indian, North Indian, protein, breakfast, fruit, snack, and beverage items with category filtering, search, and custom per-100g food creation.
- **Food-Photo Gatekeeper & Approx. Estimation:** Client-side canvas color/flatness check plus server-side validation (`/api/estimate-photo`) to reject non-food uploads, paired with editable approximate gram estimates and closest-match suggestions.
- **Tracking & Export:** Meal-wise calorie strip (`Breakfast`, `Lunch`, `Snack`, `Dinner`), water intake controls, CRUD meal history, and CSV export.
- **Resilient Persistence:** Connects to MongoDB via Mongoose when `MONGO_URI` is available, with an automatic in-memory fallback for offline/local demos.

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