// Nơi nhận form tư vấn: Lambda Function URL (xem `terraform output lead_endpoint` trong infra/).
const FORM_ENDPOINT = "https://eeoou3ycjo54gomwqjwc35e5cy0jldjx.lambda-url.ap-southeast-1.on.aws/";

// Dữ liệu mẫu: thay bằng sản phẩm thật.
const PRODUCTS = [
  { id: "volt-e1", emoji: "🚲", name: "Volt E1 (xe đạp điện)", price: "9.900.000₫", specs: ["Tốc độ 25 km/h", "Đi 60 km/lần sạc", "Không cần bằng lái"] },
  { id: "volt-s2", emoji: "🛵", name: "Volt S2 (xe máy điện 50cc)", price: "17.900.000₫", specs: ["Tốc độ 45 km/h", "Đi 80 km/lần sạc", "Pin tháo rời"] },
  { id: "volt-x3", emoji: "🛴", name: "Volt X3 (scooter gập gọn)", price: "7.500.000₫", specs: ["Tốc độ 25 km/h", "Đi 40 km/lần sạc", "Gập gọn, nặng 14 kg"] },
];

const list = document.getElementById("products");
const select = document.getElementById("product-select");

for (const p of PRODUCTS) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `<div class="emoji">${p.emoji}</div><h3></h3><div class="price">${p.price}</div><ul>${p.specs.map(() => "<li></li>").join("")}</ul>`;
  card.querySelector("h3").textContent = p.name;
  card.querySelectorAll("li").forEach((li, i) => (li.textContent = p.specs[i]));
  list.appendChild(card);

  const opt = document.createElement("option");
  opt.value = p.id;
  opt.textContent = p.name;
  select.appendChild(opt);
}
select.add(new Option("Chưa chọn, cần tư vấn", "chua-chon"), 0);
select.value = "chua-chon";

const form = document.getElementById("lead-form");
const msg = document.getElementById("form-msg");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.phone = data.phone.replace(/[\s.\-]/g, "");

  if (!data.name.trim()) return show("Vui lòng nhập họ tên.", "err");
  if (!/^(0|\+84)\d{9,10}$/.test(data.phone)) return show("Số điện thoại chưa đúng.", "err");

  const btn = form.querySelector("button");
  btn.disabled = true;
  show("Đang gửi...", "");
  try {
    const res = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(res.status);
    form.reset();
    select.value = "chua-chon";
    show("Cảm ơn bạn! Chúng tôi sẽ liên hệ trong 24 giờ.", "ok");
  } catch {
    show("Gửi chưa được. Vui lòng thử lại hoặc gọi hotline.", "err");
  } finally {
    btn.disabled = false;
  }
});

function show(text, cls) {
  msg.textContent = text;
  msg.className = cls;
}

// ---- Tìm đại lý ----
const fold = (t) =>
  String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

const provinceSel = document.getElementById("dealer-province");
const dealerQ = document.getElementById("dealer-q");
const dealerList = document.getElementById("dealer-list");
const dealerCount = document.getElementById("dealer-count");
let DEALERS = [];

function renderDealers() {
  const prov = provinceSel.value;
  const q = fold(dealerQ.value.trim());
  const rows = DEALERS.filter(
    (d) => (!prov || d.province === prov) && (!q || fold(`${d.name} ${d.address}`).includes(q))
  );
  dealerList.replaceChildren();
  dealerCount.textContent = rows.length
    ? `Có ${rows.length} đại lý.`
    : "Chưa có đại lý phù hợp. Vui lòng chọn khu vực khác hoặc đăng ký tư vấn bên dưới.";
  for (const d of rows) {
    const card = document.createElement("div");
    card.className = "card dealer";
    const h = document.createElement("h3");
    h.textContent = d.name;
    const addr = document.createElement("p");
    addr.className = "meta";
    addr.textContent = `📍 ${d.address}`;
    const hours = document.createElement("p");
    hours.className = "meta";
    hours.textContent = `🕒 ${d.hours}`;
    const actions = document.createElement("div");
    actions.className = "actions";
    const tel = document.createElement("a");
    tel.href = `tel:${String(d.phone).replace(/[^\d+]/g, "")}`;
    tel.textContent = `📞 ${d.phone}`;
    const map = document.createElement("a");
    map.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`;
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    map.textContent = "Chỉ đường";
    actions.append(tel, map);
    card.append(h, addr, hours, actions);
    dealerList.appendChild(card);
  }
}

fetch("dealers.json")
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((data) => {
    DEALERS = data;
    const provinces = [...new Set(data.map((d) => d.province))].sort((a, b) => a.localeCompare(b, "vi"));
    for (const p of provinces) provinceSel.add(new Option(p, p));
    renderDealers();
  })
  .catch(() => {
    dealerCount.textContent = "Không tải được danh sách đại lý. Vui lòng thử lại sau.";
  });

provinceSel.addEventListener("change", renderDealers);
dealerQ.addEventListener("input", renderDealers);
