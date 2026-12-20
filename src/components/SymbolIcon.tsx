import {
  Anchor, Apple, Bell, Bird, Bomb, Bot, Brain, Cake, Camera, Car, Carrot, Cat, Cloud, Crown, Feather, Fish, Flame, Flower2, Gem,
  Ghost, Gift, Glasses, Hammer, Headphones, Heart, Key, Leaf, Lightbulb, Lock, Magnet, Moon, Mountain, Pizza, Plane, Puzzle, Rocket,
  Sailboat, Scissors, Shield, Skull, Snowflake, Star, Sun, Sword, TreePine, Trophy, Umbrella, Zap, type LucideIcon,
} from "lucide-react";
import { COLORS, type SYMBOLS } from "@/engine/symbols";
import type { Tile } from "@/engine/types";

const ICONS: Record<(typeof SYMBOLS)[number], LucideIcon> = {
  rocket: Rocket, crown: Crown, lightning: Zap, star: Star, heart: Heart, moon: Moon, sun: Sun, anchor: Anchor, key: Key, bell: Bell,
  gem: Gem, flame: Flame, leaf: Leaf, fish: Fish, bird: Bird, cat: Cat, ghost: Ghost, skull: Skull, bomb: Bomb, umbrella: Umbrella,
  camera: Camera, gift: Gift, trophy: Trophy, plane: Plane, car: Car, snowflake: Snowflake, cloud: Cloud, apple: Apple, pizza: Pizza,
  glasses: Glasses, scissors: Scissors, feather: Feather, puzzle: Puzzle, magnet: Magnet, robot: Bot, brain: Brain, bulb: Lightbulb,
  hammer: Hammer, sword: Sword, shield: Shield, lock: Lock, carrot: Carrot, cake: Cake, sailboat: Sailboat, mountain: Mountain,
  flower: Flower2, tree: TreePine, headphones: Headphones,
};

/** Every symbol keeps one colour, so it looks the same on the board, in the question and in the answers. */
const PALETTE = ["#ff7a5c", "#ffcf4a", "#4dffa6", "#5cc8ff", "#ff7fd1", "#b9a2ff", "#ffa14d", "#e8f0ff"];
const OWN: Partial<Record<string, string>> = {
  rocket: "#ff7a5c", crown: "#ffcf4a", lightning: "#ffe14a", star: "#ffcf4a", heart: "#ff5f8f", moon: "#cfc2ff", sun: "#ffb23e", gem: "#5ce6ff",
  flame: "#ff8a3d", leaf: "#4dffa6", tree: "#3fe08f", fish: "#5cc8ff", ghost: "#e8f0ff", skull: "#e8f0ff", apple: "#ff6b6b", carrot: "#ff9645",
  snowflake: "#a8ecff", cloud: "#dbe6ff", trophy: "#ffcf4a", flower: "#ff7fd1", brain: "#ff9ccf", bulb: "#ffe67a", bell: "#ffc24a", key: "#ffd86b",
  pizza: "#ffb04a", cake: "#ffa3d7", mountain: "#9fb4ff", sailboat: "#7fd4ff", sword: "#d3dcf5", shield: "#6aa8ff", robot: "#7df0d0", magnet: "#ff6b7d",
};
const ids = Object.keys(ICONS);
const own = (s: string) => OWN[s] ?? PALETTE[Math.max(0, ids.indexOf(s)) % PALETTE.length];

export function SymbolIcon({ tile, className = "size-[64%]" }: { tile: NonNullable<Tile>; className?: string }) {
  const Icon = ICONS[tile.s as keyof typeof ICONS] ?? Star;
  return <Icon aria-hidden className={className} strokeWidth={2.1} fill="currentColor" fillOpacity={0.3} style={{ color: tile.c === undefined ? own(tile.s) : COLORS[tile.c].hex }} />;
}
