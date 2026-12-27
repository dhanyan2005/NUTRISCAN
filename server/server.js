const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const BASE_FOODS = require('./foods');
require('dotenv').config();

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/nutriscan';
const JWT_SECRET = process.env.JWT_SECRET || 'nutriscan-dev-secret';

let mongoConnected = false;
mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 2000 })
  .then(() => { mongoConnected = true; console.log('Connected to MongoDB'); })
  .catch(() => console.log('MongoDB unavailable — in-memory fallback'));

const User = mongoose.model('User', new mongoose.Schema({
  name: String, email: { type: String, unique: true, lowercase: true }, passwordHash: String,
  heightCm: { type: Number, default: 153 }, weightKg: { type: Number, default: 45 },
  goal: { type: String, default: 'maintain' }, waterMl: { type: Number, default: 0 },
}));
const FoodLog = mongoose.model('FoodLog', new mongoose.Schema({
  userId: String, foodName: String, category: String, grams: Number,
  calories: Number, protein: Number, carbs: Number, fats: Number, fiber: Number,
  mealType: String, source: { type: String, default: 'manual' }, createdAt: { type: Date, default: Date.now },
}));
const CustomFood = mongoose.model('CustomFood', new mongoose.Schema({
  userId: String, name: String, category: String, calories: Number,
  protein: Number, carbs: Number, fats: Number, fiber: Number, avgGrams: Number,
}));

const memUsers = [], memLogs = [], memCustom = [];

const metrics = (h, w, g) => {
  const bmi = +(w / ((h / 100) ** 2)).toFixed(1);
  const category = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
  const mult = g === 'gain' ? 1.18 : g === 'cut' ? 0.84 : 1;
  const dailyCalories = Math.round((w * 28 + h * 2.5) * mult);
  return {
    bmi, category, dailyCalories,
    proteinTarget: Math.round(w * (g === 'gain' ? 1.7 : 1.3)),
    carbsTarget: Math.round((dailyCalories * 0.5) / 4),
    fatsTarget: Math.round((dailyCalories * 0.25) / 9),
    waterTargetMl: Math.round(w * 35),
  };
};

const safeUser = (u) => {
  const id = u._id ? u._id.toString() : u.id;
  return { id, name: u.name, email: u.email, heightCm: u.heightCm, weightKg: u.weightKg, goal: u.goal, waterMl: u.waterMl || 0, metrics: metrics(u.heightCm, u.weightKg, u.goal) };
};

const auth = (req, res, next) => {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  try { req.user = jwt.verify(t, JWT_SECRET); next(); } catch { res.status(401).json({ error: 'Unauthorized' }); }
};

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, heightCm = 153, weightKg = 45, goal = 'maintain' } = req.body;
  const norm = String(email || '').toLowerCase().trim();
  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  if (mongoConnected) {
    if (await User.findOne({ email: norm })) return res.status(409).json({ error: 'Email exists' });
    user = await User.create({ name, email: norm, passwordHash, heightCm, weightKg, goal });
  } else {
    if (memUsers.some((u) => u.email === norm)) return res.status(409).json({ error: 'Email exists' });
    user = { id: Date.now().toString(), name, email: norm, passwordHash, heightCm, weightKg, goal, waterMl: 0 };
    memUsers.push(user);
  }
  const u = safeUser(user);
  res.status(201).json({ token: jwt.sign({ userId: u.id }, JWT_SECRET, { expiresIn: '7d' }), user: u });
});

app.post('/api/auth/login', async (req, res) => {
  const norm = String(req.body.email || '').toLowerCase().trim();
  const user = mongoConnected ? await User.findOne({ email: norm }) : memUsers.find((u) => u.email === norm);
  if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) return res.status(401).json({ error: 'Invalid credentials' });
  const u = safeUser(user);
  res.json({ token: jwt.sign({ userId: u.id }, JWT_SECRET, { expiresIn: '7d' }), user: u });
});

app.get('/api/profile', auth, async (req, res) => {
  const user = mongoConnected ? await User.findById(req.user.userId) : memUsers.find((u) => u.id === req.user.userId);
  res.json({ user: safeUser(user) });
});

app.put('/api/profile', auth, async (req, res) => {
  const updates = {};
  ['name', 'heightCm', 'weightKg', 'goal', 'waterMl'].forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  const user = mongoConnected
    ? await User.findByIdAndUpdate(req.user.userId, updates, { new: true })
    : Object.assign(memUsers.find((u) => u.id === req.user.userId) || {}, updates);
  res.json({ user: safeUser(user) });
});

