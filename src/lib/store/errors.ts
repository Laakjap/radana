/** A unique field (subdomain, email, membership pair, ...) already holds this value. */
export class DuplicateError extends Error {
  constructor(public field: string) {
    super(`DUPLICATE_VALUE: ${field}`);
  }
}
