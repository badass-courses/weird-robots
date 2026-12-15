const assetExtension =
  /\.(?:avif|bmp|cjs|css|csv|eot|gif|gz|ico|jpe?g|js|json|map|mjs|mp3|mp4|ogg|otf|pdf|png|svg|ttf|txt|wasm|wav|webm|webmanifest|webp|woff2?|xml|zip)$/iu;

const assetDestination =
  /^(?:audio|audioworklet|embed|font|image|manifest|object|paintworklet|script|serviceworker|sharedworker|style|track|video|worker|xslt)$/iu;

const documentVary = "Accept, Sec-Fetch-Dest";

const htmlRanges = ["text/html", "text/*", "*/*"];

const acceptsHtml = (header: string | null) => {
  if (header === null || header.trim() === "") {
    return true;
  }

  const ranges = header.match(/(?:"(?:[^"\\]|\\.)*"|[^",])+/gu) ?? [];

  for (const type of htmlRanges) {
    const range = ranges.find(
      (value) => value.split(";", 1)[0]?.trim().toLowerCase() === type
    );

    if (range !== undefined) {
      const quality = Number(
        /;\s*q\s*=\s*(?<q>[^;]*)/iu.exec(range)?.groups?.q ?? "1"
      );

      return Number.isNaN(quality) || quality > 0;
    }
  }

  return false;
};

const decodePath = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

export const negotiateDocument = (request: Request, pathname: string) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }

  const decoded = decodePath(pathname);

  const normalized = new URL(
    `http://reader.invalid${decoded.replaceAll(/[\\/]+/gu, "/")}`
  ).pathname;

  if (normalized === "/" || normalized.toLowerCase() === "/index.html") {
    return null;
  }

  if (assetExtension.test(decoded)) {
    return new Response(null, { status: 404 });
  }

  if (
    assetDestination.test(request.headers.get("Sec-Fetch-Dest")?.trim() ?? "")
  ) {
    return new Response(null, {
      status: 404,
      headers: { Vary: "Sec-Fetch-Dest" },
    });
  }

  return acceptsHtml(request.headers.get("Accept"))
    ? documentVary
    : new Response(null, { status: 404, headers: { Vary: documentVary } });
};
