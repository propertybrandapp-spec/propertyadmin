import { supabase, safeQuery } from "./supabaseClient";
import { deleteFromR2 } from "./r2Upload";
import { isLandType, stripBuildingFields, resolvePlotArea, plotDetailsSummary } from "./landListing";
import { applyProfile } from "./listingProfile";
import { cleanUnitConfigs, unitConfigsForForm, cleanTrend, trendForForm, bhkFromUnits, smallestArea, lowestPrice, formatPrice, unitSummaryText, handoverText, NEW_LISTING_COLUMNS } from "./unitSizes";
import { transactionFor } from "./propertyTypes";
import { parsePriceInput } from "./priceUtils";

// Shown when a listing has no photos yet (e.g. just created, images still uploading)
const PLACEHOLDER_IMAGE = "https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=600&h=380&fit=crop";

// Shown instead of a numeric price when the poster/admin chooses not to list
// one (the "Call for Details" checkbox next to Price in both listing forms).
// price_value stays null in the DB in that case — see denormalizeListing/
// normalizeListing below — so budget filters/sorts naturally treat it as "no
// numeric price" rather than "₹0".
export const PRICE_ON_REQUEST_LABEL = "Call for Details";

// ── Section 2C: nearby-landmark categories ─────────────────────────────────
export const LANDMARK_CATEGORIES = [
  "Airport",
  "Railway Station",
  "Bus Stand",
  "National Highway",
  "Major Business District",
  "IT Park",
  "Hospital",
  "School",
  "College",
  "Market",
  "Shopping Mall",
  "Metro Station",
  "Temple / Place of Worship",
  "Park",
  "Other",
];
// ...grouped into the broader "map layers" the property page filters by.
export const LANDMARK_LAYERS = ["Transit", "Schools & Colleges", "Hospitals", "Employment Hubs", "Shopping & Daily Needs", "Parks & Worship"];
export const LANDMARK_LAYER_GROUPS = {
  "Airport": "Transit",
  "Railway Station": "Transit",
  "Bus Stand": "Transit",
  "National Highway": "Transit",
  "Metro Station": "Transit",
  "Metro/Bus Stop": "Transit",
  "School": "Schools & Colleges",
  "College": "Schools & Colleges",
  "Hospital": "Hospitals",
  "Major Business District": "Employment Hubs",
  "IT Park": "Employment Hubs",
  "Business Hub": "Employment Hubs",
  "Market": "Shopping & Daily Needs",
  "Shopping Mall": "Shopping & Daily Needs",
  "Other": "Shopping & Daily Needs",
  "Temple / Place of Worship": "Parks & Worship",
  "Park": "Parks & Worship",
};

// ── Section 4: Amenities grouped into 6 categories for the property detail
// page layout. Covers every preset from the base `amenities` checklist plus
// the Section 2F structured feature arrays (unitFeatures, securityFeatures,
// waterSewageFeatures, seniorCitizenFeatures, accessibilityFeatures) so a
// single grouping function can categorize whichever of those a listing has.
// Anything not explicitly listed (a custom/free-typed amenity, or a future
// preset added without updating this map) falls back to "Convenience" —
// a reasonable catch-all rather than silently dropping it from the page.
export const AMENITY_CATEGORIES = ["Security", "Convenience", "Wellness", "Recreation", "Sustainability", "Accessibility"];

const AMENITY_CATEGORY_MAP = {
  // Security
  "Security": "Security", "24x7 Security": "Security", "CCTV": "Security", "Intercom": "Security",
  "Fire Safety": "Security", "Gated Community": "Security", "Security Guards": "Security",
  "CCTV Surveillance": "Security", "Access Control": "Security", "Video Door Phone": "Security",
  "In-unit Video Door Phone": "Security",
  // Convenience
  "Lift": "Convenience", "Parking": "Convenience", "Visitor Parking": "Convenience", "Power Backup": "Convenience",
  "WiFi": "Convenience", "Housekeeping": "Convenience", "Water Softener Plant": "Convenience",
  "Co-working / WFH Space": "Convenience", "Modular Kitchen": "Convenience", "False Ceiling": "Convenience",
  "Wooden Flooring": "Convenience", "Vitrified Tile Flooring": "Convenience", "Walk-in Closet": "Convenience",
  "Study Room": "Convenience", "Private Balcony": "Convenience", "Premium Bath Fittings": "Convenience",
  "Piped Gas Connection": "Convenience", "Air Conditioning": "Convenience", "Wardrobes": "Convenience",
  "Home Automation": "Convenience", "Private Terrace/Garden": "Convenience",
  // Wellness
  "Gym": "Wellness", "Yoga / Meditation Area": "Wellness", "Senior Citizen Sitout": "Wellness",
  "Ramps": "Wellness", "Lifts": "Wellness", "Handrails": "Wellness", "Common Seating Areas": "Wellness",
  "Emergency Support/Alert System": "Wellness",
  // Recreation
  "Swimming Pool": "Recreation", "Garden": "Recreation", "Club House": "Recreation", "Multipurpose Hall": "Recreation",
  "Indoor Games": "Recreation", "Kids Play Area": "Recreation", "Jogging Track": "Recreation", "Amphitheatre": "Recreation",
  "Cafeteria": "Recreation", "Sports Court": "Recreation", "Skating Rink": "Recreation", "Cricket Practice Net": "Recreation",
  "Banquet Hall": "Recreation",
  // Sustainability
  "Rain Water Harvesting": "Sustainability", "Sewage Treatment Plant": "Sustainability", "Solar Water Heating": "Sustainability",
  "EV Charging Point": "Sustainability", "Water Treatment Plant": "Sustainability", "Sewage Treatment Plant (STP)": "Sustainability",
  "Rainwater Harvesting": "Sustainability",
  // Accessibility
  "Vaastu Compliant": "Accessibility", "Pet Friendly": "Accessibility", "Wheelchair Ramps": "Accessibility",
  "Wide Doorways": "Accessibility", "Accessible Restrooms": "Accessibility", "Braille Signage": "Accessibility",
  "Accessible Parking": "Accessibility", "Elevator Access": "Accessibility", "Tactile Flooring": "Accessibility",
};

export function categorizeAmenity(name) {
  return AMENITY_CATEGORY_MAP[name] || "Convenience";
}

// Builds { Security: [...], Convenience: [...], ... } from every amenity/
// feature source a listing has — used by PropertyDetail.jsx so the grouped
// display doesn't need to know about each individual source array.
export function groupedAmenities(property) {
  const groups = Object.fromEntries(AMENITY_CATEGORIES.map((c) => [c, []]));
  const add = (name) => { if (name && !groups[categorizeAmenity(name)].includes(name)) groups[categorizeAmenity(name)].push(name); };
  (property.amenities || []).forEach(add);
  (property.unitFeatures || []).forEach(add);
  (property.securityFeatures || []).forEach(add);
  (property.waterSewageFeatures || []).forEach(add);
  (property.seniorCitizenFeatures || []).forEach(add);
  (property.accessibilityFeatures || []).forEach(add);
  return groups;
}

