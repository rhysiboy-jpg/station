// Contract templates as data (spec: docs/specs/contract-variety.md). Each is
// one kind of real station work: who would ask for it, what it can demand (as
// ranges over the contract holds and goals), how long it runs, its titles and
// several shapes of brief with blanks, and how its reward scales with
// difficulty. The generator fills one in for the station as it is.

/** Who asks: a fictional organisation of this kind. Companies are named for their trade. */
export type SponsorKind = "agency" | "company" | "university";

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
  | { kind: "experiment"; rackHours: [number, number]; bandWidth: [number, number]; dataGB: [number, number] };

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
   * {orbits}, {hours}, {min}, {max}. At least three shapes per template.
   */
  briefs: string[];
  /** $M: a base, plus this per point of difficulty and per orbit of length. */
  reward: { base: number; perDifficulty: number; perOrbit: number; publicInterest: number };
  /** The penalty, as a share of the reward. */
  penaltyShare: number;
  /** What can change partway through; one is picked for about a third of its contracts. */
  complications: ComplicationTemplate[];
}

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  {
    id: "crew-health",
    kind: "commercial",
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
  {
    id: "optics-coating",
    kind: "commercial",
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
];

/**
 * Words that name a campaign's sponsors: a few of each kind are drawn once per
 * campaign from its seed, so the same names keep coming back. All fictional.
 */
export const SPONSOR_WORDS: Record<SponsorKind, { first: string[]; last: string[] }> = {
  agency: { first: ["Aurelian", "Nordvik", "Pacifica", "Andean", "Meridian", "Sahel"], last: ["Space Agency", "Research Council"] },
  company: { first: ["Halden", "Corvid", "Pell", "Kestrel", "Varga", "Orrin", "Tamsin", "Brightwater"], last: [] },
  university: { first: ["Kestrel", "Linmouth", "Aldbury", "Cairnhill", "Rosmund"], last: ["University", "Institute of Technology"] },
};

/** How many sponsors of each kind a campaign has. */
export const SPONSORS_PER_KIND = 3;
