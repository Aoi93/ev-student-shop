import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { randomUUID } from "node:crypto";

const ddb = new DynamoDBClient({});
const sns = new SNSClient({});
const { TABLE_NAME, TOPIC_ARN } = process.env;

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
    await sns.send(new PublishCommand({
      TopicArn: TOPIC_ARN,
      Subject: `Khách mới: ${lead.name}`.slice(0, 100),
      Message: Object.entries(item).map(([k, v]) => `${k}: ${v}`).join("\n"),
    }));
  } catch (err) {
    console.error("sns failed", err); // đã lưu DB nên vẫn trả thành công
  }
  return json(200, { ok: true });
};