// ── Listings Data Layer ───────────────────────────────────────────────────────
// Every component that reads or writes property listings (SearchResults,
// PropertyDetail, the Admin listings screen + form) goes through this file
// instead of calling `supabase.from("listings")` directly. That keeps the
// DB <-> UI field-name mapping (snake_case <-> camelCase) in exactly one place.
//
// Every function below resolves via safeQuery(), so a network-level failure
// (offline, misconfigured .env, Supabase outage) always comes back as a
// normal { data, error } result instead of throwing — callers just check
// `error` the same way they'd check a regular DB/RLS error.

// ── DB row -> UI shape ────────────────────────────────────────────────────────
// The UI (PropertyCardList/Grid, PropertyDetail, filters, etc.) always works
// with this shape.
export function normalizeListing(row) {
  const bhkList = Array.isArray(row.bhk) ? row.bhk : (row.bhk ? [row.bhk] : []);
  return {
    id: row.id,
    dbId: row.id,
    listingCode: row.listing_code || null,        // human-readable ID, e.g. "PB000042" — auto-assigned by DB trigger
    title: row.title,
    price: row.price_label,
    priceRaw: Number(row.price_value) || 0,
    priceOnRequest: !!row.price_on_request,
    area: row.area_sqft ? `${row.area_sqft} sqft` : null,
    location: row.location,
    type: row.property_type,
    bhk: bhkList,                                 // array now — a listing can span multiple BHK configs
    bhkLabel: bhkList.join(", ") || null,          // convenience display string, e.g. "2 BHK, 3 BHK"
    status: row.possession || null,              // possession: "Ready to Move" | "Under Construction"
    moderationStatus: row.status,                 // "Live" | "Pending" | "Flagged" | "Rejected" (admin-only concept)
    postedBy: row.posted_by,
    postedDays: row.created_at ? daysAgo(row.created_at) : 0,
    imgCount: (row.images || []).length || 1,
    verified: !!row.verified,
    featured: !!row.featured,
    transactionType: transactionFor(row.listing_type, row.transaction_type),
    listingType: row.listing_type || null,        // Sale | Rent | Lease | Resale | New Launch | Under Construction
    tags: row.tags || [],
    amenities: row.amenities || [],
    floor: row.floor || null,
    facing: row.facing || null,
    age: row.age || null,

    // ── Several sizes in one project / handover / price trend (migration 032) ──
    unitConfigs: cleanUnitConfigs(row.unit_configurations),
    handoverDate: row.handover_date || null,
    handoverTimeline: row.handover_timeline || null,
    priceTrend: cleanTrend(row.price_trend),

    // ── Project identity ──
    projectName: row.project_name || null,
    towerBlock: row.tower_block || null,
    unitNumber: row.unit_number || null,
    unitNumberPublic: row.unit_number_public !== false,

    // ── Room configuration ──
    bathrooms: row.bathrooms != null ? row.bathrooms : null,
    balconies: row.balconies != null ? row.balconies : null,
    servantRoom: !!row.servant_room,

    // ── Area breakdown (sqft) ──
    builtUpArea: row.built_up_area_sqft != null ? row.built_up_area_sqft : null,
    superBuiltUpArea: row.super_built_up_area_sqft != null ? row.super_built_up_area_sqft : null,
    carpetArea: row.carpet_area_sqft != null ? row.carpet_area_sqft : null,
    plotArea: row.plot_area_sqft != null ? row.plot_area_sqft : null,

    // ── Plot / land details (only filled for plots & land) ──
    plotLength: row.plot_length_ft != null ? Number(row.plot_length_ft) : null,
    plotWidth: row.plot_width_ft != null ? Number(row.plot_width_ft) : null,
    plotDimensions: row.plot_dimensions || (row.plot_length_ft && row.plot_width_ft ? `${row.plot_length_ft} × ${row.plot_width_ft} ft` : null),
    plotFrontage: row.plot_frontage_ft != null ? Number(row.plot_frontage_ft) : null,
    roadWidth: row.road_width_ft != null ? Number(row.road_width_ft) : null,
    plotOpenSides: row.plot_open_sides != null ? Number(row.plot_open_sides) : null,
    cornerPlot: !!row.corner_plot,
    boundaryWall: !!row.boundary_wall,
    landUse: row.land_use || null,
    plotOrientation: row.plot_orientation || null,
    soilType: row.soil_type || null,
    waterConnection: row.water_connection || null,
    electricityConnection: row.electricity_connection || null,
    plotApproval: row.plot_approval || null,
    openForJda: !!row.open_for_jda || (row.tags || []).some((t) => /jda|joint development/i.test(t)),
    jdaTerms: row.jda_terms || null,
    titleVerified: !!row.title_verified || (row.tags || []).some((t) => /title verified/i.test(t)),
    zoningDone: !!row.zoning_conversion_done || (row.tags || []).some((t) => /zoning/i.test(t)),

    // ── Floor / tower structure ──
    floorNumber: row.floor_number != null ? row.floor_number : null,
    totalFloors: row.total_floors != null ? row.total_floors : null,
    totalUnits: row.total_units != null ? row.total_units : null,

    // ── Direction, Vastu, furnishing, condition ──
    entranceDirection: row.entrance_direction || null,
    vastuStatus: row.vastu_status || null,
    furnishing: row.furnishing || null,
    condition: row.property_condition || null,

    // ── Section 2B: Price & Financial Transparency ──
    priceNegotiable: !!row.price_negotiable,
    priceType: row.price_type || null,                                  // "All-Inclusive" | "Base Price"
    pricePerSqft: row.price_per_sqft != null ? Number(row.price_per_sqft) : null,  // DB-generated, read-only

    costBase: row.cost_base != null ? Number(row.cost_base) : null,
    costFloorRise: row.cost_floor_rise != null ? Number(row.cost_floor_rise) : null,
    costParking: row.cost_parking != null ? Number(row.cost_parking) : null,
    costClubhouse: row.cost_clubhouse != null ? Number(row.cost_clubhouse) : null,
    costPlc: row.cost_plc != null ? Number(row.cost_plc) : null,
    costGst: row.cost_gst != null ? Number(row.cost_gst) : null,
    costRegistration: row.cost_registration != null ? Number(row.cost_registration) : null,
    costMaintenanceDeposit: row.cost_maintenance_deposit != null ? Number(row.cost_maintenance_deposit) : null,
    costOther: row.cost_other != null ? Number(row.cost_other) : null,
    costOtherLabel: row.cost_other_label || null,

    maintenanceAmount: row.maintenance_amount != null ? Number(row.maintenance_amount) : null,
    maintenanceFrequency: row.maintenance_frequency || null,

    securityDeposit: row.security_deposit != null ? Number(row.security_deposit) : null,
    brokerageType: row.brokerage_type || null,
    brokerageAmount: row.brokerage_amount != null ? Number(row.brokerage_amount) : null,
    lockInPeriod: row.lock_in_period || null,
    noticePeriod: row.notice_period || null,
    leaseTerms: row.lease_terms || null,

    emiInterestRate: row.emi_interest_rate != null ? Number(row.emi_interest_rate) : 8.5,
    emiTenureYears: row.emi_tenure_years != null ? Number(row.emi_tenure_years) : 20,
    emiDownPaymentPercent: row.emi_down_payment_percent != null ? Number(row.emi_down_payment_percent) : 20,

    approvedBanks: row.approved_banks || [],
    loanEligibilityNotes: row.loan_eligibility_notes || null,

    estimatedMonthlyRent: row.estimated_monthly_rent != null ? Number(row.estimated_monthly_rent) : null,
    rentalYieldPercent: row.rental_yield_percent != null ? Number(row.rental_yield_percent) : null,  // DB-generated
    appreciationPotential: row.appreciation_potential || null,
    recommendedHoldingPeriod: row.recommended_holding_period || null,

    // ── Section 2C: Location & Connectivity ──
    locality: row.locality || null,
    landmark: row.landmark || null,
    city: row.city || null,
    pincode: row.pincode || null,
    addressVisibility: row.address_visibility || "Exact Address",
    nearbyLandmarks: Array.isArray(row.nearby_landmarks) ? row.nearby_landmarks : [],
    roadWidth: row.road_width || null,
    approachRoadDetails: row.approach_road_details || null,
    publicTransportNotes: row.public_transport_notes || null,
    neighbourhoodProfile: row.neighbourhood_profile || null,

    // ── Section 2D: Project & Developer Information ──
    developerId: row.developer_id || null,
    developerName: row.developer_name || row.developer?.name || null,  // plain-text fallback when not linked
    developerPositioning: row.developer_positioning || row.developer?.positioning || null,
    // Nested profile from the join (see LISTING_SELECT) — null if this
    // listing isn't linked to a verified developer/project profile.
    developer: row.developer ? {
      id: row.developer.id,
      name: row.developer.name,
      verified: !!row.developer.verified,
      positioning: row.developer.positioning || row.developer_positioning || null,
      experienceYears: row.developer.experience_years != null ? Number(row.developer.experience_years) : null,
      completedProjectsCount: row.developer.completed_projects_count != null ? Number(row.developer.completed_projects_count) : null,
      currentProjectsCount: row.developer.current_projects_count != null ? Number(row.developer.current_projects_count) : null,
      description: row.developer.description || null,
    } : null,
    projectId: row.project_id || null,
    projectDescription: row.project_description || row.project?.description || null,
    constructionStage: row.construction_stage || row.project?.construction_stage || null,
    constructionPercent: row.construction_percent != null ? Number(row.construction_percent) : (row.project?.construction_percent != null ? Number(row.project.construction_percent) : null),
    constructionUpdates: row.construction_updates || row.project?.construction_updates || null,
    communityType: row.community_type || row.project?.community_type || null,
    residentProfile: row.resident_profile || row.project?.resident_profile || null,
    videoReviews: Array.isArray(row.video_reviews) ? row.video_reviews : (Array.isArray(row.project?.video_reviews) ? row.project.video_reviews : []),
    project: row.project ? {
      id: row.project.id,
      name: row.project.name,
      description: row.project.description || row.project_description || null,
      landAreaAcres: row.project.land_area_acres != null ? Number(row.project.land_area_acres) : null,
      totalTowers: row.project.total_towers != null ? Number(row.project.total_towers) : null,
      totalFloors: row.project.total_floors != null ? Number(row.project.total_floors) : null,
      totalUnits: row.project.total_units != null ? Number(row.project.total_units) : null,
      unitsPerAcre: row.project.units_per_acre != null ? Number(row.project.units_per_acre) : null,
      homesPerFloor: row.project.homes_per_floor != null ? Number(row.project.homes_per_floor) : null,
      openSpacePercent: row.project.open_space_percent != null ? Number(row.project.open_space_percent) : null,
      constructionStage: row.project.construction_stage || row.construction_stage || null,
      constructionPercent: row.project.construction_percent != null ? Number(row.project.construction_percent) : (row.construction_percent != null ? Number(row.construction_percent) : null),
      constructionUpdates: row.project.construction_updates || row.construction_updates || null,
      communityType: row.project.community_type || row.community_type || null,
      residentProfile: row.project.resident_profile || row.resident_profile || null,
      constructionStageVerifiedAt: row.project.construction_stage_verified_at || null,
      expectedPossessionDate: row.project.expected_possession_date || null,
      handoverTimeline: row.project.handover_timeline || null,
      reraNumber: row.project.rera_number || null,
      reraState: row.project.rera_state || null,
      reraProjectName: row.project.rera_project_name || null,
      reraVerificationLink: row.project.rera_verification_link || null,
      approvals: Array.isArray(row.project.approvals) ? row.project.approvals : [],
      documents: Array.isArray(row.project.documents) ? row.project.documents : [],
      constructionQuality: row.project.construction_quality || null,
      structureType: row.project.structure_type || null,
      keyMaterials: row.project.key_materials || null,
      constructionProgressPhotos: Array.isArray(row.project.construction_progress_photos) ? row.project.construction_progress_photos : [],
      videoReviews: Array.isArray(row.project.video_reviews) ? row.project.video_reviews : [],
    } : null,

    // ── Section 2H: Seller / Agent Information ──
    agentId: row.agent_id || null,
    // Nested profile from the join — null if not linked, or if linked to an
    // agent whose profile isn't publicly visible (RLS only exposes Verified
    // agents to the public site; admin sees any status).
    agent: row.agent ? {
      id: row.agent.id,
      name: row.agent.name,
      agency: row.agent.agency || null,
      phone: row.agent.phone,
      email: row.agent.email,
      photoUrl: row.agent.photo_url || null,
      experience: row.agent.experience || null,
      areasServed: row.agent.areas_served || [],
      reraNumber: row.agent.rera_number || null,
      responseTime: row.agent.response_time || null,
      rating: row.agent.rating != null ? Number(row.agent.rating) : null,
      status: row.agent.status,
      preferredContactMethods: row.agent.preferred_contact_methods || [],
      availabilityNotes: row.agent.availability_notes || null,
      phoneMaskingEnabled: !!row.agent.phone_masking_enabled,
    } : null,
    // Plain fallback — used when no agent is linked (mainly private Owners).
    posterName: row.poster_name || null,
    posterPhone: row.poster_phone || null,
    posterEmail: row.poster_email || null,
    posterAddress: row.poster_address || null,
    posterPhotoUrl: row.poster_photo_url || null,
    posterPreferredContactMethods: row.poster_preferred_contact_methods || [],
    posterAvailabilityNotes: row.poster_availability_notes || null,
    posterPhoneMaskingEnabled: row.poster_phone_masking_enabled !== false,

    // ── Section 2E: Legal & Verification Information ──
    reraStatus: row.rera_status || "Pending Verification",
    ownershipType: row.ownership_type || null,
    titleStatus: row.title_status || null,
    documentVerificationStatus: row.document_verification_status || "Pending",
    encumbranceStatus: row.encumbrance_status || null,
    encumbranceNotes: row.encumbrance_notes || null,
    occupancyCertificateStatus: row.occupancy_certificate_status || null,
    completionCertificateStatus: row.completion_certificate_status || null,
    possessionCertificateStatus: row.possession_certificate_status || null,
    buildingPlanStatus: row.building_plan_status || null,
    propertyTaxStatus: row.property_tax_status || null,
    utilityConnectionStatus: row.utility_connection_status || null,
    utilityConnectionNotes: row.utility_connection_notes || null,
    posterVerified: !!row.poster_verified,
    verificationDate: row.verification_date || null,
    verificationSource: row.verification_source || null,

    // ── Section 2F: Amenities & Lifestyle ──
    // `amenities` itself is unchanged above (still the simple checklist that
    // powers search/filtering) — amenityDetails just layers optional
    // status/condition onto whichever of those are checked.
    amenityDetails: Array.isArray(row.amenity_details) ? row.amenity_details : [],
    unitFeatures: row.unit_features || [],
    parkingType: row.parking_type || null,
    parkingSlots: row.parking_slots != null ? Number(row.parking_slots) : null,
    evChargingStatus: row.ev_charging_status || null,
    powerBackupType: row.power_backup_type || null,
    securityFeatures: row.security_features || [],
    waterSource: row.water_source || null,
    waterSewageFeatures: row.water_sewage_features || [],
    internetReadiness: row.internet_readiness || null,
    mobileNetworkQuality: row.mobile_network_quality || null,
    petPolicy: row.pet_policy || null,
    petPolicyNotes: row.pet_policy_notes || null,
    seniorCitizenFeatures: row.senior_citizen_features || [],
    accessibilityFeatures: row.accessibility_features || [],

    // ── Section 2G: Media & Virtual Experience ──
    // `images` itself (below) is unchanged — imageDetails layers optional
    // caption/roomLabel onto whichever photos have them, matched by url.
    imageDetails: Array.isArray(row.image_details) ? row.image_details : [],
    virtualTourUrl: row.virtual_tour_url || null,
    droneViewUrl: row.drone_view_url || null,
    floorPlanUrl: row.floor_plan_url || null,
    floorPlanCaption: row.floor_plan_caption || null,
    brochureUrl:
      row.brochure_url ||
      (Array.isArray(row.project?.documents) ? row.project.documents : [])
        .concat(Array.isArray(row.project_documents) ? row.project_documents : [])
        .find((d) => d?.url && ((d.type && d.type.toLowerCase().includes("brochure")) || (d.label && d.label.toLowerCase().includes("brochure"))))?.url ||
      null,

    // ── Section 3C: Questions for Sellers / Listing Owners ──
    // sellerReasonForSelling and sellerMinimumAcceptablePrice are sensitive —
    // they're normalized here (so the admin console can show them) but are
    // NEVER read by PropertyDetail.jsx or any other public-facing component.
    // Keep it that way if you touch this file.
    sellerRoleConfirmation: row.seller_role_confirmation || null,
    sellerExclusiveListing: row.seller_exclusive_listing || null,
    sellerReasonForSelling: row.seller_reason_for_selling || null,               // PRIVATE
    sellerMinimumAcceptablePrice: row.seller_minimum_acceptable_price != null ? Number(row.seller_minimum_acceptable_price) : null,  // PRIVATE
    sellerCurrentlyOccupied: row.seller_currently_occupied || null,
    sellerAvailabilityDate: row.seller_availability_date || null,
    sellerDocumentsAvailable: !!row.seller_documents_available,
    sellerWantsMarketingSupport: row.seller_wants_marketing_support || [],
    sellerContactAuthorization: !!row.seller_contact_authorization,

    // ── Section 4: Property Detail Page — Key Highlights ──
    keyHighlights: row.key_highlights || [],

    images: row.images && row.images.length ? row.images : (row.image_url ? [row.image_url] : [PLACEHOLDER_IMAGE]),
    videoUrls: row.video_urls || [],
    locationVideoUrl: row.location_video_url || null,
    idealFor: Array.isArray(row.ideal_for) ? row.ideal_for : (row.ideal_for ? [row.ideal_for] : []),
    investmentCorridor: row.investment_corridor || null,
    googleMapsLink: row.google_maps_link || null,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    badge: row.badge || null,
    badgeColor: row.badge_color || "#1565C0",
    description: row.description || "",
    views: row.views || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

// 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th", 11-13 -> "th", etc.
function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Builds the legacy free-text `floor` display string (e.g. "8th of 12") from
// the new structured floor_number/total_floors fields, so existing display
// code (property cards, PropertyDetail quick facts) keeps working unchanged.
function deriveFloorText(floorNumber, totalFloors) {
  if (floorNumber == null || floorNumber === "") return null;
  const n = parseInt(floorNumber, 10);
  if (Number.isNaN(n)) return null;
  if (n === 0) return totalFloors ? `Ground of ${totalFloors}` : "Ground";
  return totalFloors ? `${ordinal(n)} of ${totalFloors}` : `${ordinal(n)} Floor`;
}

// Plot-specific columns (migration_029). Sent for land listings, and for other
// types only when the owner actually filled one in — so ordinary flat/villa
// listings never depend on the migration.
export const PLOT_COLUMNS_BASE = [
  "plot_length_ft",
  "plot_width_ft",
  "plot_dimensions",
  "plot_frontage_ft",
  "road_width_ft",
  "plot_open_sides",
  "corner_plot",
  "boundary_wall",
  "land_use",
  "plot_orientation",
  "soil_type",
  "water_connection",
  "electricity_connection",
  "plot_approval",
  "open_for_jda",
  "jda_terms",
  "title_verified",
  "zoning_conversion_done",
];

// Plot columns (migration 029/040) + unit-size / handover / trend columns (migration 032).
export const PLOT_COLUMNS = [...PLOT_COLUMNS_BASE, ...NEW_LISTING_COLUMNS];

function positiveOrNull(v) {
  const n = Number(v);
  return v !== "" && v != null && Number.isFinite(n) && n > 0 ? n : null;
}

function plotColumns(f) {
  const cols = {
    plot_length_ft: positiveOrNull(f.plotLength),
    plot_width_ft: positiveOrNull(f.plotWidth),
    plot_dimensions: f.plotDimensions || (f.plotLength && f.plotWidth ? `${f.plotLength} × ${f.plotWidth} ft` : null),
    plot_frontage_ft: positiveOrNull(f.plotFrontage),
    road_width_ft: positiveOrNull(f.roadWidth),
    plot_open_sides: f.plotOpenSides ? parseInt(f.plotOpenSides, 10) || null : null,
    corner_plot: !!f.cornerPlot,
    boundary_wall: !!f.boundaryWall,
    land_use: f.landUse || null,
    plot_orientation: f.plotOrientation || null,
    soil_type: f.soilType || null,
    water_connection: f.waterConnection || null,
    electricity_connection: f.electricityConnection || null,
    plot_approval: f.plotApproval || null,
    open_for_jda: !!f.openForJda,
    jda_terms: f.openForJda ? (f.jdaTerms || null) : null,
    title_verified: !!f.titleVerified,
    zoning_conversion_done: !!f.zoningDone,
  };
  const anySet = Object.values(cols).some((v) => v !== null && v !== false);
  return isLandType(f.type) || anySet ? cols : {};
}

// If the database hasn't had migration_029/040 applied yet, PostgREST rejects the
// plot columns. Rather than failing the whole listing, retry without them and
// keep the plot facts in the description so nothing the owner typed is lost.
const NEW_OPTIONAL_COLUMNS = [
  "location_video_url",
  "ideal_for",
  "open_for_jda",
  "jda_terms",
  "title_verified",
  "zoning_conversion_done",
  "project_description",
  "developer_positioning",
  "construction_stage",
  "construction_percent",
  "construction_updates",
  "community_type",
  "resident_profile",
  "video_reviews",
];

function isMissingPlotColumnError(error) {
  const msg = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
  return [...PLOT_COLUMNS, ...NEW_OPTIONAL_COLUMNS].some((c) => msg.includes(c.toLowerCase()));
}

function withoutPlotColumns(payload, property) {
  const next = { ...payload };
  [...PLOT_COLUMNS, ...NEW_OPTIONAL_COLUMNS].forEach((c) => delete next[c]);
  const extras = [
    plotDetailsSummary(property),
    unitSummaryText(cleanUnitConfigs(property.unitConfigs)),
    handoverText(property.handoverDate, property.handoverTimeline).length ? `Handover: ${handoverText(property.handoverDate, property.handoverTimeline).join(" — ")}` : "",
  ].filter(Boolean);
  extras.forEach((summary) => {
    if (!String(next.description || "").includes(summary)) next.description = [next.description, summary].filter(Boolean).join("\n\n");
  });
  return next;
}

// ── UI shape (admin form) -> DB row ──────────────────────────────────────────
export function denormalizeListing(input) {
  // Bare land has no rooms/floors — drop anything left over from a type switch.
  const f = applyProfile(isLandType(input.type) ? stripBuildingFields(input) : input);
  const builtUpArea = f.builtUpArea ? parseInt(f.builtUpArea, 10) || null : null;
  const superBuiltUpArea = f.superBuiltUpArea ? parseInt(f.superBuiltUpArea, 10) || null : null;
  const carpetArea = f.carpetArea ? parseInt(f.carpetArea, 10) || null : null;
  const plotArea = resolvePlotArea(f);
  const units = cleanUnitConfigs(f.unitConfigs);
  const lowestUnitPrice = lowestPrice(units);
  const parsedPrice = parsePriceInput(f.priceRaw || f.price, transactionFor(f.listingType, f.transactionType));
  const floorNumber = f.floorNumber !== "" && f.floorNumber != null ? parseInt(f.floorNumber, 10) : null;
  const totalFloors = f.totalFloors ? parseInt(f.totalFloors, 10) || null : null;

  return {
    title: f.title,
    location: f.location,
    property_type: f.type,
    price_label: f.priceOnRequest
      ? PRICE_ON_REQUEST_LABEL
      : (parsedPrice.label || f.price || (lowestUnitPrice ? `From ${formatPrice(lowestUnitPrice)}` : f.price)),
    price_value: f.priceOnRequest
      ? null
      : (parsedPrice.numericValue || lowestUnitPrice || 0),
    price_on_request: !!f.priceOnRequest,
    status: f.moderationStatus || "Pending",
    posted_by: f.postedBy,
    transaction_type: transactionFor(f.listingType, f.transactionType),
    listing_type: f.listingType || null,
    possession: f.status || null,
    bhk: Array.from(new Set([...(Array.isArray(f.bhk) ? f.bhk : (f.bhk ? [f.bhk] : [])), ...bhkFromUnits(units)])),
    unit_configurations: units,
    handover_date: f.handoverDate || null,
    handover_timeline: f.handoverTimeline ? String(f.handoverTimeline).trim() || null : null,
    price_trend: cleanTrend(f.priceTrend),
    // area_sqft stays in sync automatically — first area figure the admin/owner
    // actually filled in (built-up > super built-up > carpet > plot), falling
    // back to a legacy plain "area" value only if none of those are set — so
    // existing cards, sorting, and search filters keep working unchanged.
    area_sqft: (isLandType(f.type) ? plotArea : null) || builtUpArea || superBuiltUpArea || carpetArea || plotArea || smallestArea(units) || (f.area ? parseInt(f.area, 10) || null : null),
    // legacy `floor` text stays in sync from the structured fields below,
    // unless something already set it directly (e.g. old data).
    floor: deriveFloorText(floorNumber, totalFloors) || f.floor || null,
    facing: f.facing || null,
    age: f.age || null,
    description: f.description || null,
    tags: Array.from(new Set([
      ...(Array.isArray(f.tags) ? f.tags : []),
      ...(f.openForJda ? ["JDA", "Joint Development"] : []),
      ...(f.titleVerified ? ["Title Verified"] : []),
      ...(f.zoningDone ? ["Zoning Done"] : []),
      ...(Array.isArray(f.idealFor) ? f.idealFor : []),
      ...(f.investmentCorridor ? [f.investmentCorridor] : []),
    ])),
    amenities: f.amenities || [],
    images: f.images || [],
    image_url: f.images && f.images[0] ? f.images[0] : null,
    video_urls: f.videoUrls || [],
    location_video_url: f.locationVideoUrl || null,
    ideal_for: Array.isArray(f.idealFor) ? f.idealFor : [],
    google_maps_link: f.googleMapsLink || null,
    latitude: f.latitude != null && f.latitude !== "" ? Number(f.latitude) : null,
    longitude: f.longitude != null && f.longitude !== "" ? Number(f.longitude) : null,
    featured: !!f.featured,
    verified: !!f.verified,
    badge: f.badge || null,
    badge_color: f.badgeColor || null,

    // ── Project identity ── (listing_code is server-generated; never written here)
    project_name: f.projectName || null,
    tower_block: f.towerBlock || null,
    unit_number: f.unitNumber || null,
    unit_number_public: f.unitNumberPublic !== false,

    // ── Room configuration ──
    bathrooms: f.bathrooms !== "" && f.bathrooms != null ? parseInt(f.bathrooms, 10) || null : null,
    balconies: f.balconies !== "" && f.balconies != null ? parseInt(f.balconies, 10) || null : null,
    servant_room: !!f.servantRoom,

    // ── Area breakdown ──
    built_up_area_sqft: builtUpArea,
    super_built_up_area_sqft: superBuiltUpArea,
    carpet_area_sqft: carpetArea,
    plot_area_sqft: plotArea,
    ...plotColumns(f),

    // ── Floor / tower structure ──
    floor_number: floorNumber,
    total_floors: totalFloors,
    total_units: f.totalUnits ? parseInt(f.totalUnits, 10) || null : null,

    // ── Direction, Vastu, furnishing, condition ──
    entrance_direction: f.entranceDirection || null,
    vastu_status: f.vastuStatus || null,
    furnishing: f.furnishing || null,
    property_condition: f.condition || null,

    // ── Section 2B: Price & Financial Transparency ──
    // NOTE: price_per_sqft and rental_yield_percent are NOT written here —
    // they're DB-generated columns (STORED GENERATED ALWAYS AS), computed
    // automatically from price_value/area_sqft and estimated_monthly_rent.
    // Supabase/Postgres rejects any insert/update that tries to set them.
    price_negotiable: !!f.priceNegotiable,
    price_type: f.priceType || null,

    cost_base: numOrNull(f.costBase),
    cost_floor_rise: numOrNull(f.costFloorRise),
    cost_parking: numOrNull(f.costParking),
    cost_clubhouse: numOrNull(f.costClubhouse),
    cost_plc: numOrNull(f.costPlc),
    cost_gst: numOrNull(f.costGst),
    cost_registration: numOrNull(f.costRegistration),
    cost_maintenance_deposit: numOrNull(f.costMaintenanceDeposit),
    cost_other: numOrNull(f.costOther),
    cost_other_label: f.costOtherLabel || null,

    maintenance_amount: numOrNull(f.maintenanceAmount),
    maintenance_frequency: f.maintenanceFrequency || null,

    security_deposit: numOrNull(f.securityDeposit),
    brokerage_type: f.brokerageType || null,
    brokerage_amount: numOrNull(f.brokerageAmount),
    lock_in_period: f.lockInPeriod || null,
    notice_period: f.noticePeriod || null,
    lease_terms: f.leaseTerms || null,

    emi_interest_rate: f.emiInterestRate !== "" && f.emiInterestRate != null ? Number(f.emiInterestRate) : 8.5,
    emi_tenure_years: f.emiTenureYears !== "" && f.emiTenureYears != null ? parseInt(f.emiTenureYears, 10) : 20,
    emi_down_payment_percent: f.emiDownPaymentPercent !== "" && f.emiDownPaymentPercent != null ? Number(f.emiDownPaymentPercent) : 20,

    approved_banks: Array.isArray(f.approvedBanks) ? f.approvedBanks : [],
    loan_eligibility_notes: f.loanEligibilityNotes || null,

    estimated_monthly_rent: numOrNull(f.estimatedMonthlyRent),
    appreciation_potential: f.appreciationPotential || null,
    recommended_holding_period: f.recommendedHoldingPeriod || null,

    // ── Section 2C: Location & Connectivity ──
    locality: f.locality || null,
    landmark: f.landmark || null,
    city: f.city || null,
    pincode: f.pincode || null,
    address_visibility: f.addressVisibility || "Exact Address",
    // Strip the client-only `_key` (React list key) before saving.
    nearby_landmarks: Array.isArray(f.nearbyLandmarks)
      ? f.nearbyLandmarks
        .filter((l) => l.name || l.distance || l.travelTime)
        .map(({ category, name, distance, travelTime }) => ({ category, name, distance, travelTime }))
      : [],
    road_width: f.roadWidth || null,
    approach_road_details: f.approachRoadDetails || null,
    public_transport_notes: f.publicTransportNotes || null,
    neighbourhood_profile: f.neighbourhoodProfile || null,

    // ── Section 2D: Project & Developer Information ──
    // developer_id/project_id link to a full verified profile (admin-only —
    // see src/lib/developers.js); developer_name is a plain-text fallback
    // anyone (including public self-listers) can set directly. project_name
    // itself is already set above under Section 2A identity fields.
    developer_id: f.developerId || null,
    developer_name: f.developerName || null,
    developer_positioning: f.developerPositioning || null,
    project_id: f.projectId || null,
    project_description: f.projectDescription || null,
    construction_stage: f.constructionStage || f.projectConstructionStage || null,
    construction_percent: f.constructionPercent !== "" && f.constructionPercent != null ? Number(f.constructionPercent) : null,
    construction_updates: f.constructionUpdates || null,
    community_type: f.communityType || null,
    resident_profile: f.residentProfile || null,
    video_reviews: Array.isArray(f.videoReviews) ? f.videoReviews.filter((v) => v && (v.url || v.title)) : [],

    // ── Section 2H: Seller / Agent Information ──
    // agent_id links to a full agents-directory profile (admin-only —
    // AdminListingForm.jsx lets the admin pick one); poster_* are plain
    // fallbacks anyone (including public self-listers) can set directly.
    agent_id: f.agentId || null,
    poster_name: f.posterName || null,
    poster_phone: f.posterPhone || null,
    poster_email: f.posterEmail || null,
    poster_address: f.posterAddress || null,
    poster_photo_url: f.posterPhotoUrl || null,
    poster_preferred_contact_methods: Array.isArray(f.posterPreferredContactMethods) ? f.posterPreferredContactMethods : [],
    poster_availability_notes: f.posterAvailabilityNotes || null,
    poster_phone_masking_enabled: f.posterPhoneMaskingEnabled !== false,

    // ── Section 2E: Legal & Verification Information ──
    // poster_verified / verification_date / verification_source /
    // document_verification_status and the certificate/status fields are
    // only ever meaningfully set from the Admin form — the public Post
    // Property form just leaves them at their defaults (see EMPTY_FORM
    // there, which only exposes ownershipType/reraStatus).
    rera_status: f.reraStatus || "Pending Verification",
    ownership_type: f.ownershipType || null,
    title_status: f.titleStatus || null,
    document_verification_status: f.documentVerificationStatus || "Pending",
    encumbrance_status: f.encumbranceStatus || null,
    encumbrance_notes: f.encumbranceNotes || null,
    occupancy_certificate_status: f.occupancyCertificateStatus || null,
    completion_certificate_status: f.completionCertificateStatus || null,
    possession_certificate_status: f.possessionCertificateStatus || null,
    building_plan_status: f.buildingPlanStatus || null,
    property_tax_status: f.propertyTaxStatus || null,
    utility_connection_status: f.utilityConnectionStatus || null,
    utility_connection_notes: f.utilityConnectionNotes || null,
    poster_verified: !!f.posterVerified,
    verification_date: f.verificationDate || null,
    verification_source: f.verificationSource || null,

    // ── Section 2F: Amenities & Lifestyle ──
    // Strip client-only `_key` (React list key) from amenity_details before saving.
    amenity_details: Array.isArray(f.amenityDetails)
      ? f.amenityDetails.filter((a) => a.name).map(({ name, status, condition }) => ({ name, status, condition }))
      : [],
    unit_features: Array.isArray(f.unitFeatures) ? f.unitFeatures : [],
    parking_type: f.parkingType || null,
    parking_slots: f.parkingSlots !== "" && f.parkingSlots != null ? parseInt(f.parkingSlots, 10) || null : null,
    ev_charging_status: f.evChargingStatus || null,
    power_backup_type: f.powerBackupType || null,
    security_features: Array.isArray(f.securityFeatures) ? f.securityFeatures : [],
    water_source: f.waterSource || null,
    water_sewage_features: Array.isArray(f.waterSewageFeatures) ? f.waterSewageFeatures : [],
    internet_readiness: f.internetReadiness || null,
    mobile_network_quality: f.mobileNetworkQuality || null,
    pet_policy: f.petPolicy || null,
    pet_policy_notes: f.petPolicyNotes || null,
    senior_citizen_features: Array.isArray(f.seniorCitizenFeatures) ? f.seniorCitizenFeatures : [],
    accessibility_features: Array.isArray(f.accessibilityFeatures) ? f.accessibilityFeatures : [],

    // ── Section 2G: Media & Virtual Experience ──
    // Strip client-only `_key` from image_details before saving.
    image_details: Array.isArray(f.imageDetails)
      ? f.imageDetails.filter((d) => d.url).map(({ url, caption, roomLabel }) => ({ url, caption, roomLabel }))
      : [],
    virtual_tour_url: f.virtualTourUrl || null,
    drone_view_url: f.droneViewUrl || null,
    floor_plan_url: f.floorPlanUrl || null,
    floor_plan_caption: f.floorPlanCaption || null,
    brochure_url: f.brochureUrl || null,

    // ── Section 3C: Questions for Sellers / Listing Owners ──
    seller_role_confirmation: f.sellerRoleConfirmation || null,
    seller_exclusive_listing: f.sellerExclusiveListing || null,
    seller_reason_for_selling: f.sellerReasonForSelling || null,
    seller_minimum_acceptable_price: f.sellerMinimumAcceptablePrice !== "" && f.sellerMinimumAcceptablePrice != null ? Number(f.sellerMinimumAcceptablePrice) : null,
    seller_currently_occupied: f.sellerCurrentlyOccupied || null,
    seller_availability_date: f.sellerAvailabilityDate || null,
    seller_documents_available: !!f.sellerDocumentsAvailable,
    seller_wants_marketing_support: Array.isArray(f.sellerWantsMarketingSupport) ? f.sellerWantsMarketingSupport : [],
    seller_contact_authorization: !!f.sellerContactAuthorization,

    // ── Section 4: Property Detail Page — Key Highlights ──
    key_highlights: Array.isArray(f.keyHighlights) ? f.keyHighlights.filter(Boolean) : [],

    updated_at: new Date().toISOString(),
  };
}

// Small helper — "" / null / undefined -> null, otherwise a parsed number.
// Used throughout denormalizeListing for the many optional numeric fields.
function numOrNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function daysAgo(isoDate) {
  const diff = Date.now() - new Date(isoDate).getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

// Detail query: pulls in linked developer/project/agent profile for single property view
const LISTING_SELECT = "*, developer:developers(*), project:projects(*), agent:agents(*)";
// Bulk list query: selects all essential listing columns directly without slow nested joins or huge unused fields, preventing timeouts
const LISTING_BULK_SELECT = "id, listing_code, title, status, price_label, price_value, price_on_request, location, city, locality, landmark, pincode, property_type, project_name, developer_name, developer_positioning, bhk, area_sqft, built_up_area_sqft, super_built_up_area_sqft, carpet_area_sqft, project_id, developer_id, images, image_url, posted_by, poster_name, poster_phone, poster_email, verified, featured, badge, badge_color, created_at, updated_at, tags, amenities, transaction_type, listing_type, possession, views, bathrooms, balconies, furnishing, property_condition, facing, floor, floor_number, total_floors, rera_status, video_urls, location_video_url, ideal_for, investment_corridor, google_maps_link, latitude, longitude, unit_configurations, handover_date, handover_timeline, price_trend, description, project_description, construction_percent, construction_updates, video_reviews, brochure_url, virtual_tour_url, floor_plan_url";

// ── Public site: only ever see moderation-approved ("Live") listings ────────
// Fetch in compact pages of 80 so queries resolve fast under statement limits.
const PAGE_SIZE = 80;

function normalizeRows(rows) {
  const out = [];
  (rows || []).forEach((row) => {
    try {
      out.push(normalizeListing(row));
    } catch (err) {
      console.error("Skipped a listing that couldn't be read:", row?.id, err);
    }
  });
  return out;
}

async function fetchAllListings(buildQuery, onProgress) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await safeQuery(buildQuery().range(from, from + PAGE_SIZE - 1));
    if (error) {
      console.warn("Listing page fetch interrupted at offset", from, error);
      return { data: normalizeRows(rows), error: rows.length ? null : error };
    }
    rows.push(...(data || []));
    if (onProgress && rows.length > 0) {
      try {
        onProgress(normalizeRows(rows));
      } catch {
        /* ignore */
      }
    }
    if (!data || data.length < PAGE_SIZE) break;
  }
  return { data: normalizeRows(rows), error: null };
}

export async function fetchPublicListings(onProgress) {
  return fetchAllListings(
    () =>
      supabase.from("listings").select(LISTING_BULK_SELECT).eq("status", "Live")
        .order("created_at", { ascending: false }),
    onProgress
  );
}

// ── Admin console: sees every listing regardless of moderation status ───────
export async function fetchAdminListings(onProgress) {
  return fetchAllListings(
    () =>
      supabase.from("listings").select(LISTING_BULK_SELECT)
        .order("created_at", { ascending: false }),
    onProgress
  );
}

export async function fetchListingById(id) {
  let { data, error } = await safeQuery(supabase.from("listings").select(LISTING_SELECT).eq("id", id).single());
  if (error) {
    // If nested join fails/times out, fall back to plain listing row
    const fallback = await safeQuery(supabase.from("listings").select(LISTING_BULK_SELECT).eq("id", id).single());
    if (fallback.data) return { data: normalizeListing(fallback.data), error: null };
    return { data: null, error };
  }
  return { data: normalizeListing(data), error: null };
}

// Used by the Saved Properties page — fetches full listing rows for a set of
// previously-saved ids (the SavedItemsContext only tracks the ids themselves).
export async function fetchListingsByIds(ids) {
  if (!ids || ids.length === 0) return { data: [], error: null };
  const { data, error } = await safeQuery(supabase.from("listings").select(LISTING_SELECT).in("id", ids));
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeListing), error: null };
}

