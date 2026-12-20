/** Runs the game with a local database: no Supabase account needed. Rooms are forgotten when it stops. */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { startLocalSupabase } from "./local-supabase.ts";

const production = process.argv.includes("--production");
const port = Number(process.env.PORT ?? 3000);
const dbPort = Number(process.env.LOCAL_DB_PORT ?? 54421);
const keys = { anonKey: process.env.LOCAL_ANON_KEY ?? `local_anon_${randomBytes(12).toString("hex")}`, serviceKey: `local_service_${randomBytes(12).toString("hex")}` };

await startLocalSupabase({ port: dbPort, ...keys });

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${dbPort}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: keys.anonKey,
  SUPABASE_SERVICE_ROLE_KEY: keys.serviceKey,
};
const next = ["node_modules/next/dist/bin/next"];
// Public settings are fixed at build time, so a production run needs its own build.
if (production && spawnSync(process.execPath, [...next, "build"], { stdio: "inherit", env }).status !== 0) process.exit(1);

const lan = Object.values(networkInterfaces()).flat().find((a) => a && a.family === "IPv4" && !a.internal)?.address;
console.log(`\nMemory Flash with a local database\n  This computer:  http://localhost:${port}\n${lan ? `  Phones on your Wi-Fi:  http://${lan}:${port}\n` : ""}`);
const child = spawn(process.execPath, [...next, production ? "start" : "dev", "-H", "0.0.0.0", "-p", String(port)], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => child.kill(s));
