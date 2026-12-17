import { supabase, safeQuery } from "./supabaseClient";

export const NEWS_TAG_COLORS = [
  { label: "Blue (Policy / General)", value: "bg-blue-100 text-[#1565C0]" },
  { label: "Green (Infrastructure)", value: "bg-green-100 text-emerald-700" },
  { label: "Purple (Market)", value: "bg-purple-100 text-purple-700" },
  { label: "Orange (RERA)", value: "bg-orange-100 text-orange-700" },
  { label: "Red (Rates / Urgent)", value: "bg-[#FEE2E2] text-[#DC2626]" },
];

function normalizeNews(row) {
  return {
    id: row.id,
    dbId: row.id,
    tag: row.tag || "Market",
    tagColor: row.tag_color || "bg-blue-100 text-[#1565C0]",
    headline: row.headline || "",
    summary: row.summary || "",
    source: row.source || "PropertyBrands Research",
    time: row.published_label || "Today",
    sourceUrl: row.source_url || "",
    active: row.is_active !== false,
    order: row.display_order || 0,
  };
}

function denormalizeNews(n) {
  return {
    tag: n.tag || "Market",
    tag_color: n.tagColor || "bg-blue-100 text-[#1565C0]",
    headline: n.headline,
    summary: n.summary || null,
    source: n.source || "PropertyBrands Research",
    published_label: n.time || "Today",
    source_url: n.sourceUrl || null,
    is_active: n.active !== false,
    display_order: Number(n.order) || 0,
    updated_at: new Date().toISOString(),
  };
}

export async function fetchAdminMarketNews() {
  const { data, error } = await safeQuery(
    supabase
      .from("market_news")
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeNews), error: null };
}

export async function createMarketNews(item) {
  const { data, error } = await safeQuery(
    supabase.from("market_news").insert(denormalizeNews(item)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeNews(data), error: null };
}

export async function updateMarketNews(id, item) {
  const { data, error } = await safeQuery(
    supabase.from("market_news").update(denormalizeNews(item)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeNews(data), error: null };
}

export async function deleteMarketNews(id) {
  const { error } = await safeQuery(supabase.from("market_news").delete().eq("id", id));
  return { error };
}
