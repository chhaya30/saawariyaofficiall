import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: "https://saawariya.example/", lastModified: new Date() }, { url: "https://saawariya.example/collections", lastModified: new Date() }]; }