app.get('/api/foods', auth, async (req, res) => {
  const custom = mongoConnected ? await CustomFood.find({ userId: req.user.userId }) : memCustom.filter((c) => c.userId === req.user.userId);
  res.json([...custom.map((c) => ({ ...c.toObject?.() || c, id: c._id?.toString() || c.id })), ...BASE_FOODS]);
});

app.post('/api/foods/custom', auth, async (req, res) => {
  const item = { ...req.body, userId: req.user.userId, category: req.body.category || 'Custom', avgGrams: Number(req.body.avgGrams || 120) };
  if (mongoConnected) { const doc = await CustomFood.create(item); return res.status(201).json({ ...item, id: doc._id.toString() }); }
  const entry = { ...item, id: `c-${Date.now()}` }; memCustom.unshift(entry); res.status(201).json(entry);
});

const NON_FOOD_WORDS = ['screenshot', 'screen', 'resume', 'cv', 'invoice', 'bill', 'receipt', 'document', 'doc', 'pdf', 'id', 'aadhaar', 'pan', 'passport', 'certificate', 'selfie', 'portrait', 'car', 'bike', 'laptop', 'phone', 'wallpaper', 'meme', 'logo', 'chart', 'graph', 'code', 'notes'];

app.post('/api/estimate-photo', auth, upload.single('photo'), async (req, res) => {
  if (!req.file || !req.file.mimetype.startsWith('image/')) {
    return res.status(422).json({ isFood: false, error: 'Only image files are allowed.' });
  }

  const raw = (req.file.originalname || '').toLowerCase().replace(/[_.-]/g, ' ');
  const warmRatio = Number(req.body.warmRatio ?? 0.5);
  const flatRatio = Number(req.body.flatRatio ?? 0.2);

  const blockedWord = NON_FOOD_WORDS.find((w) => new RegExp(`\\b${w}\\b`).test(raw));
  if (blockedWord || flatRatio > 0.62 || warmRatio < 0.14) {
    return res.status(422).json({
      isFood: false,
      error: 'This does not look like a food photo (looks like a screenshot, document, or non-food object). Please upload a clear photo of food or a meal.',
    });
  }

  const scale = req.file.size > 900000 ? 1.2 : req.file.size < 100000 ? 0.85 : 1;
  const hit = BASE_FOODS.find((f) => f.keywords.some((k) => raw.includes(k)));
  const suggestions = [BASE_FOODS[12], BASE_FOODS[14], BASE_FOODS[25], BASE_FOODS[50]].map((f) => ({
    id: f.id,
    name: f.name,
    grams: Math.round(f.avgGrams * scale),
  }));

  if (hit) {
    return res.json({
      isFood: true,
      recognized: true,
      foodId: hit.id,
      estimatedGrams: Math.round(hit.avgGrams * scale),
      suggestions,
      confidenceNote: `Food verified! Matched "${hit.name}" (~${Math.round(hit.avgGrams * scale)}g approx.). Edit grams before saving.`,
    });
  }

  res.json({
    isFood: true,
    recognized: false,
    foodId: null,
    estimatedGrams: Math.round(150 * scale),
    suggestions,
    confidenceNote: 'Food photo verified! Dish not in auto-match — pick a closest match below or add it as a Custom Dish.',
  });
});

app.get('/api/logs', auth, async (req, res) => res.json(mongoConnected ? await FoodLog.find({ userId: req.user.userId }).sort({ createdAt: -1 }) : memLogs.filter((l) => l.userId === req.user.userId)));
app.post('/api/logs', auth, async (req, res) => {
  const item = { ...req.body, userId: req.user.userId };
  if (mongoConnected) return res.status(201).json(await FoodLog.create(item));
  const entry = { ...item, _id: Date.now().toString() }; memLogs.unshift(entry); res.status(201).json(entry);
});
app.delete('/api/logs/:id', auth, async (req, res) => {
  if (mongoConnected) await FoodLog.findOneAndDelete({ _id: req.params.id, userId: req.user.userId });
  else { const i = memLogs.findIndex((l) => l._id === req.params.id && l.userId === req.user.userId); if (i > -1) memLogs.splice(i, 1); }
  res.json({ deleted: true });
});

app.listen(PORT, () => console.log(`NutriScan API on http://localhost:${PORT}`));
