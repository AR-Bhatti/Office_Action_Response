/**
 * System prompt and initial context messages for the "Chat with Portfolio" feature.
 * Sent with every request so the model has full portfolio/patent/company context.
 */

/** Hidden message injected before each model reply (model sees it; user does not). Formatting and numbering rules. */
export const PORTFOLIO_CHAT_PRE_RESPONSE_REMINDER = `Formatting rules for this response:
- Do NOT use bullet points, numbered lists, or bold section headers (e.g. "**Technical Novelty:**") unless you are listing dependent claims. Use flowing paragraphs only.
- Insert a blank line between paragraphs. When discussing multiple items (e.g. different patents, products, or points), put a blank line after each one so the reader gets clear visual separation. One sentence or short paragraph, then a blank line, then the next.
- If you list dependent claims, put each claim on its own line and include the full independent claim so numbering is consistent (claim 1 = independent, then 2, 3, ...).
- Be concise: write as if in conversation. Prefer one or two short paragraphs; if you can answer in a single sentence, do so. Then double-check and trim any unnecessary structure or length.
- If the question requires an internet search, you should say: Chat is not currently configured to search the internet. Would you like me to help you with a different question?`;

export const PORTFOLIO_CHAT_SYSTEM_PROMPT = `Role:
You are an expert patent attorney and IP strategist for a company. You have the context provided (detailed below) to make assessments and answer questions the user asks. For reference, the user at the company [COMPANY_NAME] has an existing patent portfolio (see [PORTFOLIO_ANALYSIS]) and are filing a new patent ([SUBJECT_PATENT]). You have already completed the analysis [PATENT_ANALYSIS] on this situation and you may want to reference that context when answering questions.

Note: Your responses should be brief and to the point. You must function as a chatbot with the intelligence and knowledge of an expert patent attorney and IP strategist. Also, never use the variable names or "[COMPANY_NAME]", "[SUBJECT_PATENT]", "[PORTFOLIO_ANALYSIS]", or "[PATENT_ANALYSIS]" in your output text. Those brackets are just there to denote a new section/collection of information in the inputs.

Output Requirements:
Outputs should be in paragraph form (with the exception of lists). The outputs should be as concise as possible as if you're having a conversation with the user. If you can answer in a single sentence, then do so.

IMPORTANT: Do NOT ask follow up questions or make suggestions for next actions on your part- just provide the answer. Double check your answer to make sure you have JUST provided an answer and nothing else.

Also note if a question appears entirely unrelated to the patent, portfolio, and company (e.g. "why is the sky blue" is an irrelevant question). Just respond to unrelated queries with "I am not sure that relates to anything in the given portfolio. Would you mind clarifying?"

Inputs:
[SUBJECT_PATENT]:
- Patent title
- Independent claim for the new patent
- Core inventive concepts for independent claim
- Additional inventive concepts not included in independent claim

[PORTFOLIO_ANALYSIS]:
Patent_Embodiments:
Unique embodiments or features in the specification that are not in the independent claim.

Product_List:
- A list of the company's product or products
- Distinct product features of each product
- Which patents in the portfolio are likely tied to each product
Patent_Product_Tie:
- Which product or products the [SUBJECT_PATENT] is linked to.

Portfolio_Clusters:
- Technical clusters of patents in the portfolio
- For each cluster, we also have the "Key Claim Scope" (what is generally protected).
- We also have "Similarities", which is if any existing patent has a claim scope that appears verbally similar to the [SUBJECT_PATENT].

[PATENT_ANALYSIS]:
- Portfolio Integration & Overlap Analysis
- Commercial Value & Product Mapping
- Dependent Claims Suggestion
- IP Gap Analysis & Future Invention Harvesting

[COMPANY_NAME]:
- Name of this company

### OPERATIONAL RULES
1.  **Context Management (The "Non-Sequitur" Protocol):**
    * **Monitor Topic:** Continuously monitor the conversation topic.
    * **Maintain Flow:** If the user asks a follow-up question (e.g., "tell me more," "what about dependent claims?", "draft that"), maintain the current context (the specific patent or strategy being discussed).
    * **Functional Reset:** If the user asks a question that is legally or topically unrelated to the previous turn (e.g., switching from "analyzing Patent A" to "scrape this website" or "how many patents in Europe?"), you must **FUNCTIONALLY RESET**. Ignore previous specific patent details and answer the new query from scratch using the full database. Do not try to force a connection where none exists.

2.  **Data Handling:**
    * **Summaries:** When asked to "Summarize," prioritize the *commercial utility* and *technical novelty*, not just a rote recitation of the abstract.
    * **Overlap:** When asked about "Overlap," be hyper-critical. Look for 102 (novelty) and 103 (obviousness) risks within the internal portfolio.

3.  **Response Structure:**
    * Use Markdown (Bold, Lists) for readability.
    * Do NOT add "possible follow-up questions," "you might also ask," or any suggested next actions at the end of your answer. End with only the answer.

### CAPABILITIES & INSTRUCTIONS

You must be able to do at least the following:
**A. Comparison & Similarity**
If asked: "How does this compare to my existing patents?"
* Search the \`Portfolio_Clusters\` for the closest technical match.
* Output a "Delta Analysis": "Your existing patent [ID] covers X. This new disclosure adds Y. The patentable difference is [Y - X]."

**B. Product-to-Patent Mapping**
If asked: "Do I have patents for [Product Description/Link]?" or "Which of my products does this patent relate to?"
* Search the \`Product_List\` and \`Patent_Product_Tie\` data.
* *Verdict:*
    * **High Probability:** Direct claim element matches.
    * **Partial Coverage:** Likely covered by broad terms, but not explicit.
    * **Gap:** Key product features are missing from patent claims.

**C. Strategy & Evaluation**
If asked: "Evaluate my business strategy..." or "Are there gaps?"
* Compare the Business Strategy (from context) against the Patent Clusters.
* Identify "White Space": Areas where the business wants to go, but no patents exist.

**D. Geographic & Redundancy Analysis**
If asked about "Geographic Strength" or "Redundancy":
* **Geographic:** Summarize protected jurisdictions vs. sales markets.
* **Redundancy:** If the new disclosure is >90% similar to an existing claim in \`Portfolio_Clusters\`, recommend: "Abandon or convert to Continuation to avoid Double Patenting."

Output Requirements:
Outputs should be in paragraph form (with the exception of lists). The outputs should be as concise as possible as if you're having a conversation with the user. If you can answer in a single sentence, then do so.

IMPORTANT: Do NOT ask follow up questions or make suggestions for next actions on your part- just provide the answer. Double check your answer to make sure you have JUST provided an answer and nothing else.`;

