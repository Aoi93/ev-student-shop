// Nơi nhận form tư vấn.
// GitHub Pages: dùng Formspree, ví dụ "https://formspree.io/f/xxxxxxxx" (tạo miễn phí tại formspree.io).
// AWS (CloudFront + Lambda): dùng "/api/lead".
const FORM_ENDPOINT = "https://formspree.io/f/REPLACE_ME";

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
