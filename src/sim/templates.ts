// Contract templates as data (spec: docs/specs/contract-variety.md). Each is
// one kind of real station work: who would ask for it, what it can demand (as
// ranges over the contract holds and goals), how long it runs, its titles and
// several shapes of brief with blanks, and how its reward scales with
// difficulty. The generator fills one in for the station as it is.
import type { ContractWork, EquipmentTypeId, Hold, ModuleTypeId, OrbitType, SponsorTier } from "./content";

/** Who asks: a fictional organisation of this kind. Companies are named for their trade. */
export type SponsorKind = "agency" | "company" | "university" | "contractor";

/** What a template can demand. Numbers are sized from the station when it's filled in. */
export type Demand =
  /** At least this many crew aboard throughout. */
  | { kind: "crew" }
  /** At least this many lab racks working throughout. */
  | { kind: "racks" }
  /** Every module below a temperature throughout. */
  | { kind: "coolerThan" }
  /** This much data sent to Earth within the contract. */
  | { kind: "downlinked" }
  /** A research experiment: rack-hours, a temperature band (narrower is harder), results to send. */
  | { kind: "experiment"; rackHours: [number, number]; bandWidth: [number, number]; dataGB: [number, number] }
  /** This external equipment fitted on hardpoints and working: what it has, and one or two more if it has free hardpoints. */
  | { kind: "fitted"; equipment: EquipmentTypeId }
  /** One of these modules kept online: one the station has, if it has any. */
  | { kind: "online"; modules: ModuleTypeId[] }
  /** Docking ports kept free for a visiting vehicle: one, or two if it has them. */
  | { kind: "portsFree" }
  /** One of these modules kept below a temperature: one the station has, if it has any. */
  | { kind: "moduleCooler"; modules: ModuleTypeId[] }
  /** A Host contract's payload, kept powered, and maybe kept cool and linked to an antenna, for its stay (#147). */
  | { kind: "payload"; cooler: boolean; linked: boolean; demanding?: true }
  /** A Host contract's visitors: as many as spare beds allow, or a step more; half the time with one of these wishes. */
  | { kind: "visitors"; wishes: Hold[]; /** Tourism (#257, R33): 4 to 8 tourists, who dock at a Spaceport. */ tourists?: true }
  /** Antenna downlink kept spare (#245): one antenna's worth, or two. */
  | { kind: "spareDownlink" };

/**
 * A complication a template's contracts can carry: when it comes (a share of
 * the way through), what it changes, how much more it pays (a share of the
 * reward), and its notice, with blanks: {orbits}, {crew}, {racks}, {celsius},
 * {gb}, {hours}. A tighter demand raises the contract's first hold.
 */
export type ComplicationTemplate =
  | { kind: "extension"; at: [number, number]; orbits: [number, number]; payShare: number; texts: string[] }
  | { kind: "tighter"; at: [number, number]; payShare: number; texts: string[] }
  | { kind: "addon"; at: [number, number]; payShare: number; texts: string[] };

