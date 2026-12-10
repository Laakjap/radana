/** @type {import('next').NextConfig} */
const nextConfig = {
  // Native password hashing (Argon2id) runs on the server only; don't bundle its binary.
  experimental: { serverComponentsExternalPackages: ["@node-rs/argon2"] },
};

export default nextConfig;
