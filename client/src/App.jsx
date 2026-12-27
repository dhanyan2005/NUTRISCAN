import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API = 'http://localhost:5000/api';

function analyzeFoodImage(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 64, 64);
      const { data } = ctx.getImageData(0, 0, 64, 64);
      let warm = 0, flat = 0, total = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        if (max - min < 14 && (max > 235 || max < 25)) flat++;
        if ((r >= g && g >= b * 0.7 && r > 70) || (g > r && g > b && g > 65)) warm++;
      }
      URL.revokeObjectURL(url);
      resolve({ warmRatio: +(warm / total).toFixed(2), flatRatio: +(flat / total).toFixed(2) });
    };
    img.onerror = () => resolve({ warmRatio: 0, flatRatio: 1 });
    img.src = url;
  });
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('nutriscan_token') || '');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', heightCm: 153, weightKg: 45, goal: 'maintain' });
  const [authError, setAuthError] = useState('');
  const [user, setUser] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: '', heightCm: 153, weightKg: 45, goal: 'maintain' });
  const [foods, setFoods] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [grams, setGrams] = useState(150);
  const [mealType, setMealType] = useState('Lunch');
  const [source, setSource] = useState('manual');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [scan, setScan] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [customFood, setCustomFood] = useState({ name: '', category: 'Custom', calories: '', protein: '', carbs: '', fats: '', fiber: 0, avgGrams: 120 });
  const [logs, setLogs] = useState([]);
  const [tab, setTab] = useState('tracker');
  const fileRef = useRef(null);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  useEffect(() => {
    if (!token) return;
    fetch(`${API}/profile`, { headers }).then((r) => (r.ok ? r.json() : Promise.reject())).then(({ user: u }) => { setUser(u); setProfileForm({ name: u.name, heightCm: u.heightCm, weightKg: u.weightKg, goal: u.goal }); }).catch(() => { localStorage.removeItem('nutriscan_token'); setToken(''); });
    fetch(`${API}/foods`, { headers }).then((r) => (r.ok ? r.json() : [])).then((d) => { setFoods(d); if (d[0]) setSelectedId(String(d[0].id)); });
    fetch(`${API}/logs`, { headers }).then((r) => (r.ok ? r.json() : [])).then(setLogs);
  }, [token]);

  const categories = useMemo(() => ['All', ...new Set(foods.map((f) => f.category || 'Other'))], [foods]);
  const filtered = useMemo(() => foods.filter((f) => (categoryFilter === 'All' || f.category === categoryFilter) && f.name.toLowerCase().includes(search.toLowerCase())), [foods, categoryFilter, search]);

  useEffect(() => {
    if (filtered.length && !filtered.some((f) => String(f.id) === String(selectedId))) setSelectedId(String(filtered[0].id));
  }, [filtered, selectedId]);

  const handleAuth = async (e) => {
    e.preventDefault(); setAuthError('');
    const res = await fetch(`${API}/auth/${authMode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authForm) });
    const data = await res.json();
    if (!res.ok) return setAuthError(data.error || 'Failed');
    localStorage.setItem('nutriscan_token', data.token); setToken(data.token); setUser(data.user);
  };

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setPhotoError(''); setScan(null); setPhotoPreview('');
    const stats = await analyzeFoodImage(file);
    const fd = new FormData();
    fd.append('photo', file);
    fd.append('warmRatio', String(stats.warmRatio));
    fd.append('flatRatio', String(stats.flatRatio));
    const res = await fetch(`${API}/estimate-photo`, { method: 'POST', headers, body: fd });
    const est = await res.json();
    if (!res.ok || est.isFood === false) {
      setPhotoError(est.error || 'Not a food photo. Please upload an image of food.');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setPhotoPreview(URL.createObjectURL(file));
    setScan(est); setGrams(est.estimatedGrams); setSource('photo-approx');
    if (est.recognized && est.foodId) { setCategoryFilter('All'); setSearch(''); setSelectedId(String(est.foodId)); }
    else setCustomFood((p) => ({ ...p, name: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' '), avgGrams: est.estimatedGrams }));
  };

  const handleCustomSave = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/foods/custom`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(customFood) });
    if (res.ok) { const created = await res.json(); setFoods((p) => [created, ...p]); setSelectedId(String(created.id)); setShowCustom(false); setScan(null); }
  };

  const current = filtered.find((f) => String(f.id) === String(selectedId)) || foods[0] || { name: 'Food', calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0 };
  const r = (Number(grams) || 0) / 100;
  const preview = { calories: +(current.calories * r).toFixed(1), protein: +(current.protein * r).toFixed(1), carbs: +(current.carbs * r).toFixed(1), fats: +(current.fats * r).toFixed(1), fiber: +((current.fiber || 0) * r).toFixed(1) };

  const handleLog = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API}/logs`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ foodName: current.name, category: current.category, grams: Number(grams), mealType, source, ...preview }) });
    if (res.ok) { const saved = await res.json(); setLogs((p) => [saved, ...p]); setScan(null); setPhotoPreview(''); setSource('manual'); if (fileRef.current) fileRef.current.value = ''; }
  };

  const updateProfile = async (patch) => {
    const res = await fetch(`${API}/profile`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(patch) });
    if (res.ok) setUser((await res.json()).user);
  };

  const exportCsv = () => {
    const rows = [['Food', 'Meal', 'Grams', 'Calories', 'Protein', 'Carbs', 'Fats', 'Source'], ...logs.map((l) => [l.foodName, l.mealType, l.grams, l.calories, l.protein, l.carbs, l.fats, l.source])];
    const csv = rows.map((row) => row.join(',')).join(String.fromCharCode(10));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'nutriscan-log.csv'; a.click();
  };

  if (!token) {
    return (
      <div className='auth-wrap'>
        <form className='card auth-card' onSubmit={handleAuth}>
          <h1>NutriScan</h1>
          <p className='sub-cell'>Mint-fresh BMI nutrition & verified food photo tracker</p>
          <div className='tabs'>
            <button type='button' className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Login</button>
            <button type='button' className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Register</button>
          </div>
          {authMode === 'register' && <label>Name<input required value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} /></label>}
          <label>Email<input type='email' required value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} /></label>
          <label>Password<input type='password' required value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} /></label>
          {authMode === 'register' && <div className='row'><label>Height (cm)<input type='number' value={authForm.heightCm} onChange={(e) => setAuthForm({ ...authForm, heightCm: e.target.value })} /></label><label>Weight (kg)<input type='number' value={authForm.weightKg} onChange={(e) => setAuthForm({ ...authForm, weightKg: e.target.value })} /></label></div>}
          {authError && <p className='err'>{authError}</p>}
          <button className='btn-primary'>{authMode === 'login' ? 'Sign In' : 'Create Profile'}</button>
        </form>
      </div>
    );
  }

  const totals = logs.reduce((a, l) => ({ cal: +(a.cal + +l.calories).toFixed(1), p: +(a.p + +l.protein).toFixed(1), c: +(a.c + +l.carbs).toFixed(1), f: +(a.f + +l.fats).toFixed(1) }), { cal: 0, p: 0, c: 0, f: 0 });
  const m = user?.metrics || { bmi: 0, category: 'Normal', dailyCalories: 2000, proteinTarget: 60, carbsTarget: 250, fatsTarget: 55, waterTargetMl: 2000 };
  const calPct = Math.min(100, Math.round((totals.cal / m.dailyCalories) * 100));
  const waterPct = Math.min(100, Math.round(((user?.waterMl || 0) / m.waterTargetMl) * 100));

  return (
    <div className='container'>
      <header className='header'>
        <div><h1>NutriScan</h1><small className='sub-cell'>Hi {user?.name} - remembered profile</small></div>
        <div className='header-actions'>
          <div className='nav-pills'>
            <button className={tab === 'tracker' ? 'active' : ''} onClick={() => setTab('tracker')}>Tracker</button>
            <button className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>BMI & Profile</button>
          </div>
          <button className='btn-ghost' onClick={() => { localStorage.removeItem('nutriscan_token'); setToken(''); }}>Logout</button>
        </div>
      </header>
      <section className='dashboard-grid'>
        <div className='card pastel-mint'>
          <div className='card-top'><span className='chip'>BMI {m.bmi} ({m.category})</span><span className='chip'>{calPct}%</span></div>
          <p className='big-stat'>{totals.cal} <span>/ {m.dailyCalories} kcal</span></p>
          <div className='progress-bar'><div className='progress-fill mint-fill' style={{ width: `${calPct}%` }} /></div>
          <div className='macro-row'><div><small>Protein</small><strong>{totals.p}/{m.proteinTarget}g</strong></div><div><small>Carbs</small><strong>{totals.c}/{m.carbsTarget}g</strong></div><div><small>Fats</small><strong>{totals.f}/{m.fatsTarget}g</strong></div><div><small>Goal</small><strong>{user?.goal}</strong></div></div>
        </div>
        <div className='card pastel-lavender'>
          <div className='card-top'><span className='chip'>Water</span><span className='chip'>{waterPct}%</span></div>
          <p className='big-stat'>{user?.waterMl || 0} <span>/ {m.waterTargetMl} ml</span></p>
          <div className='progress-bar'><div className='progress-fill lav-fill' style={{ width: `${waterPct}%` }} /></div>
          <div className='water-btns'><button type='button' className='btn-soft' onClick={() => updateProfile({ waterMl: (user?.waterMl || 0) + 250 })}>+250ml</button><button type='button' className='btn-soft' onClick={() => updateProfile({ waterMl: (user?.waterMl || 0) + 500 })}>+500ml</button><button type='button' className='btn-soft' onClick={() => updateProfile({ waterMl: Math.max(0, (user?.waterMl || 0) - 250) })}>-250ml</button></div>
        </div>
      </section>
      <section className='meal-strip'>{['Breakfast', 'Lunch', 'Snack', 'Dinner'].map((meal) => <div key={meal} className='meal-pill'><span>{meal}</span><strong>{logs.filter((l) => l.mealType === meal).reduce((s, l) => s + +l.calories, 0).toFixed(0)} kcal</strong></div>)}</section>
      {tab === 'profile' ? (
        <form className='card narrow' onSubmit={(e) => { e.preventDefault(); updateProfile(profileForm); }}>
          <h3>BMI & Goal Settings</h3>
          <label>Name<input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} /></label>
          <div className='row'><label>Height (cm)<input type='number' value={profileForm.heightCm} onChange={(e) => setProfileForm({ ...profileForm, heightCm: e.target.value })} /></label><label>Weight (kg)<input type='number' value={profileForm.weightKg} onChange={(e) => setProfileForm({ ...profileForm, weightKg: e.target.value })} /></label></div>
          <label>Goal<select value={profileForm.goal} onChange={(e) => setProfileForm({ ...profileForm, goal: e.target.value })}><option value='maintain'>Maintain</option><option value='gain'>Gain (+18%)</option><option value='cut'>Cut (-16%)</option></select></label>
          <button className='btn-primary'>Save Targets</button>
        </form>
      ) : (
        <div className='main-grid'>
          <div className='card'>
            <div className='section-head'><h3>Foods ({foods.length})</h3><button type='button' className='btn-soft' onClick={() => setShowCustom(!showCustom)}>+ Custom</button></div>
            {showCustom && <form className='custom-box' onSubmit={handleCustomSave}><div className='row'><label>Name<input required value={customFood.name} onChange={(e) => setCustomFood({ ...customFood, name: e.target.value })} /></label><label>kcal/100g<input type='number' required value={customFood.calories} onChange={(e) => setCustomFood({ ...customFood, calories: e.target.value })} /></label></div><div className='row-3'><label>P<input type='number' step='0.1' value={customFood.protein} onChange={(e) => setCustomFood({ ...customFood, protein: e.target.value })} /></label><label>C<input type='number' step='0.1' value={customFood.carbs} onChange={(e) => setCustomFood({ ...customFood, carbs: e.target.value })} /></label><label>F<input type='number' step='0.1' value={customFood.fats} onChange={(e) => setCustomFood({ ...customFood, fats: e.target.value })} /></label></div><button className='btn-primary'>Save Custom Food</button></form>}
            <label className='upload-box'>Upload Food Photo Only (Verified Food Check)<input ref={fileRef} type='file' accept='image/*' onChange={handlePhoto} /></label>
            {photoError && <div className='reject-banner'><strong>Rejected:</strong> {photoError}</div>}
            {scan && <div className='scan-banner'>{photoPreview && <img src={photoPreview} alt='' className='thumb' />}<div><small>{scan.confidenceNote}</small><div className='suggestion-chips'>{scan.suggestions?.map((s) => <button key={s.id} type='button' className='chip-btn' onClick={() => { setCategoryFilter('All'); setSearch(''); setSelectedId(String(s.id)); setGrams(s.grams); }}>{s.name} (~{s.grams}g)</button>)}{!scan.recognized && <button type='button' className='chip-btn accent' onClick={() => setShowCustom(true)}>+ Add Dish</button>}</div></div></div>}
            <form onSubmit={handleLog}>
              <div className='row'><label>Category<select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label><label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder='dosa, dal...' /></label></div>
              <label>Food (per 100g)<select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setSource('manual'); }}>{filtered.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.calories} kcal)</option>)}</select></label>
              <div className='row'><label>Grams<input type='number' min='1' value={grams} onChange={(e) => setGrams(e.target.value)} /></label><label>Meal<select value={mealType} onChange={(e) => setMealType(e.target.value)}><option>Breakfast</option><option>Lunch</option><option>Snack</option><option>Dinner</option></select></label></div>
              <div className='preview-box'><strong>{preview.calories} kcal</strong> - P:{preview.protein}g - C:{preview.carbs}g - F:{preview.fats}g</div>
              <button className='btn-primary'>Log Meal</button>
            </form>
          </div>
          <div className='card'>
            <div className='section-head'><h3>History ({logs.length})</h3>{logs.length > 0 && <button type='button' className='btn-soft' onClick={exportCsv}>CSV</button>}</div>
            <table><thead><tr><th>Food</th><th>Meal</th><th>Qty</th><th>kcal</th><th></th></tr></thead><tbody>{logs.map((l) => <tr key={l._id}><td><strong>{l.foodName}</strong><small className='sub-cell'>{l.source}</small></td><td>{l.mealType}</td><td>{l.grams}g</td><td>{l.calories}</td><td><button className='btn-del' onClick={async () => { await fetch(`${API}/logs/${l._id}`, { method: 'DELETE', headers }); setLogs((p) => p.filter((x) => x._id !== l._id)); }}>x</button></td></tr>)}</tbody></table>
          </div>
        </div>
      )}
    </div>
  );
}