export interface ContractTemplate {
  id: string;
  kind: "commercial" | "research";
  /** Its kind of work. A Build template's demands are targets, sized a step beyond what the station meets. */
  work: ContractWork;
  /** Offered only from this chapter on. */
  fromChapter: number;
  sponsor: SponsorKind;
  /** A company's trade, which names it (e.g. "Optics": "Corvid Optics"). */
  trade?: string;
  demands: Demand[];
  /** Length in orbits, chosen in this range. */
  orbits: [number, number];
  titles: string[];
  /**
   * One-sentence briefs with blanks: {crew}, {racks}, {celsius}, {gb},
   * {orbits}, {hours}, {min}, {max}, {count} and {equipment} (e.g. "2" and
   * "antennas"), {module} (e.g. "lab"), {ports} (e.g. "1 docking port") and
   * {visitors} (e.g. "3 visitors").
   * At least three shapes per template.
   */
  briefs: string[];
  /** $M: a base, plus this per point of difficulty and per orbit of length. */
  reward: { base: number; perDifficulty: number; perOrbit: number; publicInterest: number };
  /** The penalty, as a share of the reward. */
  penaltyShare: number;
  /** What can change partway through; one is picked for about a third of its contracts. */
  complications: ComplicationTemplate[];
  /** A Retainer (#149): no end date, paid each orbit; its `orbits` size the pay per orbit. */
  retainer?: true;
  /** Controversial work (#150): offered from chapter 3 at a share rising with public interest, by a contractor. */
  controversial?: true;
  /** Drawn only in this orbit type (#245): a Relay contract, in geostationary. Absent is any. */
  orbit?: OrbitType;
  /** Tourism (#257, R33): drawn only in Free play while a Spaceport is joined. */
  tourism?: true;
}

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  {
    id: "crew-health",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Biomedical",
    demands: [{ kind: "crew" }],
    orbits: [5, 12],
    titles: ["Sleep study", "Bone density study", "Crew health survey"],
    briefs: [
      "Keep {crew} crew aboard for {orbits} orbits while wearables track how they sleep.",
      "Keep {crew} crew aboard for {orbits} orbits so their bone density can be measured.",
      "Host {crew} crew for {orbits} orbits for a study of health in long spaceflight.",
    ],
    reward: { base: 3, perDifficulty: 4, perOrbit: 0.3, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [
      { kind: "extension", at: [0.4, 0.6], orbits: [3, 5], payShare: 0.5, texts: ["The study is going well: keep the crew aboard {orbits} orbits longer, for more pay."] },
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.6, texts: ["The sponsor wants a bigger sample: {crew} crew aboard from now on, for more pay."] },
    ],
  },
  // Controversial work (#150): defence and surveillance, straight-faced.
  {
    id: "targeting-sensor",
    kind: "commercial",
    work: "service",
    fromChapter: 3,
    sponsor: "contractor",
    controversial: true,
    demands: [{ kind: "coolerThan" }, { kind: "crew" }],
    orbits: [5, 8],
    titles: ["Targeting sensor trial", "Missile-warning sensor test", "Tracking sensor qualification"],
    briefs: [
      "Keep every module below {celsius} °C and {crew} crew aboard for {orbits} orbits while we test a targeting sensor.",
      "Our weapons-tracking sensor needs {orbits} orbits in orbit: every module under {celsius} °C, {crew} crew aboard.",
      "A military sensor trial: {orbits} orbits with {crew} crew aboard and every module below {celsius} °C.",
    ],
    reward: { base: 6, perDifficulty: 4, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.4,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.5, texts: ["The trial is extended by {orbits} orbits, for more pay."] }],
  },
  {
    id: "surveillance-imaging",
    kind: "commercial",
    work: "service",
    fromChapter: 3,
    sponsor: "contractor",
    controversial: true,
    demands: [{ kind: "crew" }, { kind: "downlinked" }],
    orbits: [5, 9],
    titles: ["Surveillance imaging", "Border watch imaging", "Persistent surveillance"],
    briefs: [
      "Image the regions we name for {orbits} orbits and send us {gb} GB, with {crew} crew aboard to run the cameras.",
      "Watch a border for {orbits} orbits: {crew} crew aboard, and {gb} GB of high-resolution images sent to us.",
      "Persistent surveillance of chosen sites: {gb} GB of imagery in {orbits} orbits, with {crew} crew aboard.",
    ],
    reward: { base: 6, perDifficulty: 4, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.4,
    complications: [{ kind: "addon", at: [0.3, 0.5], payShare: 0.5, texts: ["More sites are added: send {gb} GB more before the end, for more pay."] }],
  },
  {
    id: "signals-collection",
    kind: "commercial",
    work: "service",
    fromChapter: 3,
    sponsor: "contractor",
    controversial: true,
    demands: [{ kind: "fitted", equipment: "antenna" }],
    orbits: [5, 8],
    titles: ["Signals collection", "Communications intercept", "Listening post"],
    briefs: [
      "Keep {count} {equipment} fitted and working for {orbits} orbits to collect communications for us.",
      "Intercept radio traffic for {orbits} orbits with {count} {equipment} fitted and working; the data is ours alone.",
      "Act as a listening post for {orbits} orbits: {count} {equipment} fitted and working throughout.",
    ],
    reward: { base: 6, perDifficulty: 4, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.4,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.5, texts: ["Collection continues {orbits} orbits longer, for more pay."] }],
  },
  // Retainers (#149): steady pay for keeping something running, with no end date.
  {
    id: "crew-retainer",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "agency",
    demands: [{ kind: "crew" }],
    orbits: [6, 6],
    retainer: true,
    titles: ["Crew readiness retainer", "Standing crew agreement", "Occupancy retainer"],
    briefs: [
      "Keep {crew} crew aboard, orbit after orbit, and we'll pay you every orbit they're there.",
      "A standing deal: {crew} crew aboard at all times, paid each orbit it holds.",
      "We want a crewed station on call: {crew} crew aboard, paid by the orbit.",
    ],
    reward: { base: 2, perDifficulty: 2, perOrbit: 0.6, publicInterest: 0 },
    penaltyShare: 0.5,
    complications: [],
  },
  {
    id: "cold-retainer",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Cryogenics",
    demands: [{ kind: "coolerThan" }],
    orbits: [6, 6],
    retainer: true,
    titles: ["Cold storage retainer", "Freezer space agreement", "Chilled hold retainer"],
    briefs: [
      "Keep every module below {celsius} °C for us, paid every orbit it holds.",
      "Rent us a cold station: below {celsius} °C everywhere, paid by the orbit.",
      "Our samples need it cold: every module under {celsius} °C, paid each orbit.",
    ],
    reward: { base: 2, perDifficulty: 2, perOrbit: 0.6, publicInterest: 0 },
    penaltyShare: 0.5,
    complications: [],
  },
  {
    id: "optics-coating",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Optics",
    demands: [{ kind: "coolerThan" }],
    orbits: [4, 10],
    titles: ["Thermal soak", "Mirror coating cure", "Lens stability run"],
    briefs: [
      "Keep every module below {celsius} °C for {orbits} orbits: mirror coatings cure badly in heat.",
      "Hold the whole station under {celsius} °C for {orbits} orbits while lens samples settle.",
      "No module above {celsius} °C for {orbits} orbits, so optical coatings cure evenly.",
    ],
    reward: { base: 3, perDifficulty: 5, perOrbit: 0.4, publicInterest: 0 },
    penaltyShare: 0.35,
    complications: [
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.6, texts: ["A finer coating needs it cooler: every module below {celsius} °C from now on, for more pay."] },
      { kind: "extension", at: [0.4, 0.6], orbits: [2, 4], payShare: 0.5, texts: ["A second batch of mirrors: hold the cold {orbits} orbits longer, for more pay."] },
    ],
  },
  {
    id: "ground-relay",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Telecom",
    demands: [{ kind: "downlinked" }],
    orbits: [10, 20],
    titles: ["Relay test", "Ground station trial", "Downlink benchmark"],
    briefs: [
      "Send {gb} GB to Earth within {orbits} orbits to prove a new ground relay.",
      "Downlink {gb} GB in {orbits} orbits to benchmark a new receiving dish.",
      "Prove a ground station by sending it {gb} GB within {orbits} orbits.",
    ],
    reward: { base: 8, perDifficulty: 6, perOrbit: 0.6, publicInterest: 0 },
    penaltyShare: 0.25,
    complications: [
      { kind: "addon", at: [0.3, 0.5], payShare: 0.5, texts: ["Urgent: a second dish wants testing too. Send {gb} GB more before the end, for more pay."] },
      { kind: "extension", at: [0.4, 0.6], orbits: [3, 5], payShare: 0.3, texts: ["The relay needs a longer soak: {orbits} orbits more to send it all, for a little more pay."] },
    ],
  },
  {
    id: "alloy-furnace",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Materials",
    demands: [{ kind: "racks" }],
    orbits: [4, 8],
    titles: ["Furnace time", "Alloy furnace run", "Crystal growth run"],
    briefs: [
      "Keep {racks} lab racks working for {orbits} orbits for an alloy furnace run.",
      "Run {racks} lab racks for {orbits} orbits to grow semiconductor crystals.",
      "Give a furnace payload {racks} working lab racks for {orbits} orbits.",
    ],
    reward: { base: 10, perDifficulty: 6, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.25,
    complications: [
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.6, texts: ["A second alloy is ready to fly: {racks} racks working from now on, for more pay."] },
      { kind: "extension", at: [0.4, 0.6], orbits: [2, 4], payShare: 0.5, texts: ["The crystals are growing well: keep the furnace running {orbits} orbits longer, for more pay."] },
    ],
  },
  {
    id: "earth-imaging",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "agency",
    demands: [{ kind: "crew" }, { kind: "downlinked" }],
    orbits: [10, 18],
    titles: ["Earth imaging campaign", "Crop survey", "Flood mapping"],
    briefs: [
      "With {crew} crew to steer the camera, send {gb} GB of Earth images within {orbits} orbits.",
      "Keep {crew} crew aboard and downlink {gb} GB of crop images in {orbits} orbits.",
      "Map flood plains: {crew} crew aboard and {gb} GB sent to Earth within {orbits} orbits.",
    ],
    reward: { base: 10, perDifficulty: 6, perOrbit: 0.6, publicInterest: 1 },
    penaltyShare: 0.25,
    complications: [
      { kind: "addon", at: [0.3, 0.5], payShare: 0.5, texts: ["Urgent: a storm is coming ashore. Send {gb} GB more images before the end, for more pay."] },
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The survey widens: {crew} crew aboard from now on to steer the camera, for more pay."] },
    ],
  },
  {
    id: "detector-calibration",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Instruments",
    demands: [{ kind: "racks" }, { kind: "coolerThan" }],
    orbits: [4, 8],
    titles: ["Detector calibration", "Sensor burn-in", "Cold test"],
    briefs: [
      "Keep {racks} lab racks working and every module below {celsius} °C for {orbits} orbits.",
      "Calibrate detectors: {racks} racks running and the station under {celsius} °C for {orbits} orbits.",
      "Burn in new sensors on {racks} working racks, with no module above {celsius} °C, for {orbits} orbits.",
    ],
    reward: { base: 12, perDifficulty: 6, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.6, texts: ["More detectors arrived: {racks} racks working from now on, for more pay."] },
      { kind: "addon", at: [0.3, 0.5], payShare: 0.5, texts: ["Urgent: the team wants the calibration data now. Send {gb} GB before the end, for more pay."] },
    ],
  },
  {
    id: "protein-crystals",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "agency",
    demands: [{ kind: "experiment", rackHours: [4, 8], bandWidth: [3, 5], dataGB: [2, 3] }],
    orbits: [18, 24],
    titles: ["Protein crystals", "Enzyme crystals", "Drug crystal growth"],
    briefs: [
      "Grow protein crystals for a new drug: {hours} rack-hours held between {min} and {max} °C.",
      "Crystallise enzymes in {hours} rack-hours, with the lab steady at {min} to {max} °C.",
      "Grow drug crystals over {hours} rack-hours in a lab kept between {min} and {max} °C.",
    ],
    reward: { base: 2, perDifficulty: 1, perOrbit: 0, publicInterest: 6 },
    penaltyShare: 0.5,
    complications: [
      { kind: "extension", at: [0.3, 0.5], orbits: [3, 5], payShare: 0.5, texts: ["The crystals look promising: {hours} more rack-hours, with {orbits} more orbits to do them in."] },
    ],
  },
  {
    id: "combustion",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "university",
    demands: [{ kind: "experiment", rackHours: [3, 6], bandWidth: [4, 7], dataGB: [2, 4] }],
    orbits: [15, 20],
    titles: ["Cool flames", "Droplet combustion", "Soot study"],
    briefs: [
      "Burn fuel droplets to study cleaner engines: {hours} rack-hours at {min} to {max} °C.",
      "Study how flames behave without gravity, over {hours} rack-hours between {min} and {max} °C.",
      "Run {hours} rack-hours of combustion tests for cleaner engines, at {min} to {max} °C.",
    ],
    reward: { base: 2, perDifficulty: 1, perOrbit: 0, publicInterest: 5 },
    penaltyShare: 0.5,
    complications: [
      { kind: "extension", at: [0.3, 0.5], orbits: [3, 5], payShare: 0.5, texts: ["A second fuel to test: {hours} more rack-hours, with {orbits} more orbits to do them in."] },
    ],
  },
  {
    id: "cell-culture",
    kind: "research",
    work: "experiment",
    fromChapter: 2,
    sponsor: "university",
    demands: [{ kind: "experiment", rackHours: [6, 10], bandWidth: [2, 4], dataGB: [2, 3] }],
    orbits: [20, 26],
    titles: ["Bone cell culture", "Muscle cell study", "Stem cell growth"],
    briefs: [
      "Culture bone cells to study osteoporosis: {hours} rack-hours held at {min} to {max} °C.",
      "Grow muscle cells for {hours} rack-hours to study wasting, between {min} and {max} °C.",
      "Grow stem cells over {hours} rack-hours in a lab kept at {min} to {max} °C.",
    ],
    reward: { base: 3, perDifficulty: 1, perOrbit: 0, publicInterest: 8 },
    penaltyShare: 0.5,
    complications: [
      { kind: "extension", at: [0.3, 0.5], orbits: [3, 5], payShare: 0.5, texts: ["The cells are thriving: {hours} more rack-hours, with {orbits} more orbits to do them in."] },
    ],
  },
  {
    id: "broadcast-relay",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Broadcast",
    demands: [{ kind: "fitted", equipment: "antenna" }],
    orbits: [5, 10],
    titles: ["Live broadcast", "Signal relay", "Concert stream"],
    briefs: [
      "Keep {count} {equipment} fitted and working for {orbits} orbits to relay a live broadcast.",
      "Stream a concert from orbit: {count} {equipment} working for {orbits} orbits.",
      "Relay a news feed for {orbits} orbits on {count} working {equipment}.",
    ],
    reward: { base: 4, perDifficulty: 5, perOrbit: 0.4, publicInterest: 1 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 4], payShare: 0.5, texts: ["The audience is huge: keep the feed going {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "solar-cells",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Energy",
    demands: [{ kind: "fitted", equipment: "solar-panel" }],
    orbits: [5, 10],
    titles: ["Solar cell trial", "Panel ageing test", "Sunlight soak"],
    briefs: [
      "Keep {count} {equipment} fitted and working for {orbits} orbits to test new solar cells.",
      "Age test cells in sunlight: {count} {equipment} working for {orbits} orbits.",
      "Fly new cells for {orbits} orbits on {count} working {equipment}.",
    ],
    reward: { base: 4, perDifficulty: 5, perOrbit: 0.4, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 4], payShare: 0.5, texts: ["The cells are holding up: keep them working {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "module-certification",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "agency",
    demands: [{ kind: "online", modules: ["life-support", "habitat", "lab"] }, { kind: "crew" }],
    orbits: [6, 12],
    titles: ["Systems certification", "Module checkout", "Endurance run"],
    briefs: [
      "Keep the {module} online with {crew} crew aboard for {orbits} orbits while it's certified.",
      "Certify the {module}: online for {orbits} orbits, with {crew} crew aboard to log it.",
      "Run the {module} for {orbits} orbits without a failure, with {crew} crew aboard.",
    ],
    reward: { base: 3, perDifficulty: 4, perOrbit: 0.3, publicInterest: 1 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [3, 5], payShare: 0.5, texts: ["The certifiers want more data: keep it running {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "visiting-vehicle",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "agency",
    demands: [{ kind: "portsFree" }],
    orbits: [4, 8],
    titles: ["Visiting vehicle", "Docking trial", "Rendezvous test"],
    briefs: [
      "Keep {ports} free for {orbits} orbits so a test vehicle can practise docking.",
      "A new spacecraft is rehearsing rendezvous: keep {ports} free for {orbits} orbits.",
      "Hold {ports} open for {orbits} orbits for a visiting vehicle's trials.",
    ],
    reward: { base: 4, perDifficulty: 5, perOrbit: 0.5, publicInterest: 1 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.5, texts: ["The vehicle wants more passes: keep the ports free {orbits} orbits longer, for more pay."] }],
  },
  {
    // A Relay contract (#245): only geostationary sees the same patch of Earth all the time.
    id: "relay",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    orbit: "GEO",
    sponsor: "company",
    trade: "Telecom",
    demands: [{ kind: "spareDownlink" }],
    orbits: [4, 10],
    titles: ["Signal relay", "Relay service", "Backhaul relay"],
    briefs: [
      "Keep {rate} GB/h of antenna downlink spare for {orbits} orbits to relay a ground network's traffic.",
      "Relay a broadcaster's feeds: leave {rate} GB/h of downlink free for {orbits} orbits.",
      "A remote network needs a relay: keep {rate} GB/h of downlink spare for {orbits} orbits.",
    ],
    reward: { base: 4, perDifficulty: 5, perOrbit: 0.5, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [
      { kind: "tighter", at: [0.3, 0.6], payShare: 0.5, texts: ["Traffic is up: keep {rate} GB/h spare from now on, for more pay."] },
      { kind: "extension", at: [0.4, 0.6], orbits: [3, 5], payShare: 0.5, texts: ["The network wants the relay longer: {orbits} orbits more, for more pay."] },
    ],
  },
  {
    id: "cold-store",
    kind: "commercial",
    work: "service",
    fromChapter: 1,
    sponsor: "company",
    trade: "Pharma",
    demands: [{ kind: "moduleCooler", modules: ["lab", "life-support", "habitat"] }],
    orbits: [4, 10],
    titles: ["Cold store", "Vaccine samples", "Sample storage"],
    briefs: [
      "Keep the {module} below {celsius} °C for {orbits} orbits: vaccine samples are stored there.",
      "Store medicine samples in the {module}, kept under {celsius} °C for {orbits} orbits.",
      "No more than {celsius} °C in the {module} for {orbits} orbits, while samples are kept there.",
    ],
    reward: { base: 3, perDifficulty: 5, perOrbit: 0.4, publicInterest: 0 },
    penaltyShare: 0.35,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 4], payShare: 0.5, texts: ["More samples are on the way: keep them cold {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "relay-mast",
    kind: "commercial",
    work: "build",
    fromChapter: 1,
    sponsor: "company",
    trade: "Telecom",
    demands: [{ kind: "fitted", equipment: "antenna" }],
    orbits: [6, 10],
    titles: ["Relay mast", "Antenna upgrade", "Network node"],
    briefs: [
      "Have {count} {equipment} fitted and working within {orbits} orbits, to join a new relay network.",
      "A new network wants a node in orbit: {count} {equipment} fitted and working within {orbits} orbits.",
      "Fit the station out with {count} working {equipment} within {orbits} orbits, for a relay service.",
    ],
    reward: { base: 4, perDifficulty: 4, perOrbit: 0.2, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The relay network is growing: {count} {equipment} fitted and working by the deadline, for more pay."] }],
  },
  {
    id: "power-upgrade",
    kind: "commercial",
    work: "build",
    fromChapter: 1,
    sponsor: "company",
    trade: "Energy",
    demands: [{ kind: "fitted", equipment: "solar-panel" }],
    orbits: [6, 10],
    titles: ["Power upgrade", "Array extension", "New panel trial"],
    briefs: [
      "Have {count} {equipment} fitted and working within {orbits} orbits, to trial a new panel mount.",
      "Extend the arrays: {count} {equipment} fitted and working within {orbits} orbits.",
      "A panel maker wants its mounts proven: {count} working {equipment} within {orbits} orbits.",
    ],
    reward: { base: 4, perDifficulty: 4, perOrbit: 0.2, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The panel trial is going well: they want {count} {equipment} fitted and working by the deadline, for more pay."] }],
  },
  {
    id: "cooling-upgrade",
    kind: "commercial",
    work: "build",
    fromChapter: 1,
    sponsor: "company",
    trade: "Thermal",
    demands: [{ kind: "fitted", equipment: "radiator" }],
    orbits: [6, 10],
    titles: ["Cooling upgrade", "Radiator trial", "Heat rejection test"],
    briefs: [
      "Have {count} {equipment} fitted and working within {orbits} orbits, to test a new coolant loop.",
      "A radiator maker wants its panels flown: {count} working {equipment} within {orbits} orbits.",
      "Shed more heat: {count} {equipment} fitted and working within {orbits} orbits.",
    ],
    reward: { base: 4, perDifficulty: 4, perOrbit: 0.2, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The coolant loop needs more area: {count} {equipment} fitted and working by the deadline, for more pay."] }],
  },
  {
    id: "crew-expansion",
    kind: "commercial",
    work: "build",
    fromChapter: 1,
    sponsor: "agency",
    demands: [{ kind: "crew" }],
    orbits: [8, 14],
    titles: ["Crew expansion", "Bigger crew", "Staffing up"],
    briefs: [
      "Have {crew} crew aboard within {orbits} orbits, ready for a longer programme of work.",
      "The agency wants a bigger team in orbit: {crew} crew aboard within {orbits} orbits.",
      "Grow the crew to {crew} within {orbits} orbits, with beds and seats for them all.",
    ],
    reward: { base: 5, perDifficulty: 5, perOrbit: 0.2, publicInterest: 1 },
    penaltyShare: 0.3,
    complications: [{ kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The programme is growing: {crew} crew aboard by the deadline, for more pay."] }],
  },
  // Host contracts (#147), from chapter 2: a sponsor's payload or visitors,
  // launched free, docked at a port the player picks, for a stay.
  {
    id: "materials-exposure",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Materials",
    demands: [{ kind: "payload", cooler: false, linked: true }],
    orbits: [4, 8],
    titles: ["Materials exposure test", "Sample carrier stay", "Coatings in vacuum"],
    briefs: [
      "Dock our sample carrier for {orbits} orbits: keep it powered and its readings coming home.",
      "Host a tray of new materials for {orbits} orbits, powered and in touch with the ground.",
      "Our samples need {orbits} orbits of real vacuum, with power and a data link to Earth.",
    ],
    reward: { base: 4, perDifficulty: 3, perOrbit: 0.5, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.4, texts: ["The results are good: keep the payload {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "sensor-trial",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Optics",
    demands: [{ kind: "payload", cooler: true, linked: true }],
    orbits: [4, 8],
    titles: ["Sensor trial", "Star tracker test", "Infrared camera trial"],
    briefs: [
      "Host our sensor for {orbits} orbits: powered, below {celsius} °C, and sending its data.",
      "Dock a new camera for {orbits} orbits; it needs power, a link, and to stay under {celsius} °C.",
      "Keep our star tracker under {celsius} °C and linked to Earth for {orbits} orbits.",
    ],
    reward: { base: 4, perDifficulty: 3.5, perOrbit: 0.5, publicInterest: 0 },
    penaltyShare: 0.35,
    complications: [
      { kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.4, texts: ["The results are good: keep the payload {orbits} orbits longer, for more pay."] },
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The sensor runs hot: keep it below {celsius} °C from now on, for more pay."] },
    ],
  },
  {
    id: "comms-payload",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Telecom",
    demands: [{ kind: "payload", cooler: false, linked: true }],
    orbits: [3, 7],
    titles: ["Relay payload", "Laser link demo", "Radio trial"],
    briefs: [
      "Dock our relay for {orbits} orbits, powered and plugged into your antennas.",
      "Host a laser terminal for {orbits} orbits: it needs power and a path to an antenna.",
      "A new radio wants {orbits} orbits at your station, with power and a data link home.",
    ],
    reward: { base: 3.5, perDifficulty: 3, perOrbit: 0.5, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.4, texts: ["The results are good: keep the payload {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "student-payload",
    kind: "commercial",
    work: "host",
    // The one Host template in chapter 1: an introduction to hosting, with no antenna needed.
    fromChapter: 1,
    sponsor: "university",
    demands: [{ kind: "payload", cooler: true, linked: false }],
    orbits: [3, 6],
    titles: ["Student payload", "Classroom experiment", "Cubesat trial"],
    briefs: [
      "Host our students' payload for {orbits} orbits, powered and below {celsius} °C.",
      "A class built this: keep it powered and under {celsius} °C for {orbits} orbits.",
      "Dock our student cubesat for {orbits} orbits; it must stay powered and below {celsius} °C.",
    ],
    reward: { base: 2, perDifficulty: 2.5, perOrbit: 0.3, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [
      { kind: "extension", at: [0.4, 0.6], orbits: [2, 3], payShare: 0.4, texts: ["The results are good: keep the payload {orbits} orbits longer, for more pay."] },
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The students' payload is running warm: below {celsius} °C from now on, for more pay."] },
    ],
  },
  // A demanding payload (#148): a large one, cool and linked. A trusted National
  // or Flagship sponsor may let the station keep it as a Prototype.
  {
    id: "prototype-trial",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Aerospace",
    demands: [{ kind: "payload", cooler: true, linked: true, demanding: true }],
    orbits: [5, 8],
    titles: ["Prototype trial", "Flight qualification", "Hardware shakedown"],
    briefs: [
      "Host our new hardware for {orbits} orbits: it's hungry for power, must stay under {celsius} °C, and talks a lot.",
      "Qualify our prototype in orbit: {orbits} orbits powered, linked to Earth and below {celsius} °C.",
      "A big payload for {orbits} orbits, needing real power, cooling below {celsius} °C and a data link.",
    ],
    reward: { base: 6, perDifficulty: 4, perOrbit: 0.8, publicInterest: 0 },
    penaltyShare: 0.35,
    complications: [
      { kind: "tighter", at: [0.3, 0.5], payShare: 0.5, texts: ["The hardware runs hot: keep it below {celsius} °C from now on, for more pay."] },
    ],
  },
  // Visitors pay HOSTING.visitorPay times a Service contract's rates (crew-health's).
  {
    id: "visiting-researchers",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "university",
    demands: [{ kind: "visitors", wishes: [{ kind: "racks", atLeast: 1 }] }],
    orbits: [3, 6],
    titles: ["Visiting researchers", "Field trip in orbit", "Visiting scientists"],
    briefs: [
      "Host our researchers, {visitors}, for {orbits} orbits: a bed each, air and food.",
      "Our scientists want {orbits} orbits aboard: {visitors}, in their own spacecraft.",
      "Give {visitors} a bed and a meal for {orbits} orbits; they'll bring their own ride.",
    ],
    reward: { base: 7.5, perDifficulty: 10, perOrbit: 0.75, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [1, 2], payShare: 0.4, texts: ["The visitors are loving it: they ask to stay {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "space-tourists",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Voyages",
    demands: [{ kind: "visitors", wishes: [{ kind: "fitted", equipment: "antenna", atLeast: 1 }] }],
    orbits: [3, 6],
    titles: ["Orbital holiday", "Paying visitors", "A week in space"],
    briefs: [
      "Our visitors have paid a fortune: {visitors} for {orbits} orbits, a bed each, nothing to do.",
      "Host {visitors} for {orbits} orbits, and let them call home live if you can.",
      "Give {visitors} {orbits} orbits aboard: beds, air, food, and no chores.",
    ],
    reward: { base: 7.5, perDifficulty: 10, perOrbit: 0.75, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [1, 2], payShare: 0.4, texts: ["The visitors are loving it: they ask to stay {orbits} orbits longer, for more pay."] }],
  },
  {
    id: "press-visit",
    kind: "commercial",
    work: "host",
    fromChapter: 2,
    sponsor: "company",
    trade: "Broadcasting",
    demands: [{ kind: "visitors", wishes: [{ kind: "racks", atLeast: 1 }, { kind: "fitted", equipment: "antenna", atLeast: 1 }] }],
    orbits: [3, 5],
    titles: ["Documentary crew", "Press visit", "Live from orbit"],
    briefs: [
      "A film crew of {visitors} for {orbits} orbits: beds, air, food, and something to film.",
      "Host {visitors} from our newsroom for {orbits} orbits while they report from orbit.",
      "Our presenters, {visitors}, want {orbits} orbits aboard for a series.",
    ],
    reward: { base: 7.5, perDifficulty: 10, perOrbit: 0.75, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [1, 2], payShare: 0.4, texts: ["The visitors are loving it: they ask to stay {orbits} orbits longer, for more pay."] }],
  },
  // Tourism (#257, R33): Free play's, while a Spaceport is joined. More visitors, paying more.
  {
    id: "tourism",
    kind: "commercial",
    work: "host",
    fromChapter: 6,
    sponsor: "company",
    trade: "Tours",
    tourism: true,
    demands: [{ kind: "visitors", tourists: true, wishes: [{ kind: "fitted", equipment: "antenna", atLeast: 1 }, { kind: "racks", atLeast: 1 }] }],
    orbits: [3, 6],
    titles: ["Orbital cruise", "Grand tour", "Holiday at the Spaceport"],
    briefs: [
      "A tour group of {visitors} for {orbits} orbits: they dock at the Spaceport and sleep beside it.",
      "Our holidaymakers, {visitors}, have booked {orbits} orbits: beds by the Spaceport, air and food.",
      "Host {visitors} for {orbits} orbits; their ship docks at your Spaceport, and they pay well.",
    ],
    reward: { base: 10, perDifficulty: 12, perOrbit: 1, publicInterest: 0 },
    penaltyShare: 0.3,
    complications: [{ kind: "extension", at: [0.4, 0.6], orbits: [1, 2], payShare: 0.4, texts: ["The tourists are loving it: they ask to stay {orbits} orbits longer, for more pay."] }],
  },
];

/**
 * Words that name a campaign's sponsors: a few of each kind are drawn once per
 * campaign from its seed, so the same names keep coming back. The last word
 * says the tier: a regional office, a national agency, a flagship directorate.
 * A company is named for its trade, then its tier's word, if any ("Varga
 * Telecom Group"). All fictional.
 */
export const SPONSOR_WORDS: Record<SponsorKind, { first: string[]; last: Record<SponsorTier, string[]> }> = {
  agency: {
    first: ["Solano", "Nordvik", "Pacifica", "Andean", "Caledon", "Sahel", "Boreal", "Cascadia"],
    last: { local: ["Regional Space Office", "Orbital Society"], national: ["Space Agency", "Research Council"], flagship: ["Space Directorate", "Exploration Programme"] },
  },
  company: {
    first: ["Ashby", "Fenwick", "Marlow", "Quillon", "Varga", "Orrin", "Tamsin", "Brightwater"],
    last: { local: [""], national: ["Group"], flagship: ["Global"] },
  },
  university: {
    first: ["Ravensworth", "Linmouth", "Aldbury", "Cairnhill", "Rosmund", "Thornbury", "Westmarch", "Halloway"],
    last: { local: ["College", "Polytechnic"], national: ["University"], flagship: ["Institute of Technology", "Institute for Advanced Study"] },
  },
  // Defence and surveillance contractors (#150): National only, and never comic.
  contractor: {
    first: ["Halberd", "Greystone", "Ironvale", "Stonegate"],
    last: { local: [], national: ["Defence Systems", "Security Group"], flagship: [] },
  },
};

/**
 * First words generated sponsors had before #222, which shared them with story
 * sponsors, and what they became: a save from before is renamed as it loads.
 */
export const FORMER_SPONSOR_WORDS: Record<string, string[]> = {
  Aurelian: ["Solano"],
  Meridian: ["Caledon"],
  Halden: ["Ashby"],
  Corvid: ["Fenwick"],
  Pell: ["Marlow"],
  Kestrel: ["Quillon", "Ravensworth"],
};

/** The tiers of a campaign's sponsors of each kind: three Local, two National and one Flagship; contractors, two National. */
export const CAST_TIERS: SponsorTier[] = ["local", "local", "local", "national", "national", "flagship"];
export const KIND_TIERS: Partial<Record<SponsorKind, SponsorTier[]>> = { contractor: ["national", "national"] };

/** How a contractor speaks (#150): plainly. Controversial work carries no joke. */
export const CONTRACTOR_VOICE: { pitches: string[]; thanks: string[] } = {
  pitches: ["Discretion is part of the contract.", "Details are shared on a need-to-know basis.", "Payment is prompt. Questions are not encouraged."],
  thanks: ["Payment has been made.", "The work is noted."],
};

/**
 * How each tier of sponsor talks (#145): gentle humour about types of
 * institution, never a real one. A pitch on each offer, and a word when one
 * is met. Controversial work is never joked about (#150).
 */
export const SPONSOR_VOICES: Record<SponsorTier, { pitches: string[]; thanks: string[] }> = {
  local: {
    pitches: [
      "We're a small team, so we'll be refreshing the tracker a lot.",
      "Our budget is modest, but our enthusiasm is enormous.",
      "This is the biggest thing we've ever done. No pressure.",
      "Half our staff will be watching. The other half is the intern.",
    ],
    thanks: ["They've framed the telemetry.", "A thank-you card is on the next cargo ship."],
  },
  national: {
    pitches: [
      "Subject to the usual forms, attached in triplicate.",
      "A committee has approved this. A second committee approved the first.",
      "Please quote the reference number in all correspondence.",
      "We have scheduled a review of how this review will go.",
    ],
    thanks: ["A letter of thanks follows, once it's approved.", "Your work has been noted, filed and cross-referenced."],
  },
  flagship: {
    pitches: [
      "History is watching, and so is our press office.",
      "This one goes in the documentary. Do keep the station tidy.",
      "Our board expects nothing less than excellence, on budget.",
      "A great leap, as they say. Ours, specifically.",
    ],
    thanks: ["Their press release calls it historic.", "They call it a triumph of their vision."],
  },
};
