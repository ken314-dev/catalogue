import { getDb } from "../../core/db";
import { env } from "../../core/env";

const KEY = "gemini_explain";

// L'explication par Gemini est éteinte tant que l'administrateur ne l'a pas allumée.
export async function isGeminiEnabled(): Promise<boolean> {
  const rows = await getDb()`select value from app_settings where key = ${KEY}`;
  if (rows.length === 0) return false;
  const v = typeof rows[0].value === "string" ? JSON.parse(rows[0].value as string) : rows[0].value;
  return v?.enabled === true;
}

export async function setGeminiEnabled(enabled: boolean, userId: string): Promise<void> {
  await getDb()`
    insert into app_settings (key, value, updated_by, updated_at) values (${KEY}, ${JSON.stringify({ enabled })}::text::jsonb, ${userId}::uuid, now())
    on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`;
}

export const geminiKeyPresent = (): boolean => !!env.GEMINI_API_KEY?.trim();

export type AiAdminState = { enabled: boolean; keyPresent: boolean; model: string; sentLast30Days: number; savedExplanations: number; confidentialFiles: number; confidentialCategories: number };

export async function aiAdminState(): Promise<AiAdminState> {
  const sql = getDb();
  const [counts] = await sql`
    select (select count(*) from activity_log where action = 'ai_explain' and created_at > now() - interval '30 days')::int as sent,
           (select count(*) from explanations)::int as saved,
           (select count(*) from files where confidential and deleted_at is null)::int as files,
           (select count(*) from categories where confidential)::int as categories`;
  return { enabled: await isGeminiEnabled(), keyPresent: geminiKeyPresent(), model: env.GEMINI_MODEL, sentLast30Days: counts.sent, savedExplanations: counts.saved, confidentialFiles: counts.files, confidentialCategories: counts.categories };
}
