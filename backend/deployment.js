// Render supplies the service origin. A custom domain takes precedence.
export function productionOrigin(env) {
  const value = env.PUBLIC_URL || env.RENDER_EXTERNAL_URL;
  const url = URL.parse(value);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Set PUBLIC_URL to the HTTPS origin of the store.");
  return url.origin;
}

// Atlas connection strings often omit the database. Preserve explicit names,
// including the temporary databases used by the integration tests.
export function databaseName(uri) {
  const path = uri.split("?")[0].split("://")[1]?.split("/")[1];
  return path ? decodeURIComponent(path) : "nafas";
}

// Never print raw driver messages, connection strings or error objects.
export function startupHint(error) {
  const errors = [error, error?.cause];
  for (const node of error?.reason?.servers?.values?.() ?? [])
    errors.push(node.error, node.error?.cause);
  const hasCode = (...codes) => errors.some((e) => codes.includes(e?.code));
  const matches = (pattern) =>
    errors.some((e) => pattern.test(e?.message ?? ""));
  if (hasCode(18) || matches(/bad auth|authentication failed|auth failed/i))
    return "AUTH: Check the Atlas database username, encoded password and authSource=admin.";
  if (hasCode(13) || matches(/not authorized|unauthorized/i))
    return "PERMISSIONS: Grant the Atlas database user readWrite on the selected database.";
  if (
    hasCode("ENOTFOUND", "ENODATA", "EAI_AGAIN", "ESERVFAIL") ||
    matches(/querySrv|queryTxt/i)
  )
    return "DNS: Check the Atlas cluster hostname and whether the cluster is paused.";
  if (
    error?.name === "MongoParseError" ||
    error?.name === "MongoInvalidArgumentError" ||
    error instanceof URIError
  )
    return "URI: Set MONGODB_URI to the connection string only, with special characters encoded in credentials.";
  if (hasCode(11000, 85, 86))
    return "DATA: Check duplicate records or conflicting indexes before retrying.";
  if (hasCode(20) || matches(/requires a MongoDB replica set/i))
    return "TRANSACTIONS: Use an Atlas cluster or MongoDB replica set supporting transactions.";
  if (matches(/TLS|SSL|certificate/i))
    return "TLS: Check the Atlas IP access list for Render outbound ranges and verify TLS settings.";
  if (
    error?.name === "MongoServerSelectionError" ||
    error?.name === "MongoNetworkError" ||
    hasCode("ETIMEDOUT", "ECONNREFUSED", "ECONNRESET")
  )
    return "NETWORK: Check all Render outbound IP ranges in the Atlas project IP access list and confirm the cluster is running.";
  const code = Number.isSafeInteger(error?.code)
    ? " (code " + error.code + ")"
    : "";
  return "Unexpected startup error" + code + ". Check the last startup phase.";
}