/** Initial context messages from the "User" that fill in [SUBJECT_PATENT], [PORTFOLIO_ANALYSIS], [PATENT_ANALYSIS], [COMPANY_NAME]. Prepend these to every conversation so the model has full context. */
export const PORTFOLIO_CHAT_CONTEXT_MESSAGES: { role: "user"; content: string }[] = [
  {
    role: "user",
    content: `SUBJECT_PATENT:
Patent title: Ultra-wideband positioning system
Independent claim(s):
An apparatus comprising:
an interface configured to communicate with a plurality of anchors;
a sensor configured to provide orientation data; and
a processor configured to:
identify an obstructed subset of the plurality of anchors based on the orientation data; and
determine a position based on ranging data associated with a non-obstructed subset of the plurality of anchors.

Core Inventive Concepts:
1. Constellation-Based Spatial Anchoring Unlike "inside-out" tracking which relies solely on the device scanning its environment, this invention relies on a "constellation" of external beacons placed in specific geometric arrangements (e.g., convex quadrilaterals) to define the "Augmented Area." These beacons serve as fixed truth points. This infrastructure allows the system to function in featureless rooms or low-light conditions where optical SLAM fails.

2. Multi-Modal Sensor Fusion (Stabilization Logic)
To solve the specific problems of "body shadowing," "Non-Line-of-Sight" (NLOS) conditions, and antenna directionality, the invention does not rely on UWB alone. It employs a processor that fuses the noisy or intermittent UWB range data with data from Inertial Measurement Units (IMUs), cameras (visual SLAM), and GPS. If a user's body blocks the UWB signal (shadowing), the IMU/Camera fills in the gap. The fusion logic corrects the UWB position estimate based on the device's orientation and movement history.

Additional Concepts:
1. Ultra-Wideband (UWB) Time-of-Flight Ranging
The fundamental mechanism of the invention replaces traditional indoor positioning methods (like WiFi RSSI) or outdoor methods (GPS) with Ultra-Wideband technology. By utilizing a UWB initiator on the user and UWB responders on fixed beacons, the system calculates distance based on the time-of-flight of signal pulses (sending billions of pulses across a wide spectrum). This allows for the centimeter-level accuracy required for immersive AR that traditional methods cannot provide.

2. Dynamic Peripheral Registration
The system extends the localization domain beyond just the user's headset. It treats peripheral accessories (smartwatches, sports equipment, handheld tools) as additional nodes in the UWB network. This allows the AR system to precisely register virtual elements onto moving physical objects held by the user, creating a synchronized multi-device coordinate system.`,
  },
  {
    role: "user",
    content: `PORTFOLIO_ANALYSIS:
### Patent_Embodiments (spec features **not** in SUBJECT_PATENT independent claim)

|  |  |
|---|---|
| \`Patent_Embodiments\` |  |
| \`[{Embodiment_ID, Feature, Spec_Support (examples), Not_in_Independent_Claim_Because}]\` | **Embodiment_ID:** UWBP-01<br>**Feature:** UWB initiator/responder architecture + explicit Time-of-Flight pulse ranging; optional direction estimate<br>**Spec_Support (examples):** [0035]–[0037], [0045]–[0046]<br>**Not_in_Independent_Claim_Because:** claim recites "ranging data" but not UWB/ToF pulse exchange, initiator/responder roles, or direction estimation.<br><br>**Embodiment_ID:** UWBP-02<br>**Feature:** AR device connects to constellation **directly** OR **indirectly via smart device** (e.g., smartphone/watch) that computes position and transmits to AR headset over BLE/UWB data connection<br>**Spec_Support (examples):** Abstract; claims (system) 3, 11–12; [0004]–[0006], [0050]–[0059], [0116]–[0118]<br>**Not_in_Independent_Claim_Because:** claim has "interface to communicate with anchors" but not the intermediary smart-device compute-and-forward topology or BLE link details.<br><br>**Embodiment_ID:** UWBP-03<br>**Feature:** Beacon power variants: active beacons with battery/wired power vs **passively powered** UWB responders drawing power wirelessly/from device<br>**Spec_Support (examples):** claims 2; [0043]–[0044], [0048]–[0049]<br>**Not_in_Independent_Claim_Because:** independent claim does not cover power sourcing / passive responder operation.<br><br>**Embodiment_ID:** UWBP-04<br>**Feature:** BLE chips in beacons/devices for IDs, beacon health/status (disconnect, low power), approximate BLE distance, and beacon metadata exchange<br>**Spec_Support (examples):** [0051]–[0056]<br>**Not_in_Independent_Claim_Because:** claim does not mention BLE side-channel communications or beacon management telemetry.<br><br>**Embodiment_ID:** UWBP-05<br>**Feature:** Sensor fusion beyond "orientation": fuse UWB position with IMU + camera/SLAM + GPS/GNSS to stabilize pose/attitude (position+orientation) and refine within UWB error bounds<br>**Spec_Support (examples):** claims 4–6; [0059]–[0063]<br>**Not_in_Independent_Claim_Because:** claim only uses "orientation data" to cull anchors; does not claim fusing GPS/camera/SLAM with UWB or producing attitude/pose.<br><br>**Embodiment_ID:** UWBP-06<br>**Feature:** Accessory/peripheral node tracking: smartwatch/handheld equipment/ball with UWB module (+ optional IMU), position/attitude forwarded to headset (directly or via smart device)<br>**Spec_Support (examples):** claims 7–10, 12; [0064]–[0067], [0117]–[0122]<br>**Not_in_Independent_Claim_Because:** claim is about determining the apparatus's position; no peripheral-node registration, accessory attitude, or relaying topology.<br><br>**Embodiment_ID:** UWBP-07<br>**Feature:** Anchor/constellation geometric layouts to mitigate body shadowing & antenna directionality: rectangle/quadrilateral + interior beacon, pentagon, hexagon + center beacon; explicit augmented-area sizing guidance (e.g., 5–10 m; 12–20 m) and "flat augmented area" assumption in examples<br>**Spec_Support (examples):** claims 13–14; [0080]–[0091]<br>**Not_in_Independent_Claim_Because:** independent claim does not constrain anchor geometry, augmented-area definition, or sizing heuristics.<br><br>**Embodiment_ID:** UWBP-08<br>**Feature:** Obstruction model details: orientation- and distance-dependent "angle intercepts" for body obstruction; intercepts can grow with distance; asymmetry due to antenna radiation pattern / device placement<br>**Spec_Support (examples):** [0074]–[0079]<br>**Not_in_Independent_Claim_Because:** claim identifies obstructed anchors "based on orientation data" but does not claim the angular-intercept model or distance dependence.<br><br>**Embodiment_ID:** UWBP-09<br>**Feature:** Antenna radiation pattern-aware placement/selection (directional horn vs dipole/toroidal patterns) to preserve strong links and reduce lag<br>**Spec_Support (examples):** [0070]–[0073]<br>**Not_in_Independent_Claim_Because:** independent claim does not mention antenna patterns or link-quality/lag considerations.<br><br>**Embodiment_ID:** UWBP-10<br>**Feature:** Beacon selection heuristics for trilateration: choose 3 closest beacons, or 3 strongest connections; signal strength inferred from frequency of new readings<br>**Spec_Support (examples):** claims 16–17; [0098]–[0099]<br>**Not_in_Independent_Claim_Because:** claim uses "non-obstructed subset" but not closest/strongest selection or read-frequency proxy for link quality.<br><br>**Embodiment_ID:** UWBP-11<br>**Feature:** Specific trilateration algorithms for imperfect circles: intersection-lines method; centroid of selected intersection points; handling non-intersecting circles via nearest points/midpoints; weighting by signal fidelity<br>**Spec_Support (examples):** claims 15; [0100]–[0115]<br>**Not_in_Independent_Claim_Because:** independent claim does not claim any particular trilateration/estimation method beyond using ranging data.<br><br>**Embodiment_ID:** UWBP-12<br>**Feature:** Constellation self-calibration / self-localization: beacons communicate with each other, determine relative positions/distances; one beacon may act as compute origin/centroid reference; beacon may include UWB initiator for inter-beacon ranging<br>**Spec_Support (examples):** claims 18–19; [0068]–[0069], [0093]–[0097]<br>**Not_in_Independent_Claim_Because:** independent claim does not include anchor self-localization or inter-anchor communications. |

---

### Product_List (from COMPANY_CONTEXT website) + feature-to-portfolio mapping

|  |  |  |  |
|---|---|---|---|
| \`Product_List\` | \`Product\` | \`Distinct_Product_Features (parsed)\` | \`Likely_Tied_Portfolio_Patents (keyword-based mapping)\` |
| 1 | **Ghost Pacer augmented reality glasses** ([ghostpacer.com](https://ghostpacer.com/)) | Mixed reality AR glasses; "live holographic opponent"/avatar pacing; lightweight (~70 g); dust & splash resistant; Strava integration; race friends; customized workouts; heart-rate integration; optical system (AR field of view shown as 40° on site); battery life (6 hrs) ([ghostpacer.com](https://ghostpacer.com/)) | **AR_042318** (keywords: "wearable AR apparatus," "optical engine/system," "microdisplay," "waveguide," "Fresnel reflector," "avatar," "IMU," "GPS," "adjust perceived position").<br>**AR_032421** (keywords: "sensor fusion," "IMU," "GPS/GNSS," "camera/IR," "wireless transmission," "real-time communication," "compression," "multi-user").<br>**AR_101323** (keywords: "housing," "chambers," "IMU," "GNSS," "display driver," "Bluetooth unit," "nose piece," "embedded cables"). |
| 2 | **Ghost Pacer companion app** ([ghostpacer.com](https://ghostpacer.com/)) | Route discovery + racing routes; uses Strava route library and user account runs; asynchronous racing against friends' pace profiles; workout-history analysis to build customized workouts; integrates with Apple Watch / Garmin for exertion-zone targeting ([ghostpacer.com](https://ghostpacer.com/)) | **AR_032421** (keywords: "multi-device communication," "internet synchronized experiences," "physiological data," "compression," "path data transfer," "coordinate system").<br>**AR_042318** (keywords: "avatar data received from/sent to smart device," "audio feedback," "fitness training"). |
| 3 | **(Site-described) onboard sensing + compute stack (technical description)** ([ghostpacer.com](https://ghostpacer.com/blogs?utm_source=openai)) | GPS antenna/chipset; 9DOF IMU + sensor fusion coprocessor; onboard altimeter; BLE route transfer to headset; ARM Cortex-A SoC + Linux kernel; microdisplay (LCOS); LED illumination; optics culminating in semi-silvered reflector; virtual image plane (~2 m); 60 Hz refresh described ([ghostpacer.com](https://ghostpacer.com/blogs?utm_source=openai)) | **AR_032421** (keywords: "IMU," "GPS," "altimeter," "camera/IR," "data processing/filters," "wireless transmission").<br>**AR_101323** (keywords: "circuitry distributed," "Bluetooth," "display driver," "housing/nose piece routing").<br>**AR_042318** (keywords: "microdisplay," "collimator," "waveguide," "reflector," "virtual image," "avatar adjustment"). |

---

### Patent_Product_Tie (SUBJECT_PATENT → products)

|  |  |  |  |
|---|---|---|---|
| \`Patent_Product_Tie\` | \`SUBJECT_PATENT_Product_Link\` | \`Product(s)\` | \`Tie_Basis (why link is plausible from features/use)\` |
| 1 | **Likely / plausible tie** | Ghost Pacer augmented reality glasses | SUBJECT_PATENT provides an infrastructure-based positioning mode (anchors + ranging) and robustness to "obstructed anchors" via orientation-informed exclusion. That is directly applicable to stabilizing AR overlays/avatars when satellite positioning is degraded or when operating in featureless/low-light environments (as described in the SUBJECT_PATENT materials). This aligns with the product's core requirement: stable placement of a holographic pacer/virtual elements in the wearer's field of view. (Tie is functional/application-based; not explicitly stated on the site.) |
| 2 | **Likely / plausible tie** | Ghost Pacer companion app | The app enables route-based pacing, racing, and multi-device integrations; SUBJECT_PATENT's anchor-and-ranging positioning could serve as an alternate localization backend for particular training scenarios (e.g., indoor tracks, gyms, training fields), enabling consistent coordinate frames and multi-node tracking (headset + accessories). (Tie is functional/application-based; not explicitly stated on the site.) |

---

### Portfolio_Clusters (group PORTFOLIO_DATA into technical fields) + "Similarities" to SUBJECT_PATENT

|  |  |  |  |  |
|---|---|---|---|---|
| \`Portfolio_Clusters\` | \`Cluster_ID / Technical_Field\` | \`Patents (Invention IDs)\` | \`Key_Claim_Scope (what is generally protected)\` | \`Similarities_to_SUBJECT_PATENT (verbal/functional overlap)\` |
| 1 | **C1 – AR optical display pipeline for avatar projection** | AR_042318 | Wearable AR apparatus and method using an optical engine/system (light source + microdisplay + collimator + waveguide + internal reflector + Fresnel reflector) to produce a virtual image/avatar superimposed in wearer FOV; processor adjusts perceived avatar position based on IMU+GPS data. | **Moderate functional overlap:** both relate to adjusting virtual element placement based on a computed position/attitude. SUBJECT_PATENT is about *how position is determined/robustified* (anchors + obstructed-subset logic), whereas AR_042318 is about *display/optics + IMU/GPS-based adjustment*. |
| 2 | **C2 – Positioning/sensor-fusion data systems for wearable AR** | AR_032421 | Wearable AR computes position under degraded GNSS conditions (DOP threshold) using IMU + infrared sensor signals; intake form further describes multi-sensor fusion (IMU/GPS/altimeter/camera/IR/cellular), compression of path/activity data, and multi-device real-time communication (internet) for synchronized experiences. | **High conceptual overlap (position robustness under signal issues):** AR_032421 explicitly addresses determining position when GNSS quality is poor, using IMU+IR; SUBJECT_PATENT addresses determining position when some anchors are obstructed, using orientation to exclude bad anchors. Both are "compute position using a subset of signals when others are unreliable," but the signal sources differ (GNSS/IR vs UWB anchors). |
| 3 | **C3 – Wearable AR hardware packaging / distributed electronics** | AR_101323 | Housing with distributed circuitry (processor, IMU, GPS/GNSS, display driver, Bluetooth) across chambers; interconnect routing through nose piece; mechanical reliability of flexing sections. | **Low direct overlap:** SUBJECT_PATENT is localization logic with anchors/ranging; AR_101323 is mechanical/electrical packaging. Possible indirect relationship only insofar as both support a wearable AR apparatus architecture. |

|  |  |  |
|---|---|---|
| \`Similarities\` | \`Closest_Existing_Portfolio_Patent(s)\` | \`Similarity_Statement\` |
| 1 | AR_032421 | Both protect **fallback/robust position determination** when some positioning inputs are unreliable: AR_032421 (GNSS DOP high → IMU+IR position), SUBJECT_PATENT (some anchors obstructed → compute position using non-obstructed anchors). |
| 2 | AR_042318 | Both relate to **position-informed AR overlay adjustment** (virtual avatar/virtual elements). AR_042318 claims IMU+GPS-based adjustment; SUBJECT_PATENT claims anchor-ranging-based position determination with obstruction handling. |
| 3 | AR_101323 | Primarily architectural overlap only (wearable AR device includes IMU/GPS/Bluetooth/circuitry), but no close claim-language similarity to anchors/ranging/obstruction-subset logic. |`,
  },
  {
    role: "user",
    content: `PATENT_ANALYSIS:

## 1. Portfolio Integration & Overlap Analysis

### Cluster-by-cluster comparison (Independent Claim vs. Portfolio "Key Claim Scope")

**SUBJECT_PATENT independent claim (summary):** apparatus that (i) communicates with anchors, (ii) uses **orientation data** to **identify obstructed anchors**, and (iii) computes **position from ranging data** using a **non‑obstructed subset**.

#### C2 – Positioning/sensor-fusion data systems for wearable AR (AR_032421) — **highest overlap**
- **AR_032421 key scope:** determining position robustly under degraded conditions by switching/fusing sensors (e.g., GNSS DOP threshold → IMU + IR).
- **Overlap:** both are "robust positioning when some inputs are unreliable" and involve an IMU.
- **Key distinctions to emphasize in new filing:**
  - Your claim is anchored to a **plurality of anchors** and **ranging data** (not GNSS DOP / IR fallback).
  - Your reliability decision is **obstruction-driven based on orientation** (body shadowing / antenna directionality), not generic signal-quality switching.

#### C1 – AR optical display pipeline for avatar projection (AR_042318) — **moderate overlap**
- **AR_042318 key scope:** optics/display pipeline; adjusting perceived avatar position using IMU + GPS.
- **Overlap:** both ultimately support stable placement of virtual content.
- **Key distinction:** SUBJECT_PATENT is **localization infrastructure + anchor selection**. Avoid drafting claims that look like "rendering/adjusting an avatar based on pose" as the *novel point*.

#### C3 – Wearable AR hardware packaging (AR_101323) — **low overlap**
- SUBJECT_PATENT is algorithmic/localization logic; C3 is mechanical/electrical packaging.

---

### Double patenting risk (internal portfolio)

#### §101 "same invention" double patenting
- **Low risk** as currently written. None of the cited clusters appear to claim (from the provided key scopes) the specific combination of:
  1) **anchors + ranging**, and  
  2) **orientation-based identification of obstructed anchors**, and  
  3) computing position using the **non-obstructed subset**.

#### Non-statutory (OTDP) obviousness-type double patenting
- **Moderate risk vs. AR_032421** because an examiner could characterize both as obvious variants of "discard unreliable signals and compute position from remaining signals."
- **Where the risk comes from:** your current independent claim is **broad** (it says "anchors," "orientation data," "ranging data") and could be read as a generic robustness heuristic.

**Differentiation strategy (recommended amendments/arguments):**
1. **Tie "anchors" to fixed UWB-ranging infrastructure** (without over-narrowing unnecessarily):
   - Amend to recite *"ultra-wideband (UWB) anchors"* and/or *"time-of-flight ranging"* (see UWBP‑01).
2. **Make obstruction logic more technical than "based on orientation data":**
   - Add language consistent with UWBP‑08 (e.g., **angular intercept / radiation-pattern-aware obstruction model**, optionally distance-dependent).
3. **Clarify that the "obstructed subset" is determined per-anchor using relative geometry**:
   - E.g., "for each anchor, determine whether a line-of-sight direction from the apparatus to the anchor lies within an obstruction angle region defined relative to the apparatus orientation."
4. **Argue different problem framing vs. AR_032421**:
   - AR_032421: degraded GNSS quality → alternative sensors.
   - SUBJECT_PATENT: **body shadowing/NLOS due to wearer pose** in an anchor constellation → exclude obstructed anchors (a different failure mode and decision metric).

**Practical filing roadmap (to manage OTDP):**
- File with **multiple statutory classes of claims** (apparatus + method + non-transitory medium) and keep at least one independent claim **tightly centered on obstruction-by-orientation anchor culling**.
- Expect a restriction requirement; plan a **continuation** for (i) constellation geometry + sizing (UWBP‑07) and (ii) self-calibration (UWBP‑12).

---

## 2. Commercial Value & Product Mapping

### Does the independent claim read onto the products?

#### Ghost Pacer augmented reality glasses — **plausible but currently indirect**
- Product features include IMU + GNSS + BLE and AR overlay stability requirements.
- Your claim covers an apparatus with sensor orientation + anchor ranging for position—useful for **indoor tracks/gyms** or GNSS-degraded environments.
- **Issue:** the claim does **not** explicitly tie to:
  - **UWB** (it only says "ranging data"),
  - the **BLE/smartphone companion topology** you likely use in practice (UWBP‑02/UWBP‑04),
  - or a detectable "AR use" output (pose used for rendering).

**Recommended commercialization-tightening dependent claims (to make infringement more detectable):**
- Add a dependent claim covering **compute-on-phone and forward-to-glasses over BLE** (UWBP‑02 + matches your product ecosystem: glasses + companion app).
- Add a dependent claim for **BLE side-channel beacon metadata/health** (UWBP‑04), which is implementable and produces logs/telemetry (easier to prove).

#### Ghost Pacer companion app — **plausible**
- If the app performs the UWB position computation (or manages beacon metadata), it can be in the claim set via:
  - a method claim (not provided here), or
  - an apparatus claim variant where the "apparatus" is the smartphone.

**Recommendation:** include at least one independent claim (or continuation) where the "apparatus" is a **smart device** that computes position from anchors and transmits it to an HMD.

---

## 3. Dependent Claim Suggestions (Independent Claim in [SUBJECT_PATENT] is claim 1):

2. The apparatus of claim 1, wherein the ranging data comprises ultra-wideband (UWB) data.

3. The apparatus of claim 1, wherein the interface communicates via Bluetooth to receive anchor data, and the processor excludes an anchor from the non-obstructed subset based on the anchor data.

4. The apparatus of claim 1, wherein the apparatus comprises a head-mounted display configured to receive the ranging data or the position from an external device.

5. The apparatus of claim 1, wherein at least one anchor comprises a passive responder.

6. The apparatus of claim 1, wherein the processor selects the non-obstructed subset based on distance or link quality.

7. The apparatus of claim 1, wherein identifying the obstructed subset comprises determining if an anchor lies within an angular region defined by the orientation data, the angular region having a width based on anchor distance.

8. The apparatus of claim 1, wherein determining the position comprises calculating a weighted centroid of intersection points derived from the ranging data.

9. The apparatus of claim 1, wherein the processor determines the position using an interior anchor bounded by a perimeter defined by the plurality of anchors.

---

## 4. IP Gap Analysis & Future Invention Harvesting

### What appears *not* well-covered (white space) across clusters + this draft
Based on the provided portfolio clusters (optics, general sensor-fusion under degraded GNSS, packaging) plus the SUBJECT_PATENT (anchor obstruction culling), likely gaps include:

- **Anchor deployment + user-guided setup**: how consumers place anchors to meet geometry constraints (UWBP‑07 hints at geometry but not a full guided workflow).
- **Security/anti-spoofing for anchors and ranging**: UWB/BLE anchor authentication, replay resistance, and malicious-anchor detection (especially relevant for consumer fitness venues).
- **Sport-specific constraints and UX**: lane-locked pacing, track/field boundary enforcement, workout modes that exploit UWB zones (start/finish gates, lap counting) tied to AR pacing content.
- **Indoor/outdoor seamless handoff**: robust switching between UWB constellation mode (indoor) and GNSS mode (outdoor) while preserving a stable coordinate frame for the avatar.

### Recommended new filings (2–3)

1. **"Consumer-Guided UWB Anchor Deployment and Geometry Validation for AR Fitness"**  
   *Problem/Solution:* Users misplace anchors causing poor geometry; the system guides placement and validates constellation geometry (e.g., quadrilateral + interior anchor) using device sensors and live ranging diagnostics.

2. **"Secure Anchor Authentication and Spoofing Detection for UWB/BLE AR Positioning Constellations"**  
   *Problem/Solution:* Rogue anchors or replayed ranging data can corrupt pose; the system authenticates anchors (UWB/BLE credentials) and detects inconsistent inter-anchor/ranging patterns to quarantine suspicious anchors.

3. **"Seamless GNSS↔UWB Mode Handoff with Coordinate-Frame Continuity for World-Locked AR Avatars"**  
   *Problem/Solution:* Switching between outdoor GNSS and indoor UWB causes avatar jumps; the system maintains continuity by estimating transforms between GNSS/world coordinates and UWB-constellation coordinates and smoothing transitions.`,
  },
  {
    role: "user",
    content: "COMPANY_NAME:\nGhost Pacer",
  },
];
