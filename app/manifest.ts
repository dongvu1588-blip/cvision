
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "D-CAREER - Career Development Platform",
    short_name: "D-CAREER",
    description:
      "D-CAREER - Nền tảng kết nối ứng viên và doanh nghiệp, ứng dụng trí tuệ nhân tạo AI trong tuyển dụng và phát triển sự nghiệp.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFFFF",
    theme_color: "#0755C9",
    lang: "vi",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
