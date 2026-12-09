import { supabase, safeQuery } from "./supabaseClient";

// ── Site Content Data Layer (admin — full CRUD) ──────────────────────────────
// Backs the "Site Content" admin page (four tabs: Partner Tiers, Client
// Reviews, Subscription Plans, Investment Opportunities). Each of these used
// to be a hardcoded constant in the corresponding public page's source file
// — see supabase/migration_007_site_content.sql for the tables/RLS this
// talks to.

// ═══════════════════════════════════════════════════════════════════════════
// Partner Tiers
// ═══════════════════════════════════════════════════════════════════════════

export function normalizePartnerTier(row) {
  return {
    id: row.id,
    dbId: row.id,
    name: row.name,
    color: row.tier_color,
    borderColor: row.border_color,
    deals: row.deals_range,
    commission: row.commission,
    perks: Array.isArray(row.perks) ? row.perks : [],
    cta: row.cta_label,
    popular: row.is_popular,
    active: row.is_active,
    order: row.display_order,
    createdAt: row.created_at,
  };
}

export async function fetchAdminPartnerTiers() {
  const { data, error } = await safeQuery(
    supabase.from("partner_tiers").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizePartnerTier), error: null };
}

function denormalizePartnerTier(t) {
  return {
    name: t.name,
    tier_color: t.color || "#6B7280",
    border_color: t.borderColor || "#E2E8F0",
    deals_range: t.deals || null,
    commission: t.commission || null,
    perks: t.perks || [],
    cta_label: t.cta || "Apply Now",
    is_popular: !!t.popular,
    is_active: t.active !== false,
    display_order: t.order || 0,
  };
}

