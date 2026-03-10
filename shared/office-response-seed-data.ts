/**
 * Seed data for one Office Action Response project.
 * Used by server/seed.ts so the same project and data appear when deploying (e.g. Replit) with an empty DB.
 * Keep in sync with client/src/data/office-action-dummy-claims.ts and the dummy summary in office-action-response-summary.tsx.
 */
import type { OfficeResponseClaimAsFiled, OfficeResponsePriorArtItem } from "./schema";

export const OFFICE_RESPONSE_SEED_PROJECT_NAME = "Office Action Response";

export const OFFICE_RESPONSE_SEED_PRIOR_ART: OfficeResponsePriorArtItem[] = [
  { is_patent: true, patent_number: "US-20180082482-A1", reference_link: "https://patents.google.com/patent/US20180082482A1/en", reference_title: "Motta et al.", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference describes head-mounted display systems with infrared sensors for user tracking. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. It may be combined with other references for rejections of dependent claims." },
  { is_patent: true, patent_number: "US-20190026936-A1", reference_link: "https://patents.google.com/patent/US20190026936A1/en", reference_title: "Gorur Sheshagiri et al. (GS)", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. This patent teaches wearable augmented reality apparatus comprising a processor, IMU, GNSS unit, and display for virtual avatars. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris. Used as the primary reference for multiple claim rejections." },
  { is_patent: true, patent_number: "US-20190353800-A1", reference_link: "https://patents.google.com/patent/US20190353800A1/en", reference_title: "Nirula et al.", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference discloses GNSS environmental parameters including dilution of precision (DOP) and their effect on positional accuracy. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Often cited in combination with GS to teach accounting for DOP in position estimation." },
  { is_patent: true, patent_number: "US-20200404128-A1", reference_link: "https://patents.google.com/patent/US20200404128A1/en", reference_title: "Yerli; Cevat", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt. This reference relates to streaming or network-based delivery of media or interactive content. Ut labore et dolore magna aliqua ut enim ad minim veniam. Listed on the Notice of References Cited but not applied in the rejection rationale." },
  { is_patent: true, patent_number: "US-20210201588-A1", reference_link: "https://patents.google.com/patent/US20210201588A1/en", reference_title: "Yerli; Cevat", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. The reference covers platform or marketplace features for digital content or applications. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Listed on the Notice of References Cited but not relied upon in this action." },
  { is_patent: false, patent_number: null, reference_link: "https://ieeexplore.ieee.org/document/7964315", reference_title: "Dorn et al., \"Inertially-Aided RTK Based on Tightly-Coupled Integration Using Low-Cost GNSS Receivers\"", reference_summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. The paper discusses tightly-coupled integration of inertial navigation with GNSS for improved accuracy using low-cost receivers. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Listed on the Notice of References Cited; not cited in the rejection rationale." },
];

export const OFFICE_RESPONSE_SEED_CLAIMS_AS_FILED: OfficeResponseClaimAsFiled[] = [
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

export const OFFICE_RESPONSE_SEED_SUMMARY = `Overview:

This is a non-final Office Action. No claims were accepted; all claims 1–20 are pending and rejected.

- [Claims 1–3](#claims-1-2-3), [7](#claims-7), and [20](#claims-20) — rejected under 35 U.S.C. § 103 as unpatentable over [Gorur Sheshagiri et al. (GS)](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula et al.](https://patents.google.com/patent/US20190353800A1/en).
- [Claims 8–9](#claims-8-9) — rejected under § 103 as unpatentable over [GS](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula](https://patents.google.com/patent/US20190353800A1/en), as applied to claim 1, in further view of [Motta et al.](https://patents.google.com/patent/US20180082482A1/en).
- [Claims 4–6](#claims-4-5-6) and [10–19](#claims-10-11-12-13-14-15-16-17-18-19) — rejected under 35 U.S.C. § 112(b) as indefinite (examiner requests clarification of claim language).

---

**Claims Rejected:** 1–3, 7, and 20

**What these claims cover:**

These claims are directed to a wearable augmented reality apparatus and specific implementations. They include:

- An apparatus with a processor coupled to an IMU and a GNSS unit, and a display system configured to display at least one virtual avatar
- The processor configured to account for dilution of precision (DOP) of the GNSS unit when estimating position
- Variants: GNSS unit physically part of the apparatus (claim 2); GNSS as an external unit (claim 3); processor coupled to a camera (claim 7); position estimated from at least two of the most recent GNSS points (claim 20)

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 103 as unpatentable over [Gorur Sheshagiri et al. (GS)](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula et al.](https://patents.google.com/patent/US20190353800A1/en). The examiner argues that:

- GS teaches a wearable AR apparatus with a processor operationally coupled to an IMU and a GNSS unit, and a display system for at least one virtual avatar (e.g. paragraphs 18, 20, 36, 55, 63, 85, 110)
- GS does not teach the processor accounting for DOP of the GNSS unit in estimating position
- Nirula teaches GNSS environmental parameters including dilution of precision (DOP) and its effect on positional measurement precision (paragraph 69), and user equipment with processor and memory (paragraph 24)
- It would have been obvious to combine GS with Nirula to improve positioning precision and user experience

---

**Claims Rejected:** 8–9

**What these claims cover:**

These claims depend from claim 1 and add:

- The processor operationally coupled to an infrared sensor (claim 8)
- The infrared sensor operationally coupled to a smart device (claim 9)

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 103 as unpatentable over [GS](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula](https://patents.google.com/patent/US20190353800A1/en), as applied to claim 1, in further view of [Motta et al.](https://patents.google.com/patent/US20180082482A1/en). The examiner argues that:

- GS in view of Nirula teach the apparatus of claim 1 but do not explicitly teach the processor coupled to an infrared sensor
- Motta teaches a head-mounted display operationally coupled to an infrared sensor (e.g. paragraphs 16 and 27)
- It would have been obvious to incorporate such sensors into GS's system to improve functionality

---

**Claims Rejected:** 4–6 and 10–19

**What these claims cover:**

These claims add limitations such as: speed estimation based on variance of IMU data (4–5); processor coupled to multiple GNSS units (6); incremental accounting for errors between GNSS updates (10); path data compression (11); visual data to prevent cumulative position error (12); avatar behavior/position modified by heart rate, internet data, power/exertion, speed of another apparatus, workout data (13–16, 19); cloud-managed data transfers and non-internet transfers (17–18).

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 112(b) as indefinite. The examiner requests clarification of, among other things:

- Claim 4: which speed is referenced (e.g. user or apparatus) and how speed is estimated from variance of IMU data
- Claim 5: what is meant by "polynomial combination of measures of variance" and how it estimates speed
- Claim 6: what "operationally coupled to multiple GNSS units" means (multiple devices, network of satellites, or multiple units in one device)
- Claim 10: how "incrementally accounted for in between GNSS updates" fits with claim 1 and what that phrase means
- Claim 11: what data is compressed (path, position, time?) and when compression occurs; claim 11 is also objected to for informality ("the a path" → "the path")
- Claim 12: how visual data from the camera is used to prevent cumulative position error when GNSS readings are received
- Claims 13–16, 19: what "perceived behavior," "perceived position," and "perceived speed" of the avatar mean and how they are modified by the cited inputs
- Claim 14: how "perceived behavior and position" differs from "behavior and position"
- Claim 18: what "some data transfers … do not happen through the internet" means (e.g. Bluetooth, local wireless)`;
