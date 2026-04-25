export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/policy",
          "/privacy-policy",
          "/terms-and-conditions",
          "/faq",
          "/contact",
          "/products",
          "/brands",
          "/categories",
        ],
        disallow: [
          "/cart",
          "/checkout",
          "/checkout/verify",
          "/login",
          "/signup",
          "/forgot-password",
          "/profile",
          "/profile-edit",
          "/wallet",
          "/orders",
          "/ordered-products",
          "/wishlist",
          "/refer-earn",
          "/support",
        ],
      },
    ],
    sitemap: "https://www.kuremedi.com/sitemap.xml",
  };
}
