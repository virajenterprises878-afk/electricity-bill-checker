import crypto from "node:crypto";

const ORIGIN = "https://www.myvi.in";
const REFERER = "https://www.myvi.in/utilities/electricity-bill-payment";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BASE_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  Accept: "*/*",
  Origin: ORIGIN,
  Referer: REFERER,
  "X-Requested-With": "XMLHttpRequest",
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
};

function encryptPayload(plaintext: string): {
  params: string;
  sl: string;
  algf: string;
  sps: string;
} {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(16);
  const passphrase = crypto.randomBytes(16);
  const passHex = passphrase.toString("hex");
  const key = crypto.pbkdf2Sync(passHex, salt, 100, 16, "sha1");
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  const enc =
    cipher.update(plaintext, "utf8", "base64") + cipher.final("base64");
  return {
    params: enc.replace(/\+/g, "%2B"),
    sl: salt.toString("hex"),
    algf: iv.toString("hex"),
    sps: passHex,
  };
}

export interface RawBiller {
  id: string;
  name: string;
  category: string;
  StateName?: string | null;
  relatedParty?: { id?: string };
  [key: string]: unknown;
}

export interface ParsedBillerField {
  paramName: string;
  dataType: string;
  optional: boolean;
  minLength?: number;
  maxLength?: number;
  regex?: string | null;
}

export interface ParsedBiller {
  id: string;
  name: string;
  category: string;
  stateName: string | null;
  fields: ParsedBillerField[];
}

let billerCache: {
  fetchedAt: number;
  mobile: string;
  billers: ParsedBiller[];
} | null = null;

const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour

export async function getElectricityBillers(
  mobile: string
): Promise<ParsedBiller[]> {
  if (billerCache && Date.now() - billerCache.fetchedAt < CACHE_TTL_MS) {
    return billerCache.billers;
  }

  // Warmup (optional — ignore failures)
  await validateMobile(mobile).catch(() => undefined);

  const body = new URLSearchParams({
    category: "Electricity",
    useCase: "billerList",
    nonViNumber: mobile,
  }).toString();

  const res = await fetch(
    `${ORIGIN}/bin/vodafoneideadigital/utility/billerlist`,
    { method: "POST", headers: BASE_HEADERS, body }
  );

  if (!res.ok) throw new Error(`Vi billerlist HTTP ${res.status}`);

  const text = await res.text();
  if (text.startsWith("<")) {
    throw new Error("Vi billerlist returned HTML (possible rate-limit)");
  }

  const data = JSON.parse(text) as { billerList?: RawBiller[] };
  const billers = (data.billerList ?? []).map(parseBiller);

  billerCache = { fetchedAt: Date.now(), mobile, billers };
  return billers;
}

function parseBiller(b: RawBiller): ParsedBiller {
  let fields: ParsedBillerField[] = [];
  try {
    const raw = b.relatedParty?.id;
    if (typeof raw === "string") {
      const parsed = JSON.parse(raw) as ParsedBillerField[];
      fields = parsed.map((f) => ({
        paramName: f.paramName,
        dataType: f.dataType,
        optional: !!f.optional,
        minLength: f.minLength,
        maxLength: f.maxLength,
        regex: f.regex ?? null,
      }));
    }
  } catch {
    fields = [];
  }
  return {
    id: b.id,
    name: b.name,
    category: b.category,
    stateName: (b.StateName as string | undefined) ?? null,
    fields,
  };
}

interface ValidateResponse {
  STATUS?: string;
  [key: string]: unknown;
}

export async function validateMobile(
  mobile: string
): Promise<ValidateResponse> {
  const reqJson = JSON.stringify({
    mobNumber: mobile,
    identifier: "myAccount",
  });
  const enc = encryptPayload(reqJson);
  const obj = { params: enc.params, sl: enc.sl, algf: enc.algf, sps: enc.sps };
  const body = "mobile=" + JSON.stringify(obj);

  const res = await fetch(`${ORIGIN}/bin/selected/aolnumbervalidation`, {
    method: "POST",
    headers: BASE_HEADERS,
    body,
  });

  const text = await res.text();
  try {
    return JSON.parse(text) as ValidateResponse;
  } catch {
    return { STATUS: "FAILURE" };
  }
}

export interface FetchBillFieldInput {
  name: string;
  value: string;
}

export interface RawFetchBillResponse {
  STATUS?: string;
  FAILURE_REASON?: string;
  CAUSING_SYSTEM_ERROR_CODE?: string;
  consumerName?: string;
  billNumber?: string;
  billDate?: string;
  dueDate?: string;
  amount?: { unit?: string | null; value?: number | null } | null;
  billDetails?: { name?: string; value?: string }[];
  [key: string]: unknown;
}

export async function fetchBill(args: {
  biller: ParsedBiller;
  mobile: string;
  fields: FetchBillFieldInput[];
}): Promise<RawFetchBillResponse> {
  const { biller, mobile, fields } = args;

  const fetchBillRequest = {
    billingAccountNo: biller.id,
    category: biller.category,
    name: biller.name,
    useCase: "BillRetrieve",
    msisdn: mobile,
    parentMSISDN: mobile,
    relatedParty: fields,
  };

  const body =
    "myData=" + JSON.stringify(fetchBillRequest) + "&nonViNumber=" + mobile;

  const res = await fetch(
    `${ORIGIN}/bin/vodafoneideadigital/utility/fetchandvalidate`,
    { method: "POST", headers: BASE_HEADERS, body }
  );

  const text = await res.text();
  if (text.startsWith("<")) {
    throw new Error("Vi fetchandvalidate returned HTML (rate-limited?)");
  }

  return JSON.parse(text) as RawFetchBillResponse;
}
