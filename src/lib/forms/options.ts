export const COUNTRIES: { code: string; name: string; timeZone: string }[] = [
  { code: "BD", name: "Bangladesh", timeZone: "Asia/Dhaka" },
  { code: "IN", name: "India", timeZone: "Asia/Kolkata" },
  { code: "PK", name: "Pakistan", timeZone: "Asia/Karachi" },
  { code: "NP", name: "Nepal", timeZone: "Asia/Kathmandu" },
  { code: "LK", name: "Sri Lanka", timeZone: "Asia/Colombo" },
  { code: "AE", name: "United Arab Emirates", timeZone: "Asia/Dubai" },
  { code: "SA", name: "Saudi Arabia", timeZone: "Asia/Riyadh" },
  { code: "QA", name: "Qatar", timeZone: "Asia/Qatar" },
  { code: "MY", name: "Malaysia", timeZone: "Asia/Kuala_Lumpur" },
  { code: "SG", name: "Singapore", timeZone: "Asia/Singapore" },
  { code: "GB", name: "United Kingdom", timeZone: "Europe/London" },
  { code: "US", name: "United States", timeZone: "America/New_York" },
  { code: "CA", name: "Canada", timeZone: "America/Toronto" },
  { code: "AU", name: "Australia", timeZone: "Australia/Sydney" },
];

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "bn", name: "বাংলা (Bangla)" },
] as const;

export const TIME_ZONES = ["UTC", ...Intl.supportedValuesOf("timeZone")];
