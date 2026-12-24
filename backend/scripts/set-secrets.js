// Sets the production secrets. The person who owns the accounts runs this.
//   node scripts/set-secrets.js neon     asks for the Neon address, saves .env.neon
//   node scripts/set-secrets.js vercel   sends the secrets to the Vercel projects
// Values are never printed. .env.neon is ignored by Git and by Vercel uploads.

const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { Writable } = require('node:stream');
const { parse } = require('dotenv');
const { neonAddresses } = require('./lib/neonAddress');

const FILE = path.join(__dirname, '..', '.env.neon');
const SECRETS = {
  'smart-expense-ml': ['ML_API_KEY'],
  // DIRECT_URL stays on the laptop: only migrations need it.
  'smart-expense-api': ['DATABASE_URL', 'JWT_SECRET', 'ML_API_KEY'],
};

const readFile = () => (fs.existsSync(FILE) ? parse(fs.readFileSync(FILE)) : {});

function askHidden(question) {
  process.stdout.write(question);
  const silent = new Writable({ write: (chunk, encoding, done) => done() });
  const prompt = readline.createInterface({ input: process.stdin, output: silent, terminal: true });
  return new Promise((resolve) => {
    prompt.question('', (answer) => {
      prompt.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function neon() {
  const answer = await askHidden('Paste the Neon address and press Enter (it stays hidden): ');
  const { pooled, direct } = neonAddresses(answer);
  const old = readFile();
  const newKey = () => crypto.randomBytes(32).toString('hex');
  const values = {
    DATABASE_URL: pooled,
    DIRECT_URL: direct,
    // Kept if they exist: a new JWT_SECRET would log every user out.
    JWT_SECRET: old.JWT_SECRET || newKey(),
    ML_API_KEY: old.ML_API_KEY || newKey(),
  };
  const lines = Object.entries(values).map(([name, value]) => `${name}="${value}"`);
  fs.writeFileSync(FILE, `${lines.join('\n')}\n`);
  console.log('Saved. Both database addresses and two new keys are in backend/.env.neon');
}

function vercel() {
  const values = readFile();
  for (const [project, names] of Object.entries(SECRETS)) {
    for (const name of names) {
      if (!values[name]) throw new Error(`${name} is missing. Run the "neon" step first`);
      // The value goes through stdin, so it is not visible in the process list.
      const result = spawnSync(
        `npx --yes vercel@69 env add ${name} --environment production --project ${project} --sensitive --force --yes`,
        { input: values[name], shell: true, encoding: 'utf8' }
      );
      if (result.status !== 0) {
        throw new Error(`Vercel did not accept ${name} for ${project}. Run "npx vercel@69 whoami" to check the login`);
      }
      console.log(`${project}: ${name} is set`);
    }
  }
}

const step = { neon, vercel }[process.argv[2]];
Promise.resolve()
  .then(() => {
    if (!step) throw new Error('Usage: node scripts/set-secrets.js neon | vercel');
    return step();
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
