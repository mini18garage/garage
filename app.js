// ========================================================================
const SUPABASE_URL = "https://jooyteiuwxtelidlkzqy.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_3T8pnuutk2tXXanpQ6GVLA_7V_EfWs4";
const BUCKET = "car-photos";
// ========================================================================

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => (n === null || n === undefined || n === "" ? "" : Number(n) === 0 ? "Free" : "$" + Number(n).toFixed(2));
const PH = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'><rect width='400' height='300' fill='%231b2027'/><text x='200' y='158' fill='%2398a2b0' font-size='20' text-anchor='middle' font-family='sans-serif'>No photo yet</text></svg>";
const photoUrl = (c) => (c.image_path ? sb.storage.from(BUCKET).getPublicUrl(c.image_path).data.publicUrl : PH);
const img = (c, cls = "") => `<img ${cls ? `class="${cls}"` : ""} src="${esc(photoUrl(c))}" alt="${esc(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='${PH}'">`;

let cars = [];
let isAdmin = false;
const filters = { search: "", brand: "", scale: "", condition: "", storage: "" };
const FIELDS = [["fBrand", "brand", "All brands"], ["fScale", "scale", "All scales"], ["fCondition", "condition", "All conditions"], ["fStorage", "storage", "All locations"]];
const unique = (k) => [...new Set(cars.map((c) => c[k]).filter(Boolean))].sort();

// ---------- Load data ----------
async function loadCars() {
  const { data, error } = await sb.from("cars").select("*").order("created_at", { ascending: false });
  if (error) { cars = []; showEmpty("Couldn't load cars: " + error.message); }
  else {
    const prices = {};
    if (isAdmin) {
      const r = await sb.from("car_prices").select("*");
      if (!r.error) r.data.forEach((p) => (prices[p.car_id] = p));
    }
    cars = data.map((c) => ({ ...c, price: prices[c.id]?.price ?? null, sale_price: prices[c.id]?.sale_price ?? null }));
  }
  buildDropdowns();
  render();
}
function showEmpty(text) { $("#empty").textContent = text; $("#empty").hidden = !text; }

// ---------- Dropdowns, stats, grid ----------
function buildDropdowns() {
  FIELDS.forEach(([id, key, label]) => {
    const el = $("#" + id);
    el.innerHTML = `<option value="">${label}</option>` + unique(key).map((v) => `<option ${filters[key] === v ? "selected" : ""}>${esc(v)}</option>`).join("");
    el.onchange = () => { filters[key] = el.value; render(); };
  });
  $("#brandList").innerHTML = unique("brand").map((v) => `<option value="${esc(v)}">`).join("");
  $("#storageList").innerHTML = unique("storage").map((v) => `<option value="${esc(v)}">`).join("");
}
function renderStats() {
  $("#totalCount").textContent = cars.length;
  const counts = {};
  cars.forEach((c) => { const b = c.brand || "Other"; counts[b] = (counts[b] || 0) + 1; });
  $("#brandPills").innerHTML = Object.entries(counts).sort((a, b) => b[1] - a[1])
    .map(([b, n]) => `<button type="button" class="pill ${filters.brand === b ? "active" : ""}" data-brand="${esc(b)}">${esc(b)}<b>${n}</b></button>`).join("");
  document.querySelectorAll(".pill").forEach((p) => (p.onclick = () => {
    filters.brand = filters.brand === p.dataset.brand ? "" : p.dataset.brand;
    $("#fBrand").value = filters.brand; render();
  }));
}
function matches(c) {
  for (const [, key] of FIELDS) if (filters[key] && c[key] !== filters[key]) return false;
  if (!filters.search) return true;
  const hay = [c.name, c.brand, c.make, c.model, c.color, c.notes].join(" ").toLowerCase();
  return filters.search.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}
