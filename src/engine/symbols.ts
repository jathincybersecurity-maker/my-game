/** Symbol ids are also the words used in questions. Icons live in components/SymbolIcon. */
export const SYMBOLS = [
  "rocket", "crown", "lightning", "star", "heart", "moon", "sun", "anchor", "key", "bell", "gem", "flame",
  "leaf", "fish", "bird", "cat", "ghost", "skull", "bomb", "umbrella", "camera", "gift", "trophy", "plane",
  "car", "snowflake", "cloud", "apple", "pizza", "glasses", "scissors", "feather", "puzzle", "magnet", "robot",
  "brain", "bulb", "hammer", "sword", "shield", "lock", "carrot", "cake", "sailboat", "mountain", "flower",
  "tree", "headphones",
] as const;

/** Colours for the symbol recall round. Each is also named in text, so colour is never the only cue. */
export const COLORS = [
  { name: "cyan", hex: "#2ee6ff" },
  { name: "pink", hex: "#ff6bd0" },
  { name: "yellow", hex: "#ffd84a" },
  { name: "green", hex: "#4dffa6" },
  { name: "orange", hex: "#ff9645" },
  { name: "white", hex: "#ffffff" },
] as const;

export const describe = (t: { s: string; c?: number }) => (t.c === undefined ? t.s : `${COLORS[t.c].name} ${t.s}`);
