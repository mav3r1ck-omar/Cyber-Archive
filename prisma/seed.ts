// =============================================================================
// Database Seed Script
// Creates default Moderator account
// =============================================================================

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const KEY_VAULT_SECRET = process.env.KEY_VAULT_SECRET;
if (!KEY_VAULT_SECRET || KEY_VAULT_SECRET === 'default-dev-key-change-in-production' || KEY_VAULT_SECRET.length < 32) {
  throw new Error('CRITICAL: KEY_VAULT_SECRET is missing, default, or too weak (must be >= 32 chars).');
}

function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  
  const key = crypto.scryptSync(KEY_VAULT_SECRET as string, 'salt', 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(privateKey, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  return {
    publicKey,
    privateKeyEnc: `${iv.toString('hex')}:${authTag}:${encrypted}`,
  };
}

async function main() {
  const email = 'admin@cyberarchive.edu';
  
  const existingAdmin = await prisma.user.findUnique({ where: { email } });
  
  if (!existingAdmin) {
    const adminPassword = process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64');
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    const { publicKey, privateKeyEnc } = generateKeyPair();
    
    await prisma.user.create({
      data: {
        studentId: 'ADMIN-001',
        email,
        fullName: 'System Moderator',
        passwordHash,
        role: 'MODERATOR',
        batchGradYear: 2026,
        publicKey,
        privateKeyEnc,
      },
    });
    
    console.log('✅ Default Moderator account created (admin@cyberarchive.edu)');
    if (!process.env.ADMIN_PASSWORD) {
      console.log(`🔑 Generated Password: ${adminPassword}`);
    }
  } else {
    console.log('ℹ️ Moderator account already exists.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