// Used by the "My Properties" page — every listing the current user has ever
// submitted, regardless of moderation status, so they can track it.
export async function fetchMyListings(userId) {
  const { data, error } = await safeQuery(
    supabase.from("listings").select(LISTING_SELECT).eq("posted_by_user_id", userId).order("created_at", { ascending: false })
  );
  if (error) return { data: [], error };
  return { data: (data || []).map(normalizeListing), error: null };
}

function sanitizeLaunchConstraints(payload, property) {
  const next = { ...payload };
  const extraTags = [];
  if (next.possession && !["Ready to Move", "Under Construction"].includes(next.possession)) {
    extraTags.push(next.possession);
    next.possession = /ready/i.test(next.possession) ? "Ready to Move" : "Under Construction";
  }
  if (next.listing_type && !["Sale", "Rent", "Lease", "Resale", "New Launch", "Under Construction"].includes(next.listing_type)) {
    extraTags.push(next.listing_type);
    next.listing_type = /pre.?launch/i.test(next.listing_type) ? "New Launch" : "Sale";
  }
  if (extraTags.length) {
    next.tags = Array.from(new Set([...(Array.isArray(next.tags) ? next.tags : []), ...extraTags]));
  }
  if (property?.status && !["Ready to Move", "Under Construction"].includes(property.status) && !next.badge) {
    next.badge = property.status;
  }
  return next;
}

