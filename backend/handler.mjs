import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { SSMClient, GetParametersCommand } from "@aws-sdk/client-ssm";
import { randomUUID } from "node:crypto";

const ddb = new DynamoDBClient({});
const ssm = new SSMClient({});
const { TABLE_NAME, SSM_TOKEN, SSM_CHAT_ID } = process.env;

// Cache theo container để không gọi SSM mỗi request.
let zaloConf;
async function getZaloConf() {
  if (zaloConf) return zaloConf;
  const r = await ssm.send(new GetParametersCommand({ Names: [SSM_TOKEN, SSM_CHAT_ID], WithDecryption: true }));
  const v = Object.fromEntries(r.Parameters.map((p) => [p.Name, p.Value]));
  zaloConf = { token: v[SSM_TOKEN], chatId: v[SSM_CHAT_ID] };
  return zaloConf;
}

const ROLES = ["hoc-sinh", "sinh-vien", "phu-huynh", "khac"];
const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const clean = (v, max) => String(v ?? "").trim().slice(0, max);

export const handler = async (event) => {
  if (event.requestContext?.http?.method !== "POST") return json(405, { error: "method" });

  let b;
  try {
    b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body);
  } catch {
    return json(400, { error: "invalid json" });
  }

  // Honeypot: bot điền ô ẩn thì giả vờ thành công.
  if (clean(b.website, 10)) return json(200, { ok: true });

  const lead = {
    name: clean(b.name, 100),
    phone: clean(b.phone, 15).replace(/[\s.\-]/g, ""),
    email: clean(b.email, 120),
    product: clean(b.product, 40),
    role: ROLES.includes(b.role) ? b.role : "khac",
    note: clean(b.note, 500),
  };
  if (!lead.name || !/^(0|\+84)\d{9,10}$/.test(lead.phone)) return json(400, { error: "invalid input" });
  if (lead.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return json(400, { error: "invalid email" });

  const item = { id: randomUUID(), createdAt: new Date().toISOString(), ...lead };
  await ddb.send(new PutItemCommand({
    TableName: TABLE_NAME,
    Item: Object.fromEntries(Object.entries(item).filter(([, v]) => v !== "").map(([k, v]) => [k, { S: v }])),
  }));

  try {
    const { token, chatId } = await getZaloConf();
    const text = [
      "🛵 Khách mới đăng ký tư vấn",
      `Tên: ${lead.name}`,
      `SĐT: ${lead.phone}`,
      lead.email && `Email: ${lead.email}`,
      `Mẫu xe: ${lead.product}`,
      `Đối tượng: ${lead.role}`,
      lead.note && `Ghi chú: ${lead.note}`,
    ].filter(Boolean).join("\n");
    const res = await fetch(`https://bot-api.zaloplatforms.com/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 2000) }),
      signal: AbortSignal.timeout(5000),
    });
    const out = await res.json().catch(() => ({}));
    if (!out.ok) console.error("zalo failed", res.status, out.error_code);
  } catch (err) {
    console.error("zalo error", err.name); // đã lưu DB nên vẫn trả thành công
  }
  return json(200, { ok: true });
};
