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
