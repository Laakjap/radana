/** The app's own address for links in emails, when there's no request to read it from. */
export const appOrigin = () =>
  (process.env.APP_ORIGIN || `https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in"}`).replace(/\/+$/, "");
