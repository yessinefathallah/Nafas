import { scrypt } from "node:crypto";
import { promisify } from "node:util";
import { random } from "./core.js";
const derive = promisify(scrypt);
export async function passwordHash(password, salt = random()) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return { salt, digest: key.toString("hex") };
}
