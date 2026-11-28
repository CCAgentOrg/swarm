/**
 * C1 seed data. Two sources:
 *  1. BASELINE — the CashlessConsumer/card-block-api legacy dataset
 *     (HDFC / ICICI / SBI), imported as pending submissions so the swarm's
 *     very first verify tasks re-check what we already published.
 *  2. BANKS — the seed universe of banks to populate (agents discover the
 *     sources themselves: bank FAQs, card-control pages, RBI lists).
 */

export const C1_BASE_URL = "https://github.com/CashlessConsumer/card-block-api";

export interface C1Bank {
  id: string;
  name: string;
  country: string;
  ifscPrefix: string | null;
  cardTypes: string[]; // credit | debit | atm_cum_debit
}

/** ~25 major banks to start the populate backlog (India first). */
export const C1_BANKS: C1Bank[] = [
  { id: "hdfc", name: "HDFC Bank", country: "IN", ifscPrefix: "HDFC", cardTypes: ["credit", "debit"] },
  { id: "icici", name: "ICICI Bank", country: "IN", ifscPrefix: "ICIC", cardTypes: ["credit", "debit"] },
  { id: "sbi", name: "State Bank of India", country: "IN", ifscPrefix: "SBIN", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "axis", name: "Axis Bank", country: "IN", ifscPrefix: "UTIB", cardTypes: ["credit", "debit"] },
  { id: "kotak", name: "Kotak Mahindra Bank", country: "IN", ifscPrefix: "KKBK", cardTypes: ["credit", "debit"] },
  { id: "pnbindia", name: "Punjab National Bank", country: "IN", ifscPrefix: "PUNB", cardTypes: ["credit", "debit"] },
  { id: "bankofbaroda", name: "Bank of Baroda", country: "IN", ifscPrefix: "BARB", cardTypes: ["credit", "debit"] },
  { id: "canara", name: "Canara Bank", country: "IN", ifscPrefix: "CNRB", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "unionbank", name: "Union Bank of India", country: "IN", ifscPrefix: "UBIN", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "indianbank", name: "Indian Bank", country: "IN", ifscPrefix: "IDIB", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "centralbank", name: "Central Bank of India", country: "IN", ifscPrefix: "CBIN", cardTypes: ["atm_cum_debit"] },
  { id: "uco", name: "UCO Bank", country: "IN", ifscPrefix: "UCBA", cardTypes: ["atm_cum_debit"] },
  { id: "boi", name: "Bank of India", country: "IN", ifscPrefix: "BKID", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "mahabank", name: "Bank of Maharashtra", country: "IN", ifscPrefix: "MAHB", cardTypes: ["atm_cum_debit"] },
  { id: "idbi", name: "IDBI Bank", country: "IN", ifscPrefix: "IBKL", cardTypes: ["atm_cum_debit", "credit"] },
  { id: "idfcfirst", name: "IDFC First Bank", country: "IN", ifscPrefix: "IDFB", cardTypes: ["credit", "debit"] },
  { id: "indusind", name: "IndusInd Bank", country: "IN", ifscPrefix: "INDB", cardTypes: ["credit", "debit"] },
  { id: "yesbank", name: "Yes Bank", country: "IN", ifscPrefix: "YESB", cardTypes: ["credit", "debit"] },
  { id: "rbl", name: "RBL Bank", country: "IN", ifscPrefix: "RATN", cardTypes: ["credit", "debit"] },
  { id: "federal", name: "Federal Bank", country: "IN", ifscPrefix: "FDRL", cardTypes: ["credit", "debit"] },
  { id: "bandhan", name: "Bandhan Bank", country: "IN", ifscPrefix: "BDBL", cardTypes: ["debit"] },
  { id: "jkbank", name: "Jammu & Kashmir Bank", country: "IN", ifscPrefix: "JAKA", cardTypes: ["debit"] },
  { id: "csb", name: "CSB Bank", country: "IN", ifscPrefix: "CSBK", cardTypes: ["debit"] },
  { id: "au", name: "AU Small Finance Bank", country: "IN", ifscPrefix: "AUBL", cardTypes: ["debit"] },
  { id: "equitas", name: "Equitas Small Finance Bank", country: "IN", ifscPrefix: "ESFB", cardTypes: ["debit"] },
];

/**
 * Legacy data from card-block-api (app/data/banks.json), preserved verbatim.
 * shape: methods map per card type — exactly what a submission payload holds.
 */
export const C1_LEGACY: Array<{
  bankId: string;
  country: string;
  cardType: string;
  methods: Record<string, string>;
}> = [
  {
    bankId: "hdfc",
    country: "IN",
    cardType: "credit",
    methods: {
      tollFree: "1800-258-3838",
      rmn: "SMS CCBLOCK <Last 4 digits> to 5676712",
      website: "https://netbanking.hdfcbank.com/netbanking/",
      notes: "Requires NetBanking login or PhoneBanking.",
    },
  },
  {
    bankId: "hdfc",
    country: "IN",
    cardType: "debit",
    methods: {
      tollFree: "1800-258-3838",
      rmn: "SMS DCBLOCK <Last 4 digits> to 5676712",
      website: "https://netbanking.hdfcbank.com/netbanking/",
      notes: "Requires NetBanking login or PhoneBanking.",
    },
  },
  {
    bankId: "icici",
    country: "IN",
    cardType: "credit",
    methods: {
      tollFree: "1800-266-2",
      rmn: "SMS CCBLOCK <Last 4 digits> to 5676766",
      website: "https://www.icicibank.com/internet-banking",
      email: "customer.care@icicibank.com",
    },
  },
  {
    bankId: "icici",
    country: "IN",
    cardType: "debit",
    methods: {
      tollFree: "1800-266-2",
      rmn: "SMS DCBLOCK <Last 4 digits> to 5676766",
      website: "https://www.icicibank.com/internet-banking",
      notes: "Can also block via iMobile app.",
    },
  },
  {
    bankId: "sbi",
    country: "IN",
    cardType: "atm_cum_debit",
    methods: {
      tollFree: "1800-11-2211 / 1800-425-3800",
      rmn: "SMS BLOCK <space> XXXX to 567676 (XXXX = Last 4 digits)",
      website: "https://www.onlinesbi.com",
      notes: "Also possible via YONO app.",
    },
  },
];
