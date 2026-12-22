import AsyncStorage from "@react-native-async-storage/async-storage";
import Zeroconf from "react-native-zeroconf";

const CACHE_KEY = "@piggybank_server";
const MANUAL_KEY = "@piggybank_server_manual";
const DISCOVERY_TIMEOUT = 3000;
const DEFAULT_PORT = 3456;
// Home Assistant's own name on the network, where the add-on runs.
const FALLBACK_HOST = "homeassistant.local";

export interface ServerAddress {
  host: string;
  port: number;
}

let cachedAddress: ServerAddress | null = null;

async function loadCachedAddress(): Promise<ServerAddress | null> {
  try {
    const json = await AsyncStorage.getItem(CACHE_KEY);
    if (json) return JSON.parse(json);
  } catch {}
  return null;
}

async function saveCachedAddress(addr: ServerAddress): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(addr));
  } catch {}
}

async function checkHealth(addr: ServerAddress): Promise<boolean> {
  const url = `${getServerUrl(addr)}/health`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Finds a server that actually answers. The add-on announces a container name
 * and many addresses, most of which a phone can't reach, so every candidate is
 * checked and the first healthy one wins.
 */
function discoverOnNetwork(): Promise<ServerAddress | null> {
  return new Promise((resolve) => {
    const zeroconf = new Zeroconf();
    const tried = new Set<string>();
    let pending = 0;
    let scanning = true;
    let done = false;

    const finish = (addr: ServerAddress | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        zeroconf.stop();
        zeroconf.removeAllListeners();
      } catch {}
      resolve(addr);
    };

    const finishIfExhausted = () => {
      if (!scanning && pending === 0) finish(null);
    };

    const tryAddress = async (addr: ServerAddress) => {
      const key = getServerUrl(addr);
      if (done || tried.has(key)) return;
      tried.add(key);
      pending++;
      const healthy = await checkHealth(addr);
      pending--;
      if (healthy) finish(addr);
      else finishIfExhausted();
    };

    const stopScanning = () => {
      scanning = false;
      finishIfExhausted();
    };

    const timer = setTimeout(stopScanning, DISCOVERY_TIMEOUT);

    zeroconf.on("resolved", (service: any) => {
      if (!service.port) return;
      for (const host of [...(service.addresses ?? []), service.host]) {
        if (host) tryAddress({ host, port: service.port });
      }
    });
    zeroconf.on("error", stopScanning);

    tryAddress({ host: FALLBACK_HOST, port: DEFAULT_PORT });
    try {
      zeroconf.scan("piggybank", "tcp", "local.");
    } catch {
      stopScanning();
    }
  });
}

export async function getManualAddress(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(MANUAL_KEY)) || "";
  } catch {
    return "";
  }
}

export async function setManualAddress(address: string): Promise<void> {
  try {
    await AsyncStorage.setItem(MANUAL_KEY, address.trim());
    cachedAddress = null;
  } catch {}
}

function parseAddress(input: string): ServerAddress | null {
  const trimmed = input.trim().replace(/^https?:\/\//, "");
  if (!trimmed) return null;
  const [host, portStr] = trimmed.split(":");
  return { host, port: portStr ? parseInt(portStr, 10) : DEFAULT_PORT };
}

export async function discoverServer(): Promise<ServerAddress | null> {
  // Priority 1: manually configured address
  const manual = await getManualAddress();
  if (manual) {
    const addr = parseAddress(manual);
    if (addr && (await checkHealth(addr))) {
      cachedAddress = addr;
      return addr;
    }
  }

  // Priority 2: cached address from previous discovery
  if (!cachedAddress) {
    cachedAddress = await loadCachedAddress();
  }
  if (cachedAddress && (await checkHealth(cachedAddress))) {
    return cachedAddress;
  }

  // Priority 3: look for it on the network
  const discovered = await discoverOnNetwork();
  if (discovered) {
    cachedAddress = discovered;
    await saveCachedAddress(discovered);
    return discovered;
  }

  cachedAddress = null;
  return null;
}

export function getServerUrl(addr: ServerAddress): string {
  const host = addr.host.includes(":") ? `[${addr.host}]` : addr.host;
  return `http://${host}:${addr.port}`;
}
