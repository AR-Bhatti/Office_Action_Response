import type { OfficeResponseClaimAsFiled, OfficeResponsePriorArtItem } from "@shared/schema";

/** Dummy prior art from NOFA.txt (Notice of References Cited) for when Extract step is skipped. */
export const NOFA_DUMMY_PRIOR_ART: OfficeResponsePriorArtItem[] = [
  { is_patent: true, patent_number: "US-20180082482-A1", reference_link: "https://patents.google.com/patent/US20180082482A1/en", reference_title: "Motta et al.", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference describes head-mounted display systems with infrared sensors for user tracking. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. It may be combined with other references for rejections of dependent claims." },
  { is_patent: true, patent_number: "US-20190026936-A1", reference_link: "https://patents.google.com/patent/US20190026936A1/en", reference_title: "Gorur Sheshagiri et al. (GS)", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. This patent teaches wearable augmented reality apparatus comprising a processor, IMU, GNSS unit, and display for virtual avatars. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris. Used as the primary reference for multiple claim rejections." },
  { is_patent: true, patent_number: "US-20190353800-A1", reference_link: "https://patents.google.com/patent/US20190353800A1/en", reference_title: "Nirula et al.", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference discloses GNSS environmental parameters including dilution of precision (DOP) and their effect on positional accuracy. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Often cited in combination with GS to teach accounting for DOP in position estimation." },
  { is_patent: true, patent_number: "US-20200404128-A1", reference_link: "https://patents.google.com/patent/US20200404128A1/en", reference_title: "Yerli; Cevat", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt. This reference relates to streaming or network-based delivery of media or interactive content. Ut labore et dolore magna aliqua ut enim ad minim veniam. Listed on the Notice of References Cited but not applied in the rejection rationale." },
  { is_patent: true, patent_number: "US-20210201588-A1", reference_link: "https://patents.google.com/patent/US20210201588A1/en", reference_title: "Yerli; Cevat", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference covers platform or marketplace features for digital content or applications. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Listed on the Notice of References Cited but not relied upon in this action." },
  { is_patent: false, patent_number: null, reference_link: "https://ieeexplore.ieee.org/document/7964315", reference_title: "Dorn et al., \"Inertially-Aided RTK Based on Tightly-Coupled Integration Using Low-Cost GNSS Receivers\"", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. The paper discusses tightly-coupled integration of inertial navigation with GNSS for improved accuracy using low-cost receivers. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Listed on the Notice of References Cited; not cited in the rejection rationale." },
];

/** Dummy claims as filed (NOFA-based) for Office Action Response when Extract/Filed steps are skipped. All 20 claims. */
export const NOFA_DUMMY_CLAIMS_AS_FILED_LIST: OfficeResponseClaimAsFiled[] = [
  { number: 1, text: `A wearable augmented reality apparatus comprising:
a processor operationally coupled to an inertial measurement unit (IMU) and a global navigation satellite system (GNSS) unit; and
a display system operationally coupled to the processor configured to display at least one virtual avatar;
the processor being configured to account for dilution of precision (DOP) of the GNSS unit in estimating a position for the wearable augmented reality apparatus.` },
  { number: 2, text: "The wearable augmented reality apparatus of claim 1, wherein the GNSS unit is physically included as part of the wearable augmented reality apparatus." },
  { number: 3, text: "The wearable augmented reality apparatus of claim 1, wherein the GNSS unit is an external unit not physically embedded in the wearable augmented reality apparatus." },
  { number: 4, text: "The wearable augmented reality apparatus of claim 1, wherein the processor is configured to estimate the speed at which the wearable augmented reality apparatus based at least partially on the variance of IMU data." },
  { number: 5, text: "The wearable augmented reality apparatus of claim 4, wherein a polynomial combination of measures of variance of IMU data is used to estimate the speed at which the wearable augmented reality apparatus." },
  { number: 6, text: "The wearable augmented reality apparatus of claim 1, wherein the processor is operationally coupled to multiple GNSS units." },
  { number: 7, text: "The wearable augmented reality apparatus of claim 1, wherein the processor is operationally coupled to a camera." },
  { number: 8, text: "The wearable augmented reality apparatus of claim 1, wherein the processor is operationally coupled to an infrared sensor." },
  { number: 9, text: "The wearable augmented reality apparatus of claim 8, wherein the infrared sensor is operationally coupled to a smart device." },
  { number: 10, text: "The wearable augmented reality apparatus of claim 1, wherein errors in estimates for speed and position of the wearable augmented reality apparatus are incrementally accounted for in between GNSS updates." },
  { number: 11, text: "The wearable augmented reality apparatus of claim 1, wherein data about the path traveled by the wearable augmented reality apparatus during an activity is compressed via a compression system." },
  { number: 12, text: "The wearable augmented reality apparatus of claim 7, wherein visual data from the camera is used to prevent cumulative position error when GNSS readings are received." },
  { number: 13, text: "The wearable augmented reality apparatus of claim 1, wherein the perceived behavior and position of the avatar is modified based at least partially on the heart rate of the user of the wearable augmented reality apparatus." },
  { number: 14, text: "The wearable augmented reality apparatus of claim 1, wherein the perceived behavior and position of the avatar is modified based at least partially on data received by wearable augmented reality apparatus from an internet-connected source." },
  { number: 15, text: "The wearable augmented reality apparatus of claim 1, wherein the perceived speed of the avatar is modified based at least partially on an estimated level of power output or exertion from the use of wearable augmented reality apparatus." },
  { number: 16, text: "The wearable augmented reality apparatus of claim 1, wherein the perceived speed of the avatar is modified based at least partially on the speed of a separate wearable augmented reality apparatus." },
  { number: 17, text: "The wearable augmented reality apparatus of claim 16, wherein data transfers between multiple separate wearable augmented reality apparatuses are managed by a cloud-based application server." },
  { number: 18, text: "The wearable augmented reality apparatus of claim 16, wherein some data transfers between multiple separate wearable augmented reality apparatuses do not happen through the internet." },
  { number: 19, text: "The wearable augmented reality apparatus of claim 1, wherein the perceived behavior and speed of the avatar is modified based at least partially on previous workout data from a user of the wearable augmented reality apparatus." },
  { number: 20, text: "The wearable augmented reality apparatus of claim 1, wherein the processor is configured to estimate the position of the wearable augmented reality apparatus based on at least two of the most recent GNSS points." },
];

/** Recommendation text per claim number (1–20) for Revision Suggestions. Cancelled claims use "Cancel claim"; others use recommended claim text. */
export type ClaimRecommendation = { recommendedClaim: string; explanation: string };

const LOREM = (n: number) =>
  [
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit.",
    "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Curabitur pretium tincidunt lacus.",
  ][n % 3];

const cancelledRecommendation: ClaimRecommendation = {
  recommendedClaim: "Cancel claim",
  explanation: `${LOREM(0)} ${LOREM(1)}`,
};

export const NOFA_CLAIM_RECOMMENDATIONS: Record<number, ClaimRecommendation> = {
  1: {
    recommendedClaim: `A wearable augmented reality apparatus comprising:
a processor operationally coupled to an inertial measurement unit (IMU) and a global navigation satellite system (GNSS) unit; and
a display system operationally coupled to the processor configured to display at least one virtual avatar;
the processor being configured to account for dilution of precision (DOP) of the GNSS unit and errors in estimates for speed in estimating a position for the wearable augmented reality apparatus, wherein the processor is in communication with a plurality of GNSS units.`,
    explanation: `${LOREM(0)} ${LOREM(1)} ${LOREM(2)}`,
  },
  2: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 1,
wherein the GNSS unit is physically included as part of the wearable augmented reality apparatus.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
  3: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 1,
wherein the GNSS unit is an external unit not physically embedded in the wearable augmented reality apparatus.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
  4: cancelledRecommendation,
  5: cancelledRecommendation,
  6: cancelledRecommendation,
  7: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 1,
wherein the processor is operationally coupled to a camera.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
  8: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 1,
wherein the processor is operationally coupled to an infrared sensor.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
  9: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 8,
wherein the infrared sensor is operationally coupled to a smart device.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
  10: cancelledRecommendation,
  11: cancelledRecommendation,
  12: cancelledRecommendation,
  13: cancelledRecommendation,
  14: cancelledRecommendation,
  15: cancelledRecommendation,
  16: cancelledRecommendation,
  17: cancelledRecommendation,
  18: cancelledRecommendation,
  19: cancelledRecommendation,
  20: {
    recommendedClaim: `The wearable augmented reality apparatus of claim 1,
wherein the processor is configured to estimate the position of the wearable augmented reality apparatus based on at least two of the most recent GNSS points.`,
    explanation: `${LOREM(0)} ${LOREM(1)}`,
  },
};

/** Default recommendation (Lorem Ipsum) for claims without an entry (e.g. newly generated claims 21+). */
export const DEFAULT_CLAIM_RECOMMENDATION: ClaimRecommendation = {
  recommendedClaim: `Lorem ipsum dolor sit amet, consectetur adipiscing elit.
Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.`,
  explanation: `${LOREM(0)} ${LOREM(1)} ${LOREM(2)}`,
};

/** Get recommendation for a claim number; falls back to DEFAULT_CLAIM_RECOMMENDATION for numbers not in the map (e.g. 21+). */
export function getClaimRecommendation(claimNumber: number): ClaimRecommendation {
  return NOFA_CLAIM_RECOMMENDATIONS[claimNumber] ?? DEFAULT_CLAIM_RECOMMENDATION;
}

/**
 * Office action outcome for Revision Suggestions pills (ACCEPTED vs REJECTED).
 * NOFA dummy: no claims were accepted — leave empty so every claim shows REJECTED.
 * Add claim numbers here to show green ACCEPTED pills for those claims.
 */
export const NOFA_CLAIM_ACCEPTED_NUMBERS = new Set<number>([]);

export function isClaimAcceptedInOfficeAction(claimNumber: number): boolean {
  return NOFA_CLAIM_ACCEPTED_NUMBERS.has(claimNumber);
}

/**
 * Revision Suggestions row pill: KEEP (green), MODIFY (yellow), CANCEL (red).
 * keepBecauseDependentModified: show KEEP with * — claim text stays as-is while a claim it depends on is being modified.
 */
export type RecommendationPillInfo = {
  kind: "keep" | "modify" | "cancel";
  /** When true, render KEEP with asterisk + tooltip (dependent claim(s) being amended). */
  keepBecauseDependentModified?: boolean;
};

const CANCEL_CLAIM_TEXT = "Cancel claim";

/** Claims whose recommendation is to cancel (red pill). */
const NOFA_PILL_CANCEL = new Set<number>([4, 5, 6, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);

/** Claims whose recommendation is a substantive modify (yellow pill). */
const NOFA_PILL_MODIFY = new Set<number>([1]);

/**
 * Claims to keep as-is (green) only because an ancestor is being modified — show KEEP* so it’s obvious while scrolling.
 * e.g. 2–3, 7–9, 20 depend on 1 (or chain); claim 1 is MODIFY so these stay wording-stable until readdressed.
 */
const NOFA_PILL_KEEP_QUALIFIED = new Set<number>([2, 3, 7, 8, 9, 20]);

export function getRecommendationPillInfo(claimNumber: number): RecommendationPillInfo {
  const rec = getClaimRecommendation(claimNumber);
  if (rec.recommendedClaim.trim() === CANCEL_CLAIM_TEXT || NOFA_PILL_CANCEL.has(claimNumber)) {
    return { kind: "cancel" };
  }
  if (NOFA_PILL_MODIFY.has(claimNumber)) {
    return { kind: "modify" };
  }
  if (NOFA_PILL_KEEP_QUALIFIED.has(claimNumber)) {
    return { kind: "keep", keepBecauseDependentModified: true };
  }
  // Fallback: non-cancel recommendations default to modify
  return { kind: "modify" };
}

/**
 * Claims the AI has marked as high-value (shown as a pill next to MODIFY/KEEP only — not for CANCEL).
 * Subset of claims with modify or keep recommendations for demo variety.
 */
export const NOFA_HIGH_VALUE_CLAIM_NUMBERS = new Set<number>([1, 7, 8, 20]);

/** True if this claim should show the "High Value" pill (only when recommendation is modify or keep). */
export function isClaimHighValueForRecommendation(claimNumber: number): boolean {
  if (!NOFA_HIGH_VALUE_CLAIM_NUMBERS.has(claimNumber)) return false;
  const pill = getRecommendationPillInfo(claimNumber);
  return pill.kind === "modify" || pill.kind === "keep";
}