function isLaunchCheckError(error) {
  const msg = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
  return msg.includes("listings_possession_check") || msg.includes("listings_listing_type_check") || (msg.includes("check constraint") && (msg.includes("possession") || msg.includes("listing_type")));
}

async function saveListingWithFallback(runMutation, payload, property) {
  let attempt = { ...payload };
  let res = await safeQuery(runMutation(attempt));
  if (res.error && isLaunchCheckError(res.error)) {
    attempt = sanitizeLaunchConstraints(attempt, property);
    res = await safeQuery(runMutation(attempt));
  }
  if (res.error && isMissingPlotColumnError(res.error)) {
    attempt = withoutPlotColumns(attempt, property);
    res = await safeQuery(runMutation(attempt));
    if (res.error && isLaunchCheckError(res.error)) {
      attempt = sanitizeLaunchConstraints(attempt, property);
      res = await safeQuery(runMutation(attempt));
    }
  }
  return res;
}

export async function createListing(property) {
  const { data: sessionData } = await safeQuery(supabase.auth.getSession());
  const payload = denormalizeListing(property);
  if (sessionData?.session) payload.posted_by_user_id = sessionData.session.user.id;

  const { data, error } = await saveListingWithFallback(
    (p) => supabase.from("listings").insert(p).select(LISTING_SELECT).single(),
    payload,
    property
  );
  if (error) return { data: null, error };
  // The poster's private contact and identity details (see migration 032 & 036).
  let contactSaved = true;
  const phone = String(property.contactPhone || property.posterPhone || "").replace(/\D/g, "").slice(-10);
  if (data?.id && (phone || property.posterName)) {
    const contactPayload = {
      listing_id: data.id,
      phone: phone || "",
      name: property.posterName || null,
      email: property.posterEmail || null,
      address: property.posterAddress || null,
      posted_by_user_id: payload.posted_by_user_id || null,
    };
    const { error: cErr } = await safeQuery(
      supabase.from("listing_contacts").upsert(contactPayload, { onConflict: "listing_id" })
    );
    if (cErr) { contactSaved = false; console.warn("Couldn't save contact details:", cErr.message); }
  }
  return { data: normalizeListing(data), error: null, contactSaved };
}

