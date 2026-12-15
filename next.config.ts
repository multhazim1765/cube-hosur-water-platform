import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.CUBE_STANDALONE === "1" ? "standalone" : undefined,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        // Only this app may request the camera and location for attendance. Audio is never needed.
        { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=(), payment=()" },
        // Invitation and reset tokens travel in URLs; never leak them to other sites.
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    }];
  },
};

export default nextConfig;
