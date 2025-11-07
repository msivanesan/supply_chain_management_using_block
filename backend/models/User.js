// src/models/User.js
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const ethers = require("ethers"); // v6
const bip39 = require("bip39");
require("dotenv").config();

// Try to require bip32 robustly (some installs expose default)
let bip32 = null;
try {
  bip32 = require("bip32");
  if (bip32 && bip32.default) bip32 = bip32.default;
} catch (e) {
  bip32 = null;
}

// Try to require ethereumjs-wallet hdkey fallback
let hdkeyFallback = null;
try {
  // older package path
  hdkeyFallback = require("ethereumjs-wallet/hdkey");
} catch (e) {
  try {
    // new scoped package
    const { hdkey } = require("@ethereumjs/wallet");
    if (hdkey) hdkeyFallback = hdkey;
  } catch (e2) {
    hdkeyFallback = null;
  }
}

const Counter = require("./Counter"); // expects src/models/Counter.js

const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;

const UserSchema = new mongoose.Schema({
  username: {
    type: String,
    unique: true,
    required: true,
    trim: true,
    minlength: 3,
  },
  email: {
    type: String,
    unique: true,
    required: true,
    trim: true,
    lowercase: true,
    match: /^\S+@\S+\.\S+$/,
  },
  passwordHash: { type: String, required: true },
  role: {
    type: String,
    enum: ["manufacturer", "distributor", "retailer", "admin"],
    required: true,
  },
  walletAddress: { type: String, required: true },
  hdIndex: { type: Number }, // index for HD derivation (m/44'/60'/0'/0/{index})
  keystore: { type: mongoose.Schema.Types.Mixed }, // optional encrypted keystore JSON
  refreshToken: { type: String },
  verificationToken: { type: String, default: null },
  verificationTokenExpiresAt: { type: Date, default: null },
  resetPasswordToken: { type: String, default: null },
  resetPasswordTokenExpiresAt: { type: Date, default: null },
  emailVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: () => new Date() },
  lastLogin: { type: Date },
});

/* -------------------------
   Password helper
   ------------------------- */
UserSchema.methods.verifyPassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

/* -------------------------
   Robust derivation helper:
   tries ethers.HDNodeWallet -> bip39+bip32 -> bip39+hdkey
   returns ethers.Wallet (not connected)
   ------------------------- */
async function deriveWalletFromMnemonic(mnemonic, path) {
  // 1) Try ethers.HDNodeWallet (v6) if available
  try {
    if (
      typeof ethers.HDNodeWallet !== "undefined" &&
      typeof ethers.HDNodeWallet.fromPhrase === "function"
    ) {
      try {
        const root = await ethers.HDNodeWallet.fromPhrase(mnemonic);
        if (typeof root.derivePath === "function") {
          const child = await root.derivePath(path);
          const pk = child?.privateKey ?? child?._privateKey;
          if (pk) {
            console.log(
              "deriveWalletFromMnemonic: used ethers.HDNodeWallet.fromPhrase + derivePath"
            );
            return new ethers.Wallet(pk);
          }
        }
        if (root.privateKey) {
          console.log(
            "deriveWalletFromMnemonic: used ethers.HDNodeWallet.fromPhrase (root.privateKey)"
          );
          return new ethers.Wallet(root.privateKey);
        }
      } catch (e) {
        console.warn(
          "deriveWalletFromMnemonic: ethers.HDNodeWallet attempt failed:",
          e.message || e
        );
      }
    }
  } catch (e) {
    // ignore and fallback
  }

  // 2) bip39 + bip32 (preferred fallback if bip32 available)
  if (bip32 && typeof bip32.fromSeed === "function") {
    try {
      const seed = await bip39.mnemonicToSeed(mnemonic); // Buffer
      const node = bip32.fromSeed(seed);
      const child = node.derivePath(path);
      if (!child || !child.privateKey)
        throw new Error("Derived child has no privateKey");
      const privateKeyHex = "0x" + child.privateKey.toString("hex");
      console.log("deriveWalletFromMnemonic: used bip39 + bip32.fromSeed");
      return new ethers.Wallet(privateKeyHex);
    } catch (e) {
      console.warn(
        "deriveWalletFromMnemonic: bip32 fallback failed:",
        e.message || e
      );
    }
  }

  // 3) bip39 + ethereumjs-wallet/hdkey fallback (if installed)
  if (hdkeyFallback && typeof hdkeyFallback.fromMasterSeed === "function") {
    try {
      const seed = await bip39.mnemonicToSeed(mnemonic);
      const hd = hdkeyFallback.fromMasterSeed(seed);
      const node = hd.derivePath(path);
      const walletInstance = node.getWallet();
      const privateKeyHex =
        "0x" + walletInstance.getPrivateKey().toString("hex");
      console.log(
        "deriveWalletFromMnemonic: used ethereumjs-wallet/hdkey fallback"
      );
      return new ethers.Wallet(privateKeyHex);
    } catch (e) {
      console.warn(
        "deriveWalletFromMnemonic: hdkey fallback failed:",
        e.message || e
      );
    }
  }

  throw new Error(
    "Failed to derive wallet from mnemonic using available fallbacks (ethers.HDNodeWallet, bip32, hdkey). Install bip32 or @ethereumjs/wallet."
  );
}