// Admin approval screen: the poster's private details for each listing (id -> details).
export async function fetchListingContacts(ids) {
  if (!ids || ids.length === 0) return {};
  const { data } = await safeQuery(supabase.from("listing_contacts").select("listing_id, phone, name, email, address").in("listing_id", ids.slice(0, 500)));
  const map = {};
  (data || []).forEach((r) => {
    map[r.listing_id] = {
      phone: r.phone,
      name: r.name,
      email: r.email,
      address: r.address,
    };
  });
  return map;
}

export async function updateListing(id, property) {
  const payload = denormalizeListing(property);
  const { data, error } = await saveListingWithFallback(
    (p) => supabase.from("listings").update(p).eq("id", id).select(LISTING_SELECT).single(),
    payload,
    property
  );
  if (error) return { data: null, error };
  return { data: normalizeListing(data), error: null };
}

export async function updateListingStatus(id, status) {
  const { data, error } = await safeQuery(
    supabase.from("listings").update({ status, updated_at: new Date().toISOString() }).eq("id", id).select().single()
  );
  if (error) return { data: null, error };
  return { data: normalizeListing(data), error: null };
}

// Deletes the DB row and best-effort cleans up its R2 images too.
export async function deleteListing(id, images) {
  if (images && images.length) {
    await deleteFromR2(images); // best-effort — a failed image cleanup shouldn't block deleting the listing
  }
  const { error } = await safeQuery(supabase.from("listings").delete().eq("id", id));
  return { error };
}

