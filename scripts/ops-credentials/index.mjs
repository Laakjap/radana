// Run on YOUR computer (steps in docs/VERCEL-ENV.md):
//   cd scripts/ops-credentials && npm ci && node index.mjs
// Creates the three Ops sign-in values for Vercel. Nothing is sent anywhere:
// the values are printed here for you to paste into Vercel, never into a chat.
import readline from "node:readline";
import { hash } from "@node-rs/argon2";
import { generateSecret, generateURI } from "otplib";
import QRCode from "qrcode";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let hidden = false;
const echo = rl._writeToOutput?.bind(rl);
rl._writeToOutput = (s) => { if (!hidden) echo?.(s); }; // don't show a password as it's typed
async function ask(q, { hide = false } = {}) {
  process.stdout.write(q);
  hidden = hide;
  const { value } = await lines.next();
  hidden = false;
  if (hide) process.stdout.write("\n");
  return value ?? "";
}

const email = (await ask("Ops email (where you sign in, and where Ops emails go): ")).trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("That doesn't look like an email address. Run it again.");
  process.exit(1);
}
const password = await ask("New Ops password (at least 14 characters; typing is hidden): ", { hide: true });
const again = await ask("Type it again: ", { hide: true });
rl.close();
if (password !== again) {
  console.error("The two passwords don't match. Run it again.");
  process.exit(1);
}
if (password.length < 14) {
  console.error("Too short. Use at least 14 characters.");
  process.exit(1);
}

const passwordHash = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
const secret = generateSecret();
const uri = generateURI({ issuer: "Radana Ops", label: email, secret });

console.log("\n1. Scan this with your authenticator app (Google Authenticator, Microsoft Authenticator, 1Password...):\n");
console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
console.log(`   Can't scan it? In the app choose "enter a setup key" and type: ${secret}\n`);
console.log("2. In Vercel > your project > Settings > Environment Variables, add these three for Production.");
console.log('   Tick "Sensitive" for the last two:\n');
console.log(`OPS_EMAIL=${email}`);
console.log(`OPS_PASSWORD_HASH=${passwordHash}`);
console.log(`OPS_TOTP_SECRET=${secret}`);
console.log("\n3. Redeploy, then sign in at https://radana.in/ops with the email, the password and a code from the app.");
console.log("   Then close this window. To change the password later, run this again and replace all three values.");
