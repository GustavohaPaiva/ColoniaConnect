import { createHash, randomBytes } from "node:crypto";
import { Algorithm, hash, verify } from "@node-rs/argon2";

export const sessionDuration = 8 * 60 * 60;
export const newToken = () => randomBytes(32).toString("base64url");
const temporaryAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function temporaryPassword() {
  return Array.from(randomBytes(20), (byte) => temporaryAlphabet[byte % temporaryAlphabet.length]).join("");
}
export const digestToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const hashPassword = (password: string) =>
  hash(password, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = verify;