// ── Section 2B: Price & Financial Transparency helpers ─────────────────────

// Every price change (auto-logged by a DB trigger — see migration_014),
// newest first. Powers the "Price History" list on the property detail page.
export async function fetchPriceHistory(listingId) {
  const { data, error } = await safeQuery(
    supabase.from("listing_price_history").select("*").eq("listing_id", listingId).order("changed_at", { ascending: false })
  );
  if (error) return { data: [], error };
  return {
    data: (data || []).map((row) => ({
      priceValue: Number(row.price_value) || 0,
      priceLabel: row.price_label,
      changedAt: row.changed_at,
    })),
    error: null,
  };
}

// "Comparable price range in the same locality" — other Live listings that
// share the exact `location` text (case-insensitive), same as the matching
// the location filter on SearchResults already uses. Returns min/max/avg
// price-per-sqft plus how many comparable listings that's based on.
export async function fetchComparableListings(location, excludeId) {
  if (!location) return { data: null, error: null };
  const { data, error } = await safeQuery(
    supabase.from("listings").select("id, price_per_sqft").eq("status", "Live").ilike("location", location)
  );
  if (error) return { data: null, error };
  const prices = (data || [])
    .filter((r) => r.id !== excludeId && r.price_per_sqft != null)
    .map((r) => Number(r.price_per_sqft));
  if (prices.length === 0) return { data: null, error: null };
  return {
    data: {
      min: Math.min(...prices),
      max: Math.max(...prices),
      avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      count: prices.length,
    },
    error: null,
  };
}