function render() {
  const list = cars.filter(matches);
  $("#grid").innerHTML = list.map((c) => {
    const sale = isAdmin && c.sale_price != null;
    const price = sale ? `<s>${money(c.price)}</s><strong>${money(c.sale_price)}</strong>` : isAdmin && c.price != null ? `<strong>${money(c.price)}</strong>` : "";
    return `<button type="button" class="card" data-id="${c.id}">
      <div class="ph">${img(c)}<span class="tag">${esc(c.scale || "")}</span></div>
      <div class="info"><div class="brand">${esc(c.brand)}</div><h3>${esc(c.name)}</h3>
      <div class="row"><span>${esc(c.condition)}${c.color ? " · " + esc(c.color) : ""}</span><span class="price">${price}</span></div></div></button>`;
  }).join("");
  if (cars.length === 0 && !$("#empty").textContent.startsWith("Couldn't")) showEmpty(isAdmin ? "No cars yet. Tap + to add the first one." : "No cars yet. Check back soon!");
  else if (list.length === 0 && cars.length) showEmpty("No cars match. Try clearing a filter.");
  else if (!$("#empty").textContent.startsWith("Couldn't")) showEmpty("");
  $("#resultCount").textContent = cars.length ? `Showing ${list.length} of ${cars.length}` : "";
  document.querySelectorAll(".card").forEach((el) => (el.onclick = () => openCar(cars.find((c) => c.id === el.dataset.id))));
  renderStats();
}

// ---------- Detail pop-up ----------
function openCar(c) {
  const spec = (l, v) => (v || v === 0 ? `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>` : "");
  $("#carDialog").innerHTML = `<div class="dlg-body">
    <button class="close" data-close aria-label="Close">×</button>
    <h2>${esc(c.name)}</h2>${img(c, "big")}
    <dl class="specs">${spec("Brand", c.brand)}${spec("Make", c.make)}${spec("Model", c.model)}${spec("Color", c.color)}${spec("Scale", c.scale)}${spec("Condition", c.condition)}${spec("Year", c.year)}${spec("Storage", c.storage)}${isAdmin ? spec("Price", money(c.price)) + (c.sale_price != null ? spec("Sale price", money(c.sale_price)) : "") : ""}</dl>
    ${c.notes ? `<h3>The story</h3><p class="story">${esc(c.notes)}</p>` : ""}
    ${safeUrl(c.info_url) ? `<p><a class="btn" href="${esc(safeUrl(c.info_url))}" target="_blank" rel="noopener noreferrer">More info ↗</a></p>` : ""}
    ${isAdmin ? `<div class="actions"><button class="btn" id="editBtn" type="button">Edit</button><button class="btn btn-danger" id="delBtn" type="button">Delete</button></div>` : ""}
  </div>`;
  if (isAdmin) {
    $("#editBtn").onclick = () => { $("#carDialog").close(); openForm(c); };
    $("#delBtn").onclick = () => deleteCar(c);
  }
  $("#carDialog").showModal();
}

// ---------- Add / edit form ----------
function openForm(c) {
  const form = $("#carForm");
  form.reset();
  $("#formMsg").textContent = "";
  $("#preview").hidden = true;
  $("#formTitle").textContent = c ? "Edit car" : "Add car";
  form.elements.id.value = c ? c.id : "";
  if (c) {
    ["name", "brand", "make", "model", "color", "scale", "condition", "storage", "year", "price", "sale_price", "notes", "info_url"].forEach((k) => (form.elements[k].value = c[k] ?? ""));
    if (c.image_path) { $("#preview").src = photoUrl(c); $("#preview").hidden = false; }
  }
  $("#formDialog").showModal();
}
$("#photo").onchange = (e) => {
  const f = e.target.files[0];
  if (f) { $("#preview").src = URL.createObjectURL(f); $("#preview").hidden = false; }
};

// Compress phone photos in the browser: max 1200px wide/tall, aiming for about 300 KB JPEG
function shrink(file, maxSize = 1200, targetBytes = 300 * 1024) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = async () => {
      try {
        let scale = Math.min(1, maxSize / Math.max(im.width, im.height));
        let quality = 0.85, blob;
        for (let i = 0; i < 8; i++) {
          const cv = document.createElement("canvas");
          cv.width = Math.round(im.width * scale);
          cv.height = Math.round(im.height * scale);
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
          blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", quality));
          if (!blob) throw new Error("Couldn't read that photo");
          if (blob.size <= targetBytes) break;
          if (quality > 0.55) quality -= 0.1; else scale *= 0.85;
        }
        resolve(blob);
      } catch (e) { reject(e); }
    };
    im.onerror = () => reject(new Error("Couldn't read that photo. Try a JPG or PNG."));
    im.src = URL.createObjectURL(file);
  });
}
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const num = (v) => (v === "" || v == null ? null : Number(v));
const txt = (v) => (String(v ?? "").trim() || null);

