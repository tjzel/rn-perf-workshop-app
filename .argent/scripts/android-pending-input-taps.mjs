import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const PACKAGE = "com.swmansion.workshopops";
const TAP_COUNT = 3;
const TAP_INTERVAL_MS = 300;
const START_DELAY_MS = 1500;
const HOLD_AFTER_MS = 9000;
const SERIAL_FILE = new URL("./seed-device.local", import.meta.url);

await main();

async function main() {
    const serial = configuredSerial() ?? findSerialRunningApp();
    const [width, height] = screenSize(serial);
    await sleep(START_DELAY_MS);
    for (let index = 0; index < TAP_COUNT; index++) {
        adb(serial, ["shell", "input", "tap", String(Math.round(width * 0.5)), String(Math.round(height * 0.335))]);
        await sleep(TAP_INTERVAL_MS);
    }
    await sleep(HOLD_AFTER_MS);
}

function configuredSerial() {
    if (process.env.SEED_ANDROID_SERIAL) {
        return process.env.SEED_ANDROID_SERIAL;
    }
    if (existsSync(SERIAL_FILE)) {
        return readFileSync(SERIAL_FILE, "utf8").trim() || null;
    }
    return null;
}

function findSerialRunningApp() {
    const serials = adb(null, ["devices"])
        .split("\n")
        .slice(1)
        .map((line) => line.trim().split(/\s+/))
        .filter(([serial, state]) => serial && state === "device")
        .map(([serial]) => serial);
    const running = serials.filter((serial) => adb(serial, ["shell", "pidof", PACKAGE], true).trim() !== "");
    if (running.length !== 1) {
        throw new Error(`Expected exactly one device running ${PACKAGE}, found ${running.length}`);
    }
    return running[0];
}

function screenSize(serial) {
    const match = /(\d+)x(\d+)/.exec(adb(serial, ["shell", "wm", "size"]));
    return [Number(match[1]), Number(match[2])];
}

function adb(serial, args, allowFailure = false) {
    try {
        return execFileSync("adb", serial ? ["-s", serial, ...args] : args, { encoding: "utf8" });
    } catch (error) {
        if (allowFailure) {
            return "";
        }
        throw error;
    }
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
