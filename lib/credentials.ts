import { createHash, createHmac } from "node:crypto";

export function activationHash(code: string) {
  return createHash("sha256").update(code.replace(/[\s-]/g, "").toLowerCase()).digest("hex");
}

export function initialPinHash(accountId: string, pin: string, key: string) {
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify(["pascal83-initial-pin-v1", accountId, pin]))
    .digest("hex");
}

export function credentialPassword(accountId: string, secret: string, key: string) {
  if (!/^[0-9a-f]{64}$/i.test(key)) {
    throw new Error("Missing or invalid PIN derivation key.");
  }
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify(["pascal83-password-v1", accountId, secret]))
    .digest("hex");
}

const commonPins = new Set(["0000", "0123", "1234", "4321", "9876"]);

export function credentialProblem(secret: string) {
  return /^\d{4}$/.test(secret) && !/^(\d)\1{3}$/.test(secret) && !commonPins.has(secret)
    ? null
    : "Choose a 4-digit PIN. Avoid repeated digits and simple sequences such as 1234.";
}
