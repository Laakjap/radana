import { ROOT_DOMAIN } from "./site-defaults";

// Clinic sites run on their own addresses, so their links to Radana's legal
// pages must be absolute. Pages on radana.in itself use the relative paths.
export const PRIVACY_URL = `https://${ROOT_DOMAIN}/privacy`;
export const TERMS_URL = `https://${ROOT_DOMAIN}/terms`;
export const LEGAL_STATUS = "Draft, pending legal review";
export const LEGAL_UPDATED = "10 December 2026";