export async function createPartnerTier(tier) {
  const { data, error } = await safeQuery(
    supabase.from("partner_tiers").insert(denormalizePartnerTier(tier)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizePartnerTier(data), error: null };
}

export async function updatePartnerTier(id, tier) {
  const { data, error } = await safeQuery(
    supabase.from("partner_tiers").update(denormalizePartnerTier(tier)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizePartnerTier(data), error: null };
}

export async function deletePartnerTier(id) {
  const { error } = await safeQuery(supabase.from("partner_tiers").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Client Reviews
// ═══════════════════════════════════════════════════════════════════════════

export function normalizeClientReview(row) {
  return {
    id: row.id,
    dbId: row.id,
    name: row.name,
    role: row.role,
    location: row.location,
    avatar: row.avatar_initials,
    avatarBg: row.avatar_gradient,
    rating: row.rating,
    category: row.category,
    text: row.review_text,
    property: row.property_label,
    date: row.review_date,
    verified: row.is_verified,
    active: row.is_active,
    order: row.display_order,
    createdAt: row.created_at,
  };
}

export async function fetchAdminClientReviews() {
  const { data, error } = await safeQuery(
    supabase.from("client_reviews").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeClientReview), error: null };
}

function denormalizeClientReview(r) {
  return {
    name: r.name,
    role: r.role || null,
    location: r.location || null,
    avatar_initials: r.avatar || (r.name ? r.name.slice(0, 2).toUpperCase() : null),
    avatar_gradient: r.avatarBg || "from-blue-500 to-blue-700",
    rating: r.rating || 5,
    category: r.category || null,
    review_text: r.text,
    property_label: r.property || null,
    review_date: r.date || new Date().toISOString().slice(0, 10),
    is_verified: r.verified !== false,
    is_active: r.active !== false,
    display_order: r.order || 0,
  };
}

export async function createClientReview(review) {
  const { data, error } = await safeQuery(
    supabase.from("client_reviews").insert(denormalizeClientReview(review)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeClientReview(data), error: null };
}

export async function updateClientReview(id, review) {
  const { data, error } = await safeQuery(
    supabase.from("client_reviews").update(denormalizeClientReview(review)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeClientReview(data), error: null };
}

export async function deleteClientReview(id) {
  const { error } = await safeQuery(supabase.from("client_reviews").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Subscription Plans
// ═══════════════════════════════════════════════════════════════════════════

export function normalizeSubscriptionPlan(row) {
  return {
    id: row.id,
    dbId: row.id,
    name: row.name,
    price: row.price_label,
    period: row.billing_period,
    idealFor: row.ideal_for,
    color: row.plan_color,
    borderColor: row.border_color,
    features: Array.isArray(row.features) ? row.features : [],
    popular: row.is_popular,
    active: row.is_active,
    order: row.display_order,
    createdAt: row.created_at,
  };
}

export async function fetchAdminSubscriptionPlans() {
  const { data, error } = await safeQuery(
    supabase.from("subscription_plans").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeSubscriptionPlan), error: null };
}

function denormalizeSubscriptionPlan(p) {
  return {
    name: p.name,
    price_label: p.price,
    billing_period: p.period || "/month",
    ideal_for: p.idealFor || null,
    plan_color: p.color || "#6B7280",
    border_color: p.borderColor || "#E2E8F0",
    features: p.features || [],
    is_popular: !!p.popular,
    is_active: p.active !== false,
    display_order: p.order || 0,
  };
}

export async function createSubscriptionPlan(plan) {
  const { data, error } = await safeQuery(
    supabase.from("subscription_plans").insert(denormalizeSubscriptionPlan(plan)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeSubscriptionPlan(data), error: null };
}

export async function updateSubscriptionPlan(id, plan) {
  const { data, error } = await safeQuery(
    supabase.from("subscription_plans").update(denormalizeSubscriptionPlan(plan)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeSubscriptionPlan(data), error: null };
}

export async function deleteSubscriptionPlan(id) {
  const { error } = await safeQuery(supabase.from("subscription_plans").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Investment Opportunities
// ═══════════════════════════════════════════════════════════════════════════

export function normalizeInvestmentOpportunity(row) {
  return {
    id: row.id,
    dbId: row.id,
    city: row.city,
    area: row.area,
    tag: row.tag,
    tagColor: row.tag_color,
    appreciation: row.appreciation,
    rentalYield: row.rental_yield,
    priceRange: row.price_range,
    type: row.property_type,
    image: row.image_url,
    active: row.is_active,
    order: row.display_order,
    linkedListingIds: Array.isArray(row.linked_listing_ids) ? row.linked_listing_ids : [],
    createdAt: row.created_at,
  };
}

export async function fetchAdminInvestmentOpportunities() {
  const { data, error } = await safeQuery(
    supabase.from("investment_opportunities").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeInvestmentOpportunity), error: null };
}

function denormalizeInvestmentOpportunity(o) {
  return {
    city: o.city || "Bhubaneswar",
    area: o.area,
    tag: o.tag || null,
    tag_color: o.tagColor || "bg-blue-100 text-[#1565C0]",
    appreciation: o.appreciation || null,
    rental_yield: o.rentalYield || null,
    price_range: o.priceRange || null,
    property_type: o.type || null,
    image_url: o.image || null,
    linked_listing_ids: Array.isArray(o.linkedListingIds) ? o.linkedListingIds : [],
    is_active: o.active !== false,
    display_order: o.order || 0,
  };
}

export async function createInvestmentOpportunity(opp) {
  const payload = denormalizeInvestmentOpportunity(opp);
  let { data, error } = await safeQuery(
    supabase.from("investment_opportunities").insert(payload).select().single()
  );
  if (error && error.message?.includes("linked_listing_ids")) {
    const fallback = { ...payload };
    delete fallback.linked_listing_ids;
    ({ data, error } = await safeQuery(supabase.from("investment_opportunities").insert(fallback).select().single()));
  }
  if (error) return { data: null, error };
  return { data: normalizeInvestmentOpportunity(data), error: null };
}

export async function updateInvestmentOpportunity(id, opp) {
  const payload = denormalizeInvestmentOpportunity(opp);
  let { data, error } = await safeQuery(
    supabase.from("investment_opportunities").update(payload).eq("id", id).select().single()
  );
  if (error && error.message?.includes("linked_listing_ids")) {
    const fallback = { ...payload };
    delete fallback.linked_listing_ids;
    ({ data, error } = await safeQuery(supabase.from("investment_opportunities").update(fallback).eq("id", id).select().single()));
  }
  if (error) return { data: null, error };
  return { data: normalizeInvestmentOpportunity(data), error: null };
}

export async function deleteInvestmentOpportunity(id) {
  const { error } = await safeQuery(supabase.from("investment_opportunities").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Hero Content (singleton — headline, subtext, search tabs, quick CTAs, promo card)
// ═══════════════════════════════════════════════════════════════════════════

function normalizeHeroContent(row) {
  if (!row) return null;
  return {
    dbId: row.id,
    headlinePrefix: row.headline_prefix || "",
    headlineHighlight: row.headline_highlight || "",
    headlineSuffix: row.headline_suffix || "",
    subtext: row.subtext || "",
    searchTabs: Array.isArray(row.search_tabs) ? row.search_tabs : [],
    quickCtas: Array.isArray(row.quick_ctas) ? row.quick_ctas : [],
    promoBadge: row.promo_badge || "",
    promoImage: row.promo_image || "",
    promoEyebrow: row.promo_eyebrow || "",
    promoHeading: row.promo_heading || "",
    promoCtaLabel: row.promo_cta_label || "",
    promoCtaLinkType: row.promo_cta_link_type || "page",
    promoCtaLinkValue: row.promo_cta_link_value || "",
  };
}

export async function fetchAdminHeroContent() {
  const { data, error } = await safeQuery(supabase.from("hero_content").select("*").limit(1));
  if (error) return { data: null, error };
  return { data: normalizeHeroContent(data && data[0]), error: null };
}

export async function updateHeroContent(id, content) {
  const payload = {
    headline_prefix: content.headlinePrefix || null,
    headline_highlight: content.headlineHighlight || null,
    headline_suffix: content.headlineSuffix || null,
    subtext: content.subtext || null,
    search_tabs: content.searchTabs || [],
    quick_ctas: content.quickCtas || [],
    promo_badge: content.promoBadge || null,
    promo_image: content.promoImage || null,
    promo_eyebrow: content.promoEyebrow || null,
    promo_heading: content.promoHeading || null,
    promo_cta_label: content.promoCtaLabel || null,
    promo_cta_link_type: content.promoCtaLinkType || "page",
    promo_cta_link_value: content.promoCtaLinkValue || null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await safeQuery(
    supabase.from("hero_content").update(payload).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeHeroContent(data), error: null };
}

// ═══════════════════════════════════════════════════════════════════════════
// Hero Cards (the property-type card grid under the Hero search box)
// ═══════════════════════════════════════════════════════════════════════════

function normalizeHeroCard(row) {
  return {
    id: row.id,
    dbId: row.id,
    image: row.image_url || "",
    backgroundColor: row.background_color || "",
    title: row.title || "",
    subtitle: row.subtitle || "",
    cta: row.cta_label || "",
    linkType: row.link_type || "page",
    linkValue: row.link_value || "",
    active: row.is_active,
    order: row.display_order,
    createdAt: row.created_at,
  };
}

export async function fetchAdminHeroCards() {
  const { data, error } = await safeQuery(
    supabase.from("hero_cards").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeHeroCard), error: null };
}

function denormalizeHeroCard(c) {
  return {
    image_url: c.image || null,
    background_color: c.backgroundColor || null,
    title: c.title,
    subtitle: c.subtitle || null,
    cta_label: c.cta || "Explore",
    link_type: c.linkType || "page",
    link_value: c.linkValue || null,
    is_active: c.active !== false,
    display_order: c.order || 0,
  };
}

export async function createHeroCard(card) {
  const { data, error } = await safeQuery(
    supabase.from("hero_cards").insert(denormalizeHeroCard(card)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeHeroCard(data), error: null };
}

export async function updateHeroCard(id, card) {
  const { data, error } = await safeQuery(
    supabase.from("hero_cards").update(denormalizeHeroCard(card)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeHeroCard(data), error: null };
}

export async function deleteHeroCard(id) {
  const { error } = await safeQuery(supabase.from("hero_cards").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Site Settings (singleton — contact info + social links)
// ═══════════════════════════════════════════════════════════════════════════

function normalizeSiteSettings(row) {
  if (!row) return null;
  return {
    dbId: row.id,
    phone: row.phone || "",
    whatsapp: row.whatsapp || "",
    email: row.email || "",
    website: row.website_url || "",
    address: row.corporate_address || "",
    businessHours: row.business_hours || "",
    facebook: row.facebook_url || "",
    instagram: row.instagram_url || "",
    linkedin: row.linkedin_url || "",
    youtube: row.youtube_url || "",
    legalDisclaimer: row.legal_disclaimer || "",
    rentalAgreementPdfUrl: row.rental_agreement_pdf_url || "",
    rentalAgreementTitle: row.rental_agreement_title || "Standard Residential Rent Agreement",
    rentalAgreementNotes: row.rental_agreement_notes || "",
    rentalAgreementUpdatedAt: row.rental_agreement_updated_at || null,
  };
}

export async function fetchAdminSiteSettings() {
  const { data, error } = await safeQuery(supabase.from("site_settings").select("*").limit(1));
  if (error) return { data: null, error };
  return { data: normalizeSiteSettings(data && data[0]), error: null };
}

export async function updateSiteSettings(id, settings) {
  const payload = {
    phone: settings.phone || null,
    whatsapp: settings.whatsapp || null,
    email: settings.email || null,
    website_url: settings.website || null,
    corporate_address: settings.address || null,
    business_hours: settings.businessHours || null,
    facebook_url: settings.facebook || null,
    instagram_url: settings.instagram || null,
    linkedin_url: settings.linkedin || null,
    youtube_url: settings.youtube || null,
    legal_disclaimer: settings.legalDisclaimer || null,
    updated_at: new Date().toISOString(),
  };

  if ("rentalAgreementPdfUrl" in settings) {
    payload.rental_agreement_pdf_url = settings.rentalAgreementPdfUrl || null;
  }
  if ("rentalAgreementTitle" in settings) {
    payload.rental_agreement_title = settings.rentalAgreementTitle || null;
  }
  if ("rentalAgreementNotes" in settings) {
    payload.rental_agreement_notes = settings.rentalAgreementNotes || null;
  }
  if ("rentalAgreementUpdatedAt" in settings) {
    payload.rental_agreement_updated_at = settings.rentalAgreementUpdatedAt || new Date().toISOString();
  }

  const query = id
    ? supabase.from("site_settings").update(payload).eq("id", id).select().single()
    : supabase.from("site_settings").insert(payload).select().single();

  const { data, error } = await safeQuery(query);
  if (error) return { data: null, error };
  return { data: normalizeSiteSettings(data), error: null };
}

export async function updateRentalAgreementSettings(id, { pdfUrl, title, notes }) {
  const payload = {
    rental_agreement_pdf_url: pdfUrl || null,
    rental_agreement_title: title || "Standard Residential Rent Agreement",
    rental_agreement_notes: notes || null,
    rental_agreement_updated_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const query = id
    ? supabase.from("site_settings").update(payload).eq("id", id).select().single()
    : supabase.from("site_settings").insert(payload).select().single();

  const { data, error } = await safeQuery(query);
  if (error) return { data: null, error };
  return { data: normalizeSiteSettings(data), error: null };
}

// ═══════════════════════════════════════════════════════════════════════════
// Office Locations
// ═══════════════════════════════════════════════════════════════════════════

export function normalizeOfficeLocation(row) {
  return {
    id: row.id,
    dbId: row.id,
    city: row.city,
    address: row.address,
    phone: row.phone,
    active: row.is_active,
    order: row.display_order,
    createdAt: row.created_at,
  };
}

export async function fetchAdminOfficeLocations() {
  const { data, error } = await safeQuery(
    supabase.from("office_locations").select("*").order("display_order", { ascending: true })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeOfficeLocation), error: null };
}

function denormalizeOfficeLocation(o) {
  return {
    city: o.city,
    address: o.address,
    phone: o.phone || null,
    is_active: o.active !== false,
    display_order: o.order || 0,
  };
}

export async function createOfficeLocation(office) {
  const { data, error } = await safeQuery(
    supabase.from("office_locations").insert(denormalizeOfficeLocation(office)).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeOfficeLocation(data), error: null };
}

export async function updateOfficeLocation(id, office) {
  const { data, error } = await safeQuery(
    supabase.from("office_locations").update(denormalizeOfficeLocation(office)).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeOfficeLocation(data), error: null };
}

export async function deleteOfficeLocation(id) {
  const { error } = await safeQuery(supabase.from("office_locations").delete().eq("id", id));
  return { error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Advertisement Banners (Big promo banners across pages)
// ═══════════════════════════════════════════════════════════════════════════

const LOCAL_BANNERS_KEY = "propertybrands_ad_banners";

export const DEFAULT_AD_BANNERS = [
  {
    id: "banner-1",
    dbId: "banner-1",
    title: "Exclusive Launch: Luxury Golf Penthouses & Apartments",
    subtitle: "Direct booking discounts up to ₹5,00,000 + 0% processing fee on partner bank loans.",
    badge: "Featured Developer",
    image: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&auto=format&fit=crop&q=80",
    cta: "Explore Featured Deals",
    linkType: "page",
    linkValue: "search",
    placement: "home",
    active: true,
    order: 1,
  },
  {
    id: "banner-2",
    dbId: "banner-2",
    title: "Advertise Your Real Estate Project on PropertyBrands",
    subtitle: "Get featured in front of 50,000+ verified home buyers and serious investors every month.",
    badge: "Partner Spotlight",
    image: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80",
    cta: "Partner with Us",
    linkType: "page",
    linkValue: "channel-partner",
    placement: "search",
    active: true,
    order: 2,
  },
];

function normalizeBanner(row) {
  return {
    id: row.id,
    dbId: row.id,
    title: row.title,
    subtitle: row.subtitle || "",
    badge: row.badge || "Sponsored",
    image: row.image_url || "",
    cta: row.cta_label || "Explore Now",
    linkType: row.link_type || "page",
    linkValue: row.link_value || "search",
    placement: row.placement || "home",
    active: row.is_active !== false,
    order: row.display_order || 0,
    createdAt: row.created_at,
  };
}

export async function fetchAdminBanners() {
  const { data, error } = await safeQuery(
    supabase.from("advertisement_banners").select("*").order("display_order", { ascending: true })
  );
  if (!error && data && data.length > 0) {
    return { data: data.map(normalizeBanner), error: null };
  }
  const local = typeof window !== "undefined" ? localStorage.getItem(LOCAL_BANNERS_KEY) : null;
  if (local) {
    try { return { data: JSON.parse(local), error: null }; } catch {}
  }
  return { data: DEFAULT_AD_BANNERS, error: null };
}

export async function createBanner(banner) {
  const payload = {
    title: banner.title,
    subtitle: banner.subtitle || null,
    badge: banner.badge || "Sponsored",
    image_url: banner.image,
    cta_label: banner.cta || "Explore Now",
    link_type: banner.linkType || "page",
    link_value: banner.linkValue || "search",
    placement: banner.placement || "home",
    is_active: banner.active !== false,
    display_order: banner.order || 0,
  };
  const { data, error } = await safeQuery(
    supabase.from("advertisement_banners").insert(payload).select().single()
  );
  if (!error && data) {
    return { data: normalizeBanner(data), error: null };
  }
  // Local fallback
  const newBanner = { ...banner, id: `local-${Date.now()}`, dbId: `local-${Date.now()}` };
  const current = (await fetchAdminBanners()).data;
  const updated = [...current, newBanner];
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(updated));
  return { data: newBanner, error: null };
}

export async function updateBanner(id, banner) {
  const payload = {
    title: banner.title,
    subtitle: banner.subtitle || null,
    badge: banner.badge || "Sponsored",
    image_url: banner.image,
    cta_label: banner.cta || "Explore Now",
    link_type: banner.linkType || "page",
    link_value: banner.linkValue || "search",
    placement: banner.placement || "home",
    is_active: banner.active !== false,
    display_order: banner.order || 0,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await safeQuery(
    supabase.from("advertisement_banners").update(payload).eq("id", id).select().single()
  );
  if (!error && data) {
    return { data: normalizeBanner(data), error: null };
  }
  const current = (await fetchAdminBanners()).data;
  const updated = current.map((b) => (b.id === id || b.dbId === id ? { ...b, ...banner } : b));
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(updated));
  return { data: { ...banner, id, dbId: id }, error: null };
}

export async function deleteBanner(id) {
  await safeQuery(supabase.from("advertisement_banners").delete().eq("id", id));
  const current = (await fetchAdminBanners()).data;
  const updated = current.filter((b) => b.id !== id && b.dbId !== id);
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(updated));
  return { error: null };
}

// ── Grihapravesh Sub-Services & Columns ──────────────────────────────────────
const LOCAL_GRIHAPRAVESH_KEY = "propertybrands_grihapravesh_services";

export const DEFAULT_GRIHAPRAVESH_SERVICES = [
  {
    id: "gp-1",
    dbId: "gp-1",
    title: "Vedic Pandit & Complete Grihapravesh Havan",
    category: "Puja & Rituals",
    description: "Vastu Shanti, Navagraha Puja, Ganesh Pujan, and sacred cow entry coordination conducted by senior certified Vedic Pandits.",
    price: "Starts at ₹5,100",
    inclusions: [
      "Vastu Shanti & Navagraha Havan",
      "Ganesh & Kuldevta Pujan",
      "Vedic Astrologer Muhurat calculation",
      "Havan Kund & ritual fire materials setup",
      "Prasadam sanctification",
    ],
    icon: "🪔",
    image: "https://images.unsplash.com/photo-1609137144822-0d65942475a8?w=600&auto=format&fit=crop&q=80",
    popular: true,
    active: true,
    order: 1,
  },
  {
    id: "gp-2",
    dbId: "gp-2",
    title: "Complete Organic Puja Samagri & Essentials Kit",
    category: "Puja & Rituals",
    description: "All-in-one pre-packaged, authenticated 108 sacred puja items delivered to your doorstep 24 hours prior to muhurat.",
    price: "Starts at ₹2,499",
    inclusions: [
      "Pure cow ghee & dry wood for havan",
      "Navadhanya, Gangajal & Kalash kit",
      "Toran, Rangoli powders & Diyas",
      "Camphor, Loban & Guggal incense",
      "Handmade cotton wicks & brass thali kit",
    ],
    icon: "✨",
    image: "https://images.unsplash.com/photo-1544816155-12df9643f363?w=600&auto=format&fit=crop&q=80",
    popular: false,
    active: true,
    order: 2,
  },
  {
    id: "gp-3",
    dbId: "gp-3",
    title: "Traditional Floral Decor & Doorway Toran",
    category: "Decor & Ambience",
    description: "Fresh marigold and mango leaf doorway entrance arches, handcrafted floral rangolis, and fragrant brass urli water bowls.",
    price: "Starts at ₹4,500",
    inclusions: [
      "Fresh marigold doorway toran & pillars",
      "Hand-crafted flower rangoli at entrance",
      "Living room focal puja altar backdrop",
      "Aromatic jasmine & rose petal bowl styling",
      "Eco-friendly natural setup & post-event cleanup",
    ],
    icon: "🌸",
    image: "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=600&auto=format&fit=crop&q=80",
    popular: true,
    active: true,
    order: 3,
  },
  {
    id: "gp-4",
    dbId: "gp-4",
    title: "Pre-Muhurat Deep Cleaning & Sanitization",
    category: "Deep Cleaning & Moving",
    description: "Intensive single-day deep cleaning of floors, windows, kitchen cabinets, bathrooms, and high ceilings before sacred entry.",
    price: "Starts at ₹3,999",
    inclusions: [
      "Single-disc rotary floor scrub & buff",
      "Kitchen degreasing & cabinet vacuuming",
      "Bathroom descaling & sanitization",
      "Glass window & sliding door track cleaning",
      "Aromatic organic herbal smoke fumigation",
    ],
    icon: "🧹",
    image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=600&auto=format&fit=crop&q=80",
    popular: false,
    active: true,
    order: 4,
  },
  {
    id: "gp-5",
    dbId: "gp-5",
    title: "Sattvic Feast Catering & Custom Sweet Boxes",
    category: "Catering & Prasad",
    description: "Freshly cooked traditional vegetarian feast (no onion/garlic options available) and custom-packed gift boxes for your guests.",
    price: "Starts at ₹350 / plate",
    inclusions: [
      "Authentic sattvic vegetarian menu",
      "Special Panchamrit & Mahaprasad preparation",
      "Live counter for hot puris and delicacies",
      "Personalized sweet boxes with custom thank-you tags",
      "Professional eco-friendly service crew",
    ],
    icon: "🍲",
    image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80",
    popular: false,
    active: true,
    order: 5,
  },
  {
    id: "gp-6",
    dbId: "gp-6",
    title: "Muhurat Day Shifting & Essentials Relocation",
    category: "Deep Cleaning & Moving",
    description: "Punctual transportation of your sacred deity, puja mandir, and essential first-night household baggage right on muhurat hour.",
    price: "Starts at ₹4,999",
    inclusions: [
      "Dedicated closed vehicle on muhurat hour",
      "Special protective velvet crating for Puja Mandir",
      "Careful handling of first milk-boiling vessel & stove",
      "Priority loading/unloading assistance",
      "Zero delay commitment",
    ],
    icon: "🚚",
    image: "https://images.unsplash.com/photo-1600518464441-9154a4dea21b?w=600&auto=format&fit=crop&q=80",
    popular: false,
    active: true,
    order: 6,
  },
];

function normalizeAdminGrihapravesh(row) {
  return {
    id: row.id,
    dbId: row.id,
    title: row.title,
    category: row.category || "Puja & Rituals",
    description: row.description || "",
    price: row.price_label || "",
    inclusions: Array.isArray(row.inclusions) ? row.inclusions : [],
    icon: row.icon || "🪔",
    image: row.image_url || "",
    popular: !!row.is_popular,
    active: row.is_active !== false,
    order: row.display_order || 0,
  };
}

export async function fetchAdminGrihapraveshServices() {
  const { data, error } = await safeQuery(
    supabase
      .from("grihapravesh_services")
      .select("*")
      .order("display_order", { ascending: true })
  );
  if (!error && data && data.length > 0) {
    return { data: data.map(normalizeAdminGrihapravesh), error: null };
  }
  const local = typeof window !== "undefined" ? localStorage.getItem(LOCAL_GRIHAPRAVESH_KEY) : null;
  if (local) {
    try {
      const parsed = JSON.parse(local);
      if (parsed.length > 0) return { data: parsed, error: null };
    } catch {}
  }
  return { data: DEFAULT_GRIHAPRAVESH_SERVICES, error: null };
}

export async function createGrihapraveshService(item) {
  const payload = {
    title: item.title,
    category: item.category || "Puja & Rituals",
    description: item.description || "",
    price_label: item.price || "",
    inclusions: Array.isArray(item.inclusions) ? item.inclusions : [],
    icon: item.icon || "🪔",
    image_url: item.image || "",
    is_popular: !!item.popular,
    is_active: item.active !== false,
    display_order: item.order || 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await safeQuery(
    supabase.from("grihapravesh_services").insert(payload).select().single()
  );
  if (!error && data) {
    return { data: normalizeAdminGrihapravesh(data), error: null };
  }
  const mockId = `gp-${Date.now()}`;
  const newItem = { ...item, id: mockId, dbId: mockId };
  const current = (await fetchAdminGrihapraveshServices()).data;
  const updated = [...current, newItem];
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_GRIHAPRAVESH_KEY, JSON.stringify(updated));
  return { data: newItem, error: null };
}

export async function updateGrihapraveshService(id, item) {
  const payload = {
    title: item.title,
    category: item.category || "Puja & Rituals",
    description: item.description || "",
    price_label: item.price || "",
    inclusions: Array.isArray(item.inclusions) ? item.inclusions : [],
    icon: item.icon || "🪔",
    image_url: item.image || "",
    is_popular: !!item.popular,
    is_active: item.active !== false,
    display_order: item.order || 0,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await safeQuery(
    supabase.from("grihapravesh_services").update(payload).eq("id", id).select().single()
  );
  if (!error && data) {
    return { data: normalizeAdminGrihapravesh(data), error: null };
  }
  const current = (await fetchAdminGrihapraveshServices()).data;
  const updated = current.map((s) => (s.id === id || s.dbId === id ? { ...s, ...item } : s));
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_GRIHAPRAVESH_KEY, JSON.stringify(updated));
  return { data: { ...item, id, dbId: id }, error: null };
}

export async function deleteGrihapraveshService(id) {
  await safeQuery(supabase.from("grihapravesh_services").delete().eq("id", id));
  const current = (await fetchAdminGrihapraveshServices()).data;
  const updated = current.filter((s) => s.id !== id && s.dbId !== id);
  if (typeof window !== "undefined") localStorage.setItem(LOCAL_GRIHAPRAVESH_KEY, JSON.stringify(updated));
  return { error: null };
}