$("#carForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const old = f.id ? cars.find((c) => c.id === f.id) : null;
  const rec = { name: f.name.trim(), brand: txt(f.brand), make: txt(f.make), model: txt(f.model), color: txt(f.color), scale: f.scale, condition: f.condition, storage: txt(f.storage), year: num(f.year), notes: txt(f.notes), info_url: txt(f.info_url) };
  const priceRec = { price: num(f.price), sale_price: num(f.sale_price) };
  $("#saveBtn").disabled = true; $("#formMsg").textContent = "Saving…";
  try {
    const file = $("#photo").files[0];
    if (file) {
      const path = crypto.randomUUID() + ".jpg";
      const { error } = await sb.storage.from(BUCKET).upload(path, await shrink(file), { contentType: "image/jpeg" });
      if (error) throw error;
      rec.image_path = path;
    }
    let carId = f.id, error;
    if (f.id) ({ error } = await sb.from("cars").update(rec).eq("id", f.id));
    else { const r = await sb.from("cars").insert(rec).select("id").single(); error = r.error; carId = r.data?.id; }
    if (error) throw error;
    const pr = await sb.from("car_prices").upsert({ car_id: carId, ...priceRec });
    if (pr.error) throw pr.error;
    if (file && old?.image_path) await sb.storage.from(BUCKET).remove([old.image_path]);
    $("#formDialog").close();
    await loadCars();
  } catch (err) {
    $("#formMsg").textContent = "Couldn't save: " + (err.message || err);
  }
  $("#saveBtn").disabled = false;
};

async function deleteCar(c) {
  if (!confirm(`Delete "${c.name}"? This can't be undone.`)) return;
  const { error } = await sb.from("cars").delete().eq("id", c.id);
  if (error) return alert("Couldn't delete: " + error.message);
  if (c.image_path) await sb.storage.from(BUCKET).remove([c.image_path]);
  $("#carDialog").close();
  loadCars();
}

// ---------- Admin login ----------
const ADMIN_EMAIL = "hari678@gmail.com";

function updateAdminStatus(session) {
  isAdmin =
    session?.user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  document.body.classList.toggle("admin", isAdmin);
  $("#loginBtn").hidden = isAdmin;
  $("#logoutBtn").hidden = !isAdmin;
  $("#addBtn").hidden = !isAdmin;

  loadCars();
}

$("#loginBtn").onclick = () => {
  $("#loginMsg").textContent = "";
  $("#loginDialog").showModal();
};

$("#loginForm").onsubmit = async (e) => {
  e.preventDefault();

  const f = Object.fromEntries(new FormData(e.target));
  $("#loginMsg").textContent = "Logging in…";

  const { data, error } = await sb.auth.signInWithPassword({
    email: f.email,
    password: f.password
  });

  if (error) {
    $("#loginMsg").textContent = "Login failed: " + error.message;
    return;
  }

  if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    await sb.auth.signOut();
    $("#loginMsg").textContent = "This account is not authorized as admin.";
    return;
  }

  e.target.reset();
  $("#loginDialog").close();
};

$("#logoutBtn").onclick = () => sb.auth.signOut();

sb.auth.onAuthStateChange((_event, session) => {
  updateAdminStatus(session);
});
// ---------- Dialogs, search, theme ----------
document.querySelectorAll("dialog").forEach((d) => d.addEventListener("click", (e) => {
  if (e.target === d || e.target.dataset.close !== undefined) d.close();
}));
$("#addBtn").onclick = () => openForm(null);
$("#search").oninput = (e) => { filters.search = e.target.value.trim(); render(); };
$("#clearBtn").onclick = () => {
  Object.keys(filters).forEach((k) => (filters[k] = ""));
  $("#search").value = ""; FIELDS.forEach(([id]) => ($("#" + id).value = "")); render();
};
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = t === "dark" ? "Light mode" : "Dark mode";
  try { localStorage.setItem("theme", t); } catch {}
}
$("#themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
let saved = "dark"; try { saved = localStorage.getItem("theme") || "dark"; } catch {}
setTheme(saved);

if (SUPABASE_URL.startsWith("PASTE_")) showEmpty("Setup needed: paste your Supabase URL and key at the top of app.js.");
