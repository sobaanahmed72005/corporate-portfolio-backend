/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't advertise the framework in every response — minor recon info an
  // attacker doesn't need handed to them for free.
  poweredByHeader: false,
};

export default nextConfig;