// Run on YOUR computer:  node scripts/ops-credentials.mjs
// Creates the Ops password hash and authenticator secret for Vercel's
// Environment Variables. Nothing is sent anywhere; paste the values into
// Vercel yourself and never into a chat.
import readline from "node:readline";
import { hash } from "@node-rs/argon2";
import { generateSecret, generateURI } from "otplib";
import QRCode from "qrcode";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, r));

const email = (await ask("Ops email: ")).trim().toLowerCase();
process.stdout.write("New Ops password (at least 14 characters; typing is hidden): ");
rl.output.write = () => {}; // hide the password
const password = await new Promise((r) => rl.question("", r));
rl.close();
process.stdout.write("\n");
if (password.length < 14) {
  console.error("Too short. Use at least 14 characters.");
  process.exit(1);
}
const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
const secret = generateSecret();
const uri = generateURI({ issuer: "Radana Ops", label: email, secret });

console.log("\n1. Scan this with your authenticator app (Google Authenticator, 1Password, ...):\n");
console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
console.log("2. In Vercel > Project > Settings > Environment Variables, add (Production and Preview):\n");
console.log(`OPS_EMAIL=${email}`);
console.log(`OPS_PASSWORD_HASH=${passwordHash}`);
console.log(`OPS_TOTP_SECRET=${secret}`);
console.log("\nThen redeploy. To change the password later, run this again and replace all three values.");