/* -------------------------
   Create user via HD-derived wallet
   ------------------------- */
UserSchema.statics.createWithHdWallet = async function ({
  username,
  email,
  loginPassword,
  role,
  walletPassword,
}) {
  if (!process.env.MNEMONIC) throw new Error("MNEMONIC not set in environment");

  // validate inputs
  if (!username || !email || !loginPassword || !role) {
    throw new Error("missing required fields for user creation");
  }

  const passwordHash = await bcrypt.hash(loginPassword, SALT_ROUNDS);

  // allocate unique hd index atomically
  const index = await Counter.getNext("hd_index");

  const path = `m/44'/60'/0'/0/${index}`;

  // derive wallet
  const wallet = await deriveWalletFromMnemonic(process.env.MNEMONIC, path);
  const walletAddress = wallet.address;

  // optionally encrypt keystore if wallet.encrypt exists and walletPassword provided
  let keystoreJson;
  if (walletPassword && typeof wallet.encrypt === "function") {
    try {
      keystoreJson = await wallet.encrypt(walletPassword);
    } catch (e) {
      console.warn(
        "wallet.encrypt failed or unsupported; skipping keystore save.",
        e.message || e
      );
      keystoreJson = undefined;
    }
  }

  const doc = {
    username,
    email,
    passwordHash,
    role,
    walletAddress,
    hdIndex: index,
    keystore: keystoreJson ? JSON.parse(keystoreJson) : undefined,
  };

  const user = await this.create(doc);
  const safe = user.toObject();
  delete safe.passwordHash;
  delete safe.keystore;
  return safe;
};

/* -------------------------
   Legacy: create random wallet
   ------------------------- */
UserSchema.statics.createWithRandomWallet = async function ({
  username,
  email,
  loginPassword,
  role,
  walletPassword,
}) {
  if (!username || !email || !loginPassword || !role) {
    throw new Error("missing required fields for user creation");
  }

  const passwordHash = await bcrypt.hash(loginPassword, SALT_ROUNDS);
  const wallet = ethers.Wallet.createRandom();
  const walletAddress = wallet.address;

  let keystoreJson;
  if (walletPassword && typeof wallet.encrypt === "function") {
    try {
      keystoreJson = await wallet.encrypt(walletPassword);
    } catch (e) {
      console.warn(
        "wallet.encrypt failed; skipping keystore save.",
        e.message || e
      );
      keystoreJson = undefined;
    }
  }

  const doc = {
    username,
    email,
    passwordHash,
    role,
    walletAddress,
    keystore: keystoreJson ? JSON.parse(keystoreJson) : undefined,
  };

  const user = await this.create(doc);
  const safe = user.toObject();
  delete safe.passwordHash;
  delete safe.keystore;
  return safe;
};

/* -------------------------
   Instance method: re-derive wallet
   ------------------------- */
UserSchema.methods.deriveWallet = async function () {
  if (typeof this.hdIndex === "undefined" || this.hdIndex === null) {
    throw new Error("hdIndex not set for user");
  }
  const path = `m/44'/60'/0'/0/${this.hdIndex}`;
  return deriveWalletFromMnemonic(process.env.MNEMONIC, path);
};

/* -------------------------
   Optional: update lastLogin timestamp
   ------------------------- */
UserSchema.methods.touchLastLogin = async function () {
  this.lastLogin = new Date();
  await this.save();
};

module.exports = mongoose.model("User", UserSchema);
