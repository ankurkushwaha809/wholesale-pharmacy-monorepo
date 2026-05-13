export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/profile",
          "/cart",
          "/checkout",
          "/wallet",
          "/ordered-products",
          "/notifications",
          "/kyc",
        ],
      },
    ],
    sitemap: "https://www.kuremedi.com/sitemap.xml",
  };
}
