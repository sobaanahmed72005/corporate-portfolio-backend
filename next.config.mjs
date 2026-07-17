// This is a pure JSON API — no HTML/JS is ever served to a browser to
// misinterpret, so a CSP doesn't apply here the way it does for the
// frontend. These are still cheap, standard defense-in-depth.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't advertise the framework in every response — minor recon info an
  // attacker doesn't need handed to them for free.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;