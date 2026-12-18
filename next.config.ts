import type { NextConfig } from "next";
import { lanAddresses } from "./lib/lan";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // ให้มือถือในวงแลนเปิดเซิร์ฟเวอร์ dev ได้
  allowedDevOrigins: lanAddresses(),
  turbopack: { root: process.cwd() },
  // ไฟล์ที่โค้ดอ่านจากดิสก์ตอนทำงาน ต้องแนบไปกับเซิร์ฟเวอร์ตอนขึ้น Vercel
  outputFileTracingIncludes: {
    "/*": ["./db/schema.sql"],
    "/setup": ["./assets/sample/*.jpg"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // ตอนพัฒนาต้องฝังในกรอบได้ ไม่งั้นส่วนขยาย Mobile Preview ใน VS Code เปิดไม่ขึ้น
          ...(process.env.NODE_ENV === "development" ? [] : [{ key: "X-Frame-Options", value: "DENY" }]),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default config;
